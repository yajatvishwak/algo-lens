"""Trace API route handlers."""

from __future__ import annotations

from typing import Union

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.schemas.trace import TraceErrorResponse, TraceRequest, TraceSuccessResponse
from app.services.tracer import TraceExecutionError, trace_source

router = APIRouter(tags=["trace"])


@router.post(
    "/trace",
    response_model=Union[TraceSuccessResponse, TraceErrorResponse],
    status_code=status.HTTP_200_OK,
    summary="Execute source and return trace",
    description="Runs submitted Python source code and returns line-by-line trace output.",
)
def create_trace(payload: TraceRequest) -> Union[TraceSuccessResponse, JSONResponse]:
    try:
        trace_payload = trace_source(
            source_code=payload.source_code,
            call_expression=payload.call_expression,
        )
        return TraceSuccessResponse(success=True, **trace_payload)
    except TraceExecutionError as exc:
        error_response = TraceErrorResponse(
            success=False,
            error={
                "type": exc.error_type,
                "message": exc.message,
                "detail": exc.detail,
            },
        )
        return JSONResponse(status_code=400, content=error_response.model_dump())
