import { voiceClipUrl } from '../utils/assetUrls';
import { VOICE_MANIFEST, type VoiceKey } from '../data/voiceManifest';
import { POEMS, TEXTBOOK_CLIPS } from '../data/poems';
import bundledCues from '../data/voiceCues.json';
import { decodeRecording } from './localRecording';
import { verseInRecording } from './poemTiming';
import type { PoemId, ReadingClip } from '../types';
import { getParentVoice } from '../storage/parentVoiceDb';
import { soundEngine } from './soundEngine';
import { classroomMuted } from '../classroom';
import { textbookPlayer, type ReadingFailure, type ReadingResult } from './textbookPlayer';

class VoiceManager {
  private verse: { poemId: PoemId; index: number } | null = null;
  private verseListeners = new Set<() => void>();
  public getVerse = () => this.verse;
  public subscribeVerse = (listener: () => void) => {
    this.verseListeners.add(listener);
    return () => { this.verseListeners.delete(listener); };
  };
  private showVerse(poemId?: PoemId, index = -1) {
    if (this.verse?.poemId === poemId && (!poemId || this.verse?.index === index)) return;
    this.verse = poemId ? { poemId, index } : null;
    this.verseListeners.forEach(listener => listener());
  }
  private playToken = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeTimer: number | null = null;
  private activeResolve: (() => void) | null = null;
  private waitingForReading = false;
  private skipToBackup = false;
  private preferLocalUntil = 0;
  public onSceneReading?: (state: 'loading' | 'retrying' | 'backup' | ReadingFailure | null) => void;

  public useBackupNow() {
    if (!this.waitingForReading) return;
    this.skipToBackup = true;
    textbookPlayer.stop();
  }

