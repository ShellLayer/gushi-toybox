"""Exercise speaker shortcuts, child-paced practice, picture choice and cancellation on touch screens."""
import argparse
import asyncio
from playwright.async_api import async_playwright, expect
from test_regressions import DELAYED_MIC, MOBILE, button

MONITOR = """
window.takes = [];
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function () {
  const item = {src:this.src, media:this, started:false};
  this.currentTake = item;
  takes.push(item);
  this.playbackRate = 3;
  const sample = () => {
    if (this.currentTake !== item) {
      this.removeEventListener('timeupdate',sample);
      return;
    }
    if (!this.muted && !this.seeking && this.readyState >= 2 && !this.paused && this.currentTime > .1) {
      item.started = true;
      this.removeEventListener('timeupdate',sample);
    }
  };
  this.addEventListener('timeupdate',sample);
  return play.call(this);
};
"""


async def heard(page, source, since=0):
    await page.wait_for_function("([src,n]) => takes.slice(n).some(t=>t.started && t.src.includes(src))",
                                 arg=[source, since], timeout=30_000)


async def practice(browser, base, offline):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(MONITOR)
        if offline:
            await ctx.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await ctx.new_page()
        await page.goto(base)
        await button(page, "听《江南》").tap()
        dialog = page.get_by_role("dialog")
        await expect(dialog.locator("h3")).to_have_text("江南")
        if offline:
            await button(dialog, "听备用朗读").tap()
        src = "jiangnan_full_v2.mp3" if offline else "cnvod.cnr.cn"
        await heard(page, src)
        await button(dialog, "暂停全诗").tap()
        await button(dialog, "继续听全诗").tap()
        await button(dialog, "逐句跟读").tap()
        await heard(page, "echo_turn.mp3")
        current = dialog.locator(".reading-verses [aria-current]")
        await expect(current).to_have_text("江南可采莲，")
        for index in range(1, 7):
            await button(dialog, "下一句").tap()
            await expect(current).to_have_text((await dialog.locator(".reading-verses button").nth(index).inner_text()).strip())
        await heard(page, "echo_finish.mp3")
        await expect(current).to_have_text("鱼戏莲叶北。")
        await button(dialog, "再练一遍").tap()
        await expect(current).to_have_text("江南可采莲，")
        await dialog.get_by_role("combobox").select_option("yonge")
        await expect(current).to_have_count(0)
        await button(dialog, "关闭示范朗读").tap()
        await page.wait_for_timeout(500)
        assert await page.evaluate("takes.every(t=>t.media.paused)")
        print("PASS cover, pause, seven echo turns and cancellation", "backup" if offline else "official", flush=True)


async def picture(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(MONITOR)
        await ctx.add_init_script(DELAYED_MIC)
        await ctx.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>false})")
        page = await ctx.new_page()
        await page.goto(base + "?poem=xiaochi")
        await button(page, "自己找").tap()
        await heard(page, "seek_start.mp3")
        targets = page.locator(".illustrated-poem__target")
        await expect(targets).to_have_count(2)
        await targets.nth(1).tap()
        await heard(page, "seek_retry.mp3")
        await expect(page.locator(".illustrated-poem")).to_have_attribute("data-step", "0")
        for i in range(4):
            await page.locator(f'.illustrated-poem[data-step="{i}"] .illustrated-poem__target').first.tap()
        await heard(page, "xiaochi_full.mp3")
        await expect(page.locator(".poem-reading-focus")).to_be_visible()
        await expect(page.locator(".mic-stage")).to_be_visible(timeout=15_000)
        print("PASS picture choice, retry and read-along focus", flush=True)
        await page.wait_for_function("typeof allowMic === 'function'")
        await page.evaluate("allowMic()")
        await page.wait_for_function("testRecorders[0]?.state === 'recording'")
        await button(page, "再听一遍古诗").tap()
        await page.wait_for_function("testRecorders[0].state === 'paused' && !testStreams[0].getAudioTracks()[0].enabled")
        await button(page, "停止示范朗读").tap()
        await page.wait_for_function("testRecorders[0].state === 'recording' && testStreams[0].getAudioTracks()[0].enabled")
        assert await page.evaluate("testRecorders.length === 1")
        await button(page, "返回选诗").tap()
        await page.wait_for_function("testStreams[0].getAudioTracks()[0].readyState === 'ended'")
        print("PASS example pauses the microphone, resumes the same take and releases it on exit", flush=True)


async def delayed(browser, base):
    async with await browser.new_context(**MOBILE) as ctx:
        await ctx.add_init_script(MONITOR)
        page = await ctx.new_page()
        async def slow(route):
            await asyncio.sleep(4)
            await route.abort()
        await page.route("**/cnvod.cnr.cn/**", slow)
        await page.goto(base + "?poem=jiangnan")
        await button(page, "再听一遍").tap()
        await button(page, "先听备用").tap(timeout=4500)
        await heard(page, "jiangnan_1.mp3")
        await page.wait_for_timeout(3500)
        assert not await page.evaluate("takes.some(t=>t.started && t.src.includes('cnvod.cnr.cn'))")
        await expect(button(page, "先听备用")).to_have_count(0)
        print("PASS slow-network handoff without stale audio", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        try:
            await asyncio.gather(practice(browser, args.url, False), practice(browser, args.url, True),
                                 picture(browser, args.url), delayed(browser, args.url))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
