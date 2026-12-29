"""Use a real mouse pointer and keyboard in the desktop game or the surrounding Tutu classroom."""

import argparse
import asyncio
import os
from pathlib import Path

from playwright.async_api import async_playwright, expect
from test_picture_relay import PROBE, fixtures
from test_poetry_play import drag
from test_regressions import button

STATE = "JSON.parse(localStorage.gushi_toybox_v1).freeBoard.pieces"
SETUP = """
quiet=>{
  if(window!==top)return;
  const pins=Object.fromEntries(['home','school','grand','mall','market'].map(k=>[k,{point:[195,180],confirmed:true}]));
  localStorage.setItem('tutu-neighborhood.atlas.1',JSON.stringify({
    version:1,last:'demo',maps:{demo:pins},sound:!quiet,life:{diary:[],bag:{}}
  }));
}"""
SIZES = [
    (1440, 900),
    (1366, 768),
    (1280, 720),
    (1920, 1080),
    (1024, 768),
    (1024, 600),
    (960, 540),
    (800, 600),
    (854, 480),
    (1536, 864),
    (1600, 1000),
    (2560, 1080),
]


async def enter(page, args):
    await page.goto(args.host or args.url, wait_until="domcontentloaded", timeout=60000)
    if not args.host:
        return page
    await button(page, "出发").click()
    await page.locator("[data-action=go][data-place=school]").click()
    await page.locator('#room-surface[data-part="0"] canvas[aria-label]').wait_for()
    await expect(button(page, "背古诗")).to_be_enabled(timeout=25000)
    await page.wait_for_timeout(1800)
    for frame in page.frames[1:]:
        if "tutu=classroom" in frame.url:
            assert await frame.evaluate("!plays.length && !micRequests"), "Sound during preload"
    await button(page, "背古诗").click()
    await page.locator("dialog[open] iframe:not([inert])").wait_for()
    await page.locator(".classroom-sound:enabled").wait_for()
    frame = next(f for f in page.frames if "tutu=classroom" in f.url)
    await frame.locator(".poem-header").wait_for()
    await button(page, "更多古诗").click()
    return frame


