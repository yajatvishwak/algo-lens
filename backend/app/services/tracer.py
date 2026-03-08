"""Execution tracing service."""

from __future__ import annotations

import linecache
import traceback
from dataclasses import dataclass
from typing import Any


@dataclass
class TraceExecutionError(Exception):
    """Structured error for trace execution failures."""

    error_type: str
    message: str
    detail: str | None = None


class ExecutionTracer:
    """Record Python line-by-line execution for user code."""

    def __init__(self) -> None:
        self.steps: list[dict[str, Any]] = []
        self.step_count = 0
        self.target_filename = "<user_code>"

    def _to_json_safe(self, value: Any, depth: int = 0) -> Any:
        if depth > 5:
            return "<max-depth>"
        if value is None or isinstance(value, (bool, int, float, str)):
            return value
        if isinstance(value, (list, tuple, set)):
            return [self._to_json_safe(item, depth + 1) for item in value]
        if isinstance(value, dict):
            safe_dict: dict[str, Any] = {}
            for key, item in value.items():
                safe_dict[str(key)] = self._to_json_safe(item, depth + 1)
            return safe_dict
        return repr(value)

    def _safe_locals(self, frame: Any) -> dict[str, Any]:
        snapshot: dict[str, Any] = {}
        for name, value in frame.f_locals.items():
            try:
                snapshot[name] = self._to_json_safe(value)
            except Exception:
                snapshot[name] = "<unrepr-able>"
        return snapshot

    def trace(self, frame: Any, event: str, arg: Any) -> Any:
        if frame.f_code.co_filename != self.target_filename:
            return self.trace

        if event == "line":
            self.step_count += 1
            lineno = frame.f_lineno
            code = linecache.getline(self.target_filename, lineno).rstrip()
            self.steps.append(
                {
                    "step": self.step_count,
                    "event": event,
                    "function": frame.f_code.co_name,
                    "line": lineno,
                    "code": code,
                    "locals": self._safe_locals(frame),
                }
            )
        elif event == "return":
            self.step_count += 1
            lineno = frame.f_lineno
            code = linecache.getline(self.target_filename, lineno).rstrip()
            self.steps.append(
                {
                    "step": self.step_count,
                    "event": event,
                    "function": frame.f_code.co_name,
                    "line": lineno,
                    "code": code,
                    "return": self._to_json_safe(arg),
                    "locals": self._safe_locals(frame),
                }
            )
        return self.trace

    def run(self, source_code: str, call_expression: str | None = None) -> tuple[Any | None, list[dict[str, Any]]]:
        self.steps = []
        self.step_count = 0

        linecache.cache[self.target_filename] = (
            len(source_code),
            None,
            [f"{line}\n" for line in source_code.splitlines()],
            self.target_filename,
        )

        globals_dict = {"__builtins__": __builtins__}
        try:
            compiled = compile(source_code, self.target_filename, "exec")
        except Exception as exc:
            raise TraceExecutionError(
                error_type="compile_error",
                message=str(exc),
                detail=traceback.format_exc(),
            ) from exc

        try:
            import sys

            sys.settrace(self.trace)
            exec(compiled, globals_dict, globals_dict)
            result = None
            if call_expression:
                result = eval(call_expression, globals_dict, globals_dict)
            return result, self.steps
        except Exception as exc:
            raise TraceExecutionError(
                error_type="runtime_error",
                message=str(exc),
                detail=traceback.format_exc(),
            ) from exc
        finally:
            import sys

            sys.settrace(None)


def trace_source(source_code: str, call_expression: str | None = None) -> dict[str, Any]:
    """Execute source code and return a trace payload."""
    tracer = ExecutionTracer()
    result, trace = tracer.run(source_code=source_code, call_expression=call_expression)
    return {
        "result": tracer._to_json_safe(result),
        "source": source_code,
        "trace": trace,
    }
