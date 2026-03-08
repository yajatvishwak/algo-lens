from app.services.tracer import trace_source


def test_trace_source_returns_payload():
    payload = trace_source(
        source_code="def add(a, b):\n    return a + b\n",
        call_expression="add(2, 3)",
    )

    assert payload["result"] == 5
    assert payload["source"].startswith("def add")
    assert isinstance(payload["trace"], list)
    assert payload["trace"]
