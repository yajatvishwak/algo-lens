"""Request and response models for tracing endpoints."""

from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class TraceStep(BaseModel):
    step: int
    event: str
    function: str
    line: int
    code: str
    locals: dict[str, Any]
    return_value: Optional[Any] = Field(default=None, alias="return")

    model_config = {"populate_by_name": True}


class TraceRequest(BaseModel):
    language: Literal["python", "csharp"] = Field(
        default="python",
        description="Language runtime used to execute and trace the submitted source code.",
        examples=["python", "csharp"],
    )
    source_code: str = Field(
        min_length=1,
        description="Source code to execute.",
        examples=["def add(a, b):\n    return a + b"],
    )
    call_expression: Optional[str] = Field(
        default=None,
        description="Optional expression evaluated after executing source code.",
        examples=["add(2, 3)"],
    )


class TraceSuccessResponse(BaseModel):
    success: bool = True
    language: Literal["python", "csharp"]
    result: Optional[Any]
    source: str
    trace: list[TraceStep]


class TraceError(BaseModel):
    type: str
    message: str
    detail: Optional[str] = None


class TraceErrorResponse(BaseModel):
    success: bool = False
    error: TraceError
