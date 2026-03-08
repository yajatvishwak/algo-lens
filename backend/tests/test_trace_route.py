from fastapi.testclient import TestClient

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
