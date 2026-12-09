#!/usr/bin/env python3
"""Usage: pgo-train.py <instrumented browser binary> <corpus dir> <output dir>
Runs the pages listed in Firefox's PGO training corpus (build/pgo/index.html) in an instrumented build and
leaves the .profraw files in the output directory. The corpus dir is a
Firefox source tree, or a copy of its build/pgo, third_party/webkit/PerformanceTests
and testing/talos/talos directories.
Needs: pip install marionette_driver"""
import http.server, os, re, subprocess, sys, tempfile, threading, time
from marionette_driver.marionette import Marionette

MAPPINGS = {
    "/webkit/PerformanceTests/": "third_party/webkit/PerformanceTests/",
    "/talos/": "testing/talos/talos/",
}


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        for prefix, target in MAPPINGS.items():
            if path.startswith(prefix):
                self.directory = os.path.join(self.corpus, target)
                return super().translate_path(path[len(prefix) - 1:])
        self.directory = self.root
        return super().translate_path(path)

    def log_message(self, *args):
        pass


def serve(port, corpus, root):
    handler = type("H", (Handler,), {"corpus": corpus, "root": os.path.join(corpus, root)})
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


def main():
    binary, corpus, out = (os.path.abspath(p) for p in sys.argv[1:4])
    os.makedirs(out, exist_ok=True)
    serve(8888, corpus, "build/pgo")
    serve(8000, corpus, "third_party/webkit/PerformanceTests/Speedometer3")
    prof = tempfile.mkdtemp(prefix="pgo.")
    with open(os.path.join(prof, "user.js"), "w") as f:
        for name, value in [
            ("dom.timeout.enable_budget_timer_throttling", "false"),
            ("app.update.disabledForTesting", "true"),
            ("dom.disable_open_during_load", "false"),
            ("browser.aboutwelcome.enabled", "false"),
            ("browser.shell.checkDefaultBrowser", "false"),
            ("marionette.port", "2828"),
        ]:
            f.write('user_pref("%s", %s);\n' % (name, value))
    env = dict(os.environ)
    env["LLVM_PROFILE_FILE"] = os.path.join(out, "default_%p_random_%m.profraw")
    proc = subprocess.Popen(
        [binary, "--marionette", "--no-remote", "--profile", prof, "about:blank"], env=env)
    m = None
    for _ in range(90):
        time.sleep(2)
        try:
            m = Marionette(host="127.0.0.1", port=2828)
            m.start_session()
            break
        except Exception:
            m = None
    if not m:
        proc.kill()
        sys.exit("browser did not start")
    page = open(os.path.join(corpus, "build/pgo/index.html")).read()
    page = page[: page.index("if (hasExtendedCorpus) {")]
    short, _, long = page.partition("];")
    items = [(u, 2) for u in re.findall(r'"([^"]+\.html)"', short)]
    items += [(u, 120) for u in re.findall(r'"([^"]+\.html[^"]*)"', long)]
    start = time.time()
    failed = 0
    m.timeout.page_load = 60
    for url, seconds in items:
        if "://" not in url:
            url = "http://localhost:8888/" + url
        try:
            m.navigate(url)
        except Exception as e:
            # The talos pages report their result with alert().
            if "alert" not in str(e):
                failed += 1
                print("failed:", url, e, flush=True)
                continue
        time.sleep(seconds)
    done = failed < len(items) / 10
    print(len(items), "pages,", failed, "failed,", round(time.time() - start), "s", flush=True)
    try:
        m._send_message("Marionette:Quit", {"flags": ["eForceQuit"]})
    except Exception as e:
        print("quit:", e, flush=True)
    proc.wait(timeout=300)
    raws = [f for f in os.listdir(out) if f.endswith(".profraw")]
    print(len(raws), "profraw files")
    sys.exit(0 if done and raws else 1)


if __name__ == "__main__":
    main()
