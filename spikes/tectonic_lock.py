"""Phase 10 test, not app code: change Tectonic's source so a paper can only use files inside its own folder.

Run: python tectonic_lock.py <folder with the source of Tectonic 0.17.0>
"""
import sys
from pathlib import Path

SOURCE = Path(sys.argv[1])


def change(name, old, new):
    path = SOURCE / name
    text = path.read_text(encoding="utf-8")
    assert text.count(old) == 1, f"{name}: found {text.count(old)} times"
    path.write_text(text.replace(old, new), encoding="utf-8", newline="\n")


INSIDE = "path.components().all(|part| matches!(part, std::path::Component::Normal(_) | std::path::Component::CurDir))"

# Reading: no full path, no network path and no "..". A link that leads outside is refused too.
change("crates/io_base/src/filesystem.rs", "        if path.is_absolute() && !self.absolute_allowed {\n", f"        if !{INSIDE} || (path.is_absolute() && !self.absolute_allowed) {{\n")
change("crates/io_base/src/filesystem.rs", "        combined.push(path);\n        Ok(combined)\n", """        combined.push(path);
        if let (Ok(real), Ok(root)) = (combined.canonicalize(), self.root.canonicalize()) {
            if !real.starts_with(&root) {
                return Err(TectonicIoError::PathForbidden(combined).into());
            }
        }
        Ok(combined)
""")
# Writing: the files that a paper makes are written at the end, by another part.
change("src/driver.rs", "            let real_path = root.join(name);\n            let byte_len", f"""            let path = Path::new(name);
            if !{INSIDE} {{
                return Err(anyhow::anyhow!("the paper tried to write outside its folder: `{{}}`", name));
            }}
            let real_path = root.join(name);
            let byte_len""")
# Outside programs: a paper that uses biber makes Tectonic start one. Stop with a clear message instead.
change("src/driver.rs", "        status.note_highlighted(\"Running external tool \"", """        if !tool.argv.is_empty() {
            return Err(Error::msg("this paper needs the outside program biber"));
        }
        status.note_highlighted(\"Running external tool \"""")
print("Changed")
