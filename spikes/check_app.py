"""Does the packaged app reach Python and make a PDF from LaTeX, and is nothing left running after it closes or is killed?

Usage: check_app.py path/to/InkScope
"""
import json, os, subprocess, sys, time

exe = sys.argv[1]
extra = sys.argv[2:]

def running(pid):
    if os.name == "nt":
        return f'"{pid}"' in subprocess.run(["tasklist", "/FI", f"PID eq {pid}", "/NH", "/FO", "CSV"], capture_output=True, text=True).stdout
    out = subprocess.run(["ps", "-o", "stat=", "-p", str(pid)], capture_output=True, text=True).stdout.strip()
    return bool(out) and not out.startswith("Z")

def start(*args):
    p = subprocess.Popen([exe, "--smoke-test", *args, *extra], stdout=subprocess.PIPE, text=True, encoding="utf-8")
    for line in p.stdout:
        if line.startswith("{"):
            r = json.loads(line); break
    else:
        raise SystemExit(f"the app gave no answer, exit code {p.wait()}")
    assert r.get("answer") == "pong", r
    assert r["nodeHidden"], "the page can reach Node.js"
    assert r["paper"] == "made", r["paper"]
    assert r["locked"] > 0, r
    return p, r

def wait_gone(pid, seconds=5):
    end = time.monotonic() + seconds
    while running(pid):
        assert time.monotonic() < end, f"process {pid} is still running"
        time.sleep(0.1)

for i in range(4):
    t = time.perf_counter(); p, r = start(); total = time.perf_counter() - t
    p.wait(10); wait_gone(r["enginePid"])
    print(f"run {i+1}: window {r['windowMs']} ms, Python answer {r['answerMs']} ms, {total:.2f} s from launch; closed cleanly")
p, r = start("--stay-open")
assert running(r["enginePid"])
p.kill(); p.wait(10); wait_gone(r["enginePid"])
print("app killed: Python stopped too\nPASS")