  public stopSpeech(): void {
    this.playToken += 1;
    this.skipToBackup = false;
    this.showVerse();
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
  public async listenToTextbook(clip: ReadingClip, onTime?: (seconds: number, duration: number) => void, onRetry?: () => void): Promise<ReadingResult> {
    this.stopSpeech();
    const token = this.playToken;
    soundEngine.duckBgm(true);
    const result = await this.playReading(clip, token, onTime, onRetry);
    if (result.status === 'ended' && /^https?:/.test(clip.url)) this.preferLocalUntil = 0;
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

  private async playReading(clip: ReadingClip, token: number, onTime?: (seconds: number, duration: number) => void, onRetry?: () => void): Promise<ReadingResult> {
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

  public async speakVerse(poemId: PoemId, verseIndex: number): Promise<void> {
    const line = POEMS[poemId].lines.find(line => {
      const first = TEXTBOOK_CLIPS.get(line.voiceKey)!.firstVerse;
      return verseIndex >= first && verseIndex < first + line.verses.length;
    });
    if (!line) return;
    const { firstVerse } = TEXTBOOK_CLIPS.get(line.voiceKey)!;
    await this.speak(line.voiceKey, line.verses.length > 1 ? verseIndex - firstVerse : undefined);
  }

  public async speak(key: VoiceKey, part?: number): Promise<void> {
    if (classroomMuted) return;
    this.stopSpeech();
    const token = this.playToken;
    try { await this.speakTake(key, token, part); }
    finally { if (this.playToken === token) this.showVerse(); }
  }

  public async reviewPoem(poemId: PoemId) {
    const poem = POEMS[poemId];
    if (!classroomMuted) return this.speak(poem.fullVoiceKey);
    this.stopSpeech();
    const token = this.playToken;
    const verses = poem.lines.flatMap(line => line.verses);
    for (let index = 0; index < verses.length; index++) {
      if (token !== this.playToken) return;
      this.showVerse(poemId, index);
      await new Promise<void>(resolve => {
        this.activeResolve = resolve;
        this.activeTimer = window.setTimeout(resolve, 1350);
      });
    }
    if (token === this.playToken) {
      this.activeResolve = null;
      this.activeTimer = null;
      this.showVerse();
    }
  }

  private async speakTake(key: VoiceKey, myToken: number, part?: number): Promise<void> {
    const clip = TEXTBOOK_CLIPS.get(key);
    const single = part === undefined ? undefined : clip?.verses[part];
    if (part !== undefined && !single) return;
    const mark = (relative: number) => {
      if (!clip || myToken !== this.playToken) return;
      const index = part ?? relative;
      this.showVerse(clip.poemId, index < 0 ? -1 : clip.firstVerse + index);
    };
    if (clip) mark(clip.verses.length === 1 ? 0 : -1);

    const text = single?.text ?? VOICE_MANIFEST[key];
    const safetyMs = Math.max(2600, text.length * 420);

    soundEngine.duckBgm(true);

    const context = soundEngine.recordingContext();
    let parentBlob = await getParentVoice(key);
    if (myToken !== this.playToken) return;

    let parentRange = { start: 0, end: Infinity };
    if (parentBlob && single && clip) {
      // A parent may have recorded both opening verses of 江南 in one file.
      const buffer = context && await decodeRecording(context, parentBlob).catch(() => null);
      if (myToken !== this.playToken) return;
      if (buffer) {
        const rate = buffer.duration / (clip.end - clip.start);
        parentRange = { start: (single.start - clip.start) * rate, end: (single.end - clip.start) * rate };
      } else parentBlob = null;
    }
    if (parentBlob) {
      const objectUrl = URL.createObjectURL(parentBlob);
      try {
        const result = await textbookPlayer.play({ url: objectUrl, localFile: parentBlob, ...parentRange }, (now, duration) => {
          mark(verseInRecording(key, 'own', now, duration));
        });
        if (myToken !== this.playToken) return;
        if (result.status === 'ended') { soundEngine.duckBgm(false); return; }
      } finally { URL.revokeObjectURL(objectUrl); }
    }

    if (clip) {
      soundEngine.duckBgm(true);
      const announceWait = (state: 'loading' | 'retrying') => {
        if (myToken !== this.playToken) return;
        this.waitingForReading = true;
        this.onSceneReading?.(state);
      };
      const timer = window.setTimeout(() => announceWait('loading'), 950);
      let heardRecording = false;
      const excerpt = single ? { url: clip.url, start: single.start, end: single.end } : clip;
      // A slow external source should not hold up each step of a game. A manual
      // textbook request still uses the full timeout, even during this cooldown.
      const preferLocal = Date.now() < this.preferLocalUntil;
      const fallback = window.setTimeout(() => {
        if (myToken === this.playToken && !heardRecording) this.useBackupNow();
      }, 4000);
      const result: ReadingResult = preferLocal ? { status: 'stopped' } : await this.playReading(excerpt, myToken, (now) => {
        mark(verseInRecording(key, 'official', now));
        clearTimeout(timer);
        if (!heardRecording || this.waitingForReading) this.onSceneReading?.(null);
        this.waitingForReading = false;
        heardRecording = true;
      }, () => {
        clearTimeout(timer);
        announceWait('retrying');
      });
      clearTimeout(timer);
      clearTimeout(fallback);
      if (myToken !== this.playToken) return;
      this.waitingForReading = false;
      if (!preferLocal && result.status !== 'failed' && !this.skipToBackup) {
        this.onSceneReading?.(null);
        soundEngine.duckBgm(false);
        return;
      }
      if (!preferLocal && navigator.onLine) this.preferLocalUntil = Date.now() + 60_000;
      this.onSceneReading?.(result.status === 'failed' ? result : 'backup');
      this.skipToBackup = false;

      const cues = (bundledCues as Partial<Record<VoiceKey, number[]>>)[key];
      const start = part === undefined ? 0 : cues?.[part];
      const end = part === undefined ? Infinity : cues?.[part + 1] ?? Infinity;
      if (start !== undefined) {
        const backup = await textbookPlayer.play({ url: voiceClipUrl(key), start, end },
          now => mark(verseInRecording(key, 'bundled', now)));
        if (myToken !== this.playToken) return;
        if (backup.status === 'ended') { soundEngine.duckBgm(false); return; }
      }
      if (single) {
        await this.playSpeechSynthesis(single.text, myToken, safetyMs);
        return;
      }

      // Some system voices omit word-boundary events. Start each verse on actual utterance playback.
      const firstText = clip.verses[0].text.replace(/[，。！？]+$/, '');
      const intro = text.slice(0, Math.max(0, text.indexOf(firstText)));
      if (intro) {
        mark(-1);
        await this.playSpeechSynthesis(intro, myToken, safetyMs);
      }
      for (const [i, verse] of clip.verses.entries()) {
        if (myToken !== this.playToken) return;
        await this.playSpeechSynthesis(verse.text, myToken, safetyMs, () => mark(i));
      }
      return;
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

  private playSpeechSynthesis(text: string, token: number, safetyMs: number, onStart?: () => void): Promise<void> {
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
        // Pronunciation hints only for the device synthesizer. Keep the actual
        // poem, its captions, clip keys and the reader's own recordings intact.
        const spoken = text.replace(/残阳铺水/g, '残阳扑水').replace(/蜻蜓蛱蝶/g, '蜻蜓颊蝶')
          .replace(/只缘身在/g, '纸缘身在').replace(/掠过水面/g, '略过水面');
        const utter = new SpeechSynthesisUtterance(spoken);
        utter.lang = 'zh-CN';
        utter.rate = 0.86;
        utter.pitch = 1.12;

        const voices = window.speechSynthesis.getVoices();
        const zhVoices = voices.filter(v => /^(?:zh|cmn)(?:[-_]Hans)?[-_](?:CN|SG)$/i.test(v.lang));
        const preferred =
          zhVoices.find((v) =>
            /xiaoyi|xiaoxiao|yaoyao|tingting|meijia|natural/i.test(v.name),
          ) ?? zhVoices[0];
        if (preferred) {
          utter.voice = preferred;
        }

        utter.onend = finish;
        utter.onstart = () => onStart?.();
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      } catch {
        finish();
      }
    });
  }
}

export const voiceManager = new VoiceManager();
