"""Touch, narration and saved-canvas checks for poetry exploration, family theatre and free stickers."""

import argparse
import asyncio
import json

from playwright.async_api import async_playwright, expect
from test_picture_relay import PROBE, fixtures
from test_regressions import MOBILE, ROOT, button

QUIET = "Object.defineProperty(navigator, 'onLine', {get:()=>false});"
SAVE = "JSON.parse(localStorage.gushi_toybox_v1)"


async def drag(page, origin, destination, x=0.5, y=0.5):
    a, b = await origin.bounding_box(), await destination.bounding_box()
    await page.mouse.move(a["x"] + a["width"] * 0.5, a["y"] + a["height"] * 0.5)
    await page.mouse.down()
    await page.mouse.move(b["x"] + b["width"] * x, b["y"] + b["height"] * y, steps=8)
    await page.mouse.up()


async def quiet_poem(browser, base, poem):
    async with await browser.new_context(**MOBILE, reduced_motion="reduce") as ctx:
        await ctx.add_init_script(PROBE)
        p = await ctx.new_page()
        p.set_default_timeout(9000)
        await p.goto(base)
        url = f"{base}?view=explore&poem={poem['id']}&tutu=classroom&sound=off"
        await p.set_content(f'<iframe style="width:100%;height:700px;border:0" src="{url}"></iframe>')
        f = p.frames[-1]
        garden = f.locator(".explore-game")
        dots = f.locator(".explore-dot")
        n = len(poem["verses"])
        await expect(dots).to_have_count(n)
        await button(f, "帮我照一照").tap()
        await expect(f.locator(".guide-lamp")).to_be_visible()
        # Walk the painting backwards. Finding a familiar object twice is not two discoveries.
        await dots.last.tap()
        await dots.last.tap()
        await expect(garden).to_have_attribute("data-found", "1")
        for i in range(n - 2, -1, -1):
            await dots.nth(i).tap()
            await expect(garden).to_have_attribute("data-found", str(n - i))
            await expect(f.locator(".explore-clue span")).to_have_text(poem["verses"][i]["text"])
        await button(f, "连起来看").tap()
        await expect(f.locator(".play-review .poem-verses span")).to_have_text([v["text"] for v in poem["verses"]])
        await button(f, "亲子小剧场").tap()
        puppets = f.locator(".puppet")
        await puppets.last.tap()
        game = f.locator(".theater-game")
        await expect(game).to_have_attribute("data-child", "1")
        await button(f, "换角色").tap()
        await expect(game).to_have_attribute("data-child", "0")
        await drag(p, puppets.first, puppets.last)
        await expect(game).to_have_attribute("data-turn", "0")
        await p.wait_for_timeout(540)
        for i in range(n):
            await expect(f.locator(".theater-cue h2")).to_have_text(poem["verses"][i]["text"])
            await expect(f.locator(".theater-cue p")).to_have_text(poem["scene"]["stops"][i][3])
            active = f.locator(".puppet[data-active=true]")
            await expect(active).to_have_attribute("data-side", str(i % 2))
            await expect(active).to_have_attribute("data-owner", "大人" if i % 2 else "小朋友")
            await active.tap()
            if i == 0:
                await puppets.last.tap()
                await expect(game).to_have_attribute("data-turn", "1")
            await p.wait_for_timeout(545)
        await button(f, "一起演全诗").tap()
        await expect(f.locator(".play-screen")).to_have_attribute("data-review", "finished", timeout=15000)
        await button(f, "换角色再演").tap()
        await expect(game).to_have_attribute("data-child", "1")
        await expect(game).to_have_attribute("data-turn", "0")
        assert await f.evaluate("!plays.length && !micRequests")
        print("PASS quiet", poem["title"], n, "discoveries, both roles and uninterrupted review", flush=True)


