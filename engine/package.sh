#!/usr/bin/env bash
# Packs the engine into engine/dist/inkscope-worker, ready to go inside the app.
# Matplotlib is left out until Phase 5, when the app draws final figures.
set -euo pipefail
cd "$(dirname "$0")"
uv run --locked pyinstaller --noconfirm --onedir --console --name inkscope-worker \
  --distpath dist --workpath build --specpath build --paths . \
  --exclude-module tkinter --exclude-module matplotlib start_worker.py
