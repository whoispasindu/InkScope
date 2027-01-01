#!/usr/bin/env bash
# Packs the engine into engine/dist/inkscope-worker, ready to go inside the app, with the licences of its parts beside it.
set -euo pipefail
cd "$(dirname "$0")"
# Left out: the internet (ssl), databases, and picture formats that we never write.
unused=()
for module in tkinter ssl _ssl _hashlib sqlite3 PIL._avif PIL._webp PIL._imagingtk; do unused+=(--exclude-module "$module"); done
uv run --locked pyinstaller --noconfirm --onedir --console --name inkscope-worker \
  --distpath dist --workpath build --specpath build --paths . "${unused[@]}" start_worker.py
uv run --locked python collect_licences.py dist/licences matplotlib numpy polars pyinstaller scipy
