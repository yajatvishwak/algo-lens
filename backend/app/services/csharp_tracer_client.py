"""HTTP client for the external C# tracing service."""

from __future__ import annotations

from typing import Any

import httpx

from app.core.config import settings
from app.services.tracer import TraceExecutionError


def trace_csharp_source(source_code: str, call_expression: str | None = None) -> dict[str, Any]:
    """Send source to the C# tracer service and return normalized payload."""
    request_payload = {
        "source_code": source_code,
        "call_expression": call_expression,
    }
    endpoint = f"{settings.csharp_tracer_base_url.rstrip('/')}/trace"

    try:
        with httpx.Client(timeout=settings.csharp_tracer_timeout_seconds) as client:
            response = client.post(endpoint, json=request_payload)
    except httpx.TimeoutException as exc:
        raise TraceExecutionError(
            error_type="service_timeout",
            message="C# tracer service timed out.",
            detail=str(exc),
        ) from exc
    except httpx.HTTPError as exc:
        raise TraceExecutionError(
            error_type="service_unavailable",
            message="Failed to connect to C# tracer service.",
            detail=str(exc),
        ) from exc

    try:
        data = response.json()
    except ValueError as exc:
        raise TraceExecutionError(
            error_type="service_invalid_response",
            message="C# tracer service returned a non-JSON response.",
            detail=str(exc),
        ) from exc

    if response.status_code >= 400 or not data.get("success", False):
        error = data.get("error", {})
        raise TraceExecutionError(
            error_type=error.get("type", "runtime_error"),
            message=error.get("message", "C# trace execution failed."),
            detail=error.get("detail"),
        )

    return {
        "language": "csharp",
        "result": data.get("result"),
        "source": data.get("source", source_code),
        "trace": data.get("trace", []),
    }
