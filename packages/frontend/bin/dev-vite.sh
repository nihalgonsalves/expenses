#!/bin/sh

export VITE_ENV_NAME=local

exec node \
  --env-file-if-exists=../../.env.app \
  --import ./instrument.server.mjs node_modules/vite/bin/vite.js \
  --clearScreen=false \
  --host \
  --port 5173 \
  --strictPort "$@"
