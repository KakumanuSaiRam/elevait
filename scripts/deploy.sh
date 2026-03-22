#!/bin/bash
# Deploy Elevait frontend to Firebase Hosting
#
# Usage:
#   ./scripts/deploy.sh                    # Deploy with default backend (same origin)
#   ./scripts/deploy.sh https://your-api   # Deploy with custom backend URL
#
# Prerequisites:
#   1. firebase login (run once)
#   2. firebase init hosting (already done via firebase.json)

set -e

BACKEND_URL="${1:-}"
PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== Elevait Deployment ==="
echo ""

# Step 1: Build frontend
echo "[1/3] Building frontend..."
cd "$PROJECT_DIR/frontend"

if [ -n "$BACKEND_URL" ]; then
    echo "      Backend URL: $BACKEND_URL"
    VITE_API_URL="$BACKEND_URL" npm run build
else
    echo "      Backend URL: same origin (proxy or rewrites)"
    npm run build
fi

echo "      Build complete: $(du -sh dist | awk '{print $1}')"

# Step 2: Deploy to Firebase
echo ""
echo "[2/3] Deploying to Firebase Hosting..."
cd "$PROJECT_DIR"
firebase deploy --only hosting

# Step 3: Show URL
echo ""
echo "[3/3] Deployment complete!"
echo ""
echo "=== Your Elevait instance ==="
firebase hosting:channel:list 2>/dev/null || true
echo ""
echo "Note: If using internal TrueFoundry API, the backend must run"
echo "on a machine that can reach the internal network."
echo ""
echo "To expose your local backend:"
echo "  ngrok http 8010"
echo "Then set VITE_API_URL to the ngrok URL and redeploy."
