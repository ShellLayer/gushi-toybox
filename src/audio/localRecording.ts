import type { ReadingClip } from '../types';
import type { ReadingResult } from './textbookPlayer';

// Keep a decoded recording available for repeat and resume while its lesson is open.
const decoded = new WeakMap<Blob, Promise<AudioBuffer>>();

export function decodeRecording(ctx: AudioContext, blob: Blob) {
  const existing = decoded.get(blob);
  if (existing) return existing;
  const pending = blob.arrayBuffer().then(bytes => ctx.decodeAudioData(bytes));
  decoded.set(blob, pending);
  void pending.catch(() => decoded.delete(blob));
  return pending;
}

export function playDecodedRecording(ctx: AudioContext, blob: Blob, clip: Pick<ReadingClip, 'start' | 'end'>, signal: AbortSignal,
  onTime?: (seconds: number, duration: number) => void, rate = 1): Promise<ReadingResult> {
  return new Promise(resolve => {
    let node: AudioBufferSourceNode | undefined;
    let ticker = 0;
    let finished = false;
    let position = clip.start;
    let watchdog = window.setTimeout(() => fail(), 8000);

    function finish(result: ReadingResult) {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      clearInterval(ticker);
      signal.removeEventListener('abort', stop);
      if (node) {
        node.onended = null;
        try { node.stop(); } catch { /* The source may have failed before it started. */ }
        node.disconnect();
      }
      resolve(result);
    }
    function stop() { finish({ status: 'stopped' }); }
    function fail() { finish({ status: 'failed', reason: 'media', position }); }

    if (signal.aborted) { stop(); return; }
    signal.addEventListener('abort', stop, { once: true });
    void decodeRecording(ctx, blob).then(async buffer => {
      if (finished) return;
      if (ctx.state !== 'running') await ctx.resume();
      if (finished) return;
      const end = Math.min(clip.end, buffer.duration);
      if (clip.start >= end || (Number.isFinite(clip.end) && clip.end > buffer.duration + 0.1)) { fail(); return; }
      node = ctx.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = rate;
      node.connect(ctx.destination);
      const began = ctx.currentTime;
      node.onended = () => finish({ status: 'ended' });
      node.start(0, clip.start, end - clip.start);
      onTime?.(clip.start, buffer.duration);
      ticker = window.setInterval(() => {
        const next = Math.min(end, clip.start + (ctx.currentTime - began) * rate);
        if (next <= position) return;
        position = next;
        onTime?.(position, buffer.duration);
        clearTimeout(watchdog);
        watchdog = window.setTimeout(fail, 8000);
      }, 100);
    }).catch(fail);
  });
}
