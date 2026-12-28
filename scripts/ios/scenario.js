// XCTest taps the actual passage button. Observe audio progress and the game's playback controls.
(async () => {
  const root = document.documentElement;
  const cue = document.createElement('div');
  cue.setAttribute('role', 'heading');
  cue.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;background:white;color:black;pointer-events:none';
  document.body.append(cue);
  const probe = () => JSON.parse(root.dataset.audioProbe || '{}');
  const button = label => [...document.querySelectorAll('button')].find(b => !b.disabled
    && (b.innerText.trim() === label || b.getAttribute('aria-label') === label));
  const reset = () => document.dispatchEvent(new Event('reset-probe'));
  let point;
  const report = message => fetch('/qa-result', {method:'POST', body:JSON.stringify({message, point, probe:probe(), ua:navigator.userAgent})});
  const quiz = new URLSearchParams(location.search).get('poem') === 'shanxing';
  const garden = new URLSearchParams(location.search).get('view') === 'garden';
  const playModes = new URLSearchParams(location.search).get('activity') === 'play';
  let step = playModes ? 30 : garden ? 20 : quiz ? 10 : 0;
  async function wait(check, description) {
    const deadline = Date.now() + 55000;
    while (Date.now() < deadline) {
      const value = check();
      if (value) return value;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw Error(description);
  }
  async function tap(label) {
    const el = await wait(() => button(label), label);
    el.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = el.getBoundingClientRect(), vp = visualViewport;
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const target = document.elementFromPoint(x, y)?.closest('button');
    point = {x:x - vp.offsetLeft, y:y - vp.offsetTop, width:vp.width, height:vp.height,
      target:target?.getAttribute('aria-label') || target?.textContent};
    if (point.target !== label) throw Error('Button hit test: ' + JSON.stringify(point));
    let trusted = false;
    el.addEventListener('click', e => { trusted = e.isTrusted; }, {capture:true, once:true});
    cue.textContent = 'Audio test step ' + ++step;
    await report(cue.textContent);
    await wait(() => trusted, 'Missing native tap on ' + label);
    await report('Touch received ' + step);
  }
  try {
    if (!/iPhone.*Safari\//.test(navigator.userAgent)) throw Error('Expected Mobile Safari');
    if (playModes) {
      const media = new Set();
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function() { media.add(this); return play.call(this); };
      const heard = file => wait(() => [...media].some(a => a.src.endsWith('/' + file + '.mp3') &&
        !a.muted && !a.paused && a.readyState >= 2 && a.currentTime > .15), 'Missing ' + file);
      const pieces = () => document.querySelectorAll('.free-piece').length;
      try {
        await tap('诗境探索');
        await tap('找一找大白鹅');
        await heard('yonge_1');
        await wait(() => document.querySelector('.explore-game[data-found="1"]'), 'First discovery');
        await tap('返回');
        await tap('亲子小剧场');
        await tap('我演大白鹅');
        await heard('actout_goose');
        await tap('演好啦');
        await wait(() => document.querySelector('.theater-game[data-turn="1"]'), 'Adult turn');
        await tap('换角色');
        await wait(() => document.querySelector('.theater-game[data-child="1"]'), 'Exchange roles');
        await tap('返回');
        await tap('自由贴画');
        await tap('贴上大白鹅');
        await wait(() => pieces() === 1, 'First sticker');
        await tap('下一首');
        await tap('贴上小红鲤');
        await heard('jiangnan_between');
        await wait(() => pieces() === 2, 'Mixed stickers');
        await tap('收起贴纸');
        await wait(() => pieces() === 1, 'Basket');
        await tap('撤销');
        await wait(() => pieces() === 2, 'Undo');
        await tap('返回');
        await tap('听示范');
        await tap('听诗名和作者');
        await heard('yonge_full');
        await wait(() => button('听诗名和作者'), 'End of the author credit');
        if (document.querySelector('.reading-verses [aria-current]') || !button('听全诗') ||
            !document.querySelector('.original-track input')) throw Error('Credit changed the full-poem source');
        await report('Safari played three picture activities and the separate author credit with native taps');
        await report('PASS');
      } finally { HTMLMediaElement.prototype.play = play; }
      return;
    }
    if (garden) {
      let starts = 0, player;
      const seen = [];
      const stickers = ['stone_path', 'shanxing_companion', 'maple_cart', 'shanxing_stamp'];
      const lit = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function() {
        if (this.src.endsWith('/shanxing_full.mp3')) { starts++; player = this; }
        return play.call(this);
      };
      const sample = setInterval(() => {
        if (!player || player.paused || player.muted || player.seeking || player.readyState < 2) return;
        const verse = document.querySelector('.sticker-garden .poem-verses [aria-current]')?.textContent;
        if (verse && verse !== seen.at(-1)) {
          seen.push(verse);
          const highlighted = document.querySelectorAll('.garden-token[data-lit="true"]');
          lit.push(highlighted.length === 1 ? highlighted[0].dataset.sticker : null);
        }
      }, 40);
      try {
        await tap('听全诗');
        await wait(() => seen.length > 0, 'No audible first verse in album');
        await tap('霜叶画印');
        await wait(() => seen.length === 4 && button('听全诗'), 'Album verse order: ' + seen);
        if (starts !== 1 || seen.join('') !== '远上寒山石径斜，白云生处有人家。停车坐爱枫林晚，霜叶红于二月花。') {
          throw Error('Interrupted album reading: ' + starts + ' / ' + seen);
        }
        await tap('听全诗');
        await wait(() => seen.length === 8 && button('听全诗'), 'Replay after the end');
        if (starts !== 2 || seen.slice(4).join('') !== seen.slice(0, 4).join('')) throw Error('Replay cues: ' + seen);
        if (lit.join() !== [...stickers, ...stickers].join()) throw Error('Sticker order: ' + lit);
        await report('Safari heard two continuous takes with four matching verse stickers each');
        button('返回选诗').click();
        await tap('听《江南》');
        await tap('听备用朗读');
        await wait(() => document.querySelector('.reading-verses [aria-current]')?.textContent === '江南可采莲，', 'Cover playback');
        await tap('逐句跟读');
        await wait(() => button('下一句') && document.querySelector('.reading-hint')?.textContent.includes('轮到你'), 'First echo turn');
        await tap('下一句');
        await wait(() => button('下一句') && document.querySelector('.reading-verses [aria-current]')?.textContent === '莲叶何田田。', 'Second echo turn');
        await report('Safari opened the cover, heard the backup, and waited after each of the two opening verses');
        await report('PASS');
      } finally { clearInterval(sample); HTMLMediaElement.prototype.play = play; }
      return;
    }
    if (quiz) {
      await testSpokenQuiz({tap, wait, button, report});
      await report('PASS');
      return;
    }
    await wait(() => button('只听要背的段落'), 'Lesson ready');
    if (!sessionStorage.iosFixtureReady) {
      document.querySelector('.rec-own').open = true;
      const file = await (await fetch('/fixture.m4a')).blob();
      const data = new DataTransfer();
      data.items.add(new File([file], '语音备忘录.m4a', {type:''}));
      const input = document.querySelector('input[type=file]');
      input.files = data.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
      await wait(() => button('听本机配音'), 'Import');
      sessionStorage.iosFixtureReady = '1';
      location.reload();
      return;
    }
    const options = document.querySelector('.rec-own');
    options.open = true;
    await wait(() => Number(document.querySelector('.rec-range input[type=range]')?.max) > 3, 'File duration');
    const fields = document.querySelectorAll('.rec-range input[type=number]');
    const start = 0.8, end = 9.8;
    [start, end].forEach((n,i) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(fields[i], String(n));
      fields[i].dispatchEvent(new Event('input',{bubbles:true}));
    });
    (await wait(() => button('保存段落范围'), 'Valid range')).click();
    await wait(() => document.querySelector('.rec-detail').innerText.includes('本机段落录音'), 'Saved range');
    options.open = false;
    await wait(() => !document.querySelector('.rec-range'), 'Closed range editor');
    reset();
    const firstTouch = tap('只听要背的段落');
    await wait(() => button('暂停段落') && probe().advanced > start + .35, 'First tap did not advance the local range');
    const pausedAt = probe().advanced;
    button('暂停段落').click();
    await wait(() => button('继续听段落') && probe().native.every(a => a.paused), 'Pause');
    await firstTouch;
    button('继续听段落').click();
    await wait(() => probe().advanced > pausedAt + .25, 'Resume');
    await wait(() => button('只听要背的段落') && (probe().native.some(a => a.paused && a.time >= end - .18 && a.time < end + .4)
      || probe().decoded.some(b => b.ended && Math.abs(b.duration + b.offset - end) < .02)), 'Range boundary');
    await report('Persisted M4A played, paused, resumed and stopped at the saved end');
    reset();
    root.setAttribute('data-reject-blob','');
    button('只听要背的段落').click();
    await wait(() => probe().decoded.some(b => b.ended && b.offset === start && b.duration === end - start && b.elapsed >= end - start - .2)
      && probe().rejections > 0 && button('只听要背的段落'), 'Native error recovery');
    await report('PASS');
    cue.textContent = 'Audio test passed';
  } catch (error) {
    cue.textContent = 'Audio test failed';
    await report('FAIL: ' + error.message);
  }
})();
