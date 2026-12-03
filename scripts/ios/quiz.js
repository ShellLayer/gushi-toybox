// Use local verse recordings for the four picture actions so this test only needs the game's own server.
async function testSpokenQuiz({tap, wait, button, report}) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('gushi_parent_voices_db', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('recordings');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    for (const i of [1, 2, 3, 4]) {
      const key = 'shanxing_' + i;
      const bytes = await (await fetch('./audio/' + key + '.mp3')).arrayBuffer();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('recordings', 'readwrite');
        tx.objectStore('recordings').put({bytes, type:'audio/mpeg'}, key);
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    }
  } finally { db.close(); }

  const heard = [];
  let current;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function() {
    const name = this.src.split('/').pop();
    if (name?.startsWith('quiz_')) current = {el:this, name};
    return play.call(this);
  };
  const sample = setInterval(() => {
    if (!current) return;
    const {el, name} = current;
    if (el.paused || el.muted || el.seeking || el.currentTime < .1 || el.readyState < 2) return;
    const choices = [...document.querySelectorAll('.verse-question__choices button')];
    heard.push({name, highlighted:choices.findIndex(b => b.dataset.speaking)});
    current = null;
  }, 30);
  try {
    await tap('沿着石径向山上走');
    for (const i of [1, 2, 3]) {
      const target = await wait(() => document.querySelector('.illustrated-poem[data-step="' + i + '"] .illustrated-poem__target'), 'Poem step ' + i);
      target.click();
    }
    await wait(() => heard.some(c => c.name === 'quiz_how.mp3'), 'Spoken question and choices: ' + JSON.stringify(heard));
    const names = ['prompt', 'circle', 'triangle', 'square'].map(s => 'quiz_shanxing_' + s + '.mp3');
    if (names.some((name, i) => heard[i]?.name !== name || heard[i].highlighted !== i - 1)) {
      throw Error('Automatic narration order or highlight: ' + JSON.stringify(heard));
    }
    const choices = document.querySelectorAll('.verse-question__choices button');
    choices[1].click();
    await wait(() => heard.filter(c => c.name === names[2]).length === 2, 'Replay a choice');
    if (document.querySelector('.verse-question [role=status]') || button('听全诗，去跟读')) throw Error('Preview submitted the answer');
    button('选这个').click();
    await wait(() => button('听全诗，去跟读') && heard.some(c => c.name === 'quiz_shanxing_explanation.mp3'), 'Spoken explanation');
    await report('Safari heard the question, three highlighted choices, preview and explanation');
  } finally {
    clearInterval(sample);
    HTMLMediaElement.prototype.play = play;
  }
}
