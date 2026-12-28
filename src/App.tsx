import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  connectClassroom, getClassroomMute, inClassroom, reportClassroomView,
  requestClassroomSound, returnToClassroom, subscribeClassroomMute,
} from './classroom';
import { POEMS } from './data/poems';
import { soundEngine } from './audio/soundEngine';
import { voiceManager } from './audio/voiceManager';
import { readingFailureMessage, type ReadingFailure } from './audio/textbookPlayer';
import {
  loadProgress,
  changeProgress,
  recordPoemCompletion,
  resetProgress,
  subscribeProgress,
  updateEyeCareSettings,
  updatePlacedStickers,
} from './storage/progressStore';
import type { AppScreen, EyeCareSettings, PlacedSticker, PlayMode, PoemConfig, PoemId, PoemSceneProps, ProgressState, StickerId } from './types';
import { navigate, readGrade, readScreen } from './navigation';
import { HomeMap } from './components/HomeMap';
import { MagicMicStage } from './components/MagicMicStage';
import { ParentCenterModal } from './components/ParentCenterModal';
import { ParentalGateModal } from './components/ParentalGateModal';
import { PoemHeaderCard } from './components/PoemHeaderCard';
import { PictureRelay } from './components/PictureRelay';
import { SleepyGuardOverlay } from './components/SleepyGuardOverlay';
import { StickerGarden } from './components/StickerGarden';
import { StickerRewardModal } from './components/StickerRewardModal';
import { ChunXiaoScene } from './components/scenes/ChunXiaoScene';
import { JiangNanScene } from './components/scenes/JiangNanScene';
import { YongEScene } from './components/scenes/YongEScene';

import { IllustratedPoemScene } from './components/scenes/IllustratedPoemScene';
import { PoetryPlay } from './components/play/PoetryPlay';

// Keep the 135-entry textbook catalogue out of the classroom's initial poetry download.
const RecitationLibrary = React.lazy(async () => ({
  default: (await import('./components/RecitationLibrary')).RecitationLibrary,
}));

const classicScenes: Partial<Record<PoemId, React.ComponentType<PoemSceneProps>>> = {
  yonge: YongEScene,
  jiangnan: JiangNanScene,
  chunxiao: ChunXiaoScene,
};

type GatePurpose = 'parentCenter' | 'extendSleep' | null;