async def desktop(browser, args, quiet):
    tag = "quiet" if quiet else "sound"
    async with await browser.new_context(viewport={"width": 1440, "height": 900}, locale="zh-CN") as context:
        await context.add_init_script(PROBE)
        if args.host:
            await context.add_init_script("(" + SETUP + ")(" + str(quiet).lower() + ")")
        if not args.official:
            await context.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await context.new_page()
        page.set_default_timeout(35000)
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        frame = await enter(page, args)
        await frame.locator(".library-home").wait_for()
        document = await frame.locator("html").element_handle()
        assert await frame.evaluate("matchMedia('(hover:hover) and (pointer:fine)').matches")

        async def shot(name):
            if args.output:
                await page.wait_for_timeout(400)
                await page.screenshot(path=args.output / f"{args.channel}-{tag}-{name}.png")

        async def fit(name, selectors):
            sizes = SIZES if args.resize else [SIZES[0]]
            bad = []
            for width, height in sizes:
                await page.set_viewport_size({"width": width, "height": height})
                await page.wait_for_timeout(155)
                result = await frame.evaluate(
                    """selectors=>Array.from(document.querySelectorAll(selectors)).filter(el=>{
                  let r=el.getBoundingClientRect();
                  if(!r.width||!r.height||getComputedStyle(el).visibility==='hidden')return false;
                  let hits=el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
                  return !hits||r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1;
                }).map(el=>el.ariaLabel||el.className||el.innerText)""",
                    selectors,
                )
                if result:
                    bad.append((width, height, result))
                    await shot(f"overflow-{name}-{width}")
            await page.set_viewport_size({"width": 1440, "height": 900})
            await page.wait_for_timeout(250)
            if bad:
                print("LAYOUT", name, bad, flush=True)
                errors.extend(bad)

        async def heard(file):
            if not quiet:
                await frame.wait_for_function("file=>plays.some(p=>p.file===file+'.mp3' && p.started)", arg=file)

        await fit(
            "home", ".play-entries button,.home-relay,.library-read,.library-tools button,.library-grades button"
        )
        await shot("home")
        await button(frame, "诗境探索").click()
        await heard("explore_mouse")
        await fit("explore", ".play-top button,.explore-dot,.explore-collection button,.explore-actions button")
        box = await frame.locator(".explore-map").bounding_box()
        await page.mouse.move(box["x"] + box["width"] * 0.31, box["y"] + box["height"] * 0.3)
        await expect(frame.locator(".explore-lens")).to_be_visible()
        await expect(frame.locator(".explore-game")).to_have_attribute("data-found", "0")
        await shot("lens")
        await frame.locator(".explore-dot").first.click()
        await expect(frame.locator(".explore-game")).to_have_attribute("data-found", "1")
        if not quiet:
            await expect(frame.locator(".explore-clue span")).to_have_text("鹅，鹅，鹅，", timeout=20000)
        await button(frame, "返回").click()
        await button(frame, "亲子小剧场").click()
        await button(frame, "看图选诗").click()
        await button(frame, "选择《江南》").click()
        await heard("cast_jiangnan")
        await shot("cast")
        await button(frame, "我演小鱼").click()
        await heard("actout_lotus_boat")
        await expect(button(frame, "演好啦")).to_be_enabled(timeout=40000)
        puppets = frame.locator(".puppet")
        await drag(page, puppets.first, puppets.last)
        game = frame.locator(".theater-game")
        await expect(game).to_have_attribute("data-turn", "0")
        await fit("show", ".play-top button,.puppet,.theater-book button")
        await shot("theater")
        await page.keyboard.press("Space")
        await expect(game).to_have_attribute("data-turn", "1")
        await button(frame, "换角色").click()
        await expect(game).to_have_attribute("data-child", "1")
        await expect(button(frame, "演好啦")).to_be_enabled(timeout=40000)
        await page.wait_for_timeout(560)
        await page.keyboard.press("Space")
        await expect(game).to_have_attribute("data-turn", "2")
        if args.host:
            await button(page, "百宝园").click()
            await frame.locator(".garden-studio").wait_for()
        else:
            await button(frame, "返回").click()
        await button(frame, "自由贴画").click()
        await heard("studio_mouse")
        await expect(frame.locator(".free-sources button[aria-pressed]")).to_have_count(5)
        await button(frame, "贴上大白鹅").click()
        items = frame.locator(".free-piece")
        await expect(items).to_have_count(1)
        paper = frame.locator(".free-paper")
        rect = await paper.bounding_box()
        x, y = rect["x"] + 0.24 * rect["width"], rect["y"] + 0.52 * rect["height"]
        await page.mouse.move(x, y)
        await expect(frame.locator(".free-preview")).to_be_visible()
        await page.mouse.click(x, y)
        await frame.wait_for_function(STATE + ".length===1 && Math.abs(" + STATE + "[0].x-24)<1")
        await button(frame, "换成《江南》的贴纸").click()
        await drag(page, button(frame, "贴上小红鲤"), paper, 0.68, 0.69)
        await expect(items).to_have_count(2)
        await expect(frame.locator(".free-verse")).to_have_text("鱼戏莲叶间。")
        await button(frame, "换成《春晓》的贴纸").click()
        await button(frame, "贴上小黄鹂").click()
        await expect(items).to_have_count(3)
        await page.keyboard.press("Control+z")
        await expect(items).to_have_count(2)
        await drag(page, button(frame, "贴上小黄鹂"), paper, 0.48, 0.22)
        await expect(items).to_have_count(3)
        await button(frame, "下一组贴纸").click()
        await expect(frame.locator(".play-studio")).to_have_attribute("data-poem", "dengquelou")
        await button(frame, "上一组贴纸").click()
        await button(frame, "换成《江南》的贴纸").click()
        await fit("studio", ".play-top button,.free-pick,.free-piece,.free-tools button,.free-sources button")
        await shot("studio")
        await button(frame, "画里的大白鹅").click()
        await expect(frame.locator(".play-studio")).to_have_attribute("data-poem", "yonge")
        await button(frame, "看全诗" if quiet else "听全诗").click()
        await expect(frame.locator(".free-piece[data-singing=true]")).to_have_count(1, timeout=35000)
        await expect(paper).to_be_visible()
        await shot("poem")
        await expect(frame.locator(".play-screen")).to_have_attribute("data-review", "finished", timeout=45000)
        assert not await frame.evaluate("micRequests")
        if quiet:
            assert not await frame.evaluate("plays.length")
        if args.host:
            await button(page, "咏鹅").click()
            await frame.locator(".poem-header").wait_for()
            assert await document.evaluate("el=>el.isConnected && el===document.documentElement")
            await button(page, "回教室").click()
            await page.locator(".visiting-game").wait_for(state="detached")
        assert not errors, errors
        print(
            "PASS",
            args.channel,
            tag,
            "classroom" if args.host else "standalone",
            "mouse, keyboard, canvas, playback, sizes",
            len(SIZES) if args.resize else 1,
            flush=True,
        )


