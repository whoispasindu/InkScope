"""Copies the licences of the packages inside the packed engine, and of what they need, into one folder. Stops if one is missing."""
import re
import shutil
import sys
from importlib.metadata import Distribution, distribution
from pathlib import Path

LICENCE = re.compile(r"(licen[cs]e|copying|notice|authors)", re.IGNORECASE)
ONLY_ITSELF = "pyinstaller"  # Only its small starter is in the app, not the packages that it uses.
NEEDED = re.compile(r"^[A-Za-z0-9._-]+")


def packages(name: str, found: dict[str, Distribution]) -> dict[str, Distribution]:
    """This package and all packages that it needs"""
    if name not in found:
        found[name] = distribution(name)
        for needed in [] if name == ONLY_ITSELF else found[name].requires or []:
            if "extra ==" not in needed and _is_installed(other := NEEDED.match(needed)[0].lower()):
                packages(other, found)
    return found


def _is_installed(name: str) -> bool:
    """A package can be needed on other systems only."""
    try:
        return distribution(name) is not None
    except ModuleNotFoundError:
        return False


def python_licence() -> Path:
    places = [Path(sys.base_prefix) / "LICENSE.txt", Path(sys.base_prefix) / f"lib/python{sys.version_info.major}.{sys.version_info.minor}/LICENSE.txt"]
    return next(place for place in places if place.is_file())


def collect(folder: Path, names: list[str]) -> None:
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    shutil.copy(python_licence(), folder / "Python.txt")
    found: dict[str, Distribution] = {}
    for name in names:
        packages(name, found)
    for name, package in sorted(found.items()):
        files = [file for file in package.files or [] if LICENCE.search(file.name) and file.suffix not in {".py", ".pyc"}]
        if not files:
            raise SystemExit(f"{name} has no licence file.")
        texts = [f"{file}\n\n{file.read_text(encoding='utf-8')}" for file in files]
        (folder / f"{name}-{package.version}.txt").write_text("\n\n\n".join(texts), encoding="utf-8")


if __name__ == "__main__":
    collect(Path(sys.argv[1]), sys.argv[2:])
