# dotnet-tracer

Lightweight ASP.NET Core service that executes C# source snippets and returns line-by-line trace steps in the same response shape used by the Python backend.

## Run locally

```bash
cd dotnet-tracer
dotnet restore
dotnet run
```

Service URL: `http://localhost:8080`

## Endpoints

- `GET /health`
- `POST /trace`

Request:

```json
{
  "source_code": "int Add(int a, int b) { return a + b; }",
  "call_expression": "Add(2, 3)"
}
```
