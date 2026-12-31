from collect_licences import collect


def test_every_package_in_the_engine_brings_its_licence(tmp_path):
    collect(tmp_path / "licences", ["matplotlib", "polars", "pyinstaller"])
    texts = {path.name.rsplit("-", 1)[0].removesuffix(".txt"): path.read_text(encoding="utf-8", errors="replace") for path in (tmp_path / "licences").iterdir()}
    assert {"Python", "matplotlib", "polars", "pillow", "numpy", "pyinstaller"} <= texts.keys()
    assert "PYTHON SOFTWARE FOUNDATION LICENSE" in texts["Python"]
    assert all(len(text) > 300 for text in texts.values())
    assert "altgraph" not in texts, "tools that are not in the app are left out"
