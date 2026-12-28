"""Touch, narration and saved-canvas checks for poetry exploration, family theatre and free stickers."""
import argparse
import asyncio
from playwright.async_api import async_playwright, expect

from test_picture_relay import fixtures, PROBE
from test_regressions import button, MOBILE

QUIET = "Object.defineProperty(navigator, 'onLine', {get:()=>false});"
SAVE = "JSON.parse(localStorage.gushi_toybox_v1)"


async def drag(page, origin, destination, x=.5, y=.5):
    a, b = await origin.bounding_box(), await destination.bounding_box()
    await page.mouse.move(a["x"] + a["width"] * .5, a["y"] + a["height"] * .5)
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
        for i in range(n-2, -1, -1):
            await dots.nth(i).tap()
            await expect(garden).to_have_attribute("data-found", str(n-i))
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
        await page.goto(base + '?view=explore&poem=' + poem['id'])
        await page.locator('.explore-dot').first.tap()
        await expect(page.locator('.explore-game')).to_have_attribute('data-found', '1')
        await page.wait_for_function("plays.some(p=>p.started && p.end>0)")
        await button(page, "听全诗").tap()
        await expect(page.locator(".play-review .review-heading")).to_be_visible()
        await expect(page.locator(".play-screen")).to_have_attribute("data-review", "finished",timeout=72000)
        await button(page, "亲子小剧场").tap()
        await page.wait_for_function("file=>plays.some(p=>p.file===file && p.started)",arg="cast_"+poem['id']+".mp3")
        await page.locator(".puppet").first.tap()
        for i, sticker in enumerate(poem["stickers"]):
            await expect(page.locator(".theater-game")).to_have_attribute("data-turn", str(i))
            await page.wait_for_function("file=>plays.some(p=>p.file===file && p.started)",arg="actout_"+sticker+".mp3")
            await expect(button(page, "演好啦")).to_be_enabled(timeout=20000)
            await page.locator(".puppet[data-active=true]").tap()
        await expect(page.locator(".play-screen")).to_have_attribute("data-review", "finished",timeout=72000)
        await page.wait_for_function("plays.some(p=>p.file==='stage_again.mp3' && p.started)")
        files = await page.evaluate("plays.filter(p=>p.started).map(p=>p.file)")
        assert files.count('stage_child.mp3') == (len(poem['stickers']) + 1)//2
        assert files.count('stage_grown.mp3') == len(poem['stickers'])//2
        assert not await page.evaluate('micRequests')
        if official:
            starts = await page.evaluate("u=>plays.filter(p=>p.src===u || (u.includes('.m3u8') && p.src.startsWith('blob:'))).map(p=>p.begin)",poem['source'])
            assert len([s for s in starts if s is not None and abs(s-poem["start"])<1])==2, starts
        else:
            assert files.count(poem["full"]+".mp3")==2,files
        print('PASS',poem['title'], 'official' if official else 'bundled', 'child, parent, every action and two full readings',flush=True)


