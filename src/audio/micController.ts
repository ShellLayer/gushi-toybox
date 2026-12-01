export interface MicSession {
  supported: boolean;
  stop: () => Promise<Blob | null>;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export async function startMicSession(
  onEnergy: (level0to1: number) => void,
): Promise<MicSession> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    return { supported: false, stop: async () => null };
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
    return { supported: false, stop: async () => null };
  }

  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let rafId = 0;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      sourceNode = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      sourceNode.connect(analyser);

      const timeData = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!analyser) return;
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
        rafId = window.requestAnimationFrame(tick);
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
    mimeType = recorder.mimeType || chosen || 'audio/webm';
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };
    recorder.start(200);
  } catch {
    recorder = null;
  }

  let stopped = false;
  return {
    supported: true,
    stop: async () => {
      if (stopped) return null;
      stopped = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      onEnergy(0);

      let recordedBlob: Blob | null = null;
      if (recorder && recorder.state !== 'inactive') {
        recordedBlob = await new Promise<Blob | null>((resolve) => {
          let resolved = false;
          const finish = () => {
            if (resolved) return;
            resolved = true;
            if (chunks.length > 0) {
              resolve(new Blob(chunks, { type: mimeType || 'audio/webm' }));
            } else {
              resolve(null);
            }
          };
          recorder!.onstop = finish;
          window.setTimeout(finish, 900);
          try {
            recorder!.stop();
          } catch {
            finish();
          }
        });
      }

      try {
        sourceNode?.disconnect();
        analyser?.disconnect();
        await audioCtx?.close();
      } catch {
        // Ignore cleanup errors
      }
      stream.getTracks().forEach((track) => track.stop());
      return recordedBlob;
    },
  };
}

export async function playRecordedAudio(blob: Blob, cutePitchMode: boolean): Promise<void> {
  if (!cutePitchMode) {
    await playWithHtmlAudio(blob, 1.0);
    return;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    await playWithHtmlAudio(blob, 1.28);
    return;
  }

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') await ctx.resume();
    const arr = await blob.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arr);
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.playbackRate.value = 1.28;
    src.connect(ctx.destination);

    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        void ctx.close().catch(() => {});
        resolve();
      };
      src.onended = finish;
      window.setTimeout(finish, Math.max(1800, (audioBuf.duration / 1.28) * 1000 + 300));
      src.start(0);
    });
  } catch {
    await playWithHtmlAudio(blob, 1.28);
  }
}

function playWithHtmlAudio(blob: Blob, rate: number): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.playbackRate = rate;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve();
    };
    audio.onended = finish;
    audio.onerror = finish;
    window.setTimeout(finish, 8000);
    audio.play().catch(finish);
  });
}
