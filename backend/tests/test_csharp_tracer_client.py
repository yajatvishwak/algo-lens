import httpx
import pytest

from app.services import csharp_tracer_client
from app.services.tracer import TraceExecutionError


class _FakeResponse:
    def __init__(self, status_code=200, payload=None):
        self.status_code = status_code
        self._payload = payload or {}

    def json(self):
        return self._payload


class _FakeClient:
    def __init__(self, response):
        self._response = response

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def post(self, endpoint, json):
        return self._response


def test_trace_csharp_source_success(monkeypatch):
    payload = {
        "success": True,
        "result": 5,
        "source": "int Add(int a, int b) { return a + b; }",
        "trace": [],
    }
    monkeypatch.setattr(csharp_tracer_client.httpx, "Client", lambda timeout: _FakeClient(_FakeResponse(200, payload)))

    data = csharp_tracer_client.trace_csharp_source(
        source_code="int Add(int a, int b) { return a + b; }",
        call_expression="Add(2, 3)",
    )
    assert data["language"] == "csharp"
    assert data["result"] == 5


def test_trace_csharp_source_propagates_error(monkeypatch):
    payload = {
        "success": False,
        "error": {"type": "compile_error", "message": "CS1002"},
    }
    monkeypatch.setattr(csharp_tracer_client.httpx, "Client", lambda timeout: _FakeClient(_FakeResponse(400, payload)))

    with pytest.raises(TraceExecutionError) as exc:
        csharp_tracer_client.trace_csharp_source("broken source")

    assert exc.value.error_type == "compile_error"


def test_trace_csharp_source_timeout(monkeypatch):
    class _TimeoutClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def post(self, endpoint, json):
            raise httpx.TimeoutException("timed out")

    monkeypatch.setattr(csharp_tracer_client.httpx, "Client", _TimeoutClient)

    with pytest.raises(TraceExecutionError) as exc:
        csharp_tracer_client.trace_csharp_source("int x = 1;")
    assert exc.value.error_type == "service_timeout"
