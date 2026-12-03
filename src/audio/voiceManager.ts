import { voiceClipUrl } from '../utils/assetUrls';
import { VOICE_MANIFEST, type VoiceKey } from '../data/voiceManifest';
import { TEXTBOOK_CLIPS } from '../data/poems';
import type { ReadingClip } from '../types';
import { getParentVoice } from '../storage/parentVoiceDb';
import { soundEngine } from './soundEngine';
import { classroomMuted } from '../classroom';
import { textbookPlayer, type ReadingFailure, type ReadingResult } from './textbookPlayer';

class VoiceManager {
  private playToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeTimer: number | null = null;
  private activeResolve: (() => void) | null = null;
  private waitingForReading = false;
  public onSceneReading?: (state: 'loading' | 'retrying' | ReadingFailure | null) => void;

  public stopSpeech(): void {
    this.playToken += 1;
    this.cleanupCurrent(true);
  }

  private cleanupCurrent(resolvePending: boolean): void {
    textbookPlayer.stop();
    if (this.waitingForReading) {
      this.waitingForReading = false;
      this.onSceneReading?.(null);
    }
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
  public async listenToTextbook(clip: ReadingClip, onTime?: (seconds: number) => void, onRetry?: () => void): Promise<ReadingResult> {
    this.stopSpeech();
    const token = this.playToken;
    soundEngine.duckBgm(true);
    const result = await this.playReading(clip, token, onTime, onRetry);
    if (token === this.playToken) soundEngine.duckBgm(false);
    return result;
  }

  public async speakGuidance(key: VoiceKey): Promise<void> {
    if (classroomMuted) return;
    this.stopSpeech();
    const token = this.playToken;
    soundEngine.duckBgm(true);
    // Reuse the unlocked media element for the whole question and start a tapped choice immediately.
    const result = await textbookPlayer.play({ url: voiceClipUrl(key), start: 0, end: Infinity });
    if (token !== this.playToken) return;
    if (result.status === 'failed') {
      const text = VOICE_MANIFEST[key];
      await this.playSpeechSynthesis(text, token, Math.max(3500, text.length * 500));
    }
    if (token === this.playToken) soundEngine.duckBgm(false);
  }

  private async playReading(clip: ReadingClip, token: number, onTime?: (seconds: number) => void, onRetry?: () => void): Promise<ReadingResult> {
    const fromNetwork = /^https?:\/\//i.test(clip.url);
    if (fromNetwork && !navigator.onLine) return { status: 'failed', reason: 'offline', position: clip.start };

    const result = await textbookPlayer.play(clip, onTime);
    if (result.status !== 'failed' || token !== this.playToken || !fromNetwork || !navigator.onLine) return result;

    const transient = result.reason === 'startup-timeout' || result.reason === 'interrupted'
      || (result.reason === 'media' && result.position === clip.start)
      || (result.reason === 'network' && (!result.httpStatus || result.httpStatus >= 500 || [408, 429].includes(result.httpStatus)));
    if (!transient || result.position >= clip.end - 0.1) return result;

    onRetry?.();
    return textbookPlayer.play({ ...clip, start: result.position }, onTime);
  }

  public async speak(key: VoiceKey): Promise<void> {
    if (classroomMuted) return;
    this.playToken += 1;
    const myToken = this.playToken;
    this.cleanupCurrent(true);

    const text = VOICE_MANIFEST[key];
    const safetyMs = Math.max(2600, text.length * 420);

    soundEngine.duckBgm(true);

    soundEngine.recordingContext();
    const parentBlob = await getParentVoice(key);
    if (myToken !== this.playToken) return;

    if (parentBlob) {
      const objectUrl = URL.createObjectURL(parentBlob);
      try {
        const result = await textbookPlayer.play({ url: objectUrl, localFile: parentBlob, start: 0, end: Infinity });
        if (myToken !== this.playToken) return;
        if (result.status === 'ended') { soundEngine.duckBgm(false); return; }
      } finally { URL.revokeObjectURL(objectUrl); }
    }

    const clip = TEXTBOOK_CLIPS.get(key);
    if (clip) {
      soundEngine.duckBgm(true);
      const announceWait = (state: 'loading' | 'retrying') => {
        if (myToken !== this.playToken) return;
        this.waitingForReading = true;
        this.onSceneReading?.(state);
      };
      const timer = window.setTimeout(() => announceWait('loading'), 950);
      let heardRecording = false;
      const result = await this.playReading(clip, myToken, () => {
        clearTimeout(timer);
        if (!heardRecording || this.waitingForReading) this.onSceneReading?.(null);
        this.waitingForReading = false;
        heardRecording = true;
      }, () => {
        clearTimeout(timer);
        announceWait('retrying');
      });
      clearTimeout(timer);
      if (myToken !== this.playToken) return;
      this.waitingForReading = false;
      if (result.status !== 'failed') {
        this.onSceneReading?.(null);
        soundEngine.duckBgm(false);
        return;
      }
      this.onSceneReading?.(result);
    }

    // Game directions and the offline backup are bundled with the game.
    soundEngine.duckBgm(true);
    const mp3Played = await this.playAudioUrl(voiceClipUrl(key), myToken, safetyMs);
    if (mp3Played || myToken !== this.playToken) return;

    await this.playSpeechSynthesis(text, myToken, safetyMs);
  }

  private playAudioUrl(
    url: string,
    token: number,
    safetyMs: number,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (token !== this.playToken) {
        resolve(false);
        return;
      }

      const audio = new Audio(url);
      this.activeAudio = audio;

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (token === this.playToken) {
          this.cleanupCurrent(false);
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
