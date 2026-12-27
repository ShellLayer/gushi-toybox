"""Exercise real media and verse highlights through the lesson, microphone and sticker album."""
import argparse
import asyncio
import json
import subprocess
from pathlib import Path

from playwright.async_api import async_playwright, expect
from test_regressions import MOBILE, button

ROOT = Path(__file__).resolve().parents[1]
CUES = json.loads((ROOT / "src/data/voiceCues.json").read_text(encoding="utf8"))
JIANGNAN = ["江南可采莲，", "莲叶何田田。", "鱼戏莲叶间。", "鱼戏莲叶东，", "鱼戏莲叶西，", "鱼戏莲叶南，", "鱼戏莲叶北。"]
JIANGNAN_STICKERS = ["lotus_boat", "lotus_leaf", "red_carp", "fish_east", "fish_west", "fish_south", "fish_north"]
OFFICIAL = [13.18, 16.91, 21.05, 26.52, 30.14, 34.78, 38.52]
PROBE = """
const originalPlay = HTMLMediaElement.prototype.play;
const originalPause = HTMLMediaElement.prototype.pause;
window.readings = [];
const tracks = new Map();
window.allPaused = () => [...tracks.keys()].every(player => player.paused);
HTMLMediaElement.prototype.play = function() {
  const record = { url: this.currentSrc || this.src, samples: [] };
  // After a source switch currentSrc may still report the previous file until metadata arrives.
  if (this.getAttribute('src')) record.url = this.src;
  readings.push(record); tracks.set(this, record); this.playbackRate = 2;
  return originalPlay.call(this);
};
HTMLMediaElement.prototype.pause = function() {
  const record = tracks.get(this);
  if (record?.samples.length && record.end === undefined) record.end = this.currentTime;
  return originalPause.call(this);
};
setInterval(() => {
  for (const [el,r] of tracks) {
    if (el.paused || el.muted || el.seeking || el.readyState < 2) continue;
    const v = document.querySelector('.poem-verses [aria-current], .rec-lines [aria-current]');
    const line = v?.textContent || '';
    if (r.samples.at(-1)?.line !== line) {
      const lit = [...document.querySelectorAll('.garden-token[data-lit="true"]')].map(t => t.dataset.sticker);
      r.samples.push({line, time:el.currentTime, lit});
    }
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


async def verified_take(page, since, source, verses, starts, stickers=None):
    await page.wait_for_function("""([n,part,last]) => readings.slice(n).some(r => r.url.includes(part) &&
         r.samples.some(s=>s.line === last))""", arg=[since, source, verses[-1]], timeout=75_000)
    takes = await page.evaluate("n=>readings.slice(n)", since)
    take = next(r for r in takes if source in r["url"] and any(s["line"] == verses[-1] for s in r["samples"]))
    samples = [s for s in take["samples"] if s["line"] in verses]
    assert [s["line"] for s in samples] == verses, take
    if stickers:
        assert [s["lit"] for s in samples] == [[sticker] for sticker in stickers], take
    for sample, start in zip(samples, starts):
        assert start - .18 <= sample["time"] <= start + 1.05, (sample, start, take)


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


async def listen_to_sticker(page, sticker, verse, source, start=0, end=None, *, on_picture=False):
    selector = ".garden-sticker" if on_picture else ".garden-token"
    before = await page.evaluate("readings.length")
    await page.locator(f'{selector}[data-sticker="{sticker}"]').tap()
    await page.wait_for_function("""([index, src]) => readings.slice(index).some(
        r => r.url.includes(src) && r.samples.length && r.end !== undefined)""", arg=[before, source], timeout=30_000)
    take = await page.evaluate("([i,src])=>readings.slice(i).find(r=>r.url.includes(src)&&r.samples.length)", [before, source])
    heard = [s for s in take["samples"] if s["line"]]
    assert [s["line"] for s in heard] == [verse] and heard[0]["lit"] == [sticker], (sticker, take)
    assert start - .1 <= heard[0]["time"] <= start + .75, (sticker, start, take)
    if end is not None:
        assert end - .15 <= take["end"] <= end + .35, (sticker, end, take)


async def match_verses(page, mode):
    # A wrong tap must not skip a verse. A single correct tap should work even without a drag.
    await button(page, "听诗找画" if mode == "find" else "贴回画里").tap()
    for index, sticker in enumerate(JIANGNAN_STICKERS):
        turn = page.locator(f'.sticker-garden[data-activity="{mode}"][data-verse="{index}"]')
        choices = turn.locator(".garden-choices button")
        await expect(choices).to_have_count(2, timeout=18_000)
        right = turn.locator(f'.garden-choices button[data-sticker="{sticker}"]')
        await expect(right).to_be_enabled(timeout=15_000)
        if index == 0:
            wrong = turn.locator(f'.garden-choices button:not([data-sticker="{sticker}"])')
            before = await page.evaluate("readings.length")
            await wrong.tap()
            await expect(wrong).to_be_disabled()
            retry = "garden_retry.mp3" if mode == "find" else "garden_place_retry.mp3"
            await page.wait_for_function("([i,file])=>readings.slice(i).some(r=>r.url.endsWith(file)&&r.samples.length)",
                                         arg=[before, retry])
        before = await page.evaluate("readings.length")
        await right.tap()
    await expect(button(page, "停止朗读")).to_be_visible(timeout=18_000)
    await verified_take(page, before, "jiangnan_full_v2.mp3", JIANGNAN, CUES["jiangnan_full_v2"], JIANGNAN_STICKERS)
    await expect(button(page, "听全诗")).to_be_visible(timeout=9000)
    print("PASS", mode, "one verse per turn, retry and continuous whole-poem reward", flush=True)


async def album(browser, base, official):
    async with await context_for(browser, legacy=True, offline=not official) as context:
        page = await context.new_page()
        await page.goto(base + "?view=garden")
        await expect(page.locator(".garden-token[data-sticker]")).to_have_count(4)
        await expect(button(page, "画中的山中人家")).to_have_count(1)
        await button(page, "上一首诗画").tap()
        await expect(page.locator(".garden-token[data-sticker]")).to_have_count(7)
        assert await page.locator(".garden-token[data-sticker]").evaluate_all(
            "items=>items.map(el=>el.dataset.sticker)") == JIANGNAN_STICKERS
        # One lesson action opens two verses, which must be separate clips in the album.
        for index in (0, 1):
            start = OFFICIAL[index] if official else CUES["jiangnan_1"][index]
            end = [16.47, 20.32][index] if official else [CUES["jiangnan_1"][1], None][index]
            await listen_to_sticker(page, JIANGNAN_STICKERS[index], JIANGNAN[index],
                                    "cnvod.cnr.cn" if official else "jiangnan_1.mp3", start, end,
                                    on_picture=index == 1)

        n = await page.evaluate("readings.length")
        await button(page, "听全诗").tap()
        await page.wait_for_function("readings.at(-1).samples.some(s=>s.line==='江南可采莲，')", timeout=50_000)
        await button(page, "画中的小红鲤").tap()
        await button(page, "碧荷叶").tap()
        suffix = "cnvod.cnr.cn" if official else "jiangnan_full_v2.mp3"
        await verified_take(page, n, suffix, JIANGNAN, OFFICIAL if official else CUES["jiangnan_full_v2"], JIANGNAN_STICKERS)
        assert await page.evaluate("n=>readings.slice(n).length", n) == 1
        await expect(button(page, "听全诗")).to_be_visible(timeout=9000)
        print("PASS separate opening lines and uninterrupted seven-sticker reading",
              "official" if official else "bundled", flush=True)
        if official:
            return
        for mode in ("find", "place"):
            await match_verses(page, mode)
        await button(page, "听全诗").tap()
        await button(page, "下一首诗画").tap()
        await expect(page.locator(".garden-token[data-sticker]")).to_have_count(4)
        await expect(page.locator(".poem-verses [aria-current]")).to_have_count(0)
        state = await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1)")
        assert state["flowerCount"] == 6 and all(old in state["placedStickers"] for old in LEGACY["placedStickers"])
        await page.reload()
        await expect(page.locator(".garden-sticker[data-sticker]")).to_have_count(4)
        await page.evaluate("""() => { const s=JSON.parse(localStorage.gushi_toybox_v1);
          s.unlockedStickers=[];s.placedStickers=[];localStorage.gushi_toybox_v1=JSON.stringify(s); }""")
        await page.reload()
        await button(page, "玩《咏鹅》").tap()
        await expect(page.locator(".poem-byline strong")).to_have_text("咏鹅")
        print("PASS legacy ownership, original layout, page switch, reload and reset", flush=True)


def album_fixtures():
    # Take expectations from the original lesson lines, independent of the sticker playback code.
    script = """
        import { createServer } from 'vite';
        const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
        try {
          const { POEM_LIST, STICKERS } = await server.ssrLoadModule('/src/data/poems.ts');
          const albums = POEM_LIST.map(poem => {
            const verses = poem.lines.flatMap(line => line.verses.map((verse, i) =>
              ({ text: verse.text, key: line.voiceKey, part: i })));
            const ids = poem.rewardStickers;
            if (ids.length !== verses.length || ids.some((id, i) =>
                STICKERS[id].verseIndex !== i || STICKERS[id].poemId !== poem.id)) throw Error(poem.title);
            return { title: poem.title, full: poem.fullVoiceKey, ids, verses };
          });
          console.log(JSON.stringify(albums));
        } finally { await server.close(); }
    """
    output = subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=ROOT, encoding="utf8")
    albums = json.loads(output.strip().splitlines()[-1])
    ids = [i for album in albums for i in album["ids"]]
    assert len(albums) == 15 and len(ids) == len(set(ids)) == 63
    return albums


async def every_sticker(browser, base, album):
    async with await context_for(browser, offline=True) as context:
        # One old sticker grants the rest of the page, even if that installation had no saved layout.
        state = dict(unlockedStickers=album["ids"][:1], settings=dict(limitMinutes=0, bgmEnabled=False))
        await context.add_init_script("localStorage.gushi_toybox_v1=" + json.dumps(json.dumps(state)) + ";")
        page = await context.new_page()
        await page.goto(base + "?view=garden")
        ids = album["ids"]
        await expect(page.locator(".garden-token[data-sticker]")).to_have_count(len(ids))
        for sticker, verse in zip(ids, album["verses"]):
            starts = CUES.get(verse["key"], [0])
            part = verse["part"]
            end = starts[part + 1] if part + 1 < len(starts) else None
            await listen_to_sticker(page, sticker, verse["text"], verse["key"] + ".mp3", starts[part], end)
        # The last previously unheard sticker triggers a single continuous reading without pressing Play.
        full = album["full"]
        await verified_take(page, 0, full + ".mp3", [v["text"] for v in album["verses"]], CUES[full], ids)
        await expect(button(page, "听全诗")).to_be_visible(timeout=9000)
        assert await page.evaluate("file => readings.filter(r=>r.url.endsWith(file)).length", full + ".mp3") == 1
        print("PASS", album["title"], len(ids), "individual stickers and automatic full reading", flush=True)


async def pause_round(browser, base):
    async with await context_for(browser, offline=True) as context:
        page = await context.new_page()
        await page.goto(base + "?view=garden")

        async def background():
            await page.evaluate("""() => {
              Object.defineProperty(document, 'hidden', {value:true, configurable:true});
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            before = await page.evaluate("readings.length")
            await page.wait_for_timeout(1200)
            await page.evaluate("""() => {
              delete document.hidden;
              document.dispatchEvent(new Event('visibilitychange'));
            }""")
            await page.wait_for_timeout(250)
            assert await page.evaluate("readings.length") == before
            assert await page.evaluate("window.allPaused()")

        await button(page, "大白鹅").tap()
        await expect(page.locator(".garden-token .garden-tick")).to_have_count(1)
        await background()
        await expect(page.locator(".garden-token .garden-tick")).to_have_count(1)
        await button(page, "贴回画里").tap()
        await button(page, "大白鹅").tap()
        await expect(page.locator(".garden-stuck")).to_have_count(1)
        await background()
        await expect(page.locator(".garden-stuck")).to_have_count(1)
        await button(page, "接着玩").tap()
        await expect(page.locator(".sticker-garden")).to_have_attribute("data-verse", "1")
        pair = page.locator(".garden-choices button")
        choices = await pair.evaluate_all("els => els.map(el => el.dataset.sticker)")
        await background()
        assert await pair.evaluate_all("els => els.map(el => el.dataset.sticker)") == choices
        await button(page, "唱歌的鹅").tap()
        await expect(page.locator(".sticker-garden")).to_have_attribute("data-verse", "2")
        print("PASS background stops speech and keeps heard stickers, solved and pending rounds", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel", default=None)
    parser.add_argument("--official", action="store_true", help="also check the current broadcaster recording")
    parser.add_argument("--all-poems", action="store_true", help="also tap every verse sticker and verify automatic playback")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        checks = [lesson(browser, args.url), album(browser, args.url, False), pause_round(browser, args.url)]
        if args.official:
            checks.append(album(browser, args.url, True))
        try:
            await asyncio.gather(*checks)
            if args.all_poems:
                albums = album_fixtures()
                for i in range(0, len(albums), 3):
                    await asyncio.gather(*(every_sticker(browser, args.url, item) for item in albums[i:i + 3]))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