async def voice_poem(browser, base, poem, official):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        if not official:
            await ctx.add_init_script(QUIET)
        page = await ctx.new_page()
        page.set_default_timeout(42000)
        await page.goto(base + "?view=explore&poem=" + poem["id"])
        await page.locator(".explore-dot").first.tap()
        await expect(page.locator(".explore-game")).to_have_attribute("data-found", "1")
        await page.wait_for_function("plays.some(p=>p.started && p.end>0)")
        await button(page, "听全诗").tap()
        await expect(page.locator(".play-review .review-heading")).to_be_visible()
        await expect(page.locator(".play-screen")).to_have_attribute("data-review", "finished", timeout=72000)
        await button(page, "亲子小剧场").tap()
        await page.wait_for_function(
            "file=>plays.some(p=>p.file===file && p.started)", arg="cast_" + poem["id"] + ".mp3"
        )
        await page.locator(".puppet").first.tap()
        for i, sticker in enumerate(poem["stickers"]):
            await expect(page.locator(".theater-game")).to_have_attribute("data-turn", str(i))
            await page.wait_for_function(
                "file=>plays.some(p=>p.file===file && p.started)", arg="actout_" + sticker + ".mp3"
            )
            await expect(button(page, "演好啦")).to_be_enabled(timeout=20000)
            await page.locator(".puppet[data-active=true]").tap()
        await expect(page.locator(".play-screen")).to_have_attribute("data-review", "finished", timeout=72000)
        await page.wait_for_function("plays.some(p=>p.file==='stage_again.mp3' && p.started)")
        files = await page.evaluate("plays.filter(p=>p.started).map(p=>p.file)")
        assert files.count("stage_child.mp3") == (len(poem["stickers"]) + 1) // 2
        assert files.count("stage_grown.mp3") == len(poem["stickers"]) // 2
        assert not await page.evaluate("micRequests")
        if official:
            starts = await page.evaluate(
                "u=>plays.filter(p=>p.src===u || (u.includes('.m3u8') && p.src.startsWith('blob:'))).map(p=>p.begin)",
                poem["source"],
            )
            assert len([s for s in starts if s is not None and abs(s - poem["start"]) < 1]) == 2, starts
        else:
            assert files.count(poem["full"] + ".mp3") == 2, files
        print(
            "PASS",
            poem["title"],
            "official" if official else "bundled",
            "child, parent, every action and two full readings",
            flush=True,
        )


async def studio(browser, base):
    async with await browser.new_context(**MOBILE, reduced_motion="reduce") as ctx:
        await ctx.add_init_script(PROBE)
        await ctx.add_init_script(QUIET)
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        await page.goto(base)
        await button(page, "自由贴画").tap()
        paper = page.locator(".free-paper")
        pieces = page.locator(".free-piece")
        await button(page, "贴上大白鹅").tap()
        await button(page, "贴上大白鹅").tap()
        await expect(pieces).to_have_count(2)
        await button(page, "下一首").tap()
        await drag(page, button(page, "贴上小红鲤"), paper, 0.72, 0.7)
        await expect(pieces).to_have_count(3)
        await expect(page.locator(".free-verse")).to_have_text("鱼戏莲叶间。")
        fish = page.locator(".free-piece[data-sticker=red_carp]")
        await drag(page, fish, paper, 0.28, 0.3)
        await page.wait_for_function(SAVE + ".freeBoard.pieces.at(-1).x < 31")
        await page.get_by_role("button", name="画里的大白鹅").first.tap()
        await expect(page.locator(".play-screen")).to_have_attribute("data-poem", "yonge")
        await expect(page.locator(".free-verse")).to_have_text("鹅，鹅，鹅，")
        await page.wait_for_function("plays.at(-1).file==='yonge_1.mp3' && plays.at(-1).started")
        await button(page, "听全诗").tap()
        await expect(page.locator(".free-heading")).to_be_visible()
        await expect(page.locator(".free-piece[data-singing=true]")).to_have_count(2)
        await expect(paper).to_be_visible()
        await fish.tap()
        await expect(page.locator(".play-studio")).to_have_attribute("data-poem", "yonge")
        await expect(page.locator(".play-studio")).to_have_attribute("data-review", "finished")
        await expect(pieces).to_have_count(3)
        await drag(page, fish, button(page, "收起贴纸"))
        await expect(pieces).to_have_count(2)
        await button(page, "撤销").tap()
        await expect(pieces).to_have_count(3)
        await button(page, "换画纸").tap()
        await button(page, "画纸《静夜思》").tap()
        await expect(paper).to_have_attribute("data-paper", "jingyesi")
        saved = await page.evaluate(SAVE)
        assert not saved["unlockedStickers"] and not saved["placedStickers"] and not saved["completedPoems"]
        await page.reload()
        await expect(pieces).to_have_count(3)
        await expect(paper).to_have_attribute("data-paper", "jingyesi")
        assert (await page.evaluate(SAVE))["freeBoard"] == saved["freeBoard"]
        await button(page, "看图选诗").tap()
        await button(page, "选择《山行》").tap()
        await expect(page.locator(".free-pick")).to_have_count(4)
        await button(page, "贴上霜叶画印").tap()
        await expect(pieces).to_have_count(4)
        await button(page, "收起贴纸").tap()
        await expect(pieces).to_have_count(3)
        await page.goto(base + "?view=garden")
        await button(page, "自由贴画").tap()
        await expect(pieces).to_have_count(3)
        await button(page, "返回").tap()
        await expect(page.locator(".sticker-garden")).to_be_visible()
        print(
            "PASS studio mix, copies, precise drag, basket, undo, paper, persistence and album isolation",
            flush=True,
        )


