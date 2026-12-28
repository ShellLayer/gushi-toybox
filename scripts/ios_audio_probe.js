// Served only in the simulator's temporary copy of the page. Observe the page's media objects.
(() => {
  if (new URLSearchParams(location.search).get('activity') === 'play') {
    localStorage.removeItem('gushi_toybox_v1');
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
  }
  if (new URLSearchParams(location.search).get('view') === 'garden') {
    localStorage.gushi_toybox_v1 = JSON.stringify({ unlockedStickers: ['shanxing_stamp'], completedPoems: ['shanxing'],
      placedStickers: [{ instanceId: 'maple', stickerId: 'shanxing_stamp', x: 270, y: 230, scale: 1 }] });
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
  }
  const root = document.documentElement;
  const media = new Set();
  const buffers = [];
  const clicks = [];
  const touches = [];
  const errors = [];
  let first = null;
  let last = null;
  let advanced = 0;
  let rejections = 0;
  for (const event of ['pointerdown','pointerup','touchstart','touchend','click']) {
    document.addEventListener(event, e => {
      const p = e.changedTouches?.[0] ?? e;
      touches.push([event, e.target.tagName, e.target.closest?.('button')?.textContent, p.clientX, p.clientY]);
      if (touches.length > 12) touches.shift();
    }, true);
  }
  window.addEventListener('error', e => errors.push(e.message));
  window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
  document.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (button) clicks.push([e.isTrusted, button.textContent]);
  }, true);
  document.addEventListener('reset-probe', () => {
    first = last = null;
    advanced = 0;
    buffers.length = 0;
  });
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function() {
    if (!this.src.startsWith('blob:')) return play.call(this);
    media.add(this);
    if (root.hasAttribute('data-reject-blob')) {
      rejections++;
      return Promise.reject(new DOMException('Injected blob failure', 'NotSupportedError'));
    }
    const attempt = play.call(this);
    attempt.catch(error => errors.push(error.name));
    return attempt;
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function(when, offset, duration) {
    if (this.buffer?.duration > 11.8 && this.buffer.duration < 12.3) {
      const b = {node:this, offset, duration, began:this.context.currentTime, ended:false};
      buffers.push(b);
      this.addEventListener('ended', () => { b.ended = true; }, {once:true});
    }
    return start.apply(this, arguments);
  };
  setInterval(() => {
    for (const a of media) {
      if (!a.paused && !a.muted && !a.seeking && a.readyState >= 2) {
        first ??= a.currentTime;
        last = a.currentTime;
        advanced = Math.max(advanced, a.currentTime);
      }
    }
    const decoded = buffers.map(b => {
      const elapsed = b.node.context.currentTime - b.began;
      if (!b.ended && b.node.context.state === 'running') advanced = Math.max(advanced, b.offset + elapsed);
      return {offset:b.offset, duration:b.duration, elapsed, ended:b.ended, state:b.node.context.state};
    });
    root.dataset.audioProbe = JSON.stringify({
      advanced, first, last, decoded, clicks, errors, rejections, touches,
      native: [...media].map(a => ({paused:a.paused, muted:a.muted, time:a.currentTime, ready:a.readyState, error:a.error?.code})),
    });
  }, 40);
})();
