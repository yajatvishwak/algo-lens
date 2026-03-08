from fastapi.testclient import TestClient

from app.api.routes import trace as trace_route
from app.main import app


client = TestClient(app)


def test_trace_route_success():
    response = client.post(
        "/api/v1/trace",
        json={
            "source_code": "def square(x):\n    return x * x\n",
            "call_expression": "square(4)",
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["result"] == 16
    assert isinstance(body["trace"], list)


def test_trace_route_compile_error():
    response = client.post(
        "/api/v1/trace",
        json={
            "source_code": "def broken(:\n    return 1",
            "call_expression": None,
        },
    )

    assert response.status_code == 400
    body = response.json()
    assert body["success"] is False
    assert body["error"]["type"] == "compile_error"


def test_trace_route_defaults_to_python_when_language_omitted():
    response = client.post(
        "/api/v1/trace",
        json={
            "source_code": "x = 3\ny = 7\n",
            "call_expression": "x + y",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["language"] == "python"
    assert body["result"] == 10


def test_trace_route_dispatches_csharp(monkeypatch):
    def fake_csharp_dispatch(language, source_code, call_expression):
        assert language == "csharp"
        assert "Add" in source_code
        assert call_expression == "Add(2, 3)"
        return {
            "language": "csharp",
            "result": 5,
            "source": source_code,
            "trace": [
                {
                    "step": 1,
                    "event": "line",
                    "function": "Add",
                    "line": 3,
                    "code": "return a + b;",
                    "locals": {"a": 2, "b": 3},
                }
            ],
        }

    monkeypatch.setattr(trace_route, "dispatch_trace", fake_csharp_dispatch)

    response = client.post(
        "/api/v1/trace",
        json={
            "language": "csharp",
            "source_code": "int Add(int a, int b) { return a + b; }",
            "call_expression": "Add(2, 3)",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["success"] is True
    assert body["language"] == "csharp"
    assert body["result"] == 5
