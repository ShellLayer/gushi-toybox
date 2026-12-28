"""Test the picture relay with the real game, including a quiet classroom and interrupted turns."""
import argparse
import asyncio
import json
from pathlib import Path
import subprocess

from playwright.async_api import async_playwright, expect
from test_regressions import MOBILE, button

ROOT = Path(__file__).resolve().parents[1]

PROBE = """
window.plays = []; window.micRequests = 0;
if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
  window.micRequests++;
  throw new DOMException("No recording in a picture relay", "NotAllowedError");
};
const play = HTMLMediaElement.prototype.play;
const pause = HTMLMediaElement.prototype.pause;
const recordings = new WeakMap();
HTMLMediaElement.prototype.play = function () {
  const record = {src:this.src, file:this.src.split('/').pop(), started:false};
  recordings.set(this,record);
  window.plays.push(record);
  this.playbackRate = 3;
  const listen = () => {
    if (recordings.get(this) !== record || record.end !== undefined) return;
    if (record.started && !this.muted && !this.seeking && !this.paused && this.readyState >= 2) {
      record.begin = this.currentTime;
      return;
    }
    requestAnimationFrame(listen);
  };
  requestAnimationFrame(listen);
  this.addEventListener('playing', () => {record.started=true}, {once:true});
  return play.call(this);
};
// The player reuses its element. The queued pause event can land after the next source is loaded.
HTMLMediaElement.prototype.pause = function() {
  const record = recordings.get(this);
  if (record?.started && record.end === undefined) record.end = this.currentTime;
  return pause.call(this);
};
window.lines=[];
new MutationObserver(()=>{
  const el = document.querySelector('.relay-summary [aria-current=true]');
  if (el && el.textContent !== window.lines.at(-1)) window.lines.push(el.textContent);
}).observe(document,{subtree:true,attributes:true,attributeFilter:['aria-current'],childList:true});
"""


def fixtures():
    script = """
        import {createServer} from 'vite';
        const server = await createServer({server:{middlewareMode:true,hmr:false,ws:false},appType:'custom'});
        try {
          const { POEM_LIST, titleStarts, creditEnds, TEXTBOOK_CLIPS } = await server.ssrLoadModule('/src/data/poems.ts');
          const { LIBRARY, recording } = await server.ssrLoadModule('/src/data/library.ts');
          const { scenes } = await server.ssrLoadModule('/src/data/poetryPlay.ts');
          const { VOICE_MANIFEST, replyIndices } = await server.ssrLoadModule('/src/data/voiceManifest.ts');
          console.log(JSON.stringify(POEM_LIST.map(p=>{
            const verses = p.lines.flatMap(line=>line.verses.map(v=>({ ...v, key:line.voiceKey })));
            const replies = replyIndices(p.id);
            for (const i of replies) {
              const cue = VOICE_MANIFEST['relay_'+p.id+'_'+i];
              if (cue!==verses[i].text.slice(0,-2)+'……') throw Error(p.title+' cue '+i);
            }
            if (replies.at(-1)!==verses.length-1) throw Error('Missing last verse');
            const start = titleStarts[p.id];
            const lib = recording(LIBRARY.find(e=>e.gameId===p.id));
            if (!(start>0 && start<verses[0].start) || lib.start!==start ||
                TEXTBOOK_CLIPS.get(p.fullVoiceKey).start!==start) throw Error(p.title+' title cue');
            const scene = scenes[p.id];
            if (scene.stops.length!==verses.length || !scene.stops.every((s,i)=>
                VOICE_MANIFEST['find_'+p.rewardStickers[i]]===s[2] &&
                VOICE_MANIFEST['actout_'+p.rewardStickers[i]].includes(s[3]))) throw Error(p.title+' missing stop');
            return {id:p.id, title:p.title, full:p.fullVoiceKey, source:p.readingAudio, stickers:p.rewardStickers,
                    verses, replies, start, scene, creditEnd:creditEnds[p.id]};
          })));
        } finally {await server.close()}
    """
    output = subprocess.check_output(["node", "--input-type=module", "-e", script], cwd=ROOT, encoding="utf8")
    return json.loads(output.strip().splitlines()[-1])


async def wait_phase(page, phase):
    await expect(page.locator(".picture-relay")).to_have_attribute("data-phase", phase, timeout=45_000)


