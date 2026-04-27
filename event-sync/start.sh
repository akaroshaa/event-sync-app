#!/usr/bin/env bash
set -e

echo "==> Installing Python dependencies..."
pip install -r backend/requirements.txt -q

echo "==> Installing frontend dependencies..."
cd frontend && npm install --silent && cd ..

echo "==> Starting FastAPI backend on http://localhost:8000 ..."
cd backend && uvicorn main:app --reload --port 8000 &
BACKEND_PID=$!
cd ..

echo "==> Starting React frontend on http://localhost:5173 ..."
cd frontend && npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo "  Backend API:  http://localhost:8000/docs"
echo "  Frontend app: http://localhost:5173"
echo ""
echo "  Press Ctrl+C to stop both servers."

trap "kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT TERM
wait
