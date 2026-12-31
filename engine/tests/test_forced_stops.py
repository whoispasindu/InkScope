"""A stop at any moment must leave the old project or the new one, never a mixture."""
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from inkscope.importing import import_files
from inkscope.project import Project, stored_table
from inkscope.table_store import scan_table

SCRIPT = Path(__file__).with_name("save_and_stop.py")


def run(folder, job, stop_at):
    return subprocess.run([sys.executable, str(SCRIPT), str(folder), job, str(stop_at)], capture_output=True, text=True, timeout=60)


@pytest.fixture(scope="module")
def ready_project(tmp_path_factory):
    parent = tmp_path_factory.mktemp("ready")
    (parent / "old.csv").write_text("a,b\n1,2\n3,4\n")
    (parent / "new.csv").write_text("a,b\n5,6\n7,x\n9,10\n")
    project = Project.create(parent, "Study")
    import_files(project, [{"path": str(parent / "old.csv")}], lambda _: None, lambda: False)
    project.close()
    return parent


def contents(folder):
    """Opens the project, which also checks every table, and reads all rows."""
    project = Project.open(folder)
    try:
        assert list((folder / "data/incoming").iterdir()) == []
        used = {item.id for version in project.versions() for item in (*version.state.tables, *version.state.sources)}
        assert {path.name for part in ("tables", "originals") for path in (folder / "data" / part).iterdir()} == used
        return [scan_table(project.table_folder(table), stored_table(table)).collect().rows() for table in project.state.tables]
    finally:
        project.close()


OLD = [[(1, 1.0, 2.0), (2, 3.0, 4.0)]]
NEW = [*OLD, [(1, 5.0, 6.0), (2, 7.0, None), (3, 9.0, 10.0)]]


@pytest.mark.parametrize(("job", "allowed"), [("import", (OLD, NEW)), ("save", (OLD,)), ("restore", (OLD,)), ("open", (OLD,))])
def test_a_stop_at_every_file_step_keeps_the_project_whole(ready_project, tmp_path, job, allowed):
    def copy(name):
        place = tmp_path / name
        shutil.copytree(ready_project, place)
        return place / "Study"

    whole = run(copy("whole"), job, 0)
    assert whole.returncode == 0, whole.stderr
    steps = int(whole.stdout)
    assert steps >= 5

    def stop_and_look(stop_at):
        folder = copy(str(stop_at))
        assert run(folder, job, stop_at).returncode == 9
        return contents(folder)

    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(stop_and_look, range(1, steps + 1)))
    assert all(result in allowed for result in results)
    if job == "import":
        assert OLD in results and NEW in results


def test_a_killed_program_frees_the_project(ready_project, tmp_path):
    shutil.copytree(ready_project, tmp_path / "x")
    folder = tmp_path / "x/Study"
    code = f"import sys,time;sys.path.insert(0,{str(SCRIPT.parents[1])!r});from pathlib import Path;from inkscope.project import Project;p=Project.open(Path({str(folder)!r}));print('open',flush=True);time.sleep(60)"
    other = subprocess.Popen([sys.executable, "-c", code], stdout=subprocess.PIPE, text=True)
    assert other.stdout.readline().strip() == "open"
    with pytest.raises(Exception, match="already open"):
        Project.open(folder)
    other.kill()
    other.wait()
    for _ in range(20):
        try:
            Project.open(folder).close()
            return
        except Exception:
            time.sleep(0.1)
    raise AssertionError("the project stayed locked")
