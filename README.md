# Algo Lens

Algo Lens is a modular trace-visualization project with:

- `frontend/`: SvelteKit (Svelte 5) + Tailwind UI
- `backend/`: FastAPI gateway that executes Python source or delegates C# tracing to .NET
- `dotnet-tracer/`: ASP.NET Core microservice for C# execution tracing

## Architecture

1. User submits Python or C# source code and optional call expression in the frontend.
2. Frontend sends request to `POST /api/v1/trace`.
3. Backend routes Python requests to the native tracer, and C# requests to `dotnet-tracer`.
4. Backend returns `{ language, result, source, trace }`.
5. Frontend renders playback controls, code highlighting, locals, array/pointer visualization, and result panel.

## Project structure

- `frontend/src/lib/components/` - UI modules (`Uploader`, `TraceControls`, `CodePanel`, etc.)
- `frontend/src/lib/stores/trace.ts` - playback and trace state management
- `frontend/src/lib/utils/trace.ts` - normalization and inference helpers
- `backend/app/api/routes/trace.py` - trace endpoint
- `backend/app/services/tracer.py` - core execution tracer
- `backend/app/services/csharp_tracer_client.py` - .NET tracer client
- `backend/app/services/trace_dispatcher.py` - language-based dispatch
- `backend/app/schemas/trace.py` - request/response contracts
- `dotnet-tracer/Program.cs` - C# trace service

## Quick start

### 1) Run backend gateway

```bash
cd backend
uv sync
uv run server.py
```

### 2) Run .NET tracer service

```bash
cd dotnet-tracer
dotnet restore
dotnet run
```

### 3) Run frontend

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
  "language": "python",
  "source_code": "def add(a, b):\n    return a + b",
  "call_expression": "add(2, 3)"
}
```

Success response:

```json
{
  "success": true,
  "language": "python",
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
