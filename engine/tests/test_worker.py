import json
import os
import subprocess
import sys
import threading
import time
from dataclasses import asdict
from pathlib import Path

import pytest

from inkscope.analysis_records import AnalysisSettings
from inkscope.fit_settings import CurveSettings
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
        while "progress" in (answer := self.read()) or "event" in answer:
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
    assert shown["shown"]["wrong"][0]["text"] == "x"
    folder = app.result("create_project", parent=str(tmp_path), name="Étude")["folder"]
    done = app.result("import_files", files=[{"path": str(path)}])
    table = done["added"][0]
    rows = app.result("read_rows", table=table, start=0, count=10, columns=["c1", "c2"])
    days = ["2026-12-31T00:00:00.000000", "2027-01-01T00:00:00.000000", "2027-01-02T00:00:00.000000"]
    assert rows == {"row_id": [1, 2, 3], "cells": {"c1": days, "c2": [1.5, None, None]}, "edited": [], "excluded": []}
    assert app.result("read_rejected", table=table, start=0, count=10)["reason"] == ["Not a number"]
    number = app.result("save_version", name="Sent to Ana")
    assert app.result("list_versions")[0] == {"number": number, "saved": app.result("list_versions")[0]["saved"], "name": "Sent to Ana", "tables": 1}
    app.result("restore_version", number=1)
    assert app.result("open_project", folder=folder)["tables"] == []
    assert list(app.result("check_sources").values()) == []
    app.result("close_project")
    assert app.ask("read_rows", table=table, start=0, count=1, columns=["c1"])["error"] == "Open a project first."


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
    worker._operations["ping"] = lambda _: worker._cancelled()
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


def test_changes_are_saved_without_asking(app, tmp_path):
    path = tmp_path / "a.csv"
    path.write_text("a,b\n1,30\n2,32\n3,34\n")
    folder = app.result("create_project", parent=str(tmp_path), name="Saved")["folder"]
    table = app.result("import_files", files=[{"path": str(path)}])["added"][0]
    assert app.result("statistics", table=table, start=0, count=3, columns=["c2"])["mean"] == 32
    changed = app.result("set_cell", table=table, row=0, column="c2", text="40")["project"]
    assert changed["saved"] is False and changed["can_undo"] is True and changed["tables"][0]["edited"] == 1
    assert app.read() == {"event": "saved"}
    app.result("set_cell", table=table, row=1, column="c2", text="50")
    app.process.stdin.close()  # The app closes before the next save, and nothing is lost.
    assert app.process.wait(10) == 0
    other = App()
    assert other.result("open_project", folder=folder)["tables"][0]["edited"] == 2
    assert other.result("read_rows", table=table, start=0, count=3, columns=["c2"])["cells"] == {"c2": [40, 50, 34]}
    other.process.stdin.close()
    assert other.process.wait(10) == 0


def test_half_a_letter_does_not_stop_the_saving(app, tmp_path):
    (tmp_path / "a.csv").write_text("name\nx\n", "utf-8")
    app.result("create_project", parent=str(tmp_path), name="Half")
    table = app.result("import_files", files=[{"path": str(tmp_path / "a.csv")}])["added"][0]
    app.next_id += 1
    line = json.dumps({"id": app.next_id, "op": "set_cell", "table": table, "row": 0, "column": "c1", "text": "a\ud800b"})
    app.process.stdin.write((line + "\n").encode())
    app.process.stdin.flush()
    assert "error" not in app.read()
    assert app.read() == {"event": "saved"}
    assert app.result("read_rows", table=table, start=0, count=1, columns=["c1"])["cells"] == {"c1": ["a?b"]}


def test_changes_are_saved_when_the_app_is_gone_before_the_answer(app, tmp_path):
    path = tmp_path / "a.csv"
    path.write_text("a,b\n1,30\n2,32\n3,34\n")
    folder = app.result("create_project", parent=str(tmp_path), name="Saved")["folder"]
    table = app.result("import_files", files=[{"path": str(path)}])["added"][0]
    gone = App()
    app.result("close_project")
    gone.result("open_project", folder=folder)
    gone.process.stdout.close()  # Nobody reads the answers any more.
    gone.send("set_cell", table=table, row=0, column="c2", text="40")
    time.sleep(0.3)
    gone.process.stdin.close()
    assert gone.process.wait(10) == 0
    assert app.result("open_project", folder=folder)["tables"][0]["edited"] == 1


