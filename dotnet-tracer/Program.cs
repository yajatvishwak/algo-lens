using System.Diagnostics;
using System.Text.Json.Serialization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Scripting;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Scripting;

var builder = WebApplication.CreateBuilder(args);
builder.WebHost.UseUrls("http://0.0.0.0:8080");
var app = builder.Build();

app.MapGet("/health", () => Results.Json(new { status = "ok" }));

app.MapPost("/trace", async (TraceRequest payload, CancellationToken cancellationToken) =>
{
    var executor = new CSharpTraceExecutor(TimeSpan.FromSeconds(10));
    var result = await executor.ExecuteAsync(payload, cancellationToken);
    if (result.Success)
    {
        return Results.Json(result, statusCode: StatusCodes.Status200OK);
    }

    return Results.Json(result, statusCode: StatusCodes.Status400BadRequest);
});

app.Run();

sealed class CSharpTraceExecutor
{
    private readonly TimeSpan _timeout;

    public CSharpTraceExecutor(TimeSpan timeout)
    {
        _timeout = timeout;
    }

    public async Task<TraceResponse> ExecuteAsync(TraceRequest payload, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(payload.SourceCode))
        {
            return TraceResponse.FromError("compile_error", "Source code cannot be empty.");
        }

        var recorder = new TraceRecorder(payload.SourceCode);
        string instrumentedSource;
        try
        {
            instrumentedSource = SourceInstrumenter.Instrument(payload.SourceCode);
        }
        catch (CompilationErrorException ex)
        {
            return TraceResponse.FromError("compile_error", string.Join("\n", ex.Diagnostics), ex.ToString());
        }

        var globals = new ScriptGlobals(recorder);
        var scriptOptions = ScriptOptions.Default
            .WithImports("System", "System.Collections.Generic")
            .WithReferences(
                typeof(object).Assembly,
                typeof(Enumerable).Assembly,
                typeof(List<>).Assembly,
                typeof(TraceRecorder).Assembly
            );

        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(_timeout);

            var state = await CSharpScript.RunAsync(
                instrumentedSource,
                scriptOptions,
                globals,
                cancellationToken: timeoutCts.Token
            );

            object? result = null;
            if (!string.IsNullOrWhiteSpace(payload.CallExpression))
            {
                var evaluated = await state.ContinueWithAsync<object?>(
                    payload.CallExpression,
                    scriptOptions,
                    cancellationToken: timeoutCts.Token
                );
                result = evaluated.ReturnValue;
            }

            return TraceResponse.FromSuccess(
                source: payload.SourceCode,
                trace: recorder.Steps,
                result: result
            );
        }
        catch (CompilationErrorException ex)
        {
            return TraceResponse.FromError("compile_error", string.Join("\n", ex.Diagnostics), ex.ToString());
        }
        catch (OperationCanceledException ex) when (!cancellationToken.IsCancellationRequested)
        {
            return TraceResponse.FromError("runtime_timeout", "C# execution timed out.", ex.ToString());
        }
        catch (Exception ex)
        {
            return TraceResponse.FromError("runtime_error", ex.Message, ex.ToString());
        }
    }
}

sealed class SourceInstrumenter
{
    public static string Instrument(string source)
    {
        var parseOptions = new CSharpParseOptions(kind: SourceCodeKind.Script);
        var tree = CSharpSyntaxTree.ParseText(source, parseOptions);
        var diagnostics = tree.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error).ToArray();
        if (diagnostics.Length > 0)
        {
            throw new CompilationErrorException("C# compile error.", diagnostics);
        }

        var root = tree.GetCompilationUnitRoot();
        var rewriter = new TraceInjectionRewriter(source);
        var rewritten = (CompilationUnitSyntax)rewriter.Visit(root)!;
        return rewritten.ToFullString();
    }
}

sealed class TraceInjectionRewriter : CSharpSyntaxRewriter
{
    private readonly string[] _sourceLines;

    public TraceInjectionRewriter(string source)
    {
        _sourceLines = source.Replace("\r\n", "\n").Split('\n');
    }