async def all_poems(browser, base):
    """Exercise every hit area with a mouse, including the seven objects in 江南."""
    poems = fixtures()
    async with await browser.new_context(viewport={"width": 1280, "height": 720}) as context:
        await context.add_init_script(PROBE)
        page = await context.new_page()
        page.set_default_timeout(10000)
        await page.goto(base)
        await page.set_content(
            f'<body style="margin:0"><iframe style="border:0;width:100vw;height:100vh" '
            f'src="{base}?view=explore&poem=yonge&tutu=classroom&sound=off"></iframe>'
        )
        frame = page.frames[-1]
        for i, poem in enumerate(poems):
            if i:
                await button(frame, "下一首").click()
            await expect(frame.locator(".play-screen")).to_have_attribute("data-poem", poem["id"])
            for index, verse in enumerate(poem["verses"]):
                dot = frame.locator(".explore-dot").nth(index)
                await dot.hover()
                await expect(frame.locator(".lens-glass")).to_be_visible()
                await dot.click()
                await expect(dot).to_have_attribute("data-seen", "true")
                await expect(frame.locator(".explore-clue span")).to_have_text(verse["text"])
            await expect(button(frame, "连起来看")).to_be_visible()
        await button(frame, "返回").click()
        await button(frame, "一年级").click()
        await button(frame, "自由贴画").click()
        count = 0
        for i, poem in enumerate(poems):
            if i and i % 5 == 0:
                await button(frame, "下一组贴纸").click()
            await button(frame, "换成《" + poem["title"] + "》的贴纸").click()
            await expect(frame.locator(".play-screen")).to_have_attribute("data-poem", poem["id"])
            for sticker in poem["stickers"]:
                await frame.locator('.free-pick[data-sticker="' + sticker + '"]').click()
                count += 1
                await expect(frame.locator(".free-piece")).to_have_count(count)
        placed = await frame.evaluate(STATE + ".map(p=>p.stickerId)")
        assert len(set(placed)) == count == 63
        assert not await frame.evaluate("plays.length || micRequests")
        print("PASS all 63 desktop discoveries and all 63 stickers across 15 albums on one canvas", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--host", help="Test the simulator's real embedded game instead of the standalone URL")
    parser.add_argument("--channel", default="msedge")
    parser.add_argument("--output", type=Path)
    parser.add_argument("--resize", action="store_true")
    parser.add_argument("--all-poems", action="store_true")
    parser.add_argument("--official", action="store_true")
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(exist_ok=True, parents=True)
    async with async_playwright() as pw:
        opts = {}
        if os.getenv("HTTPS_PROXY"):
            opts["proxy"] = {"server": os.getenv("HTTPS_PROXY"), "bypass": "localhost,127.0.0.1"}
        browser = await pw.chromium.launch(
            channel=args.channel, args=["--enable-unsafe-swiftshader", "--disable-quic"], **opts
        )
        try:
            # One Phaser classroom at a time, just as it runs on the family computer.
            for quiet in [True, False] if args.host else [False]:
                await desktop(browser, args, quiet)
            if args.all_poems:
                await all_poems(browser, args.url)
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
