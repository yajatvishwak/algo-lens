# Contributing

## Development standards

- Keep modules small and single-purpose.
- Prefer explicit types and descriptive naming.
- Add/adjust tests for behavior changes.
- Keep UI styles in Tailwind utility classes.

## Setup

### Backend

```bash
cd backend
python3 -m pip install -r requirements-dev.txt
```

### Frontend

```bash
cd frontend
npm install
```

## Local development

Run each app in a separate terminal:

```bash
cd backend && uv run server.py
cd dotnet-tracer && dotnet run
cd frontend && npm run dev
```

## Validation before PR

Backend:

```bash
cd backend
PYTHONPATH=. python3 -m pytest
```

Frontend:

```bash
cd frontend
npm run check
npm run test
npm run build
```
