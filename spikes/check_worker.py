"""Phase 0 test: does the packaged worker answer, and does it stop when the app is killed?"""
import json, subprocess, sys, time
from pathlib import Path
root = Path(__file__).parent.parent
exe = root / "engine/dist/inkscope-worker/inkscope-worker.exe"

def start(): return subprocess.Popen([exe], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(p, **r):
    t = time.perf_counter(); p.stdin.write(json.dumps({"id": 1, **r}) + "\n"); p.stdin.flush()
    a = json.loads(p.stdout.readline()); return a, time.perf_counter() - t
def running(pid): return str(pid) in subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH"], capture_output=True, text=True).stdout

if sys.argv[1:] == ["parent"]:
    p = start(); ask(p, op="ping")
    p.stdin.write(json.dumps({"id": 2, "op": "busy", "seconds": 60}) + "\n"); p.stdin.flush()
    print(p.pid, flush=True); time.sleep(60)
starts = []
for i in range(11):
    t = time.perf_counter(); p = start(); a, _ = ask(p, op="ping"); starts.append(time.perf_counter() - t)
    if i == 0:
        assert a["result"] == "pong"
        for name, col, want in (("strength.csv", "strength_MPa", 13), ("tensile.csv", "gel_a_kPa", 97)):
            a, s = ask(p, op="mean", path=str(root / "fixtures" / name), column=col); assert a["result"] == want, a
            print(f"mean of {name} = {a['result']}, {s*1000:.0f} ms")
        for n in ("first", "next"):
            a, s = ask(p, op="figure"); assert a["result"] == "drawn", a; print(f"{n} figure (PNG, PDF, SVG) {s*1000:.0f} ms")
        a, _ = ask(p, op="nonsense"); assert "unknown" in a["error"]
    p.stdin.close(); p.wait(5)
print(f"start to first answer: first {starts[0]:.2f} s, then median {sorted(starts[1:])[5]:.2f} s")
parent = subprocess.Popen([sys.executable, __file__, "parent"], stdout=subprocess.PIPE, text=True)
pid = int(parent.stdout.readline()); assert running(pid)
parent.kill(); time.sleep(1.5)
assert not running(pid), "worker is still running"
print("worker stopped after its parent was killed during a job\nPASS")