export const App: React.FC = () => {
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [screen, setScreen] = useState<AppScreen>(readScreen);
  const muted = React.useSyncExternalStore(subscribeClassroomMute, getClassroomMute);
  const [entered, setEntered] = useState(!inClassroom || typeof IntersectionObserver === 'undefined');
  const grade = readGrade();
  const rewardRequest = useRef<symbol | null>(null);
  const gardenPoem = useRef<PoemId | undefined>(undefined);
  const fromGarden = useRef(false);
  const [poemStep, setPoemStep] = useState(0);
  const [replaySignal, setReplaySignal] = useState(0);

  const [gatePurpose, setGatePurpose] = useState<GatePurpose>(null);
  const [showParentCenter, setShowParentCenter] = useState(false);
  const [sleepGuardOpen, setSleepGuardOpen] = useState(() => {
    if (!inClassroom) return false;
    try { return sessionStorage.getItem('gushi_classroom_rest') === 'yes'; }
    catch { return false; }
  });
  const activeSeconds = useRef(0);
  const [readingNotice, setReadingNotice] = useState<'loading' | 'retrying' | 'backup' | ReadingFailure | null>(null);

  useEffect(() => {
    if (entered) return;
    // The simulator warms up an offscreen iframe before the child chooses the classroom game.
    // Keep the host handshake live, but wait until the frame is on screen to mount a talking scene.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0)) setEntered(true);
    });
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [entered]);

  useEffect(() => {
    reportClassroomView(screen, sleepGuardOpen);
    if (inClassroom) {
      try {
        if (sleepGuardOpen) sessionStorage.setItem('gushi_classroom_rest', 'yes');
        else sessionStorage.removeItem('gushi_classroom_rest');
      } catch { /* The current visit still enforces the break with memory alone. */ }
    }
  }, [screen, sleepGuardOpen]);

  useEffect(() => connectClassroom(section => {
    const menu = section === 'books' || section === 'garden';
    if (section === 'garden') gardenPoem.current = undefined;
    navigate({
      poem: menu ? null : section, view: section === 'garden' ? 'garden' : null,
      term: null, entry: null,
      grade: menu ? String(readGrade()) : '1',
    }, 'replace');
  }), []);

  React.useLayoutEffect(() => {
    if (!muted) return;
    voiceManager.stopSpeech();
    setShowParentCenter(false);
    setGatePurpose(null);
    setReadingNotice(null);
  }, [muted]);

  useEffect(() => {
    const refresh = () => setProgress(loadProgress());
    const unsubscribe = subscribeProgress(refresh);
    refresh();
    return unsubscribe;
  }, []);

  useEffect(() => {
    const sync = () => {
      rewardRequest.current = null;
      voiceManager.stopSpeech();
      setShowParentCenter(false);
      setGatePurpose(null);
      setReadingNotice(null);
      setPoemStep(0);
      setReplaySignal(0);
      setScreen(readScreen());
    };
    window.addEventListener('popstate', sync);
    window.addEventListener('gushi-navigate', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('gushi-navigate', sync);
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    voiceManager.onSceneReading = (state) => {
      setReadingNotice(state);
      clearTimeout(timer);
      if (state === 'backup' || (state && typeof state !== 'string')) {
        timer = window.setTimeout(() => setReadingNotice(null), 3200);
      }
    };
    return () => {
      clearTimeout(timer);
      voiceManager.onSceneReading = undefined;
    };
  }, []);

  // Sync background music preference
  useEffect(() => {
    const syncBgm = () => soundEngine.setBgmActive(entered && !muted && progress.settings.bgmEnabled && !sleepGuardOpen && !document.hidden);
    syncBgm();
    document.addEventListener('visibilitychange', syncBgm);
    return () => document.removeEventListener('visibilitychange', syncBgm);
  }, [entered, muted, progress.settings.bgmEnabled, sleepGuardOpen]);

  const startBreak = useCallback(() => {
    voiceManager.stopSpeech();
    setGatePurpose(null);
    setShowParentCenter(false);
    setReadingNotice(null);
    setSleepGuardOpen(true);
    activeSeconds.current = 0;
  }, []);

  useEffect(() => {
    if (!entered || !sleepGuardOpen) return;
    void voiceManager.speak('sleep_guard');
    return () => voiceManager.stopSpeech();
  }, [entered, sleepGuardOpen]);

  // Eye-care active usage timer
  useEffect(() => {
    const limitMin = progress.settings.limitMinutes;
    if (!entered || limitMin <= 0 || sleepGuardOpen) return;

    const timer = window.setInterval(() => {
      if (!document.hidden && ++activeSeconds.current >= limitMin * 60) startBreak();
    }, 1000);

    return () => window.clearInterval(timer);
  }, [entered, progress.settings.limitMinutes, sleepGuardOpen, startBreak]);

  const handleEnterPoem = (poemId: PoemId) => {
    navigate({ poem: poemId, ...(inClassroom && { grade: String(POEMS[poemId].grade) }) });
  };

  const openPlay = (view: PlayMode | 'relay', poemId: PoemId) => {
    soundEngine.unlockAudio();
    if (screen.kind !== 'studio') fromGarden.current = screen.kind === 'garden';
    if (screen.kind === 'garden') gardenPoem.current = poemId;
    navigate({ view, poem: poemId, grade: String(POEMS[poemId].grade), term: null, entry: null },
      screen.kind === 'home' || screen.kind === 'garden' ? 'push' : 'replace');
  };
  const startRelay = (id: PoemId) => openPlay('relay', id);

  const selectGrade = (next: PoemConfig['grade']) => {
    navigate({ grade: String(next), entry: null }, 'replace');
  };

  const openLibrary = () => {
    navigate({ view: 'library', grade: String(grade) });
  };

  const goHome = () => {
    const shelf = 'poemId' in screen ? { grade: String(POEMS[screen.poemId].grade) } : {};
    navigate({ view: null, term: null, entry: null, poem: null, ...shelf }, 'up');
  };

  const handleBackHome = () => {
    if (returnToClassroom()) {
      voiceManager.stopSpeech();
      return;
    }
    if (screen.kind === 'garden') goHome();
    else navigate({ poem: null }, 'up');
  };

  const handleFinishInteractiveScene = (poemId: PoemId) => {
    setReadingNotice(null);
    setScreen({ kind: 'mic', poemId });
  };

  const handleFinishMic = async (poemId: PoemId) => {
    if (rewardRequest.current) return;
    const ticket = rewardRequest.current = Symbol();
    let newlyUnlocked: StickerId[] = [];
    await changeProgress(prev => {
      const result = recordPoemCompletion(prev, poemId);
      newlyUnlocked = result.newlyUnlocked;
      return result.next;
    });
    if (rewardRequest.current === ticket) {
      setReadingNotice(null);
      setScreen({ kind: 'reward', poemId, newlyUnlocked });
    }
  };

  const handleUpdatePlaced = (item: PlacedSticker, action: 'add' | 'move' | 'remove') => {
    void changeProgress(prev => updatePlacedStickers(prev, item, action));
  };

  const handleUpdateSettings = (patch: Partial<EyeCareSettings>) => {
    void changeProgress(prev => updateEyeCareSettings(prev, patch));
    if (typeof patch.limitMinutes === 'number') {
      activeSeconds.current = 0;
    }
  };

  const handleGatePass = () => {
    const purpose = gatePurpose;
    setGatePurpose(null);
    if (purpose === 'parentCenter') {
      setShowParentCenter(true);
    } else if (purpose === 'extendSleep') {
      setSleepGuardOpen(false);
      activeSeconds.current = 0;
    }
  };

  const ClassicScene = screen.kind === 'poem' ? classicScenes[screen.poemId] : undefined;
  const waiting = readingNotice === 'loading' || readingNotice === 'retrying';
  const usingBackup = !!readingNotice && !waiting;
  const inPlay = screen.kind === 'explore' || screen.kind === 'theater' || screen.kind === 'studio';

  if (!entered) return null;

  return (
    <div
      className="app-viewport"
      onPointerDown={() => {
        soundEngine.unlockAudio();
      }}
    >
      <div className="stage-frame">
        {!sleepGuardOpen && <>
        {readingNotice && ((!inPlay && screen.kind !== 'poem' && screen.kind !== 'relay') || waiting) && <div className="reading-notice" role="status">
          {readingNotice === 'loading' ? '正在加载真人朗读…' : readingNotice === 'retrying' ? '正在重连真人录音…'
            : readingNotice === 'backup' ? '正在使用备用朗读' : readingFailureMessage(readingNotice) + '。已切换到备用朗读。'}
          {waiting && <button type="button" onClick={() => voiceManager.useBackupNow()}>
            先听备用
          </button>}
        </div>}
        {screen.kind === 'home' && (
          <HomeMap
            grade={grade}
            onSelectGrade={selectGrade}
            progress={progress}
            onSelectPoem={handleEnterPoem}
            onPlay={openPlay}
            onRelay={startRelay}
            onOpenLibrary={openLibrary}
            onOpenGarden={() => { gardenPoem.current = undefined; navigate({ view: 'garden' }); }}
            onOpenParentGate={() => setGatePurpose('parentCenter')}
          />
        )}

        {screen.kind === 'relay' && (
          <PictureRelay poem={POEMS[screen.poemId]} usingBackup={usingBackup} onSelect={startRelay}
            onBack={goHome} onPlay={() => navigate({ view: null, poem: screen.poemId }, 'replace')} />
        )}

        {inPlay &&
          <PoetryPlay key={screen.kind === 'studio' ? 'studio' : screen.kind + screen.poemId}
            mode={screen.kind} poem={POEMS[screen.poemId]} board={progress.freeBoard} usingBackup={usingBackup}
            onPlay={openPlay} onBack={screen.kind === 'studio' && fromGarden.current
              ? () => navigate({ view: 'garden', poem: null }, 'up') : goHome} />}

        {screen.kind === 'library' && (
          <React.Suspense fallback={<div className="shelf-wait" role="status">正在翻开课本…</div>}>
          <RecitationLibrary grade={grade} onHome={goHome} onGame={handleEnterPoem}
            practised={progress.practisedReadings} onPractise={(id, marked) => void changeProgress(prev => {
              const marks = new Set(prev.practisedReadings);
              if (marked) marks.add(id); else marks.delete(id);
              return { ...prev, practisedReadings: [...marks] };
            })} />
          </React.Suspense>
        )}

        {screen.kind === 'poem' && (
          <div className="poem-screen" key={screen.poemId}>
            <PoemHeaderCard
              poem={POEMS[screen.poemId]}
              usingBackup={usingBackup}
              step={poemStep}
              onBackHome={handleBackHome}
              onReplayAudio={() => {
                if (muted) requestClassroomSound();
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
                spokenQuizzes={progress.settings.spokenQuizzes}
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
            onRelay={() => startRelay(screen.poemId)}
            newlyUnlocked={screen.newlyUnlocked}
            onGoGarden={() => {
              gardenPoem.current = screen.poemId;
              navigate({ view: 'garden', poem: null, entry: null, term: null }, 'replace');
            }}
            onBackHome={handleBackHome}
          />
        )}

        {screen.kind === 'garden' && (
          <StickerGarden
            progress={progress}
            initialPoem={gardenPoem.current}
            onStudio={id => openPlay('studio', id)}
            onStartPoem={handleEnterPoem}
            onUpdatePlaced={handleUpdatePlaced}
            onBackHome={handleBackHome}
          />
        )}

        {showParentCenter && (
          <ParentCenterModal
            progress={progress}
            onUpdateSettings={handleUpdateSettings}
            onPreviewSleepGuard={startBreak}
            onResetProgress={scope => void changeProgress(prev => resetProgress(prev, scope))}
            onClose={() => setShowParentCenter(false)}
          />
        )}
        </>}
        {sleepGuardOpen && (
          <SleepyGuardOverlay onRequestExtend={() => setGatePurpose('extendSleep')} />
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
