from app.services import trace_dispatcher


def test_dispatch_trace_python_path():
    payload = trace_dispatcher.dispatch_trace(
        language="python",
        source_code="def add(a, b):\n    return a + b\n",
        call_expression="add(1, 2)",
    )

    assert payload["language"] == "python"
    assert payload["result"] == 3
    assert isinstance(payload["trace"], list)


def test_dispatch_trace_csharp_path(monkeypatch):
    def fake_trace_csharp_source(source_code, call_expression):
        return {
            "language": "csharp",
            "result": 7,
            "source": source_code,
            "trace": [],
        }

    monkeypatch.setattr(trace_dispatcher, "trace_csharp_source", fake_trace_csharp_source)

    payload = trace_dispatcher.dispatch_trace(
        language="csharp",
        source_code="int add(int a, int b) => a + b;",
        call_expression="add(3,4)",
    )
    assert payload["language"] == "csharp"
    assert payload["result"] == 7