def test_a_save_that_fails_is_told_and_nothing_is_lost(tmp_path, monkeypatch):
    sent = []
    worker = Worker(sent.append)
    worker.handle({"id": 1, "op": "create_project", "parent": str(tmp_path), "name": "Full"})
    path = tmp_path / "a.csv"
    path.write_text("a,b\n1,2\n")
    worker.handle({"id": 2, "op": "import_files", "files": [{"path": str(path)}]})
    table = sent[-1]["result"]["added"][0]
    worker.handle({"id": 3, "op": "set_cell", "table": table, "row": 0, "column": "c2", "text": "9"})

    def full_disk(*_):
        raise OSError(28, "No space left on device")

    with monkeypatch.context() as broken:
        broken.setattr("inkscope.project.write_json", full_disk)
        assert worker.save_changes() is False and sent[-1]["event"] == "not_saved" and "disk is full" in sent[-1]["message"]
        worker.handle({"id": 4, "op": "close_project"})
        assert "disk is full" in sent[-1]["error"]
    assert worker.save_changes() is True and sent[-1] == {"event": "saved"}
    worker.close()


def test_the_table_can_be_read_while_a_long_job_runs(monkeypatch):
    import threading

    sent, started, go = [], threading.Event(), threading.Event()
    worker = Worker(sent.append)
    worker._operations["slow"] = lambda _: (started.set(), go.wait(5), worker._cancelled())[-1]
    beside = threading.Thread(target=worker.handle, args=({"id": 1, "op": "slow"},))
    beside.start()
    started.wait(5)
    worker.handle({"id": 2, "op": "ping"})
    assert sent == [{"id": 2, "result": "pong"}]
    worker.cancel(1)
    go.set()
    beside.join(5)
    assert sent[-1] == {"id": 1, "result": True}


def test_an_analysis_from_start_to_end(app, tmp_path):
    path = tmp_path / "gel.csv"
    path.write_text("strain (%),stress (kPa)\n" + "".join(f"{x},{y}\n" for x, y in [(0, 0), (10, 10), (30, 10), (40, 90)]), "utf-8")
    app.result("create_project", parent=str(tmp_path), name="Gel")
    table = app.result("import_files", files=[{"path": str(path)}])["added"][0]
    settings = {"kind": "area", "table": table, "ys": ["c2"], "x": "", "group": "", "range": "x", "start": 0, "end": 30, "percent": True, "gap": "stop", "decimals": -1}
    seen = app.result("run_analysis", analysis=settings)["datasets"][0]
    assert (seen["numbers"]["area"], seen["units"]["area"], seen["outside"]["y"]) == (2.5, "kJ/m³", [90])
    made = app.result("add_analysis", name="Toughness", analysis=settings)
    changed = app.result("change_analysis", analysis=made["analysis"], changes={"kind": "statistics", "range": "all"})
    now = {key: value for key, value in changed["project"]["analyses"][0].items() if key not in ("id", "name")}
    top = {"row": 4, "column": "c2"}
    assert app.result("run_analysis", analysis=now, without=[top])["datasets"][0]["numbers"]["max"] == 10
    assert app.result("run_analysis", analysis=now)["datasets"][0]["numbers"]["max"] == 90, "a try changes nothing"
    assert app.result("exclude_values", table=table, cells=[top], reason="The grip slipped")["project"]["tables"][0]["excluded"] == 1
    found = app.result("run_analysis", analysis=now)["datasets"][0]
    assert found["numbers"]["max"] == 10 and found["excluded"] == [{"row": 4, "x": 4, "y": 90, "reason": "The grip slipped", "columns": ["c2"]}]
    assert app.result("column_statistics", table=table, column="c2")["max"] == 10
    assert app.result("undo")["table"] == table
    app.result("exclude_values", table=table, cells=[top], reason="Again")
    app.result("put_back_values", table=table, cells=[top])
    assert app.result("move_analysis", analysis=now, table=table) == {"analysis": now, "notes": []}
    assert app.result("remove_analysis", analysis=made["analysis"])["project"]["analyses"] == []
    assert "at least one column" in app.ask("run_analysis", analysis={**now, "ys": []})["error"]


def test_a_curve_can_be_fitted_while_the_engine_waits_for_the_next_request(app, tmp_path):
    """On Windows, loading SciPy stopped forever, because one of its libraries looks at the input that another thread was reading."""
    source = tmp_path / "points.csv"
    source.write_text("x,y\n" + "".join(f"{x},{x * x}\n" for x in range(9)), "utf-8")
    app.result("create_project", parent=str(tmp_path), name="Fits")
    table = app.result("import_files", files=[{"path": str(source)}])["added"][0]
    settings = asdict(AnalysisSettings("curve", table, ("c2",), curve=CurveSettings("polynomial", 2)))
    stop = threading.Timer(30, app.process.kill)
    stop.start()
    found = app.result("run_analysis", analysis=settings)["datasets"][0]["more"]["parameters"]
    stop.cancel()
    assert [round(one["value"], 6) for one in found] == [0, 0, 1]