async def heading(browser, base, poem):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        page = await ctx.new_page()
        page.set_default_timeout(30000)
        await page.goto(base)
        await button(page, "听示范").tap()
        dialog = page.locator(".reading-dialog")
        await dialog.locator("select").select_option(poem["id"])
        await button(dialog, "听全诗").tap()
        await page.wait_for_function("plays.at(-1)?.begin!==undefined")
        first = await page.evaluate("plays.at(-1).begin")
        assert abs(first - poem["start"]) < 1, (poem["title"], first)
        await expect(page.locator(".reading-illustration")).to_have_attribute("data-heading", "true")
        await expect(page.locator(".reading-verses [aria-current]")).to_have_count(0)
        await button(dialog, "暂停全诗").tap()
        await button(dialog, "继续听全诗").tap()
        await expect(page.locator(".reading-verses [aria-current]")).to_have_text(
            poem["verses"][0]["text"], timeout=20000
        )
        await button(dialog, "暂停全诗").tap()
        await dialog.get_by_role("checkbox").check()
        before = await page.evaluate("plays.length")
        await button(dialog, "听全诗").tap()
        await page.wait_for_function("n=>plays.length>n && plays.at(-1)?.begin!==undefined", arg=before)
        assert (await page.evaluate("plays.at(-1).begin")) < 1
        await expect(button(dialog, "听全诗")).to_be_visible(timeout=65000)
        duration = await page.evaluate("plays.at(-1).end")
        assert duration > poem["verses"][-1]["end"] + 0.5, duration
        before = await page.evaluate("plays.length")
        await dialog.locator(".reading-verses button").first.tap()
        await page.wait_for_function("n=>plays.length>n && plays.at(-1)?.end>0", arg=before)
        clip = await page.evaluate("plays.at(-1)")
        assert (
            abs(clip["begin"] - poem["verses"][0]["start"]) < 1
            and abs(clip["end"] - poem["verses"][0]["end"]) < 0.8
        ), clip
        print(
            "PASS", poem["title"], "title cue, pause, resume, entire track from zero and single verse", flush=True
        )


async def credits(browser, base, poems):
    local = json.loads((ROOT / "src/data/voiceCues.json").read_text(encoding="utf8"))
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        page = await ctx.new_page()
        await page.goto(base)
        await button(page, "听示范").tap()
        dialog = page.locator(".reading-dialog")
        for poem in poems:
            await dialog.locator("select").select_option(poem["id"])
            prompt = button(dialog, "听诗名和作者")
            auxiliary = poem["creditEnd"] is None
            assert ("辅助" in await prompt.inner_text()) == auxiliary, poem["title"]
            before = await page.evaluate("plays.length")
            await prompt.tap()
            await page.wait_for_function("n => plays.length>n && plays.at(-1)?.end>0", arg=before)
            clip = await page.evaluate("plays.at(-1)")
            if auxiliary:
                assert clip["file"] == poem["full"] + ".mp3", clip
                assert abs(clip["end"] - local[poem["full"]][0]) < 0.3, clip
            else:
                assert abs(clip["begin"] - poem["start"]) < 1, clip
                assert abs(clip["end"] - poem["creditEnd"]) < 0.5 and clip["end"] < poem["verses"][0]["start"], clip
            await expect(dialog.locator(".reading-credit")).to_contain_text("教材示范诵读")
            await expect(dialog.get_by_role("checkbox")).to_be_visible()
            print("PASS", poem["title"], "standalone credit", "auxiliary" if auxiliary else "original", flush=True)


