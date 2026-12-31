import json
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from inkscope.worker import Worker

ENGINE = Path(__file__).parents[1]
# INKSCOPE_WORKER runs the same tests on the packed program.
PACKED = os.environ.get("INKSCOPE_WORKER")
COMMAND = [str(Path(PACKED).resolve())] if PACKED else [sys.executable, str(ENGINE / "start_worker.py")]


class App:
    """Plays the part of the Electron app."""

    def __init__(self):
        self.process = subprocess.Popen(COMMAND, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.next_id = 0

    def send(self, op, **values):
        self.next_id += 1
        self.process.stdin.write((json.dumps({"id": self.next_id, "op": op, **values}, ensure_ascii=False) + "\n").encode())
        self.process.stdin.flush()
        return self.next_id

    def read(self):
        return json.loads(self.process.stdout.readline())

    def ask(self, op, **values):
        self.send(op, **values)
        while "progress" in (answer := self.read()):
            pass
        return answer

    def result(self, op, **values):
        answer = self.ask(op, **values)
        assert "error" not in answer, answer
        return answer["result"]


@pytest.fixture
def app():
    app = App()
    yield app
    app.process.stdin.close()
    assert app.process.wait(10) == 0


def test_a_whole_session_with_non_english_paths(app, tmp_path):
    path = tmp_path / "Größe 研究.csv"
    path.write_text("day,size (mm)\n2026-12-31,1.5\n2027-01-01,x\n2027-01-02,\n", "utf-8")
    shown = app.result("preview_import", path=str(path))
    assert [(c["name"], c["unit"], c["kind"]) for c in shown["columns"]] == [("day", "", "date"), ("size", "mm", "number")]
    assert shown["problems"][0]["text"] == "x"
    folder = app.result("create_project", parent=str(tmp_path), name="Étude")["folder"]
    done = app.result("import_files", files=[{"path": str(path)}])
    table = done["added"][0]
    rows = app.result("read_rows", table=table, start=0, count=10)
    assert rows == {"row_id": [1, 2, 3], "c1": ["2026-12-31T00:00:00.000000", "2027-01-01T00:00:00.000000", "2027-01-02T00:00:00.000000"], "c2": [1.5, None, None]}
    assert app.result("read_rejected", table=table, start=0, count=10)["reason"] == ["Not a number"]
    number = app.result("save_version", name="Sent to Ana")
    assert app.result("list_versions")[0] == {"number": number, "saved": app.result("list_versions")[0]["saved"], "name": "Sent to Ana", "tables": 1}
    app.result("restore_version", number=1)
    assert app.result("open_project", folder=folder)["tables"] == []
    assert list(app.result("check_sources").values()) == []
    app.result("close_project")
    assert app.ask("read_rows", table=table, start=0, count=1)["error"] == "Open a project first."


def test_mistakes_give_a_plain_message_and_the_worker_goes_on(app, tmp_path):
    assert "unknown operation" in app.ask("run_program")["error"]
    assert "Something went wrong" in app.ask("preview_import")["error"]
    assert "not there" in app.ask("preview_import", path=str(tmp_path / "no.csv"))["error"]
    assert app.result("ping") == "pong"


def test_a_broken_line_stops_the_worker():
    app = App()
    app.process.stdin.write(b"not a request\n")
    app.process.stdin.flush()
    assert app.process.wait(10) == 1


def test_an_answer_that_json_cannot_hold_is_an_error():
    sent = []

    def send(message):
        json.dumps(message, allow_nan=False)
        sent.append(message)

    worker = Worker(send)
    worker._operations["ping"] = lambda _: float("inf")
    worker.handle({"id": 1, "op": "ping"})
    assert "Something went wrong" in sent[0]["error"]


def test_two_waiting_jobs_can_both_be_cancelled():
    sent = []
    worker = Worker(sent.append)
    worker._operations["ping"] = lambda _: worker._stop.is_set()
    worker.cancel(1)
    worker.cancel(2)
    for number in (1, 2, 3):
        worker.handle({"id": number, "op": "ping"})
    assert [answer["result"] for answer in sent] == [True, True, False]


def test_a_long_import_shows_progress_and_can_be_cancelled(app, tmp_path):
    path = tmp_path / "large.csv"
    path.write_text("a,b\n" + "1.5,2.5\n" * 12_000_000)
    folder = Path(app.result("create_project", parent=str(tmp_path), name="Large")["folder"])
    job = app.send("import_files", files=[{"path": str(path), "keep": "link"}])
    seen = [app.read()["progress"]]
    assert seen[0]["step"] == "original" and 0 < seen[0]["done"] < 1
    while seen[-1]["step"] == "original":
        seen.append(app.read()["progress"])
    assert 0 < seen[-1]["done"] < 1 and seen[-1]["rows"] > 0
    app.send("cancel", job=job)
    while "progress" in (answer := app.read()):
        pass
    assert answer == {"id": job, "error": "Cancelled", "cancelled": True}
    assert list((folder / "data/incoming").iterdir()) == list((folder / "data/tables").iterdir()) == []


def test_the_worker_stops_when_the_app_dies_during_a_job(tmp_path):
    path = tmp_path / "large.csv"
    path.write_text("a,b\n" + "1.5,2.5\n" * 12_000_000)
    app = App()
    app.result("create_project", parent=str(tmp_path), name="Large")
    app.send("import_files", files=[{"path": str(path), "keep": "link"}])
    while app.read()["progress"]["step"] == "original":
        pass
    app.process.stdin.close()
    started = time.monotonic()
    app.process.wait(10)
    assert time.monotonic() - started < 3
