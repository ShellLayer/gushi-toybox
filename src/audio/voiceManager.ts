import { voiceClipUrl } from '../utils/assetUrls';
import { VOICE_MANIFEST, type VoiceKey } from '../data/voiceManifest';
import { TEXTBOOK_CLIPS } from '../data/poems';
import type { ReadingClip } from '../types';
import { getParentVoice } from '../storage/parentVoiceDb';
import { soundEngine } from './soundEngine';
import { textbookPlayer, type ReadingResult } from './textbookPlayer';

class VoiceManager {
  private playToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activeTimer: number | null = null;
  private activeResolve: (() => void) | null = null;
  private retryReadingAfter = new Map<string, number>();
  public onReadingFallback?: () => void;

  public stopSpeech(): void {
    this.playToken += 1;
    this.cleanupCurrent(true);
  }

  private cleanupCurrent(resolvePending: boolean): void {
    textbookPlayer.stop();
    if (this.activeTimer !== null) {
      window.clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeAudio) {
      this.activeAudio.onended = null;
      this.activeAudio.onerror = null;
      this.activeAudio.onplaying = null;
      this.activeAudio.ontimeupdate = null;
      try {
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      this.activeAudio = null;
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
    soundEngine.duckBgm(false);
    if (resolvePending && this.activeResolve) {
      const done = this.activeResolve;
      this.activeResolve = null;
      done();
    }
  }

  // In the demonstration dialog, the selected reader must match the voice heard.
  public async listenToTextbook(clip: ReadingClip, onTime?: (seconds: number) => void): Promise<ReadingResult> {
    this.stopSpeech();
    const token = this.playToken;
    soundEngine.duckBgm(true);
    const result = await textbookPlayer.play(clip, onTime);
    if (token === this.playToken) soundEngine.duckBgm(false);
    if (result === 'ended') this.retryReadingAfter.delete(clip.url);
    return result;
  }

  public async speak(key: VoiceKey): Promise<void> {
    this.playToken += 1;
    const myToken = this.playToken;
    this.cleanupCurrent(true);

    const text = VOICE_MANIFEST[key];
    const safetyMs = Math.max(2600, text.length * 420);

    soundEngine.duckBgm(true);

    const parentBlob = await getParentVoice(key);
    if (myToken !== this.playToken) return;

    if (parentBlob) {
      const objectUrl = URL.createObjectURL(parentBlob);
      const played = await this.playAudioUrl(objectUrl, myToken, safetyMs, true);
      if (played || myToken !== this.playToken) return;
    }

    const clip = TEXTBOOK_CLIPS.get(key);
    if (clip) {
      if (navigator.onLine && Date.now() >= (this.retryReadingAfter.get(clip.url) ?? 0)) {
        soundEngine.duckBgm(true);
        const result = await textbookPlayer.play(clip);
        if (myToken !== this.playToken) return;
        if (result !== 'failed') {
          soundEngine.duckBgm(false);
          return;
        }
        this.retryReadingAfter.set(clip.url, Date.now() + 30_000);
      }
      this.onReadingFallback?.();
    }

    // Game directions and the offline backup are bundled with the game.
    soundEngine.duckBgm(true);
    const mp3Played = await this.playAudioUrl(voiceClipUrl(key), myToken, safetyMs, false);
    if (mp3Played || myToken !== this.playToken) return;

    await this.playSpeechSynthesis(text, myToken, safetyMs);
  }

  private playAudioUrl(
    url: string,
    token: number,
    safetyMs: number,
    isObjectUrl: boolean,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.playToken) {
        if (isObjectUrl) URL.revokeObjectURL(url);
        resolve(false);
        return;
      }

      const audio = new Audio(url);
      this.activeAudio = audio;
      if (isObjectUrl) {
        this.activeObjectUrl = url;
      }

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (token === this.playToken) {
          this.cleanupCurrent(false);
        } else if (isObjectUrl) {
          URL.revokeObjectURL(url);
        }
        resolve(ok);
      };

      this.activeResolve = () => finish(true);
      // Allow slow readings and recordings with no duration metadata to play to the end.
      // A watchdog only advances the scene when loading or playback stops progressing.
      const watchPlayback = () => {
        if (this.activeTimer !== null) window.clearTimeout(this.activeTimer);
        this.activeTimer = window.setTimeout(() => finish(false), Math.max(8000, safetyMs));
      };
      watchPlayback();
      audio.onplaying = watchPlayback;
      audio.ontimeupdate = watchPlayback;

      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          finish(false);
        });
      }
    });
  }

  private playSpeechSynthesis(text: string, token: number, safetyMs: number): Promise<void> {
    return new Promise((resolve) => {
      if (
        token !== this.playToken ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        soundEngine.duckBgm(false);
        resolve();
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (this.activeTimer !== null) {
          window.clearTimeout(this.activeTimer);
          this.activeTimer = null;
        }
        if (this.activeResolve) {
          this.activeResolve = null;
        }
        soundEngine.duckBgm(false);
        resolve();
      };

      this.activeResolve = finish;
      this.activeTimer = window.setTimeout(finish, safetyMs);

      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = 0.86;
        utter.pitch = 1.12;

        const voices = window.speechSynthesis.getVoices();
        const zhVoices = voices.filter((v) => v.lang.toLowerCase().includes('zh'));
        const preferred =
          zhVoices.find((v) =>
            /xiaoyi|xiaoxiao|yaoyao|tingting|meijia|natural/i.test(v.name),
          ) ?? zhVoices[0];
        if (preferred) {
          utter.voice = preferred;
        }

        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      } catch {
        finish();
      }
    });
  }
}

export const voiceManager = new VoiceManager();
