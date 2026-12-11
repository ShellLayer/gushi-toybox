"""Exercise real media and verse highlights through the lesson, microphone and sticker album."""
import argparse
import asyncio
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright, expect
from test_regressions import MOBILE, button

ROOT = Path(__file__).resolve().parents[1]
CUES = json.loads((ROOT / "src/data/voiceCues.json").read_text(encoding="utf8"))
JIANGNAN = ["江南可采莲，", "莲叶何田田。", "鱼戏莲叶间。", "鱼戏莲叶东，", "鱼戏莲叶西，", "鱼戏莲叶南，", "鱼戏莲叶北。"]
OFFICIAL = [13.18, 16.91, 21.05, 26.52, 30.14, 34.78, 38.52]
PROBE = """
const originalPlay = HTMLMediaElement.prototype.play;
window.readings = [];
const tracks = new Map();
HTMLMediaElement.prototype.play = function() {
  const record = { url: this.currentSrc || this.src, samples: [] };
  // After a source switch currentSrc may still report the previous file until metadata arrives.
  if (this.getAttribute('src')) record.url = this.src;
  readings.push(record); tracks.set(this, record); this.playbackRate = 2;
  return originalPlay.call(this);
};
setInterval(() => {
  for (const [el,r] of tracks) {
    if (el.paused || el.muted || el.seeking || el.readyState < 2) continue;
    const v = document.querySelector('.poem-verses [aria-current], .rec-lines [aria-current]');
    const line = v?.textContent || '';
    if (r.samples.at(-1)?.line !== line) r.samples.push({line, time:el.currentTime});
  }
}, 25);
"""
LEGACY = dict(completedPoems=["jiangnan", "shanxing"], unlockedStickers=["red_carp", "lotus_leaf", "shanxing_stamp"],
              placedStickers=[dict(instanceId="my-carp", stickerId="red_carp", x=255, y=266, scale=1),
                              dict(instanceId="my-leaf", stickerId="lotus_leaf", x=735, y=455, scale=1),
                              dict(instanceId="my-maple", stickerId="shanxing_stamp", x=425, y=235, scale=1)],
              flowerCount=6, settings=dict(limitMinutes=0, bgmEnabled=False))


async def context_for(browser, *, legacy=False, offline=False):
    context = await browser.new_context(**MOBILE)
    await context.add_init_script(PROBE)
    if offline:
        await context.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false});")
    if legacy:
        await context.add_init_script("if (!localStorage.gushi_toybox_v1) localStorage.gushi_toybox_v1="
                                      + json.dumps(json.dumps(LEGACY)) + ";")
    return context


async def verified_take(page, since, source, verses, starts):
    await page.wait_for_function("""([n,part,last]) => readings.slice(n).some(r => r.url.includes(part) &&
         r.samples.some(s=>s.line === last))""", arg=[since, source, verses[-1]], timeout=75_000)
    takes = await page.evaluate("n=>readings.slice(n)", since)
    take = next(r for r in takes if source in r["url"] and any(s["line"] == verses[-1] for s in r["samples"]))
    samples = [s for s in take["samples"] if s["line"] in verses]
    assert [s["line"] for s in samples] == verses, take
    for sample, start in zip(samples, starts):
        assert start - .18 <= sample["time"] <= start + 1.05, (sample, start, take)
    return urlsplit(take["url"]).netloc


async def lesson(browser, base):
    async with await context_for(browser, offline=True) as context:
        page = await context.new_page()
        await page.goto(base + "?poem=jiangnan")
        await expect(page.locator(".poem-verses span")).to_have_count(7)
        await button(page, "再听一遍").tap()
        await verified_take(page, 0, "jiangnan_1.mp3", JIANGNAN[:2], CUES["jiangnan_1"])
        for i in range(1, 4):
            await button(page, f"展开第{i}片嫩荷叶").tap()
        await button(page, "点点莲叶间的小红鱼").tap()
        for i, direction in enumerate("东西南北"):
            await expect(page.locator(".poem-verses [aria-current]")).to_have_text(JIANGNAN[i + 3])
            await button(page, "莲叶" + direction).tap()
        await verified_take(page, 0, "jiangnan_full_v2.mp3", JIANGNAN, CUES["jiangnan_full_v2"])
        await expect(page.locator(".mic-stage")).to_be_visible()
        n = await page.evaluate("readings.length")
        await button(page, "再听一遍古诗").tap()
        await verified_take(page, n, "jiangnan_full_v2.mp3", JIANGNAN, CUES["jiangnan_full_v2"])
        print("PASS lesson, combined opening and microphone replay, seven measured bundled cues", flush=True)