    public override SyntaxNode? VisitCompilationUnit(CompilationUnitSyntax node)
    {
        var visited = (CompilationUnitSyntax)base.VisitCompilationUnit(node)!;
        var members = new List<MemberDeclarationSyntax>(visited.Members.Count * 2);
        foreach (var member in visited.Members)
        {
            if (member is GlobalStatementSyntax globalStatement && !IsTraceStatement(globalStatement.Statement))
            {
                var line = GetLineNumber(globalStatement);
                if (line > 0)
                {
                    members.Add(SyntaxFactory.GlobalStatement(BuildLineTraceStatement(line)));
                }
            }

            members.Add(member);
        }

        return visited.WithMembers(SyntaxFactory.List(members));
    }

    public override SyntaxNode? VisitBlock(BlockSyntax node)
    {
        var visited = (BlockSyntax)base.VisitBlock(node)!;
        var statements = new List<StatementSyntax>(visited.Statements.Count * 2);
        foreach (var statement in visited.Statements)
        {
            if (!IsTraceStatement(statement))
            {
                var line = GetLineNumber(statement);
                if (line > 0)
                {
                    statements.Add(BuildLineTraceStatement(line));
                }
            }

            statements.Add(statement);
        }

        return visited.WithStatements(SyntaxFactory.List(statements));
    }

    public override SyntaxNode? VisitSwitchSection(SwitchSectionSyntax node)
    {
        var visited = (SwitchSectionSyntax)base.VisitSwitchSection(node)!;
        var statements = new List<StatementSyntax>(visited.Statements.Count * 2);
        foreach (var statement in visited.Statements)
        {
            if (!IsTraceStatement(statement))
            {
                var line = GetLineNumber(statement);
                if (line > 0)
                {
                    statements.Add(BuildLineTraceStatement(line));
                }
            }

            statements.Add(statement);
        }

        return visited.WithStatements(SyntaxFactory.List(statements));
    }

    public override SyntaxNode? VisitReturnStatement(ReturnStatementSyntax node)
    {
        var visited = (ReturnStatementSyntax)base.VisitReturnStatement(node)!;
        var line = GetLineNumber(visited);
        if (line <= 0)
        {
            return visited;
        }

        if (visited.Expression is null)
        {
            return SyntaxFactory.Block(
                BuildReturnTraceStatement(line, "null"),
                visited
            );
        }

        return SyntaxFactory.Block(
            SyntaxFactory.ParseStatement($"var __traceReturnValue = {visited.Expression.ToFullString().Trim()};"),
            BuildReturnTraceStatement(line, "__traceReturnValue"),
            SyntaxFactory.ParseStatement("return __traceReturnValue;")
        );
    }

    private int GetLineNumber(SyntaxNode node)
    {
        return node.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
    }

    private StatementSyntax BuildLineTraceStatement(int line)
    {
        var code = GetSourceLine(line);
        return SyntaxFactory.ParseStatement($"Trace.RecordLine({line}, @\"{code}\");");
    }

    private StatementSyntax BuildReturnTraceStatement(int line, string valueExpr)
    {
        return SyntaxFactory.ParseStatement($"Trace.RecordReturn({line}, {valueExpr});");
    }

    private string GetSourceLine(int line)
    {
        if (line <= 0 || line > _sourceLines.Length)
        {
            return string.Empty;
        }

        return _sourceLines[line - 1].TrimEnd().Replace("\"", "\"\"");
    }

    private static bool IsTraceStatement(StatementSyntax statement)
    {
        if (statement is not ExpressionStatementSyntax expressionStatement)
        {
            return false;
        }

        if (expressionStatement.Expression is not InvocationExpressionSyntax invocation)
        {
            return false;
        }

        if (invocation.Expression is not MemberAccessExpressionSyntax access)
        {
            return false;
        }

        return access.Expression.ToString() == "Trace" &&
               (access.Name.Identifier.Text == "RecordLine" || access.Name.Identifier.Text == "RecordReturn");
    }
}

