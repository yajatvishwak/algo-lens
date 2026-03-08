# Backend (FastAPI)

FastAPI gateway for running Python source directly and delegating C# tracing to the .NET tracer service.

## Run locally

1. Create and activate a virtual environment.
2. Install dependencies:
   - `python3 -m pip install -r requirements-dev.txt`
3. Start the API:
   - `uv run server.py`

## Environment

Copy `env.example` to `.env` and adjust values as needed.

- `CORS_ORIGINS`: JSON array of frontend origins.
- `CSHARP_TRACER_BASE_URL`: Base URL for the .NET tracer service.
- `CSHARP_TRACER_TIMEOUT_SECONDS`: Request timeout when calling the .NET tracer service.

## API

- `POST /api/v1/trace`
  - Request:
    - `language` (optional): `python` (default) or `csharp`
    - `source_code`: Python or C# code
    - `call_expression` (optional): evaluated after source executes
  - Success response:
    - `success`, `language`, `result`, `source`, `trace`
  - Error response (`400`):
    - `success: false`, `error: { type, message, detail }`
