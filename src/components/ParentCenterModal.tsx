import { classroomMuted } from '../classroom';
import { GRADE_LABELS } from '../types';
import React, { useEffect, useRef, useState } from 'react';
import { Clock, Eye, Mic, Play, RotateCcw, Smartphone, Square, Trash2, Volume2, X } from 'lucide-react';
import { POEM_LIST, STICKER_LIST, VOICE_ENTRIES } from '../data/poems';
import { type VoiceKey } from '../data/voiceManifest';
import { startMicSession, type MicSession } from '../audio/micController';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { deleteParentVoice, getAllRecordedKeys, saveParentVoice } from '../storage/parentVoiceDb';
import type { EyeCareSettings, ProgressState } from '../types';

interface ParentCenterModalProps {
  progress: ProgressState;
  onUpdateSettings: (patch: Partial<EyeCareSettings>) => void;
  onPreviewSleepGuard: () => void;
  onResetProgress: (scope: 'stickers' | 'all') => void;
  onClose: () => void;
}

const TIME_LIMITS = [
  { label: '5 分钟', value: 5 },
  { label: '10 分钟', value: 10 },
  { label: '15 分钟', value: 15 },
  { label: '20 分钟', value: 20 },
  { label: '不限时', value: 0 },
];

export const ParentCenterModal: React.FC<ParentCenterModalProps> = ({
  progress,
  onUpdateSettings,
  onPreviewSleepGuard,
  onResetProgress,
  onClose,
}) => {
  const [recordedKeys, setRecordedKeys] = useState<Set<VoiceKey>>(new Set());
  const [recordingKey, setRecordingKey] = useState<VoiceKey | null>(null);
  const [waitingForMic, setWaitingForMic] = useState(false);
  const [micNotice, setMicNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState<'stickers' | 'all' | null>(null);

  const micSessionRef = useRef<MicSession | null>(null);
  const micRequest = useRef<AbortController | null>(null);

  const refreshKeys = async () => {
    const keys = await getAllRecordedKeys();
    setRecordedKeys(new Set(keys));
  };

  useEffect(() => {
    void refreshKeys();
    return () => {
      micRequest.current?.abort();
      micSessionRef.current = null;
      voiceManager.stopSpeech();
    };
  }, []);

  const handleToggleRecord = async (key: VoiceKey) => {
    setMicNotice(null);
    const previous = micSessionRef.current;
    micSessionRef.current = null;
    micRequest.current?.abort();
    if (recordingKey === key) {
      setRecordingKey(null);
      setWaitingForMic(false);
      try {
        const blob = await previous?.stop();
        if (blob) {
          await saveParentVoice(key, blob);
          await refreshKeys();
        }
      } catch {
        setMicNotice('录音未能保存，请检查浏览器存储空间后重试。');
      }
      return;
    }

    const request = micRequest.current = new AbortController();
    setRecordingKey(key);
    setWaitingForMic(true);
    voiceManager.stopSpeech();
    const session = await startMicSession(() => {}, request.signal);
    if (request.signal.aborted) return;
    setWaitingForMic(false);
    if (!session.recordable) {
      request.abort();
      setRecordingKey(null);
      setMicNotice(
        '无法打开麦克风：请确认浏览器已授予录音权限，且使用 localhost 或 HTTPS 打开页面。',
      );
      return;
    }
    micSessionRef.current = session;
  };

  const handleDeleteRecord = async (key: VoiceKey) => {
    await deleteParentVoice(key);
    await refreshKeys();
  };

  const groupedEntries = VOICE_ENTRIES.reduce<Record<string, typeof VOICE_ENTRIES>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="家长中心">
      <div
        className="paper-card parent-scrollable"
        style={{
          width: 'min(760px, 94%)',
          maxHeight: '88%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '2px solid #EADBC0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#FFF9EC',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 22, color: '#4A3E35' }}>家长中心</h2>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#85776A' }}>
              已解锁贴纸 {progress.unlockedStickers.length}/{STICKER_LIST.length} · 小红花 {progress.flowerCount} 朵
            </p>
          </div>
          <button
            type="button"
            aria-label="关闭家长中心"
            onClick={onClose}
            className="toy-btn"
            style={{
              width: 42,
              height: 42,
              background: '#F2E7CF',
              color: '#4A3E35',
              boxShadow: 'none',
            }}
          >
            <X size={22} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* 1. Eye-Care & Audio Settings */}
          <section
            style={{
              background: '#FFFDF7',
              border: '2px solid #EADBC0',
              borderRadius: 18,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Clock size={19} color="#5E9A78" />
              <strong style={{ fontSize: 16 }}>护眼定时与声音设置</strong>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {TIME_LIMITS.map((opt) => {
                const active = progress.settings.limitMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ limitMinutes: opt.value })}
                    style={{
                      border: active ? '2px solid #5E9A78' : '2px solid #E3D3B3',
                      background: active ? '#E5F4EC' : '#FFFDF7',
                      color: active ? '#3D7254' : '#6A5B4E',
                      borderRadius: 999,
                      padding: '6px 14px',
                      fontWeight: 700,
                      fontSize: 14,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  const next = !progress.settings.bgmEnabled;
                  onUpdateSettings({ bgmEnabled: next });
                  soundEngine.setBgmActive(next);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: '2px solid #E3D3B3',
                  background: progress.settings.bgmEnabled ? '#FFF3D1' : '#F4EFE4',
                  color: '#4A3E35',
                  borderRadius: 12,
                  padding: '8px 14px',
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                <Volume2 size={17} />
                <span>轻柔背景音乐：{progress.settings.bgmEnabled ? '已开启' : '已关闭'}</span>
              </button>
              <label className="quiz-setting">
                <input type="checkbox" checked={progress.settings.spokenQuizzes}
                  onChange={event => onUpdateSettings({ spokenQuizzes: event.target.checked })} />
                <span>问答语音引导<small>读出题目和选项，孩子试听后点对勾作答。</small></span>
              </label>

              <button
                type="button"
                onClick={onPreviewSleepGuard}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: '2px solid #B7CEDC',
                  background: '#EAF3F7',
                  color: '#3B5668',
                  borderRadius: 12,
                  padding: '8px 14px',
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                <Eye size={17} />
                <span>预览护眼休息界面</span>
              </button>

              {confirmReset === null ? <>
                <button type="button" className="progress-reset" onClick={() => setConfirmReset('stickers')}>
                  <RotateCcw size={16}/>重置贴纸进度</button>
                <button type="button" className="progress-reset" onClick={() => setConfirmReset('all')}>
                  <Trash2 size={16}/>清空全部学习进度</button>
              </> : <div className="progress-reset-confirm">
                <p>{confirmReset === 'stickers' ? '将清空收藏的贴纸和自由贴画。'
                  : '将清空已完成的古诗、小红花、贴纸、自由贴画和所有诵读练习标记。'}</p>
                <button type="button" className="progress-reset" onClick={() => setConfirmReset(null)}>取消</button>
                <button type="button" className="progress-reset" onClick={() => {
                  onResetProgress(confirmReset);
                  setConfirmReset(null);
                }}>{confirmReset === 'stickers' ? '确认清空贴纸' : '确认清空全部学习进度'}</button>
              </div>}
            </div>
          </section>

          <section className="textbook-sources">
            <h3>课本与示范朗读</h3>
            <p>可在<a href="https://jc.pep.com.cn/?filed=小学&amp;subject=语文" target="_blank" rel="noopener noreferrer">人教社电子课本目录</a>免费选册，按下列页码查全文。分册链接通往国家智慧教育平台，阅读正文可能需要登录。</p>
            <ul>
              {POEM_LIST.map((poem) => (
                <li key={poem.id}>
                  <strong>{poem.title}</strong>
                  <span>{GRADE_LABELS[poem.grade]}{poem.semester} · 第{poem.textbookPage}页</span>
                  <a href={poem.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`查阅《${poem.title}》电子课本`}>分册详情</a>
                  <a href={poem.readingUrl} target="_blank" rel="noopener noreferrer" aria-label={`在央广网听${poem.reader}朗读《${poem.title}》`}>{poem.reader}朗读</a>
                </li>
              ))}
            </ul>
          </section>

          {/* 2. Parent Voice Recording Studio */}
          <section
            style={{
              background: '#FFFDF7',
              border: '2px solid #EADBC0',
              borderRadius: 18,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Mic size={19} color="#E56B55" />
              <strong style={{ fontSize: 16 }}>爸妈专属配音工坊（录音仅存于本机）</strong>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#85776A' }}>
              爸爸妈妈亲声录制任意诗句，孩子玩游戏或点贴纸时就会优先听到爸爸妈妈的声音！
            </p>

            {micNotice && (
              <div
                style={{
                  background: '#FCE6DF',
                  color: '#A73E2D',
                  borderRadius: 12,
                  padding: '8px 12px',
                  fontSize: 13,
                  marginBottom: 12,
                }}
              >
                {micNotice}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {Object.entries(groupedEntries).map(([group, items]) => (
                <div key={group}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#5E9A78', marginBottom: 6 }}>
                    {group}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {items.map((item) => {
                      const hasParent = recordedKeys.has(item.key);
                      const isRec = recordingKey === item.key;
                      return (
                        <div
                          key={item.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            background: '#FAF4E6',
                            borderRadius: 12,
                            padding: '8px 12px',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ flex: 1, minWidth: 180 }}>
                            <div style={{ fontSize: 14, fontWeight: 700, color: '#4A3E35' }}>
                              {item.text}
                            </div>
                            {hasParent && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  marginTop: 2,
                                  fontSize: 11,
                                  fontWeight: 700,
                                  color: '#46825F',
                                  background: '#DCF1E4',
                                  padding: '1px 8px',
                                  borderRadius: 999,
                                }}
                              >
                                已录爸妈声音
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              disabled={classroomMuted}
                              onClick={() => void handleToggleRecord(item.key)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                border: 'none',
                                borderRadius: 10,
                                padding: '6px 12px',
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: 'pointer',
                                background: isRec ? '#E56B55' : '#F29398',
                                color: '#FFFDF7',
                              }}
                            >
                              {isRec ? <Square size={14} /> : <Mic size={14} />}
                              <span>{isRec ? (waitingForMic ? '取消等待' : '停止保存') : '录音'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={classroomMuted}
                              onClick={() => {
                                soundEngine.unlockAudio();
                                void voiceManager.speak(item.key);
                              }}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                border: '1.5px solid #D9C6A3',
                                borderRadius: 10,
                                padding: '6px 10px',
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: 'pointer',
                                background: '#FFFDF7',
                                color: '#4A3E35',
                              }}
                            >
                              <Play size={14} />
                              <span>试听</span>
                            </button>

                            {hasParent && (
                              <button
                                type="button"
                                aria-label="恢复默认童声"
                                onClick={() => void handleDeleteRecord(item.key)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  border: '1.5px solid #E6C7C2',
                                  borderRadius: 10,
                                  padding: '6px 10px',
                                  fontSize: 13,
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  background: '#FDF2F0',
                                  color: '#B54B38',
                                }}
                              >
                                <Trash2 size={14} />
                                <span>恢复默认</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 3. iPad / Tablet Fullscreen Play Guide */}
          <section
            style={{
              background: '#FFFDF7',
              border: '2px solid #EADBC0',
              borderRadius: 18,
              padding: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Smartphone size={19} color="#6C8B9E" />
              <strong style={{ fontSize: 16 }}>家里 iPad / 平板全屏畅玩指南</strong>
            </div>
            <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13.5, lineHeight: 1.75, color: '#645649' }}>
              <li>确保平板与电脑连接在同一个家里 Wi-Fi 下。</li>
              <li>
                查看运行 <code>npm run dev</code> 控制台显示的局域网地址（例如{' '}
                <code>http://192.168.x.x:5173</code>），当前访问地址为{' '}
                <code>{typeof window !== 'undefined' ? window.location.origin : ''}</code>。
              </li>
              <li>
                用 iPad Safari 打开后，点击右上角「分享」按钮 → 选择<strong>「添加到主屏幕」</strong>，即可横屏全屏无地址栏游玩！
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
};
