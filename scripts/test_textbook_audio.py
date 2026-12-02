"""Check one-tap textbook passages against the live recordings, including the publisher fallback."""

import argparse
import asyncio
from urllib.parse import urlencode

from playwright.async_api import async_playwright

from test_regressions import MOBILE, button


PROBE = """
window.samples = [];
const elements = new Set();
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function() {
  elements.add(this);
  this.playbackRate = 3;
  return play.call(this);
};
setInterval(() => {
  for (const a of elements) {
    if (!a.paused && !a.muted && !a.seeking && a.readyState >= 2) {
      samples.push([new URL(a.currentSrc).hostname, a.currentTime]);
    }
  }
}, 15);
"""
SUPPLEMENT = "ywld-1315558954.51jiaoxi.com"
PUBLISHER = "www.pep.com.cn"


async def listen(browser, base, grade, title, ranges, *, publisher_unavailable=False):
    async with await browser.new_context(**MOBILE) as context:
        if publisher_unavailable:
            await context.route("**/P020201019514271048634.mp3", lambda route: route.abort())
        await context.add_init_script(PROBE)
        page = await context.new_page()
        await page.goto(base + "?" + urlencode(dict(view="library", grade=grade, term="上")), wait_until="domcontentloaded")
        await page.locator(".rec-list").get_by_text(title, exact=True).tap()
        await page.wait_for_function("samples.length > 1", timeout=40_000)
        await button(page, "只听要背的段落").wait_for(timeout=90_000)
        assert await page.locator(".rec-detail h2").inner_text() == title
        if publisher_unavailable:
            assert "人教社音源加载失败" in await page.locator(".rec-detail").inner_text()
        samples = await page.evaluate("samples")
        for host, start, end in ranges:
            times = [t for h, t in samples if h == host and start - .1 <= t <= end + .2]
            assert times and min(times) < start + 1.2 and max(times) > end - 1, (title, host, times[:2], times[-2:])
        assert all(any(host == h and start - .1 <= t <= end + .2 for host, start, end in ranges)
                   for h, t in samples), (title, "heard audio outside the memorization ranges")
        assert not await page.locator(".rec-error").count()
        print("PASS", title, "备用" if publisher_unavailable else "目录单击", ranges, flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel", help="Installed Chromium channel, e.g. msedge")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        await asyncio.gather(
            listen(browser, args.url, 3, "秋天的雨", [(SUPPLEMENT, 23.44, 89.85)]),
            listen(browser, args.url, 3, "大自然的声音", [(SUPPLEMENT, 8.2, 113.18)]),
            listen(browser, args.url, 4, "观潮", [(PUBLISHER, 136.17, 175.56), (SUPPLEMENT, 110.4, 143.65)]),
            listen(browser, args.url, 4, "观潮", [(SUPPLEMENT, 72.6, 109.1), (SUPPLEMENT, 110.4, 143.65)],
                   publisher_unavailable=True),
        )
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
