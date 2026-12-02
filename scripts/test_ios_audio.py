"""Play an imported Voice Memos format recording in Apple's iPhone Simulator."""

import array
import functools
import http.server
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import threading
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import wave


def webdriver(path, method="GET", body=None):
    data = None if body is None else json.dumps(body).encode()
    req = Request("http://127.0.0.1:4444" + path, data, {"Content-Type": "application/json"}, method=method)
    try:
        with urlopen(req, timeout=100) as response:
            return json.load(response)["value"]
    except HTTPError as ex:
        raise RuntimeError(ex.read().decode()) from ex


def wait(check, seconds=22):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        result = check()
        if result:
            return result
        time.sleep(0.15)
    raise AssertionError("Timed out waiting for " + str(check))


def test_recording():
    caps = {"browserName": "Safari", "platformName": "iOS", "safari:useSimulator": True,
            "safari:deviceUDID": os.environ["IPHONE_UDID"]}
    for attempt in range(3):
        try:
            session = webdriver("/session", "POST", {"capabilities": {"alwaysMatch": caps}})
            break
        except RuntimeError as ex:
            if attempt == 2 or "session not created" not in str(ex):
                raise
            print("Waiting for the simulator's Safari automation service.", flush=True)
            time.sleep(3)
    prefix = "/session/" + session["sessionId"]

    def js(script, *args):
        return webdriver(prefix + "/execute/sync", "POST", {"script": script, "args": args})

    def probe():
        return js("return JSON.parse(document.documentElement.dataset.audioProbe || '{}')")

    def reset_probe():
        js("document.dispatchEvent(new Event('reset-probe'))")

    def button(label):
        return js("return [...document.querySelectorAll('button')].find(b => !b.disabled && b.innerText.trim() === arguments[0])", label)

    def tap(label):
        el = wait(lambda: button(label))
        point = js("""
          const b = arguments[0];
          b.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
          const r = b.getBoundingClientRect();
          const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
          return {x,y,visible:b.contains(document.elementFromPoint(x,y))};
        """, el)
        assert point.pop("visible"), (label, point)
        actions = [{"type":"pointerMove", "origin":"viewport", "duration":0, **point},
                   {"type":"pointerDown", "button":0}, {"type":"pause", "duration":100},
                   {"type":"pointerUp", "button":0}]
        webdriver(prefix + "/actions", "POST", {"actions":[{"type":"pointer", "id":"finger",
                  "parameters":{"pointerType":"touch"}, "actions":actions}]})

    try:
        params = urlencode({"view": "library", "grade": 3, "term": "上", "entry": "3/上/背诵篇段/秋天的雨"})
        webdriver(prefix + "/url", "POST", {"url": "http://127.0.0.1:4173/ios-test.html?" + params})
        ua = js("return navigator.userAgent")
        print(ua, flush=True)
        assert "iPhone" in ua and "Safari/" in ua, ua
        wait(lambda: button("只听要背的段落"))
        js("""
          document.querySelector('.rec-own').open = true;
          fetch('/fixture.m4a').then(r => r.blob()).then(blob => {
            const files = new DataTransfer();
            files.items.add(new File([blob], '语音备忘录.m4a', {type: ''}));
            const input = document.querySelector('input[type=file]');
            input.files = files.files;
            input.dispatchEvent(new Event('change', {bubbles:true}));
          });
        """)
        wait(lambda: button("听本机配音"))
        webdriver(prefix + "/refresh", "POST", {})
        wait(lambda: button("听本机配音"))
        tap("听本机配音")
        wait(lambda: probe().get("advanced", 0) > .2)
        tap("暂停朗读")
        wait(lambda: all(a["paused"] for a in probe()["native"]))
        reset_probe()
        tap("继续听")
        wait(lambda: probe().get("advanced", 0) > .55)
        wait(lambda: button("听本机配音"))
        print("Persisted AAC recording started on the first tap, paused, resumed and ended.", flush=True)
        js("document.querySelector('.rec-own').open = true")
        wait(lambda: js("return Number(document.querySelector('.rec-range input[type=range]')?.max) > 3"))
        js("""
          const inputs = document.querySelectorAll('.rec-range input[type=number]');
          [0.8, 1.8].forEach((n,i) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(inputs[i], String(n));
            inputs[i].dispatchEvent(new Event('input',{bubbles:true}));
          });
        """)
        tap("保存段落范围")
        wait(lambda: js("return document.querySelector('.rec-detail').innerText.includes('本机段落录音')"))
        reset_probe()
        tap("只听要背的段落")
        wait(lambda: probe().get("advanced", 0) > .81)
        wait(lambda: button("只听要背的段落"))
        result = probe()
        assert any(a["paused"] and 1.68 <= a["time"] < 2.15 for a in result["native"]) or any(
            b["ended"] and b["offset"] == .8 and b["duration"] == 1 for b in result["decoded"]), result
        print("Selected interval played and stopped at its saved boundary.", flush=True)
        reset_probe()
        js("document.documentElement.setAttribute('data-reject-blob','')")
        tap("只听要背的段落")
        wait(lambda: any(b["offset"] == .8 and b["duration"] == 1 and b["elapsed"] > .1 for b in probe()["decoded"]))
        wait(lambda: button("只听要背的段落"))
        wait(lambda: probe()["decoded"][-1]["ended"])
        result = probe()
        assert result["rejections"] >= 1 and [True, "听本机配音"] in result["clicks"], result
        print("Web Audio played the saved interval after native blob playback was rejected.", flush=True)
    except Exception:
        print(js("return document.querySelector('.rec-detail')?.innerText.slice(0,500)"), probe(), flush=True)
        raise
    finally:
        webdriver(prefix, "DELETE")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        wav = Path(folder) / "tone.wav"
        with wave.open(str(wav), "wb") as output:
            output.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
            tone = array.array("h", (int(3200 * math.sin(i * 2 * math.pi * 330 / 16000)) for i in range(12 * 16000)))
            output.writeframes(tone.tobytes())
        dist = Path("dist").resolve()
        diagnostic = dist / "ios-test.html"
        instrument = Path(__file__).with_name("ios_audio_probe.js").read_text(encoding="utf8")
        shell = (dist / "index.html").read_text(encoding="utf8")
        diagnostic.write_text(shell.replace("<head>", "<head><script>" + instrument + "</script>"), encoding="utf8")
        fixture = dist / "fixture.m4a"
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", str(wav), str(fixture)], check=True)
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(dist))
        with http.server.ThreadingHTTPServer(("127.0.0.1", 4173), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            driver = subprocess.Popen(["safaridriver", "-p", "4444"])
            try:
                for _ in range(30):
                    try:
                        webdriver("/status")
                        break
                    except OSError:
                        time.sleep(.3)
                test_recording()
            finally:
                driver.terminate()
                fixture.unlink(missing_ok=True)
                diagnostic.unlink(missing_ok=True)
