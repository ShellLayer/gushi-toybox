import { useEffect, useState } from 'react';
import { getDeviceRecording, type ReadingRange } from './parentVoiceDb';

export type DeviceRecording = { url: string; blob?: Blob; range?: ReadingRange };
export type ReadingKey = `reading/${string}`;

// Load before the play button is enabled so a tap can start its chosen file inside the user gesture.
export function useDeviceRecordings(keys: ReadingKey[], revision: number) {
  const signature = JSON.stringify([...new Set(keys)].sort());
  const [loaded, setLoaded] = useState<{ signature: string; revision: number; recordings: Map<ReadingKey, DeviceRecording> }>();
  useEffect(() => {
    let active = true;
    const urls: string[] = [];
    const keys: ReadingKey[] = JSON.parse(signature);
    void Promise.all(keys.map(async key => [key, await getDeviceRecording(key)] as const)).then(entries => {
      if (!active) return;
      const recordings = new Map<ReadingKey, DeviceRecording>();
      for (const [key, value] of entries) {
        const url = value ? URL.createObjectURL(value.blob) : '';
        if (url) urls.push(url);
        recordings.set(key, { url, blob: value?.blob, range: value?.range });
      }
      setLoaded({ signature, revision, recordings });
    });
    return () => { active = false; urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [signature, revision]);
  return loaded?.signature === signature && loaded.revision === revision ? loaded.recordings : undefined;
}
