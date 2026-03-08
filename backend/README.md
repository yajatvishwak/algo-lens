# Backend (FastAPI)

FastAPI service for running Python source code and returning execution traces.

## Run locally

1. Create and activate a virtual environment.
2. Install dependencies:
   - `python3 -m pip install -r requirements-dev.txt`
3. Start the API:
   - `uv run server.py`

## Environment

Copy `env.example` to `.env` and adjust values as needed.

- `CORS_ORIGINS`: JSON array of frontend origins.

## API

- `POST /api/v1/trace`
  - Request:
    - `source_code`: Python code
    - `call_expression` (optional): evaluated after source executes
  - Success response:
    - `success`, `result`, `source`, `trace`
  - Error response (`400`):
    - `success: false`, `error: { type, message, detail }`
