"""Phase 0 test worker: one JSON request per line on stdin, one JSON answer per line on stdout."""
import json, os, queue, sys, threading, time

jobs = queue.Queue()

def read_requests():
    for line in sys.stdin:
        jobs.put(line)
    os._exit(0)  # The app closed the pipe or died, so stop even if a job is running.

def handle(r):
    op = r["op"]
    if op == "ping":
        return "pong"
    if op == "mean":
        import polars as pl
        return pl.read_csv(r["path"])[r["column"]].mean()
    if op == "figure":
        import io
        from matplotlib.backends.backend_agg import FigureCanvasAgg
        from matplotlib.figure import Figure
        f = Figure(); FigureCanvasAgg(f); f.add_subplot().plot([0, 1], [0, 1])
        for kind in ("png", "pdf", "svg"):
            f.savefig(io.BytesIO(), format=kind)
        return "drawn"
    if op == "busy":
        end = time.monotonic() + r["seconds"]
        while time.monotonic() < end:
            pass
        return "done"
    raise ValueError(f"unknown operation: {op}")

threading.Thread(target=read_requests, daemon=True).start()
while True:
    request = json.loads(jobs.get())
    try:
        answer = {"id": request["id"], "result": handle(request)}
    except Exception as e:
        answer = {"id": request.get("id"), "error": str(e)}
    print(json.dumps(answer), flush=True)
