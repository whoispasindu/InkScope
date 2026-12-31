"""Run by test_forced_stops.py: does one job in a project and stops dead at file step number N, like a power cut."""
import os
import sys
from pathlib import Path

folder, job, stop_at = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3])
sys.path.insert(0, str(Path(__file__).parents[1]))

from inkscope.importing import import_files  # noqa: E402
from inkscope.project import Project  # noqa: E402

FILE_STEPS = {"open", "os.rename", "os.remove", "os.mkdir", "os.rmdir", "shutil.rmtree", "os.scandir"}
steps = 0
watching = False


def stop_here(event: str, arguments: tuple) -> None:
    global steps
    if watching and event in FILE_STEPS:
        steps += 1
        if steps == stop_at:
            os._exit(9)


sys.addaudithook(stop_here)
if job == "open":
    watching = True
project = Project.open(folder)
watching = True
if job == "import":
    import_files(project, [{"path": str(folder.parent / "new.csv")}], lambda _: None, lambda: False)
elif job == "save":
    project.save(project.state, "named")
elif job == "restore":
    project.restore(2)
print(steps)
