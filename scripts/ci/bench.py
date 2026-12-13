#!/usr/bin/env python3
"""Usage: bench.py <runs> <name>=<browser binary> ...
Runs Speedometer 3.1 and a cold-profile start timing for each browser, alternating
between them, and prints one line per measurement plus medians.
Needs: pip install marionette_driver"""
import os, shutil, statistics, subprocess, sys, tempfile, time
from marionette_driver.marionette import Marionette

URL = "https://browserbench.org/Speedometer3.1/?startAutomatically=true&iterationCount=10"


def profile(port=None):
    prof = tempfile.mkdtemp(prefix="bench.")
    with open(os.path.join(prof, "user.js"), "w") as f:
        f.write('user_pref("browser.aboutwelcome.enabled", false);\n')
        f.write('user_pref("browser.shell.checkDefaultBrowser", false);\n')
        if port:
            f.write('user_pref("marionette.port", %d);\n' % port)
            f.write('user_pref("remote.prefs.recommended", false);\n')
    return prof


def speedometer(binary, port):
    prof = profile(port)
    proc = subprocess.Popen(
        [binary, "--marionette", "--no-remote", "--profile", prof, "about:blank"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        m = None
        for _ in range(30):
            time.sleep(2)
            try:
                m = Marionette(host="127.0.0.1", port=port)
                m.start_session()
                break
            except Exception:
                m = None
        if not m:
            return None
        m.navigate(URL)
        start = time.time()
        while time.time() - start < 900:
            time.sleep(5)
            try:
                score = m.execute_script(
                    "return location.hash=='#summary'?document.querySelector('#result-number').textContent:''")
            except Exception:
                score = ""
            if score:
                return float(score)
        return None
    finally:
        proc.kill()
        proc.wait()
        time.sleep(2)
        shutil.rmtree(prof, ignore_errors=True)


def startup(binary):
    prof = profile()
    page = os.path.join(prof, "t.html")
    with open(page, "w") as f:
        f.write("<h1>hi</h1>")
    out = os.path.join(prof, "o.png")
    cmd = [binary, "--headless", "--no-remote", "--profile", prof, "--screenshot", out,
           "file:///" + page.replace(os.sep, "/").lstrip("/")]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    times = []
    for _ in range(7):
        if os.path.exists(out):
            os.remove(out)
        t = time.time()
        subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
        if os.path.exists(out):
            times.append(time.time() - t)
    shutil.rmtree(prof, ignore_errors=True)
    return times


def main():
    check_only = sys.argv[-1] == "--check-only"
    if check_only:
        sys.argv.pop()
    runs = int(sys.argv[1])
    browsers = [a.split("=", 1) for a in sys.argv[2:]]
    scores = {name: [] for name, _ in browsers}
    for i in range(runs):
        for j, (name, binary) in enumerate(browsers):
            s = speedometer(binary, 2900 + i * 10 + j)
            if not check_only:
                print("speedometer", name, i, s, flush=True)
            if s:
                scores[name].append(s)
    launches = {}
    for name, binary in browsers:
        t = startup(binary)
        if check_only:
            if len(scores[name]) != runs or len(t) != 7:
                raise SystemExit("Incomplete performance run")
            launches[name] = statistics.median(t)
            continue
        print("startup", name, " ".join("%.2f" % x for x in t), flush=True)
        print("RESULT", name,
              "speedometer_median", statistics.median(scores[name]) if scores[name] else None,
              "speedometer_runs", scores[name],
              "startup_median_s", round(statistics.median(t), 2) if t else None, flush=True)
    if check_only:
        if (statistics.median(scores["frayz"]) < statistics.median(scores["firefox"]) * 0.95
                or launches["frayz"] > launches["firefox"] * 1.05):
            raise SystemExit("Performance check needs review")


if __name__ == "__main__":
    main()