async def play_poem(browser, base, poem, official):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        if not official:
            await ctx.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await ctx.new_page()
        requested = set()
        page.on("request", lambda req: requested.add(req.url))
        await page.goto(base + "?view=relay&poem=" + poem["id"])
        await button(page, "开始接诗").tap()
        expected = []
        first = 0
        for i, target in enumerate(poem["replies"]):
            if i:
                await button(page, "下一轮").tap()
            await wait_phase(page, "turn")
            text = poem["verses"][target]["text"]
            await expect(page.locator(".relay-reply")).to_have_text(text[:-2] + "……")
            await expect(page.locator(".relay-answer")).to_have_attribute("data-sticker", poem["stickers"][target])
            if i == 0 and poem["id"] == "yonge":
                await page.wait_for_timeout(1000)
                await wait_phase(page, "turn")
            expected.extend(v["key"] + ".mp3" for v in poem["verses"][first:target])
            expected += [f"relay_{poem['id']}_{target}.mp3", poem["verses"][target]["key"] + ".mp3"]
            first = target + 1
            await button(page, "揭晓下句").tap()
            if i < len(poem["replies"]) - 1:
                await wait_phase(page, "next")
                await expect(page.locator(".relay-reply")).to_have_text(text)
        await wait_phase(page, "end")
        assert await page.evaluate("lines") == [v["text"] for v in poem["verses"]], poem
        await page.wait_for_function("name=>plays.some(p=>p.started && p.file===name)", arg="act_"+poem["id"]+".mp3")
        assert await page.evaluate("micRequests") == 0
        files = await page.evaluate("plays.filter(p=>p.started).map(p=>p.file)")
        if official:
            # HLS.js plays a MediaSource URL. Verify its actual playlist request and the verse endpoints.
            assert poem["source"] in requested, (poem["title"], files)
            audio = await page.evaluate("""url=>plays.filter(p=>p.started &&
                (p.src===url || (url.includes('.m3u8') && p.src.startsWith('blob:'))))""", poem["source"])
            assert len(audio) == len(poem["verses"]) + 1, (poem["title"], files)
            full = {"start": poem["start"], "end": poem["verses"][-1]["end"]}
            for clip, verse in zip(audio, poem["verses"] + [full]):
                assert -.12 <= clip["begin"] - verse["start"] < 1, (poem["title"], clip, verse)
                assert abs(clip["end"] - verse["end"]) < .8, (poem["title"], clip, verse)
        else:
            actual = [f for f in files if f not in ("relay_word.mp3", "relay_next.mp3") and not f.startswith("act_")]
            assert actual == expected + [poem["full"] + ".mp3"], (actual, expected)
        await button(page, "再接一遍").tap()
        await button(page, "返回选诗").tap()
        await expect(page.locator(".library-home")).to_be_visible()
        assert await page.evaluate("!JSON.parse(localStorage.gushi_toybox_v1 || '{}').flowerCount")
        print("PASS", poem["title"], "original" if official else "bundled", len(expected), flush=True)


