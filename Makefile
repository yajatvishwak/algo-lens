SHELL := /bin/zsh

.PHONY: dev frontend backend test test-frontend test-backend check-frontend

dev:
	@echo "Run backend and frontend in separate terminals:"
	@echo "  make backend"
	@echo "  make frontend"

frontend:
	cd frontend && npm run dev

backend:
	cd backend && uv run server.py

test: test-backend check-frontend test-frontend

test-backend:
	cd backend && PYTHONPATH=. python3 -m pytest

check-frontend:
	cd frontend && npm run check

test-frontend:
	cd frontend && npm run test
