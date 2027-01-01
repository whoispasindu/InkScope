"""Copies the licence files of every Rust package in Tectonic. Reads the answer of `cargo metadata`. Used by `build.sh`."""
import json
import sys
from pathlib import Path

target = Path(sys.argv[1])
names = []
for package in json.load(sys.stdin)["packages"]:
    if package["source"] is None:  # A part of Tectonic itself
        continue
    folder = Path(package["manifest_path"]).parent
    texts = [path.read_text(encoding="utf-8", errors="replace") for path in sorted(folder.iterdir()) if path.is_file() and path.name.upper().startswith(("LICENSE", "LICENCE", "COPYING", "UNLICENSE", "NOTICE"))]
    name = f"{package['name']} {package['version']}"
    names.append(f"{name}: {package['license'] or 'see its file'}{'' if texts else ' (the package has no licence file of its own)'}")
    if texts:
        (target / f"{name}.txt").write_text("\n\n".join(texts), encoding="utf-8")
(target / "all.txt").write_text("\n".join(sorted(names)) + "\n", encoding="utf-8")
print(f"Licences of {len(names)} Rust packages")
