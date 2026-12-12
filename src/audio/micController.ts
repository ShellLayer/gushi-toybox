import { classroomMuted } from '../classroom';
import { playDecodedRecording } from './localRecording';
import { soundEngine } from './soundEngine';

export interface MicSession {
  supported: boolean;
  recordable: boolean;
  setPaused?: (paused: boolean) => void;
  stop: () => Promise<Blob | null>;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export async function startMicSession(
  onEnergy: (level0to1: number) => void,
  signal: AbortSignal,
): Promise<MicSession> {
  if (
    classroomMuted || signal.aborted || typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    return { supported: false, recordable: false, stop: async () => null };
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch {
    return { supported: false, recordable: false, stop: async () => null };
  }

  // A browser permission prompt can outlive the screen that requested it.
  const releaseTracks = () => stream.getTracks().forEach(track => track.stop());
  if (signal.aborted) {
    releaseTracks();
    return { supported: false, recordable: false, stop: async () => null };
  }

  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let rafId = 0;
  let paused = false;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
      sourceNode = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      sourceNode.connect(analyser);

      const timeData = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!analyser || signal.aborted) return;
        if (paused) {
          rafId = window.requestAnimationFrame(tick);
          return;
        }
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const centered = (timeData[i] - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        // Gentle boost so quiet toddler voices still bloom petals easily
        const normalized = Math.min(1, Math.max(0, (rms - 0.015) * 6.8));
        onEnergy(normalized);
        if (!stopping) rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }
  } catch {
    // Keep MediaRecorder running even if analyser setup fails
  }

  let recorder: MediaRecorder | null = null;
  const chunks: Blob[] = [];
  let mimeType = '';
  try {
    const chosen = pickSupportedMimeType();
    recorder = chosen ? new MediaRecorder(stream, { mimeType: chosen }) : new MediaRecorder(stream);
    mimeType = recorder.mimeType || chosen || '';
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };
    recorder.start(200);
  } catch {
    recorder = null;
  }

  let stopping: Promise<Blob | null> | undefined;
  const setPaused = (next: boolean) => {
    if (stopping || next === paused) return;
    paused = next;
    // Mute the source as well as pausing the recorder. This also covers browsers
    // that cannot suspend a recorder while keeping the same take.
    for (const track of stream.getAudioTracks()) track.enabled = !paused;
    try {
      if (paused && recorder?.state === 'recording') recorder.pause();
      if (!paused && recorder?.state === 'paused') recorder.resume();
    } catch {
      // The recorder may already have ended when a device is disconnected.
    }
  };
  const stop = () => {
    if (stopping) return stopping;
    signal.removeEventListener('abort', stop);
    window.cancelAnimationFrame(rafId);
    stopping = new Promise<Blob | null>((resolve) => {
      if (!recorder || recorder.state === 'inactive') return resolve(null);
      const finish = () => {
        clearTimeout(timer);
        resolve(chunks.length ? new Blob(chunks, { type: chunks[0].type || mimeType }) : null);
      };
      const timer = window.setTimeout(finish, 900);
      recorder.onstop = finish;
      try { recorder.stop(); } catch { finish(); }
    });
    releaseTracks();
    sourceNode?.disconnect();
    analyser?.disconnect();
    void audioCtx?.close().catch(() => {});
    if (!signal.aborted) onEnergy(0);
    return stopping;
  };
  signal.addEventListener('abort', stop, { once: true });
  if (!analyser && !recorder) void stop();
  return { supported: !!(analyser || recorder), recordable: !!recorder, setPaused, stop };
}

export async function playRecordedAudio(blob: Blob, cutePitchMode: boolean, signal: AbortSignal): Promise<void> {
  if (classroomMuted || signal.aborted) return;
  const rate = cutePitchMode ? 1.28 : 1;
  const ctx = soundEngine.recordingContext();
  if (ctx) {
    const result = await playDecodedRecording(ctx, blob, { start: 0, end: Infinity }, signal, undefined, rate);
    if (result.status !== 'failed') return;
  }
  if (!signal.aborted) await playWithHtmlAudio(blob, rate, signal);
}

function playWithHtmlAudio(blob: Blob, rate: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      audio.pause();
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish;
    let timer = window.setTimeout(finish, 8000);
    audio.ontimeupdate = () => { clearTimeout(timer); timer = window.setTimeout(finish, 8000); };
    signal.addEventListener('abort', finish, { once: true });
    audio.play().catch(finish);
  });
}
