import { useEffect, useState } from 'react';
import { getDeviceRecording, type ReadingRange } from './parentVoiceDb';

export type DeviceRecording = { url: string; range?: ReadingRange };

// Load before the play button is enabled so a tap can start its chosen file inside the user gesture.
export function useDeviceRecording(key: `reading/${string}` | undefined, revision: number) {
  const [loaded, setLoaded] = useState<{ key: string; revision: number; recording: DeviceRecording }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    let url = '';
    void getDeviceRecording(key).then(value => {
      if (!active) return;
      if (value) url = URL.createObjectURL(value.blob);
      setLoaded({ key, revision, recording: { url, range: value?.range } });
    });
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [key, revision]);
  return loaded?.key === key && loaded?.revision === revision ? loaded.recording : undefined;
}