async def interruption_and_switch(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        await ctx.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await ctx.new_page()
        await page.goto(base)
        await button(page, "看图接诗").tap()
        await button(page, "接一整句").tap()
        await button(page, "一起开始").tap()
        await wait_phase(page, "turn")
        await expect(page.locator(".relay-reply")).to_have_text("……")
        assert not await page.evaluate("plays.some(t=>t.file==='relay_yonge_1.mp3')")
        await button(page, "听下句").tap()
        await wait_phase(page, "next")
        await button(page, "下一轮").tap()
        await page.evaluate("""()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));}""")
        await page.wait_for_timeout(1400)
        await page.evaluate("()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}")
        await button(page, "接着玩").tap()
        await wait_phase(page, "turn")
        await button(page, "听下句").tap()
        await wait_phase(page, "full")
        await button(page, "停止全诗").tap()
        await wait_phase(page, "next")
        await expect(page.locator(".relay-reply")).to_have_text("红掌拨清波。")
        await button(page, "下一首").tap()
        await wait_phase(page, "ready")
        await expect(page.locator(".relay-top h1")).to_have_text("江南")
        await expect(button(page, "接一整句")).to_have_attribute("aria-pressed", "true")
        await button(page, "返回选诗").tap()
        await button(page, "听示范").tap()
        dialog = page.get_by_role("dialog")
        await dialog.get_by_role("combobox").select_option("chunxiao")
        await button(dialog, "看图接诗").tap()
        await expect(page.locator(".relay-top h1")).to_have_text("春晓")
        await button(page, "听全诗").tap()
        await button(page, "停止全诗").tap()
        await wait_phase(page, "ready")
        await page.goto(base + "?view=relay&poem=shanxing")
        await button(page, "返回选诗").tap()
        await expect(button(page, "三年级")).to_have_attribute("aria-pressed", "true")
        await page.goto(base + "?poem=chunxiao")
        for _ in range(3):
            if not await button(page, "擦开窗雾").count():
                break
            await button(page, "擦开窗雾").tap()
        await expect(button(page, "擦开窗雾")).to_have_count(0)
        print("PASS line mode, resume, switch, reading dialog, stop and mist taps", flush=True)


async def preload(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        page = await ctx.new_page()
        await page.goto(base)
        await page.set_content(f'<iframe style="position:fixed;left:-9999px;top:0;width:390px;height:640px" '
                               f'src="{base}?tutu=classroom&poem=yonge&sound=on"></iframe>')
        frame = page.frames[-1]
        await frame.locator("html.tutu-classroom").wait_for(state="attached")
        await page.wait_for_timeout(500)
        assert await frame.evaluate("!plays.length && !micRequests")
        await expect(frame.locator(".poem-header")).to_have_count(0)
        await page.locator("iframe").evaluate("el => el.style.left = '0'")
        await expect(frame.locator(".poem-header")).to_be_visible()
        await frame.wait_for_function("plays.some(p=>p.file==='yonge_intro.mp3')")
        print("PASS preloaded classroom waits until visible", flush=True)


async def quiet(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        page = await ctx.new_page()
        await page.goto(base)
        await page.set_content(f'<iframe style="border:none;width:100%;height:690px" src="{base}?view=relay&poem=yonge&tutu=classroom&sound=off"></iframe>')
        frame = page.frame_locator("iframe")
        await button(frame, "一起开始").tap()
        for _ in range(2):
            await button(frame, "揭晓下句").tap()
            await wait_phase(frame, "next")
            if await button(frame, "下一轮").count():
                await button(frame, "下一轮").tap()
        await button(frame, "看全诗").tap()
        await wait_phase(frame, "end")
        assert await page.frames[-1].evaluate("!plays.length && !micRequests && lines.length===4")
        print("PASS quiet classroom", flush=True)


async def toggle_sound(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        await ctx.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await ctx.new_page()
        await page.goto(base)
        await page.set_content(f'<iframe style="width:100%;height:690px" '
                               f'src="{base}?view=relay&poem=yonge&tutu=classroom&sound=off"></iframe>')
        frame = page.frames[-1]
        await wait_phase(frame, "ready")

        async def message(kind, enabled):
            await page.locator("iframe").evaluate(
                "(el, data) => el.contentWindow.postMessage(data, location.origin)",
                {"type": "tutu:" + kind, "enabled": enabled})

        await message("open-classroom", True)
        await button(frame, "一起开始").tap()
        await wait_phase(frame, "turn")
        await message("classroom-sound", True)
        await button(frame, "听下句").tap()
        await wait_phase(frame, "answer")
        await message("classroom-sound", False)
        await expect(button(frame, "接着玩")).to_be_visible()
        await wait_phase(frame, "answer")
        await message("classroom-sound", True)
        await button(frame, "接着玩").tap()
        await wait_phase(frame, "next")
        assert await frame.evaluate("plays.some(p=>p.file==='yonge_2.mp3' && p.started)")
        print("PASS classroom sound switch preserves the pending answer", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel")
    parser.add_argument("--official", action="store_true")
    parser.add_argument("--all-poems", action="store_true")
    args = parser.parse_args()
    poems = fixtures()
    if not args.all_poems:
        poems = poems[:2]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        try:
            await asyncio.gather(interruption_and_switch(browser, args.url), quiet(browser, args.url),
                                 preload(browser, args.url), toggle_sound(browser, args.url))
            for i in range(0, len(poems), 3):
                await asyncio.gather(*(play_poem(browser, args.url, p, args.official) for p in poems[i:i+3]))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
