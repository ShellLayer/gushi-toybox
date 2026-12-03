"""Exercise local recordings and spoken quizzes with XCTest tapping Mobile Safari on an Apple simulator."""

import array
import functools
import http.server
import json
import math
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import threading
from urllib.parse import parse_qs, urlsplit
import wave


class TestPage(http.server.SimpleHTTPRequestHandler):
    html = b""
    audio = b""
    latest = ""
    point = None
    last_status = None

    def log_request(self, code="-", size="-"):
        if not self.path.startswith("/qa-step"):
            super().log_request(code, size)

    def send_bytes(self, content, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/ios-test.html":
            self.send_bytes(self.html, "text/html; charset=utf-8")
        elif path == "/fixture.m4a":
            self.send_bytes(self.audio, "audio/mp4")
        elif path == "/qa-step":
            status = (parse_qs(urlsplit(self.path).query).get("want"), self.latest)
            if TestPage.last_status != status:
                print("Native test status", status, flush=True)
                TestPage.last_status = status
            self.send_bytes(json.dumps({"message": self.latest, "point": self.point}).encode(), "application/json")
        else:
            super().do_GET()

    def do_POST(self):
        if self.path != "/qa-result":
            self.send_error(404)
            return
        report = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        TestPage.latest = report["message"]
        TestPage.point = report.get("point")
        print(report["message"], TestPage.point, report["ua"], report["probe"], flush=True)
        self.send_bytes(b"OK", "text/plain")


def main():
    scripts = Path(__file__).resolve().parent
    dist = scripts.parent / "dist"
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder)
        with wave.open(str(temp / "tone.wav"), "wb") as output:
            output.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
            tone = array.array("h", (int(3200 * math.sin(i * 2 * math.pi * 330 / 16000)) for i in range(12 * 16000)))
            output.writeframes(tone.tobytes())
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", str(temp / "tone.wav"), str(temp / "fixture.m4a")], check=True)
        TestPage.audio = (temp / "fixture.m4a").read_bytes()
        shell = (dist / "index.html").read_text(encoding="utf8")
        instrument = (scripts / "ios_audio_probe.js").read_text(encoding="utf8")
        scenario = "\n".join((scripts / "ios" / name).read_text(encoding="utf8") for name in ["quiz.js", "scenario.js"])
        TestPage.html = shell.replace("<head>", "<head><script>" + instrument + "</script>").replace(
            "</body>", "<script>" + scenario + "</script></body>").encode()
        project = temp / "ios"
        shutil.copytree(scripts / "ios", project)
        subprocess.run(["xcodegen", "generate"], cwd=project, check=True)
        handler = functools.partial(TestPage, directory=str(dist))
        with http.server.ThreadingHTTPServer(("127.0.0.1", 4173), handler) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                result = subprocess.run(["xcodebuild", "-project", "SafariAudio.xcodeproj", "-scheme", "SafariAudio",
                                "-destination", "platform=iOS Simulator,id=" + os.environ["IPHONE_UDID"],
                                "-parallel-testing-enabled", "NO", "-derivedDataPath", str(temp / "build"),
                                "-resultBundlePath", str(temp / "result.xcresult"), "test"], cwd=project)
                if result.returncode:
                    subprocess.run(["xcrun", "xcresulttool", "get", "test-results", "test-details", "--path",
                                    str(temp / "result.xcresult"), "--test-id", "SafariAudioTests/testLocalRecording()"])
                    result.check_returncode()
            finally:
                server.shutdown()
                thread.join()
            assert TestPage.latest == "PASS", TestPage.latest


if __name__ == "__main__":
    main()
