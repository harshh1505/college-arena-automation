#!/usr/bin/env bash
set -euo pipefail

echo "=== College Arena Automation Setup ==="
node -v
npm -v

if [ ! -f ".env" ] && [ -f ".env.example" ]; then
  cp .env.example .env
  echo "Created .env from .env.example. Fill in your API keys and YouTube OAuth credentials."
fi

npm ci
npm run typecheck
npm test

echo "=== Setup complete ==="
