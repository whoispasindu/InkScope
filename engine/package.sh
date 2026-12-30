#!/usr/bin/env bash
# Packs the Python worker into engine/dist/inkscope-worker, ready to go inside the app.
set -euo pipefail
cd "$(dirname "$0")"
uv run --locked pyinstaller --noconfirm --onedir --console --name inkscope-worker \
  --distpath dist --workpath build --specpath build \
  --hidden-import matplotlib.backends.backend_pdf \
  --hidden-import matplotlib.backends.backend_svg \
  --exclude-module tkinter ../spikes/worker.py
