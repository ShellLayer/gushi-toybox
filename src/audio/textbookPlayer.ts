import type Hls from 'hls.js';
import { classroomMuted } from '../classroom';
import type { ReadingClip } from '../types';
import { soundEngine } from './soundEngine';
import { playDecodedRecording } from './localRecording';

type FailureReason = 'offline' | 'startup-timeout' | 'interrupted' | 'network' | 'media' | 'blocked' | 'unsupported';

export type ReadingFailure = {
  status: 'failed';
  reason: FailureReason;
  position: number;
  httpStatus?: number;
};

export type ReadingResult = { status: 'ended' | 'stopped' } | ReadingFailure;

const STARTUP_TIMEOUT_MS = 13_000;
const STALL_TIMEOUT_MS = 8_000;

const FAILURE_MESSAGES: Record<FailureReason, string> = {
  offline: '当前没有网络连接',
  'startup-timeout': '等候音源响应超时',
  interrupted: '录音加载中断',
  network: '音源网络请求失败',
  media: '录音无法加载或解码',
  blocked: '浏览器限制了播放，请手动点播放按钮',
  unsupported: '浏览器暂时无法播放这种音频格式',
};

export function readingFailureMessage(failure: ReadingFailure): string {
  return FAILURE_MESSAGES[failure.reason] + (failure.httpStatus ? `（HTTP ${failure.httpStatus}）` : '');
}

class TextbookPlayer {
  private audio: HTMLAudioElement | null = null;
  private source = '';
  private hls: Hls | null = null;
  private finish: (() => void) | null = null;
  private localAttempt: AbortController | null = null;

  setRate(rate: number) {
    if (this.audio) this.audio.playbackRate = rate;
  }

  stop(): void {
    this.localAttempt?.abort();
    this.localAttempt = null;
    this.finish?.();
  }

  play(clip: ReadingClip, onTime?: (seconds: number, duration: number) => void): Promise<ReadingResult> {
    this.stop();
    if (classroomMuted) return Promise.resolve({ status: 'stopped' });
    const file = clip.localFile;
    if (!file) return this.playMedia(clip, onTime);
    // Unlock Web Audio in this tap. A later blob URL error arrives outside the iOS gesture.
    const ctx = soundEngine.recordingContext();
    if (!ctx) return this.playMedia(clip, onTime);
    const attempt = this.localAttempt = new AbortController();
    return this.playMedia(clip, onTime).then(result => {
      if (attempt.signal.aborted) return { status: 'stopped' } as const;
      if (result.status !== 'failed') return result;
      return playDecodedRecording(ctx, file, { ...clip, start: result.position }, attempt.signal, onTime, clip.rate);
    }).finally(() => { if (this.localAttempt === attempt) this.localAttempt = null; });
  }

  private playMedia(clip: ReadingClip, onTime?: (seconds: number, duration: number) => void): Promise<ReadingResult> {
    const audio = this.audio ??= new Audio();
    // WebKit can resolve play() and then pause at zero if an ended element is rewound in the same turn.
    // Reopen a finished file on the unlocked element. Consecutive sections still share the loaded recording.
    const sameSource = this.source === clip.url && !audio.ended && !audio.error
      && (audio.hasAttribute('src') || this.hls !== null);
    return new Promise((resolve) => {
      const listeners = new AbortController();
      const { signal } = listeners;
      let endTimer = 0;
      let watchdog = 0;
      let positioned = false;
      let lastTime: number | undefined;

      const finish = (result: ReadingResult) => {
        if (signal.aborted) return;
        listeners.abort();
        clearTimeout(endTimer);
        clearTimeout(watchdog);
        audio.pause();
        audio.muted = true;
        this.finish = null;
        if (result.status === 'failed') this.releaseSource(audio);
        resolve(result);
      };
      const fail = (reason: FailureReason, httpStatus?: number) => {
        finish({ status: 'failed', reason, position: lastTime ?? clip.start, httpStatus });
      };
      this.finish = () => finish({ status: 'stopped' });

      function keepAlive() {
        clearTimeout(watchdog);
        const started = lastTime !== undefined;
        watchdog = window.setTimeout(() => fail(started ? 'interrupted' : 'startup-timeout'),
          started ? STALL_TIMEOUT_MS : clip.localFile ? 2800 : STARTUP_TIMEOUT_MS);
      }

      function trackPosition() {
        if (!positioned || audio.seeking || signal.aborted) return;
        const now = audio.currentTime;
        if (now < clip.start - 0.05) return;
        if (now >= clip.end - 0.025) {
          finish({ status: 'ended' });
          return;
        }
        if (audio.paused || audio.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
        audio.muted = false;
        onTime?.(now, audio.duration);
        if (now !== lastTime) {
          lastTime = now;
          keepAlive();
        }
        clearTimeout(endTimer);
        // timeupdate can be hundreds of milliseconds apart, longer than some verse breaks.
        if (Number.isFinite(clip.end)) {
          endTimer = window.setTimeout(trackPosition, Math.max(25, (clip.end - now) * 1000 / audio.playbackRate));
        }
      }

      function seekToVerse() {
        if (positioned || audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
        positioned = true;
        if (audio.currentTime !== clip.start) audio.currentTime = clip.start;
        trackPosition();
      }

      function startPlayback() {
        if (signal.aborted) return;
        audio.defaultPlaybackRate = clip.rate ?? 1;
        audio.playbackRate = clip.rate ?? 1;
        seekToVerse();
        void audio.play().catch((error: DOMException) => {
          if (error.name === 'NotAllowedError') fail('blocked');
          else if (error.name === 'NotSupportedError') fail('unsupported');
          else if (error.name !== 'AbortError') fail('media');
        });
      }

      const events = { signal };
      audio.muted = clip.start > 0;
      audio.addEventListener('loadedmetadata', seekToVerse, events);
      audio.addEventListener('seeked', trackPosition, events);
      audio.addEventListener('timeupdate', trackPosition, events);
      audio.addEventListener('playing', trackPosition, events);
      audio.addEventListener('ratechange', trackPosition, events);
      audio.addEventListener('error', () => fail(audio.error?.code === MediaError.MEDIA_ERR_NETWORK ? 'network' : 'media'), events);
      audio.addEventListener('ended', () => {
        if (!Number.isFinite(clip.end) || audio.currentTime >= clip.end - 0.1) finish({ status: 'ended' });
        else fail('interrupted');
      }, events);
      keepAlive();

      if (sameSource) {
        startPlayback();
        return;
      }
      this.releaseSource(audio);
      this.source = clip.url;
      const nativeHls = audio.canPlayType('application/vnd.apple.mpegurl') !== '';
      if (!clip.url.includes('.m3u8') || (nativeHls && /Apple/i.test(navigator.vendor))) {
        audio.src = clip.url;
        startPlayback();
        return;
      }
      // HLS.js exposes the playlist/segment HTTP errors. Safari uses its native HLS player.
      void import('hls.js/light').then(({ default: Hls }) => {
        if (signal.aborted) return;
        if (!Hls.isSupported()) {
          if (!nativeHls) fail('unsupported');
          else {
            audio.src = clip.url;
            startPlayback();
          }
          return;
        }
        const hls = this.hls = new Hls({ startPosition: clip.start });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (!data.fatal || this.hls !== hls) return;
          const status = data.response?.code;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) fail('network', status && status >= 400 ? status : undefined);
          else fail('media');
        });
        hls.once(Hls.Events.MEDIA_ATTACHED, startPlayback);
        hls.loadSource(clip.url);
        hls.attachMedia(audio);
      }).catch(() => fail('network'));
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
