"""Browser regressions. Run against a preview, or pass the published game URL."""
import argparse
import asyncio
from pathlib import Path
import re
from urllib.parse import urlencode

from playwright.async_api import async_playwright, expect


ROOT = Path(__file__).resolve().parents[1]
MOBILE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
MEDIA = """window.testAudio = [];
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function() {
  if (!testAudio.includes(this)) testAudio.push(this);
  return play.call(this);
};"""
DELAYED_MIC = """window.testStreams = []; window.testRecorders = [];
window.MediaRecorder = new Proxy(MediaRecorder, {construct(Target, args) {
  const recorder = new Target(...args); testRecorders.push(recorder); return recorder;
}});
navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
  window.allowMic = () => {
    const context = new AudioContext();
    const output = context.createMediaStreamDestination();
    const oscillator = context.createOscillator();
    oscillator.connect(output); oscillator.start();
    testStreams.push(output.stream); resolve(output.stream); window.allowMic = null;
  };
});"""


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def entry(base, grade, term, kind, title):
    key = f"{grade}/{term}/{kind}/{title}"
    return base + "?" + urlencode(dict(view="library", grade=grade, term=term, entry=key))


async def pass_gate(page, title):
    dialog = page.get_by_role("dialog", name=title)
    a, b = re.search(r"(\d+)\s*\+\s*(\d+)", await dialog.inner_text()).groups()
    await button(dialog, str(int(a) + int(b))).click()


async def parent(page):
    await button(page, "家长中心").click()
    await pass_gate(page, "进入家长中心")


async def microphone(browser, base):
    async with await browser.new_context() as context:
        await context.add_init_script(DELAYED_MIC)
        page = await context.new_page()
        await page.goto(base)
        await parent(page)
        await button(page, "录音").first.click()
        await button(page, "取消等待").wait_for()
        await button(page, "关闭家长中心").click()
        await page.evaluate("allowMic()")
        await page.wait_for_function("testStreams[0].getTracks()[0].readyState === 'ended'")
        assert await page.evaluate("testRecorders.length === 0")
        await parent(page)
        await button(page, "录音").first.click()
        await page.evaluate("allowMic()")
        await page.wait_for_function("testRecorders[0]?.state === 'recording'")
        await page.wait_for_timeout(350)
        await button(page, "停止保存").click()
        await page.get_by_text("已录爸妈声音", exact=True).first.wait_for()
        assert await page.evaluate("testStreams.every(s => s.getTracks().every(t => t.readyState === 'ended'))")


