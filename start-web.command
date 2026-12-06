#!/bin/bash
cd "$(dirname "$0")"
(sleep 1; open http://localhost:8080) &
if command -v python3 >/dev/null; then python3 -m http.server 8080; else npx --yes http-server -p 8080 -c-1 .; fi