async def studio(browser, base):
    async with await browser.new_context(**MOBILE, reduced_motion='reduce') as ctx:
        await ctx.add_init_script(PROBE)
        await ctx.add_init_script(QUIET)
        page = await ctx.new_page()
        page.set_default_timeout(12000)
        await page.goto(base)
        await button(page, '自由贴画').tap()
        paper = page.locator('.free-paper')
        pieces = page.locator('.free-piece')
        await button(page, '贴上大白鹅').tap()
        await button(page, '贴上大白鹅').tap()
        await expect(pieces).to_have_count(2)
        await button(page, '下一首').tap()
        await drag(page, button(page,'贴上小红鲤'),paper,.72,.7)
        await expect(pieces).to_have_count(3)
        await expect(page.locator('.free-verse')).to_have_text('鱼戏莲叶间。')
        fish = page.locator('.free-piece[data-sticker=red_carp]')
        await drag(page,fish,paper,.28,.3)
        await page.wait_for_function(SAVE+'.freeBoard.pieces.at(-1).x < 31')
        await page.get_by_role('button', name='画里的大白鹅').first.tap()
        await expect(page.locator('.play-screen')).to_have_attribute('data-poem','yonge')
        await expect(page.locator('.free-verse')).to_have_text('鹅，鹅，鹅，')
        await page.wait_for_function("plays.at(-1).file==='yonge_1.mp3' && plays.at(-1).started")
        await button(page,'听全诗').tap()
        await expect(page.locator('.free-heading')).to_be_visible()
        await expect(page.locator('.free-piece[data-singing=true]')).to_have_count(2)
        await expect(paper).to_be_visible()
        await fish.tap()
        await expect(page.locator('.play-studio')).to_have_attribute('data-poem','yonge')
        await expect(page.locator('.play-studio')).to_have_attribute('data-review','finished')
        await expect(pieces).to_have_count(3)
        await drag(page,fish,button(page,'收起贴纸'))
        await expect(pieces).to_have_count(2)
        await button(page,'撤销').tap()
        await expect(pieces).to_have_count(3)
        await button(page,'换画纸').tap()
        await button(page,'画纸《静夜思》').tap()
        await expect(paper).to_have_attribute('data-paper','jingyesi')
        saved=await page.evaluate(SAVE)
        assert not saved['unlockedStickers'] and not saved['placedStickers'] and not saved['completedPoems']
        await page.reload()
        await expect(pieces).to_have_count(3)
        await expect(paper).to_have_attribute('data-paper','jingyesi')
        assert (await page.evaluate(SAVE))['freeBoard']==saved['freeBoard']
        await button(page,'看图选诗').tap()
        await button(page,'选择《山行》').tap()
        await expect(page.locator('.free-pick')).to_have_count(4)
        await button(page,'贴上霜叶画印').tap()
        await expect(pieces).to_have_count(4)
        await button(page,'收起贴纸').tap()
        await expect(pieces).to_have_count(3)
        await page.goto(base+'?view=garden')
        await button(page,'自由贴画').tap()
        await expect(pieces).to_have_count(3)
        await button(page,'返回').tap()
        await expect(page.locator('.sticker-garden')).to_be_visible()
        print('PASS studio mix, copies, precise drag, basket, undo, paper, persistence and album isolation',flush=True)


async def heading(browser, base, poem):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(PROBE)
        page=await ctx.new_page()
        page.set_default_timeout(30000)
        await page.goto(base)
        await button(page,'听示范').tap()
        dialog=page.locator('.reading-dialog')
        await dialog.locator('select').select_option(poem['id'])
        await button(dialog,'听全诗').tap()
        await page.wait_for_function("plays.at(-1)?.begin!==undefined")
        first=await page.evaluate('plays.at(-1).begin')
        assert abs(first-poem['start']) < 1, (poem['title'],first)
        await expect(page.locator('.reading-illustration')).to_have_attribute('data-heading','true')
        await expect(page.locator('.reading-verses [aria-current]')).to_have_count(0)
        await button(dialog,'暂停全诗').tap()
        await button(dialog,'继续听全诗').tap()
        await expect(page.locator('.reading-verses [aria-current]')).to_have_text(poem['verses'][0]['text'],timeout=20000)
        await button(dialog,'暂停全诗').tap()
        await dialog.get_by_role('checkbox').check()
        before = await page.evaluate("plays.length")
        await button(dialog,'听全诗').tap()
        await page.wait_for_function("n=>plays.length>n && plays.at(-1)?.begin!==undefined", arg=before)
        assert (await page.evaluate('plays.at(-1).begin'))<1
        await expect(button(dialog,'听全诗')).to_be_visible(timeout=65000)
        duration = await page.evaluate('plays.at(-1).end')
        assert duration>poem['verses'][-1]['end']+0.5,duration
        before = await page.evaluate("plays.length")
        await dialog.locator('.reading-verses button').first.tap()
        await page.wait_for_function('n=>plays.length>n && plays.at(-1)?.end>0', arg=before)
        clip=await page.evaluate('plays.at(-1)')
        assert abs(clip['begin']-poem['verses'][0]['start'])<1 and abs(clip['end']-poem['verses'][0]['end'])<.8,clip
        print('PASS',poem['title'],'title cue, pause, resume, entire track from zero and single verse',flush=True)


async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--channel')
    parser.add_argument('--all-poems',action='store_true')
    parser.add_argument('--official',action='store_true')
    args=parser.parse_args()
    poems=fixtures()
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel=args.channel)
        try:
            tests=[studio(browser,args.url),voice_poem(browser,args.url,poems[0],args.official)]
            if args.official:
                tests += [heading(browser,args.url,poems[i]) for i in [0,2]]
            await asyncio.gather(*tests)
            sample=poems if args.all_poems else poems[:2]
            for i in range(0,len(sample),4):
                await asyncio.gather(*(quiet_poem(browser,args.url,p) for p in sample[i:i+4]))
        finally:
            await browser.close()


if __name__=='__main__':
    asyncio.run(main())