async def eye_care(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(MEDIA)
        page = await context.new_page()
        await page.clock.install()
        await page.goto(base)
        await parent(page)
        await button(page, "5 分钟").click()
        await button(page, "关闭家长中心").click()
        await button(page, "听示范").click()
        await page.get_by_role("combobox", name="选诗").select_option("yonge")
        # Leave enough time for both official audio attempts before the five-minute guard.
        # Browser time also advances during the real network request.
        await page.clock.run_for(250_000)
        await button(page, "听全诗").click()
        await page.wait_for_function("testAudio.some(a => a.currentSrc.includes('cnr.cn') && !a.paused && !a.muted)")
        await expect(page.get_by_role("dialog", name="护眼休息")).to_have_count(0)
        await page.clock.run_for(50_500)
        await expect(page.get_by_role("dialog", name="护眼休息")).to_be_visible()
        assert not await page.locator("dialog:modal").count()
        assert await page.evaluate("testAudio.filter(a => a.currentSrc.includes('cnr.cn')).every(a => a.paused)")
        await button(page, "家长延时").tap()
        await pass_gate(page, "延长游玩时间")
        await expect(button(page, "听示范")).to_be_visible()


async def progress(browser, base, *, no_web_locks=False):
    async with await browser.new_context() as context:
        if no_web_locks:
            await context.add_init_script("Object.defineProperty(navigator, 'locks', {value: undefined})")
        a, b = await context.new_page(), await context.new_page()
        await asyncio.gather(a.goto(entry(base, 1, "上", "古诗词", "咏鹅")),
                             b.goto(entry(base, 4, "上", "古诗词", "题西林壁")))
        await asyncio.gather(button(a, "记为已练习").click(), button(b, "记为已练习").click())
        await a.wait_for_function("JSON.parse(localStorage.getItem('gushi_toybox_v1'))?.practisedReadings.length === 2")
        await a.goto(entry(base, 4, "上", "古诗词", "题西林壁"))
        await button(a, "已练习").click()
        await expect(button(b, "记为已练习")).to_be_visible()
        await b.reload()
        assert await b.evaluate("JSON.parse(localStorage.gushi_toybox_v1).practisedReadings") == ["1/上/古诗词/咏鹅"]


async def navigation_and_local_audio(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(MEDIA)
        page = await context.new_page()
        await page.goto(base + "?grade=4")
        await button(page, "课本诵读").tap()
        await page.locator(".rec-list button").filter(has_text="赠刘景文").tap()
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        await page.locator("input[type=file]").first.set_input_files(ROOT / "public/audio/yonge_full.mp3")
        await button(page, "听本机配音").wait_for()
        await button(page, "返回本册目录").tap()
        await context.set_offline(True)
        await button(page, "从这里开始听").tap()
        await page.wait_for_function("testAudio.some(a => a.currentSrc.startsWith('blob:') && !a.paused && !a.muted && a.currentTime > .15)")
        await expect(page.locator(".rec-detail h2")).to_have_text("赠刘景文")
        await page.go_back()
        await expect(button(page, "从这里开始听")).to_be_visible()
        await page.go_forward()
        await expect(page.locator(".rec-detail h2")).to_have_text("赠刘景文")
        await page.go_back()
        await page.go_back()
        await expect(button(page, "课本诵读")).to_be_visible()


async def existing_recording(browser, base):
    async with await browser.new_context() as context:
        await context.add_init_script(MEDIA)
        page = await context.new_page()
        await page.goto(entry(base, 1, "上", "古诗词", "咏鹅"))
        await page.evaluate("""async () => {
          const blob = await (await fetch('./audio/yonge_full.mp3')).blob();
          const db = await new Promise((resolve, reject) => {
            const req = indexedDB.open('gushi_parent_voices_db', 1);
            req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
          });
          await new Promise((resolve, reject) => {
            const tx = db.transaction('recordings', 'readwrite');
            tx.objectStore('recordings').put(blob, 'reading/1/上/古诗词/咏鹅');
            tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
          });
          db.close();
        }""")
        await page.reload()
        await button(page, "听本机配音").click()
        await page.wait_for_function("testAudio.some(a => a.currentSrc.startsWith('blob:') && !a.paused && !a.muted)")


async def passage_audio(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(MEDIA)
        await context.add_init_script(DELAYED_MIC)
        page = await context.new_page()
        url = entry(base, 4, "上", "背诵篇段", "观潮")
        await page.goto(url)
        await button(page, "只听要背的段落").click()
        await button(page, "暂停段落").wait_for()
        await button(page, "暂停段落").click()
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        await button(page, "录下第3、4自然段").wait_for()
        # Even closing the recording options while permission is pending releases a later grant.
        await button(page, "录下第3、4自然段").click()
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        await page.evaluate("allowMic()")
        await page.wait_for_function("testStreams[0].getTracks()[0].readyState === 'ended'")
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        await page.locator("input[type=file]").first.set_input_files(ROOT / "public/audio/yonge_full.mp3")
        await page.get_by_label("起点（秒）").fill("1")
        await page.get_by_label("终点（秒）").fill("2.4")
        await button(page, "保存段落范围").click()
        await page.get_by_text("已保存本机整课录音的段落范围。").wait_for()
        await page.reload()
        await context.set_offline(True)
        await button(page, "只听要背的段落").tap()
        await page.wait_for_function("testAudio.some(a => !a.paused && !a.muted && a.currentTime > 1)")
        await button(page, "只听要背的段落").wait_for()
        assert await page.evaluate("testAudio.some(a => a.paused && Math.abs(a.currentTime - 2.4) < .15)")
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        await page.locator("input[data-passage]").set_input_files(ROOT / "public/audio/yonge_full.mp3")
        await button(page, "移除段落录音").wait_for()
        await button(page, "只听要背的段落").click()
        await page.wait_for_function("testAudio.some(a => !a.paused && !a.muted && a.currentTime < .8)")
        await button(page, "暂停段落").click()
        await expect(button(page, "继续听段落")).to_be_visible()
        await button(page, "移除段落录音").click()
        await button(page, "移除段落录音").wait_for(state="hidden")
        await button(page, "录下第3、4自然段").click()
        await page.evaluate("allowMic()")
        await button(page, "停止并保存段落录音").wait_for()
        await page.wait_for_timeout(850)
        await button(page, "停止并保存段落录音").click()
        await button(page, "移除段落录音").wait_for()
        assert await page.evaluate("testStreams.length === 1 && testStreams[0].getTracks()[0].readyState === 'ended'")
        await page.evaluate("testAudio.length = 0")
        await button(page, "只听要背的段落").tap()
        await page.wait_for_function("testAudio.some(a => a.currentSrc.startsWith('blob:') && !a.paused && !a.muted && a.currentTime > .08)")
        await button(page, "只听要背的段落").wait_for()


async def local_decoder_fallback(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script("""
          window.started = [];
          const nativePlay = HTMLMediaElement.prototype.play;
          HTMLMediaElement.prototype.play = function() {
            if (this.src.startsWith('blob:')) return Promise.reject(new DOMException('Test blob failure', 'NotSupportedError'));
            return nativePlay.call(this);
          };
          const start = AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
            if (this.buffer?.duration > 2) {
              const item = {node:this, offset, duration, time:this.context.currentTime, ended:false};
              this.addEventListener('ended', () => item.ended = true);
              started.push(item);
            }
            return start.apply(this, arguments);
          };
        """)
        page = await context.new_page()
        await page.goto(entry(base, 3, "上", "背诵篇段", "秋天的雨"))
        await page.get_by_text("使用自家的教材配音", exact=True).click()
        recording = {"name": "家人朗读.mp3", "mimeType": "application/octet-stream",
                     "buffer": (ROOT / "public/audio/yonge_full.mp3").read_bytes()}
        await page.locator("input[type=file]").first.set_input_files(recording)
        await button(page, "听本机配音").wait_for()
        await page.get_by_label("起点（秒）").fill("1")
        await page.get_by_label("终点（秒）").fill("2.4")
        await button(page, "保存段落范围").click()
        await page.get_by_text("已保存本机整课录音的段落范围。").wait_for()
        await page.goto(base + "?view=library&grade=3")
        await button(page, "从这里开始听").wait_for()
        await context.set_offline(True)
        await page.locator(".rec-list").get_by_text("秋天的雨", exact=True).tap()
        await page.wait_for_function("started.some(b => b.offset === 1 && b.node.context.currentTime - b.time > .25)")
        await button(page, "暂停段落").tap()
        await page.wait_for_function("started[0].ended")
        await button(page, "继续听段落").tap()
        await button(page, "只听要背的段落").wait_for()
        assert await page.evaluate("""started.length === 2 && started[1].offset > 1 && started[1].ended
          && Math.abs(started[1].offset + started[1].duration - 2.4) < .01""")
        assert not await page.locator(".rec-error").count()


async def game_and_resets(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(DELAYED_MIC)
        # Speed up the narrative between gestures, without changing the game's state or completion callbacks.
        await context.add_init_script("""const play = HTMLMediaElement.prototype.play;
            HTMLMediaElement.prototype.play = function() {this.playbackRate = 4; return play.call(this);};""")
        page = await context.new_page()
        await page.goto(base)
        await button(page, "课本诵读").tap()
        await page.locator(".rec-list button").filter(has_text="江南").tap()
        await button(page, "记为已练习").tap()
        await button(page, "玩互动诗画").tap()
        for i in range(1, 4):
            await button(page, f"展开第{i}片嫩荷叶").tap()
        await button(page, "点点莲叶间的小红鱼").tap()
        for i, direction in enumerate("东西南北"):
            await page.wait_for_function("i => document.querySelectorAll('.poem-verses span')[i]?.dataset.active === 'true'", arg=i+3)
            await button(page, "莲叶" + direction).focus()
            await page.keyboard.press("Enter")
        await page.wait_for_function("typeof window.allowMic === 'function'")
        for _ in range(4):
            await page.locator(".mic-bloom").tap()
        await button(page, "去领古诗贴纸").wait_for()
        await page.evaluate("allowMic()")
        await page.wait_for_function("testStreams[0].getTracks()[0].readyState === 'ended'")
        assert await page.evaluate("testRecorders.length === 0")
        await button(page, "去领古诗贴纸").tap()
        await button(page, "去百宝园贴一贴").tap()
        await button(page, "返回选诗").tap()
        await parent(page)
        await button(page, "重置贴纸进度").click()
        await button(page, "确认清空贴纸").click()
        await page.wait_for_function("JSON.parse(localStorage.gushi_toybox_v1).unlockedStickers.length === 0")
        state = await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1)")
        assert state["flowerCount"] == 1 and state["completedPoems"] == ["jiangnan"]
        assert state["placedStickers"] == [] and state["practisedReadings"] == ["1/上/古诗词/江南"]
        await button(page, "清空全部学习进度").click()
        await button(page, "取消").click()
        assert await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1).flowerCount === 1")
        await button(page, "清空全部学习进度").click()
        await button(page, "确认清空全部学习进度").click()
        await page.wait_for_function("JSON.parse(localStorage.gushi_toybox_v1).flowerCount === 0")
        state = await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1)")
        assert state["completedPoems"] == [] and state["practisedReadings"] == []


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default="http://localhost:4173/")
    parser.add_argument("--channel", help="Use an installed Chromium browser, e.g. msedge")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        for check in [microphone, eye_care, progress, navigation_and_local_audio, existing_recording,
                      passage_audio, local_decoder_fallback, game_and_resets]:
            await check(browser, args.url)
            print("PASS", check.__name__, flush=True)
        await progress(browser, args.url, no_web_locks=True)
        print("PASS progress with IndexedDB locking", flush=True)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