async def catalogue_offline(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        page = await ctx.new_page()
        await page.goto(base)
        await button(page, "课本诵读").wait_for()
        await ctx.set_offline(True)
        await button(page, "课本诵读").tap()
        await expect(page.locator(".rec-index")).to_be_visible()
        await button(page, "回首页").tap()
        await expect(button(page, "自由贴画")).to_be_visible()
        print("PASS opening catalogue after losing connection", flush=True)


async def two_hands(browser, base):
    async with await browser.new_context(**MOBILE, reduced_motion="reduce") as ctx:
        await ctx.add_init_script(PROBE)
        await ctx.add_init_script(QUIET)
        page = await ctx.new_page()
        await page.goto(base + "?view=theater&poem=jiangnan")
        await button(page, "我演小鱼").tap()
        game = page.locator(".theater-game")
        await expect(game).to_have_attribute("data-child", "0")
        points = await page.locator(".puppet").evaluate_all("""
          els=>els.map((el,id)=>{
            const r=el.getBoundingClientRect();
            return {x:r.left+r.width/2,y:r.top+r.height/2,id};
          })""")
        cdp = await ctx.new_cdp_session(page)

        async def fingers(kind, touches):
            await cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": touches})

        await fingers("touchStart", points[:1])
        await fingers("touchStart", points)
        for step in range(1, 7):
            await fingers(
                "touchMove",
                [{**pt, "x": pt["x"] + (10 if pt["id"] else -10) * step, "y": pt["y"] - step * 4} for pt in points],
            )
        await expect(page.locator(".puppet[data-held]")).to_have_count(2)
        await fingers("touchEnd", [])
        await expect(page.locator(".puppet[data-held]")).to_have_count(0)
        await expect(game).to_have_attribute("data-turn", "0")
        await page.evaluate("""()=>{
          Object.defineProperty(document,'hidden',{value:true,configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        await page.wait_for_timeout(350)
        await page.evaluate("()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))}")
        n = await page.evaluate("plays.length")
        await page.wait_for_timeout(1500)
        assert await page.evaluate("plays.length") == n
        await button(page, "接着玩").tap()
        await expect(game).to_have_attribute("data-turn", "0")
        await page.wait_for_function("plays.at(-1).file==='actout_lotus_boat.mp3' && plays.at(-1).started")
        await button(page, "返回").tap()
        n = await page.evaluate("plays.length")
        await page.wait_for_timeout(1800)
        assert await page.evaluate("plays.length") == n
        print("PASS two hands, interrupted performance, same turn and cancellation on return", flush=True)


async def shared_canvas(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(QUIET)
        first, second = await ctx.new_page(), await ctx.new_page()
        await first.goto(base + "?view=studio&poem=yonge")
        await button(first, "贴上大白鹅").tap()
        await expect(first.locator(".free-piece")).to_have_count(1)
        await second.goto(base + "?view=studio&poem=chunxiao")
        await button(second, "贴上落花").tap()
        await expect(first.locator(".free-piece")).to_have_count(2)
        await expect(button(first, "撤销")).to_be_disabled()
        await asyncio.gather(button(first, "贴上红脚掌").tap(), button(second, "贴上小黄鹂").tap())
        for tab in (first, second):
            await expect(tab.locator(".free-piece")).to_have_count(4)
        await second.evaluate("localStorage.removeItem('gushi_toybox_v1')")
        await expect(first.locator(".free-piece")).to_have_count(0)
        await expect(button(first, "撤销")).to_be_disabled()
        print("PASS concurrent canvases and undo isolation after an external reset", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel")
    parser.add_argument("--all-poems", action="store_true")
    parser.add_argument("--official", action="store_true")
    args = parser.parse_args()
    poems = fixtures()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        try:
            tests = [
                studio(browser, args.url),
                voice_poem(browser, args.url, poems[0], args.official),
                catalogue_offline(browser, args.url),
            ]
            if args.official:
                tests += [heading(browser, args.url, poems[i]) for i in [0, 2]]
                tests.append(credits(browser, args.url, poems if args.all_poems else poems[:3]))
            await asyncio.gather(*tests)
            await asyncio.gather(two_hands(browser, args.url), shared_canvas(browser, args.url))
            sample = poems if args.all_poems else poems[:2]
            for i in range(0, len(sample), 4):
                await asyncio.gather(*(quiet_poem(browser, args.url, p) for p in sample[i : i + 4]))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
