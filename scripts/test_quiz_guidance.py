"""Play the eight poem quizzes through the game and exercise listening, changing and confirming a choice."""
import argparse
import asyncio
import re

from playwright.async_api import async_playwright, expect

from test_regressions import MOBILE, button, parent


PROBE = """
window.playLog = [];
const active = new Map();
const play = HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play = function() {
  const clip = {file: this.src.split('/').pop(), heard: false, highlight: -1};
  playLog.push(clip);
  active.set(this, clip);
  this.playbackRate = 3;
  return play.call(this);
};
setInterval(() => {
  for (const [el, clip] of active) {
    if (clip.heard || el.paused || el.seeking || el.muted || el.readyState < 2 || el.currentTime < .06) continue;
    clip.heard = true;
    const buttons = [...document.querySelectorAll('.verse-question__choices button')];
    clip.highlight = buttons.findIndex(b => b.dataset.speaking);
  }
}, 20);
"""
POEMS = ["shanxing", "wangtianmenshan", "jueju", "huichong", "mujiangyin", "tixilinbi", "sishitianyuan", "suxinshi"]


async def reach_quiz(page):
    for step in range(4):
        await page.locator(f'.illustrated-poem[data-step="{step}"] .illustrated-poem__target').tap(timeout=50_000)
    quiz = page.locator(".verse-question")
    await expect(quiz).to_be_visible(timeout=50_000)
    return quiz


async def heard(page, name, since=0):
    await page.wait_for_function("([file, i]) => playLog.slice(i).some(c => c.file === file && c.heard)",
                                 arg=[name + ".mp3", since], timeout=35_000)


async def guided_poem(browser, base, poem):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(PROBE)
        page = await context.new_page()
        await page.goto(base + "?poem=" + poem)
        quiz = await reach_quiz(page)
        choices = quiz.locator(".verse-question__choices button")
        confirm = button(quiz, "选这个")
        await expect(button(quiz, "先听全诗")).to_be_visible()
        await heard(page, "quiz_how")
        clips = await page.evaluate("playLog.filter(c => c.file.startsWith('quiz_') && c.heard)")
        assert [c["file"] for c in clips] == [
            *[f"quiz_{poem}_{part}.mp3" for part in ["prompt", "circle", "triangle", "square"]], "quiz_how.mp3"]
        assert [c["highlight"] for c in clips[1:4]] == [0, 1, 2]
        await expect(confirm).to_be_disabled()
        await expect(quiz.get_by_role("status")).to_have_count(0)
        if poem == "shanxing":
            # Even the correct choice can be auditioned, repeated and replaced without submitting.
            i = await page.evaluate("playLog.length")
            await choices.nth(1).tap()
            await heard(page, "quiz_shanxing_triangle", i)
            await choices.nth(1).tap()
            await choices.nth(0).tap()
            await expect(quiz.get_by_role("status")).to_have_count(0)
            await expect(choices.nth(0)).to_have_attribute("aria-pressed", "true")
            await confirm.tap()
            await heard(page, "quiz_retry")
            await expect(quiz.get_by_role("status")).to_contain_text("停车坐爱枫林晚")
            await expect(confirm).to_be_disabled()
            await choices.nth(1).tap()
            await confirm.tap()
            await heard(page, "quiz_shanxing_explanation")
            await expect(quiz.get_by_role("status")).to_contain_text("喜爱晚秋枫林")
            await button(quiz, "听全诗，去跟读").tap()
            await expect(page.locator(".mic-stage")).to_be_visible(timeout=50_000)
        elif poem == "huichong":
            await choices.first.tap()
            await heard(page, "quiz_huichong_circle")
            await button(quiz, "先听全诗").tap()
            await expect(quiz).to_have_count(0)
            n = await page.evaluate("playLog.length")
            await expect(page.locator(".poem-reading-focus")).to_be_visible(timeout=40_000)
            await expect(page.locator(".mic-stage")).to_be_visible(timeout=45_000)
            assert not await page.evaluate("i => playLog.slice(i).some(c => c.file.startsWith('quiz_'))", n)
        elif poem == "tixilinbi":
            i = await page.evaluate("playLog.length")
            await button(quiz, "重听题目和选项").tap()
            await heard(page, "quiz_tixilinbi_prompt", i)
            await choices.nth(2).tap()
            await heard(page, "quiz_tixilinbi_square", i)
            await heard(page, "quiz_confirm", i)
            await expect(quiz.get_by_role("status")).to_have_count(0)
            assert not await page.evaluate("i => playLog.slice(i).some(c => /_(circle|triangle)\\.mp3$/.test(c.file))", i)
            await button(page, "返回选诗").tap()
            await expect(quiz).to_have_count(0)
            i = await page.evaluate("playLog.length")
            await page.wait_for_timeout(1200)
            assert not await page.evaluate("i => playLog.slice(i).some(c => c.file.startsWith('quiz_'))", i)
        print("PASS spoken quiz", poem, flush=True)


async def quiet_modes(browser, base):
    async with await browser.new_context(**MOBILE) as context:
        await context.add_init_script(PROBE)
        page = await context.new_page()
        await page.goto(base)
        await page.evaluate("""localStorage.setItem('gushi_toybox_v1', JSON.stringify({
          completedPoems:['yonge'], settings:{limitMinutes:15,bgmEnabled:false}}))""")
        await page.reload()
        await parent(page)
        setting = page.get_by_role("checkbox", name=re.compile("问答语音引导"))
        await expect(setting).to_be_checked()
        await setting.tap()
        await expect(setting).not_to_be_checked()
        assert await page.evaluate("JSON.parse(localStorage.gushi_toybox_v1).completedPoems") == ["yonge"]
        await page.goto(base + "?poem=shanxing")
        quiz = await reach_quiz(page)
        await expect(button(quiz, "先听全诗")).to_be_visible()
        await button(quiz, "舍不得错过傍晚的枫林").tap()
        await expect(button(quiz, "听全诗，去跟读")).to_be_visible()
        assert not await page.evaluate("playLog.some(c => c.file.startsWith('quiz_'))")
        await page.goto(base)
        await parent(page)
        await expect(setting).not_to_be_checked()
        await setting.tap()
        await expect(setting).to_be_checked()
        await page.set_content(f'<iframe title="课堂" style="width:100%;height:700px" src="{base}?poem=shanxing&tutu=classroom&sound=off"></iframe>')
        frame = page.frame_locator('iframe')
        quiet = await reach_quiz(frame)
        await expect(button(quiet, "先看全诗")).to_be_visible()
        await button(quiet, "舍不得错过傍晚的枫林").tap()
        await expect(button(quiet, "看全诗，去跟读")).to_be_visible()
        assert not await page.frames[-1].evaluate("playLog.length")
        print("PASS saved parent preference and muted classroom", flush=True)


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--channel")
    args = parser.parse_args()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel=args.channel)
        for i in range(0, len(POEMS), 4):
            await asyncio.gather(*(guided_poem(browser, args.url, poem) for poem in POEMS[i:i + 4]))
        await quiet_modes(browser, args.url)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
