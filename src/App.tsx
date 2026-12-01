import React, { useEffect, useState } from 'react';
import { POEMS } from './data/poems';
import { soundEngine } from './audio/soundEngine';
import { voiceManager } from './audio/voiceManager';
import {
  loadProgress,
  recordPoemCompletion,
  resetAllProgress,
  updateEyeCareSettings,
  updatePlacedStickers,
} from './storage/progressStore';
import type { AppScreen, EyeCareSettings, PlacedSticker, PoemConfig, PoemId, PoemSceneProps, ProgressState } from './types';
import { GRADES } from './types';
import { HomeMap } from './components/HomeMap';
import { MagicMicStage } from './components/MagicMicStage';
import { ParentCenterModal } from './components/ParentCenterModal';
import { ParentalGateModal } from './components/ParentalGateModal';
import { PoemHeaderCard } from './components/PoemHeaderCard';
import { SleepyGuardOverlay } from './components/SleepyGuardOverlay';
import { StickerGarden } from './components/StickerGarden';
import { StickerRewardModal } from './components/StickerRewardModal';
import { ChunXiaoScene } from './components/scenes/ChunXiaoScene';
import { JiangNanScene } from './components/scenes/JiangNanScene';
import { YongEScene } from './components/scenes/YongEScene';

import { IllustratedPoemScene } from './components/scenes/IllustratedPoemScene';

const classicScenes: Partial<Record<PoemId, React.ComponentType<PoemSceneProps>>> = {
  yonge: YongEScene,
  jiangnan: JiangNanScene,
  chunxiao: ChunXiaoScene,
};

type GatePurpose = 'parentCenter' | 'extendSleep' | null;

