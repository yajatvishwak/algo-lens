"""Language-aware trace dispatching."""

from __future__ import annotations

from typing import Any, Literal

from app.services.csharp_tracer_client import trace_csharp_source
from app.services.tracer import trace_source

SupportedLanguage = Literal["python", "csharp"]


def dispatch_trace(
    language: SupportedLanguage,
    source_code: str,
    call_expression: str | None = None,
) -> dict[str, Any]:
    """Dispatch trace execution to the runtime-specific tracer."""
    if language == "csharp":
        return trace_csharp_source(source_code=source_code, call_expression=call_expression)

    payload = trace_source(source_code=source_code, call_expression=call_expression)
    payload["language"] = "python"
    return payload
