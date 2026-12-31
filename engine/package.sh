#!/usr/bin/env bash
# Packs the engine into engine/dist/inkscope-worker, ready to go inside the app.
set -euo pipefail
cd "$(dirname "$0")"
uv run --locked pyinstaller --noconfirm --onedir --console --name inkscope-worker \
  --distpath dist --workpath build --specpath build --paths . \
  --exclude-module tkinter start_worker.py