export const App: React.FC = () => {
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [screen, setScreen] = useState<AppScreen>({ kind: 'home' });
  const [grade, setGrade] = useState<PoemConfig['grade']>(() => {
    const selected = new URLSearchParams(window.location.search).get('grade');
    return GRADES.find((item) => String(item) === selected) ?? 1;
  });
  const [poemStep, setPoemStep] = useState(0);
  const [replaySignal, setReplaySignal] = useState(0);

  const [gatePurpose, setGatePurpose] = useState<GatePurpose>(null);
  const [showParentCenter, setShowParentCenter] = useState(false);
  const [sleepGuardOpen, setSleepGuardOpen] = useState(false);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [readingFallback, setReadingFallback] = useState(false);

  useEffect(() => {
    let timer = 0;
    voiceManager.onReadingFallback = () => {
      setReadingFallback(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setReadingFallback(false), 4000);
    };
    return () => {
      clearTimeout(timer);
      voiceManager.onReadingFallback = undefined;
    };
  }, []);

  // Sync background music preference
  useEffect(() => {
    const syncBgm = () => soundEngine.setBgmActive(progress.settings.bgmEnabled && !document.hidden);
    syncBgm();
    document.addEventListener('visibilitychange', syncBgm);
    return () => document.removeEventListener('visibilitychange', syncBgm);
  }, [progress.settings.bgmEnabled]);

  // Eye-care active usage timer
  useEffect(() => {
    const limitMin = progress.settings.limitMinutes;
    if (limitMin <= 0 || sleepGuardOpen) return;

    const timer = window.setInterval(() => {
      setActiveSeconds((prev) => {
        const next = prev + 1;
        if (next >= limitMin * 60) {
          setSleepGuardOpen(true);
          voiceManager.stopSpeech();
          void voiceManager.speak('sleep_guard');
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [progress.settings.limitMinutes, sleepGuardOpen]);

  // Prevent unused state warning while exposing future readout if needed
  void activeSeconds;

  const handleEnterPoem = (poemId: PoemId) => {
    voiceManager.stopSpeech();
    setPoemStep(0);
    setReplaySignal(0);
    setScreen({ kind: 'poem', poemId });
  };

  const selectGrade = (next: PoemConfig['grade']) => {
    setGrade(next);
    const url = new URL(window.location.href);
    url.searchParams.set('grade', String(next));
    window.history.replaceState(window.history.state, '', url);
  };

  const handleBackHome = () => {
    voiceManager.stopSpeech();
    setPoemStep(0);
    setScreen({ kind: 'home' });
  };

  const handleFinishInteractiveScene = (poemId: PoemId) => {
    setScreen({ kind: 'mic', poemId });
  };

  const handleFinishMic = (poemId: PoemId) => {
    const { next, newlyUnlocked } = recordPoemCompletion(progress, poemId);
    setProgress(next);
    setScreen({ kind: 'reward', poemId, newlyUnlocked });
  };

  const handleUpdatePlaced = (placed: PlacedSticker[]) => {
    setProgress((prev) => updatePlacedStickers(prev, placed));
  };

  const handleUpdateSettings = (patch: Partial<EyeCareSettings>) => {
    setProgress((prev) => updateEyeCareSettings(prev, patch));
    if (typeof patch.limitMinutes === 'number') {
      setActiveSeconds(0);
    }
  };

  const handleGatePass = () => {
    const purpose = gatePurpose;
    setGatePurpose(null);
    if (purpose === 'parentCenter') {
      setShowParentCenter(true);
    } else if (purpose === 'extendSleep') {
      setSleepGuardOpen(false);
      setActiveSeconds(0);
    }
  };

  const ClassicScene = screen.kind === 'poem' ? classicScenes[screen.poemId] : undefined;

  return (
    <div
      className="app-viewport"
      onPointerDown={() => {
        soundEngine.unlockAudio();
      }}
    >
      <div className="stage-frame">
        {readingFallback && <div className="reading-notice" role="status">教材录音暂时无法播放，已切换到备用朗读。</div>}
        {screen.kind === 'home' && (
          <HomeMap
            grade={grade}
            onSelectGrade={selectGrade}
            progress={progress}
            onSelectPoem={handleEnterPoem}
            onOpenGarden={() => {
              voiceManager.stopSpeech();
              setScreen({ kind: 'garden' });
            }}
            onOpenParentGate={() => setGatePurpose('parentCenter')}
          />
        )}

        {screen.kind === 'poem' && (
          <div className="poem-screen">
            <PoemHeaderCard
              poem={POEMS[screen.poemId]}
              activeLineIndex={Math.min(poemStep, POEMS[screen.poemId].lines.length - 1)}
              onBackHome={handleBackHome}
              onReplayAudio={() => {
                soundEngine.unlockAudio();
                setReplaySignal((n) => n + 1);
              }}
            />

            {ClassicScene ? (
              <ClassicScene
                currentStep={poemStep}
                onAdvanceStep={setPoemStep}
                onPoemFinish={() => handleFinishInteractiveScene(screen.poemId)}
                replaySignal={replaySignal}
              />
            ) : (
              <IllustratedPoemScene
                poemId={screen.poemId}
                currentStep={poemStep}
                onAdvanceStep={setPoemStep}
                onPoemFinish={() => handleFinishInteractiveScene(screen.poemId)}
                replaySignal={replaySignal}
              />
            )}
          </div>
        )}

        {screen.kind === 'mic' && (
          <MagicMicStage
            poemId={screen.poemId}
            onFinishMic={() => handleFinishMic(screen.poemId)}
            onBackHome={handleBackHome}
          />
        )}

        {screen.kind === 'reward' && (
          <StickerRewardModal
            poemId={screen.poemId}
            newlyUnlocked={screen.newlyUnlocked}
            onGoGarden={() => setScreen({ kind: 'garden' })}
            onBackHome={handleBackHome}
          />
        )}

        {screen.kind === 'garden' && (
          <StickerGarden
            progress={progress}
            onUpdatePlaced={handleUpdatePlaced}
            onBackHome={handleBackHome}
          />
        )}

        {sleepGuardOpen && (
          <SleepyGuardOverlay onRequestExtend={() => setGatePurpose('extendSleep')} />
        )}

        {showParentCenter && (
          <ParentCenterModal
            progress={progress}
            onUpdateSettings={handleUpdateSettings}
            onPreviewSleepGuard={() => {
              setShowParentCenter(false);
              setSleepGuardOpen(true);
              void voiceManager.speak('sleep_guard');
            }}
            onResetProgress={() => {
              setProgress((prev) => resetAllProgress(prev));
            }}
            onClose={() => setShowParentCenter(false)}
          />
        )}

        {gatePurpose !== null && (
          <ParentalGateModal
            title={gatePurpose === 'extendSleep' ? '延长游玩时间' : '进入家长中心'}
            onPass={handleGatePass}
            onCancel={() => setGatePurpose(null)}
          />
        )}
      </div>
    </div>
  );
};

export default App;
