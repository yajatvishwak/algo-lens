# Algo Lens

Algo Lens is a modular trace-visualization project with:

- `frontend/`: SvelteKit (Svelte 5) + Tailwind UI
- `backend/`: FastAPI service that executes Python source and returns step-by-step traces

## Architecture

1. User submits Python source code and optional call expression in the frontend.
2. Frontend sends request to `POST /api/v1/trace`.
3. Backend executes the code using a tracer service and returns `{ result, source, trace }`.
4. Frontend renders playback controls, code highlighting, locals, array/pointer visualization, and result panel.

## Project structure

- `frontend/src/lib/components/` - UI modules (`Uploader`, `TraceControls`, `CodePanel`, etc.)
- `frontend/src/lib/stores/trace.ts` - playback and trace state management
- `frontend/src/lib/utils/trace.ts` - normalization and inference helpers
- `backend/app/api/routes/trace.py` - trace endpoint
- `backend/app/services/tracer.py` - core execution tracer
- `backend/app/schemas/trace.py` - request/response contracts

## Quick start

### 1) Run backend

```bash
cd backend
uv sync
uv run server.py
```

### 2) Run frontend

```bash
cd frontend
npm install
cp env.example .env
npm run dev
```

Frontend runs on `http://localhost:5173` by default.

## Testing

### Backend

```bash
cd backend
PYTHONPATH=. python3 -m pytest
```

### Frontend

```bash
cd frontend
npm run check
npm run test
```

## API contract

### `POST /api/v1/trace`

Request:

```json
{
  "source_code": "def add(a, b):\n    return a + b",
  "call_expression": "add(2, 3)"
}
```

Success response:

```json
{
  "success": true,
  "result": 5,
  "source": "def add(a, b):\n    return a + b",
  "trace": []
}
```

Error response:

```json
{
  "success": false,
  "error": {
    "type": "compile_error",
    "message": "invalid syntax",
    "detail": "Traceback..."
  }
}
```