async def album(browser, base, official):
    async with await context_for(browser, legacy=True, offline=not official) as context:
        page = await context.new_page()
        await page.goto(base + "?view=garden")
        await expect(page.locator(".garden-pages h2")).to_have_text("山行")
        await expect(button(page, "山中人家")).to_be_visible()
        await expect(button(page, "画中的山中人家")).to_have_count(1)
        await button(page, "上一首诗画").tap()
        n = await page.evaluate("readings.length")
        await button(page, "画中的小红鲤").tap()
        await expect(button(page, "停止朗读")).to_be_visible()
        await page.wait_for_function("readings.at(-1).samples.some(s=>s.line==='江南可采莲，')", timeout=50_000)
        await button(page, "画中的碧荷叶").tap()
        suffix = "cnvod.cnr.cn" if official else "jiangnan_full_v2.mp3"
        await verified_take(page, n, suffix, JIANGNAN, OFFICIAL if official else CUES["jiangnan_full_v2"])
        assert await page.evaluate("([n,part])=>readings.slice(n).filter(r=>r.url.includes(part)).length", [n, suffix]) == 1
        await expect(button(page, "听全诗")).to_be_visible()
        if official:
            print("PASS uninterrupted original recording, two sticker taps, all seven verse cues", flush=True)
            return
        await button(page, "听诗找画").tap()
        await page.wait_for_function("readings.some(r=>r.url.includes('garden_find_') && r.samples.length)")
        target = await page.evaluate("readings.findLast(r=>r.url.includes('garden_find_')).url")
        right, wrong = ("小红鲤", "碧荷叶") if "red_carp" in target else ("碧荷叶", "小红鲤")
        await button(page, wrong).tap()
        await expect(page.locator(".garden-prompt")).to_contain_text("再听听")
        await button(page, "再听线索").tap()
        await button(page, right).tap()
        await expect(page.locator(".garden-prompt")).to_contain_text("找到")
        await expect(button(page, "停止朗读")).to_be_visible(timeout=12_000)
        await button(page, "下一首诗画").tap()
        await expect(page.locator(".poem-verses [aria-current]")).to_have_count(0)
        await button(page, "山中人家").tap()
        await page.wait_for_function("JSON.parse(localStorage.gushi_toybox_v1).placedStickers.length===5")
        state = await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1)")
        assert state["flowerCount"] == 6 and len(state["unlockedStickers"]) == 4
        assert next(p for p in state["placedStickers"] if p["instanceId"] == "my-carp")["x"] == 255
        await page.reload()
        await expect(button(page, "画中的山中人家")).to_have_count(2)
        await button(page, "收起多贴的山中人家").tap()
        await expect(button(page, "画中的山中人家")).to_have_count(1)
        before_puzzle = await page.evaluate("localStorage.gushi_toybox_v1")
        await button(page, "贴回画里").tap()
        await button(page, "山中人家").tap()
        await button(page, "霜叶画印的影子").tap()
        await expect(page.locator(".garden-prompt")).to_contain_text("再看看")
        await button(page, "山中人家的影子").tap()
        await expect(button(page, "山中人家已贴好")).to_be_disabled()
        await button(page, "霜叶画印").tap()
        await button(page, "霜叶画印的影子").tap()
        await expect(button(page, "停止朗读")).to_be_visible(timeout=12_000)
        assert await page.evaluate("localStorage.gushi_toybox_v1") == before_puzzle
        print("PASS put away only the duplicate, solve the puzzle and preserve the layout", flush=True)
        await page.evaluate("""() => { const s=JSON.parse(localStorage.gushi_toybox_v1);
          s.unlockedStickers=[];s.placedStickers=[];localStorage.gushi_toybox_v1=JSON.stringify(s); }""")
        await page.reload()
        await button(page, "玩《咏鹅》").tap()
        await expect(page.locator(".poem-byline strong")).to_have_text("咏鹅")
        print("PASS sticker clues, wrong/right answers, page switch, legacy ownership and empty album", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel", default=None)
    parser.add_argument("--official", action="store_true", help="also check the current broadcaster recording")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        checks = [lesson(browser, args.url), album(browser, args.url, False)]
        if args.official:
            checks.append(album(browser, args.url, True))
        await asyncio.gather(*checks)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
