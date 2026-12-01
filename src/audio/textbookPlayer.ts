import type Hls from 'hls.js';
import type { ReadingClip } from '../types';

export type ReadingResult = 'ended' | 'stopped' | 'failed';

class TextbookPlayer {
  private audio: HTMLAudioElement | null = null;
  private source = '';
  private hls: Hls | null = null;
  private finish: ((result: ReadingResult) => void) | null = null;

  stop(): void {
    this.finish?.('stopped');
  }

  get currentTime(): number {
    return this.audio?.currentTime ?? 0;
  }

  play(clip: ReadingClip, onTime?: (seconds: number) => void): Promise<ReadingResult> {
    this.stop();
    const audio = this.audio ??= new Audio();
    const sameSource = this.source === clip.url && !audio.error && (audio.hasAttribute('src') || this.hls !== null);
    return new Promise((resolve) => {
      const listeners = new AbortController();
      const { signal } = listeners;
      let endTimer = 0;
      let watchdog = 0;
      let positioned = false;
      let lastTime = -1;

      const finish = (result: ReadingResult) => {
        if (signal.aborted) return;
        listeners.abort();
        clearTimeout(endTimer);
        clearTimeout(watchdog);
        audio.pause();
        audio.muted = true;
        this.finish = null;
        if (result === 'failed') this.releaseSource(audio);
        resolve(result);
      };
      this.finish = finish;

      function keepAlive() {
        clearTimeout(watchdog);
        watchdog = window.setTimeout(() => finish('failed'), 8500);
      }

      function trackPosition() {
        if (!positioned || audio.seeking || signal.aborted) return;
        const now = audio.currentTime;
        if (now < clip.start - 0.05) return;
        if (now >= clip.end - 0.025) {
          finish('ended');
          return;
        }
        audio.muted = false;
        onTime?.(now);
        if (now !== lastTime) keepAlive();
        lastTime = now;
        clearTimeout(endTimer);
        // timeupdate can be hundreds of milliseconds apart, longer than some verse breaks.
        if (!audio.paused) endTimer = window.setTimeout(trackPosition, Math.max(25, (clip.end - now) * 1000));
      }

      function seekToVerse() {
        if (positioned || audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
        positioned = true;
        audio.currentTime = clip.start;
        trackPosition();
      }

      function startPlayback() {
        if (signal.aborted) return;
        if (sameSource) seekToVerse();
        void audio.play().catch(() => finish('failed'));
      }

      const events = { signal };
      audio.muted = true;
      audio.addEventListener('loadedmetadata', seekToVerse, events);
      audio.addEventListener('seeked', trackPosition, events);
      audio.addEventListener('timeupdate', trackPosition, events);
      audio.addEventListener('playing', trackPosition, events);
      audio.addEventListener('error', () => finish('failed'), events);
      audio.addEventListener('ended', () => finish(audio.currentTime >= clip.end - 0.1 ? 'ended' : 'failed'), events);
      keepAlive();

      if (sameSource) {
        startPlayback();
        return;
      }
      this.releaseSource(audio);
      this.source = clip.url;
      if (!clip.url.includes('.m3u8') || audio.canPlayType('application/vnd.apple.mpegurl')) {
        audio.src = clip.url;
        startPlayback();
        return;
      }
      // Firefox and other browsers without native HLS use the same official playlist.
      void import('hls.js/light').then(({ default: Hls }) => {
        if (signal.aborted) return;
        if (!Hls.isSupported()) {
          finish('failed');
          return;
        }
        const hls = this.hls = new Hls({ startPosition: clip.start });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal && this.hls === hls) this.finish?.('failed');
        });
        hls.loadSource(clip.url);
        hls.attachMedia(audio);
        startPlayback();
      }).catch(() => finish('failed'));
    });
  }

  private releaseSource(audio: HTMLAudioElement) {
    this.source = '';
    const hls = this.hls;
    this.hls = null;
    hls?.destroy();
    audio.removeAttribute('src');
  }
}

export const textbookPlayer = new TextbookPlayer();
