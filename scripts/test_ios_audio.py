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

    def button(label):
        return js("return [...document.querySelectorAll('button')].find(b => !b.disabled && b.innerText.trim() === arguments[0])", label)

    def tap(label):
        el = wait(lambda: button(label))
        webdriver(prefix + "/element/" + next(iter(el.values())) + "/click", "POST", {})

    try:
        params = urlencode({"view": "library", "grade": 3, "term": "上", "entry": "3/上/背诵篇段/秋天的雨"})
        webdriver(prefix + "/url", "POST", {"url": "http://127.0.0.1:4173/?" + params})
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
        js("""
          window.localMedia = [];
          window.buffers = [];
          window.touches = [];
          window.samples = [];
          document.addEventListener('click', e => touches.push([e.isTrusted, e.target.closest('button')?.textContent]), true);
          const play = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function() {
            if (this.src.startsWith('blob:')) {
              window.localMedia.push(this);
              if (window.rejectBlob) return Promise.reject(new DOMException('Test file playback error', 'NotSupportedError'));
            }
            return play.call(this);
          };
          const start = AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
            if (this.buffer?.duration > 11.8 && this.buffer.duration < 12.3) {
              const record = {node:this, offset, duration, began:this.context.currentTime, ended:false};
              window.buffers.push(record);
              this.addEventListener('ended', () => record.ended = true, {once:true});
            }
            return start.apply(this, arguments);
          };
          window.advanced = n => localMedia.some(a => !a.paused && !a.muted && a.currentTime > n)
            || buffers.some(b => !b.ended && b.node.context.state === 'running'
              && b.offset + b.node.context.currentTime - b.began > n);
          setInterval(() => {
            for (const a of new Set(localMedia)) if (!a.paused && !a.muted && !a.seeking && a.readyState >= 2) samples.push(a.currentTime);
          }, 40);
        """)
        tap("听本机配音")
        wait(lambda: js("return advanced(.2)"))
        tap("暂停朗读")
        assert js("return localMedia.every(a => a.paused)")
        tap("继续听")
        wait(lambda: js("return advanced(.55)"))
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
        js("samples.length = 0; buffers.length = 0")
        tap("只听要背的段落")
        wait(lambda: js("return samples.some(t => t >= .8 && t < 1.8) || buffers.some(b => b.offset === .8 && b.duration === 1)"))
        wait(lambda: button("只听要背的段落"))
        assert js("""return localMedia.some(a => a.paused && a.currentTime >= 1.68 && a.currentTime < 2.15)
            || buffers.some(b => b.ended && b.offset === .8 && b.duration === 1)""")
        print("Selected interval played and stopped at its saved boundary.", flush=True)
        js("window.rejectBlob = true; window.buffers.length = 0")
        tap("只听要背的段落")
        wait(lambda: js("return buffers.some(b => b.offset === .8 && b.duration === 1 && b.node.context.currentTime - b.began > .1)"))
        wait(lambda: button("只听要背的段落"))
        assert js("return buffers.at(-1).ended")
        assert js("return touches.some(([trusted, label]) => trusted && label === '听本机配音')")
        print("Web Audio played the saved interval after native blob playback was rejected.", flush=True)
    except Exception:
        print(js("""return {title:document.title, card:document.querySelector('.rec-detail')?.innerText.slice(0,450),
          taps:window.touches, files:window.localMedia?.map(a=>[a.paused,a.muted,a.currentTime,a.readyState,a.error?.code]),
          buffers:window.buffers?.map(b=>[b.offset,b.duration,b.ended,b.node.context.state]),
          sampleCount:window.samples?.length}"""), flush=True)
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
