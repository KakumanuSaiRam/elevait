#!/bin/bash
# Start Elevait — run this after waking up
cd "$(dirname "$0")"

echo "Starting Elevait..."

# Kill any existing processes on our ports
lsof -ti:8010 | xargs kill -9 2>/dev/null
lsof -ti:5180 | xargs kill -9 2>/dev/null
sleep 1

# Start backend
cd backend && python main.py > /tmp/cc-backend.log 2>&1 &
echo "Backend starting on port 8010..."

# Start frontend
cd ../frontend && npx vite --port 5180 > /tmp/cc-frontend.log 2>&1 &
echo "Frontend starting on port 5180..."

sleep 4
echo ""
echo "✅ Elevait is running"
echo "   Open: http://localhost:5180"
echo ""
echo "   To stop: kill %1 %2"
