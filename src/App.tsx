import React, { useEffect, useState } from 'react';
import { POEMS } from './data/poems';
import { soundEngine } from './audio/soundEngine';
import { voiceManager } from './audio/voiceManager';
import { readingFailureMessage, type ReadingFailure } from './audio/textbookPlayer';
import {
  loadProgress,
  recordPoemCompletion,
  saveProgress,
  resetAllProgress,
  updateEyeCareSettings,
  updatePlacedStickers,
} from './storage/progressStore';
import type { AppScreen, EyeCareSettings, PlacedSticker, PoemConfig, PoemId, PoemSceneProps, ProgressState } from './types';
import { GRADES } from './types';
import { HomeMap } from './components/HomeMap';
import { RecitationLibrary } from './components/RecitationLibrary';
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
  const [screen, setScreen] = useState<AppScreen>(() => {
    const query = new URLSearchParams(window.location.search);
    const poem = query.get('poem');
    if (poem === 'yonge' || poem === 'jiangnan' || poem === 'chunxiao') {
      return { kind: 'poem', poemId: poem };
    }
    return { kind: query.get('view') === 'library' ? 'library' : 'home' };
  });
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
  const [readingNotice, setReadingNotice] = useState<'loading' | 'retrying' | ReadingFailure | null>(null);

  useEffect(() => {
    let timer = 0;
    voiceManager.onSceneReading = (state) => {
      setReadingNotice(state);
      clearTimeout(timer);
      if (state && typeof state !== 'string') timer = window.setTimeout(() => setReadingNotice(null), 5200);
    };
    return () => {
      clearTimeout(timer);
      voiceManager.onSceneReading = undefined;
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
    setReadingNotice(null);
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

  const openLibrary = () => {
    voiceManager.stopSpeech();
    const url = new URL(window.location.href);
    url.searchParams.set('view', 'library');
    url.searchParams.set('grade', String(grade));
    window.history.replaceState(window.history.state, '', url);
    setScreen({ kind: 'library' });
  };

  const goHome = () => {
    voiceManager.stopSpeech();
    const url = new URL(window.location.href);
    for (const key of ['view', 'term', 'entry']) url.searchParams.delete(key);
    window.history.replaceState(window.history.state, '', url);
    setScreen({ kind: 'home' });
  };

  const handleBackHome = () => {
    voiceManager.stopSpeech();
    setReadingNotice(null);
    setPoemStep(0);
    const url = new URL(window.location.href);
    url.searchParams.delete('poem');
    window.history.replaceState(window.history.state, '', url);
    setScreen({ kind: url.searchParams.get('view') === 'library' ? 'library' : 'home' });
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
        {readingNotice && <div className="reading-notice" role="status">
          {readingNotice === 'loading' ? '正在加载真人朗读…' : readingNotice === 'retrying' ? '正在重连真人录音…'
            : readingFailureMessage(readingNotice) + '。已切换到备用朗读。'}
        </div>}
        {screen.kind === 'home' && (
          <HomeMap
            grade={grade}
            onSelectGrade={selectGrade}
            progress={progress}
            onSelectPoem={handleEnterPoem}
            onOpenLibrary={openLibrary}
            onOpenGarden={() => {
              voiceManager.stopSpeech();
              setScreen({ kind: 'garden' });
            }}
            onOpenParentGate={() => setGatePurpose('parentCenter')}
          />
        )}

        {screen.kind === 'library' && (
          <RecitationLibrary grade={grade} onGrade={selectGrade} onHome={goHome} onGame={handleEnterPoem}
            practised={progress.practisedReadings} onPractise={(id) => setProgress(prev => {
              const marks = new Set(prev.practisedReadings);
              if (marks.has(id)) marks.delete(id); else marks.add(id);
              const next = { ...prev, practisedReadings: [...marks] };
              saveProgress(next);
              return next;
            })} />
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