sealed class ScriptGlobals
{
    public ScriptGlobals(TraceRecorder trace)
    {
        Trace = trace;
    }

    public TraceRecorder Trace { get; }
}

sealed class TraceRecorder
{
    private readonly List<TraceStep> _steps = new();
    private int _stepCounter;
    private readonly Dictionary<int, string> _lineMap;

    public TraceRecorder(string source)
    {
        _lineMap = source
            .Replace("\r\n", "\n")
            .Split('\n')
            .Select((line, index) => new { line, index })
            .ToDictionary(item => item.index + 1, item => item.line);
    }

    public IReadOnlyList<TraceStep> Steps => _steps;

    public void RecordLine(int line, string code)
    {
        _steps.Add(new TraceStep
        {
            Step = NextStep(),
            Event = "line",
            Function = ResolveFunctionName(),
            Line = line,
            Code = string.IsNullOrWhiteSpace(code) ? ResolveLine(line) : code,
            Locals = new Dictionary<string, object?>()
        });
    }

    public void RecordReturn(int line, object? value)
    {
        _steps.Add(new TraceStep
        {
            Step = NextStep(),
            Event = "return",
            Function = ResolveFunctionName(),
            Line = line,
            Code = ResolveLine(line),
            ReturnValue = value,
            Locals = new Dictionary<string, object?>()
        });
    }

    private int NextStep() => ++_stepCounter;

    private string ResolveLine(int line) => _lineMap.TryGetValue(line, out var code) ? code.TrimEnd() : string.Empty;

    private static string ResolveFunctionName()
    {
        var stackTrace = new StackTrace();
        foreach (var frame in stackTrace.GetFrames() ?? Array.Empty<StackFrame>())
        {
            var method = frame.GetMethod();
            if (method is null)
            {
                continue;
            }

            var declaring = method.DeclaringType;
            if (declaring == typeof(TraceRecorder) || declaring == typeof(TraceInjectionRewriter))
            {
                continue;
            }

            var methodName = method.Name;
            if (methodName.StartsWith('<') || methodName.Contains("MoveNext"))
            {
                continue;
            }

            return methodName;
        }

        return "<module>";
    }
}

sealed class TraceRequest
{
    [JsonPropertyName("source_code")]
    public required string SourceCode { get; init; }

    [JsonPropertyName("call_expression")]
    public string? CallExpression { get; init; }
}

sealed class TraceError
{
    [JsonPropertyName("type")]
    public required string Type { get; init; }

    [JsonPropertyName("message")]
    public required string Message { get; init; }

    [JsonPropertyName("detail")]
    public string? Detail { get; init; }
}

sealed class TraceStep
{
    [JsonPropertyName("step")]
    public required int Step { get; init; }

    [JsonPropertyName("event")]
    public required string Event { get; init; }

    [JsonPropertyName("function")]
    public required string Function { get; init; }

    [JsonPropertyName("line")]
    public required int Line { get; init; }

    [JsonPropertyName("code")]
    public required string Code { get; init; }

    [JsonPropertyName("locals")]
    public required Dictionary<string, object?> Locals { get; init; }

    [JsonPropertyName("return")]
    public object? ReturnValue { get; init; }
}

sealed class TraceResponse
{
    [JsonPropertyName("success")]
    public required bool Success { get; init; }

    [JsonPropertyName("result")]
    public object? Result { get; init; }

    [JsonPropertyName("source")]
    public string? Source { get; init; }

    [JsonPropertyName("trace")]
    public IReadOnlyList<TraceStep>? Trace { get; init; }

    [JsonPropertyName("error")]
    public TraceError? Error { get; init; }

    public static TraceResponse FromSuccess(string source, IReadOnlyList<TraceStep> trace, object? result)
    {
        return new TraceResponse
        {
            Success = true,
            Result = result,
            Source = source,
            Trace = trace
        };
    }

    public static TraceResponse FromError(string type, string message, string? detail = null)
    {
        return new TraceResponse
        {
            Success = false,
            Error = new TraceError
            {
                Type = type,
                Message = message,
                Detail = detail
            }
        };
    }
}
