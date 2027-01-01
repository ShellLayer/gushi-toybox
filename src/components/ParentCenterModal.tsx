import { useEffect, useRef, useState } from 'react';
import { Check, Eye, Mic, Play, RotateCcw, Square, Trash2, X } from 'lucide-react';
import { classroomMuted } from '../classroom';
import { GRADES, GRADE_LABELS, type EyeCareSettings, type ProgressState } from '../types';
import { POEM_LIST, STICKER_LIST, VOICE_ENTRIES } from '../data/poems';
import { LIBRARY } from '../data/library';
import { entryKey } from '../data/libraryTypes';
import type { VoiceKey } from '../data/voiceManifest';
import { startMicSession, type MicSession } from '../audio/micController';
import { soundEngine } from '../audio/soundEngine';
import { voiceManager } from '../audio/voiceManager';
import { deleteParentVoice, getAllRecordedKeys, saveParentVoice } from '../storage/parentVoiceDb';
import { today } from '../storage/progressStore';
import { coverUrl } from '../utils/assetUrls';
import { LearningBackup } from './LearningBackup';
import { OfflinePack } from './OfflinePack';
import { Modal } from './Modal';
import { SleepyGuardOverlay } from './SleepyGuardOverlay';
import './ParentCenter.css';

interface ParentCenterModalProps {
  progress: ProgressState;
  onUpdateSettings: (patch: Partial<EyeCareSettings>) => void;
  onResetProgress: (scope: 'stickers' | 'all') => void;
  onClose: () => void;
}

const panels = ['学习记录', '设置与备份', '亲声配音', '教材出处'] as const;

export function ParentCenterModal(props: ParentCenterModalProps) {
  const { progress, onClose } = props;
  const [tab, setTab] = useState<typeof panels[number]>('学习记录');
  const [preview, setPreview] = useState(false);
  const [recording, setRecording] = useState(false);
  const previewBtn = useRef<HTMLButtonElement>(null);
  function endPreview() {
    setPreview(false);
    requestAnimationFrame(() => previewBtn.current?.focus());
  }
  return <Modal className="parent-center" title="家长中心" onClose={preview ? endPreview : onClose}>
    <div className="paper-card parent-scrollable" inert={preview}>
      <header>
        <h2>家长中心</h2>
        <button type="button" aria-label="关闭家长中心" onClick={onClose}><X /></button>
      </header>
      <nav aria-label="家长功能">
        {panels.map(panel => <button type="button" key={panel} aria-pressed={panel === tab}
          disabled={recording && panel !== tab} onClick={() => setTab(panel)}>{panel}</button>)}
      </nav>
      <div className="parent-body" key={tab}>
        {tab === '学习记录' && <LearningRecord progress={progress} />}
        {tab === '设置与备份' && <Settings {...props} previewBtn={previewBtn} onPreview={() => setPreview(true)} />}
        {tab === '亲声配音' && <FamilyVoice onRecording={setRecording} />}
        {tab === '教材出处' && <Sources />}
      </div>
    </div>
    {preview && <SleepyGuardOverlay preview onRequestExtend={endPreview} />}
  </Modal>;
}

function LearningRecord({ progress }: { progress: ProgressState }) {
  const read = LIBRARY.filter(item => progress.practisedReadings.includes(entryKey(item)));
  const stats = [
    ['已读古诗', `${progress.completedPoems.length} / ${POEM_LIST.length}`],
    ['课本练习', `${read.length} / ${LIBRARY.length}`],
    ['诗句贴纸', `${progress.unlockedStickers.length} / ${STICKER_LIST.length}`],
    ['小红花', progress.flowerCount + ' 朵'],
  ];
  return <>
    <div className="learning-counts">{stats.map(([title, value]) => <div key={title}><b>{value}</b>{title}</div>)}</div>
    <p>领过贴纸的诗画记为已读。拼诗时，听过示范、用过提示或重试过的句子可再练一遍。记录只保存在这台设备上。</p>
    {GRADES.map(grade => {
      const poems = POEM_LIST.filter(p => p.grade === grade);
      const completed = poems.filter(p => progress.completedPoems.includes(p.id)).length;
      return <section className="learning-grade" key={grade}>
        <h3>{GRADE_LABELS[grade]} <small>诗画 {completed} / {poems.length}　课本已练 {read.filter(item => item.grade === grade).length} 篇</small></h3>
        {poems.map(p => {
          const game = progress.puzzles[p.id];
          const mark = progress.bookmarks[p.id];
          const done = progress.completedPoems.includes(p.id);
          const stage = mark && (mark.step > p.lines.length ? '待跟读' : mark.step === p.lines.length ? '待回顾' : `第 ${mark.step + 1} 步`);
          return <div className="learning-item" key={p.id}>
            <img src={coverUrl(p.id)} alt="" loading="lazy" />
            <div><strong>{p.title}</strong>
              {game && <p>{game.next ? `拼诗到第 ${game.next + 1} 句` : `拼诗完成 ${game.rounds} 轮`}
                {!!game.help.length && ' · 可再练第 ' + game.help.map(i => i + 1).join('、') + ' 句'}
                {!!game.reviewOn && game.reviewOn <= today() && ' · 今天可以复习'}</p>}</div>
            <span data-read={done}>{done && <Check size={16} />}{stage || (done ? '已读' : '未读')}</span>
          </div>;
        })}
      </section>;
    })}
  </>;
}

function Settings({ progress, onUpdateSettings, onResetProgress, onPreview, previewBtn }: ParentCenterModalProps & {
  onPreview: () => void; previewBtn: React.RefObject<HTMLButtonElement | null>;
}) {
  const { settings } = progress;
  const [confirm, setConfirm] = useState<'stickers' | 'all' | null>(null);
  const [message, setMessage] = useState('');
  return <>
    <section>
      <h3>护眼定时</h3>
      <p>页面在前台时计时。到时会暂停游戏，家长确认后可以继续。</p>
      <div className="parent-options">{[5, 10, 15, 20, 0].map(value =>
        <button type="button" key={value} aria-pressed={settings.limitMinutes === value}
          onClick={() => onUpdateSettings({ limitMinutes: value })}>{value ? value + ' 分钟' : '不限时'}</button>)}</div>
      <button ref={previewBtn} type="button" onClick={onPreview}><Eye size={18} />预览护眼休息界面</button>
    </section>
    <section>
      <h3>声音</h3>
      <label><input type="checkbox" checked={settings.bgmEnabled}
        onChange={e => onUpdateSettings({ bgmEnabled: e.target.checked })} />轻柔背景音乐</label>
      <label><input type="checkbox" checked={settings.spokenQuizzes}
        onChange={e => onUpdateSettings({ spokenQuizzes: e.target.checked })} />问答语音引导</label>
      <p>开启后，读出问题和选项，孩子试听后点对勾作答。跟读环节可直接拍花，只有点“开麦跟读”才会请求录音。</p>
    </section>
    {import.meta.env.PROD && <OfflinePack />}
    <LearningBackup progress={progress} />
    <section className="parent-reset">
      <h3>本机进度</h3>
      <p>重置会保留家长配音和声音、定时设置。</p>
      <div className="parent-options">{confirm ? <>
        <p role="alert">{confirm === 'stickers' ? '将清空贴纸收藏和自由贴画。'
          : '将清空古诗、拼诗、课本练习、小红花、贴纸和自由贴画的全部进度。'}此操作无法撤销。</p>
        <button type="button" onClick={() => setConfirm(null)}>取消</button>
        <button type="button" className="danger" onClick={() => {
          onResetProgress(confirm);
          setMessage(confirm === 'stickers' ? '已重置贴纸进度。' : '已清空学习进度。');
          setConfirm(null);
        }}>{confirm === 'stickers' ? '确认清空贴纸' : '确认清空全部学习进度'}</button>
      </> : <>
        <button type="button" onClick={() => { setConfirm('stickers'); setMessage(''); }}><RotateCcw size={16}/>重置贴纸进度</button>
        <button type="button" onClick={() => { setConfirm('all'); setMessage(''); }}><Trash2 size={16}/>清空全部学习进度</button>
      </>}</div>
      {message && <p role="status">{message}</p>}
    </section>
  </>;
}

const groups = [...new Set(VOICE_ENTRIES.map(entry => entry.group))];

function FamilyVoice({ onRecording }: { onRecording: (busy: boolean) => void }) {
  const [group, setGroup] = useState(groups[0]);
  const [recorded, setRecorded] = useState<VoiceKey[]>([]);
  const [current, setCurrent] = useState<VoiceKey | null>(null);
  const [deleting, setDeleting] = useState<VoiceKey | null>(null);
  const [notice, setNotice] = useState('');
  const [state, setState] = useState<'waiting' | 'recording' | 'saving' | 'idle'>('idle');
  const [playing, setPlaying] = useState<VoiceKey | null>(null);
  const request = useRef<AbortController | null>(null);
  const session = useRef<MicSession | null>(null);
  const busy = state !== 'idle';

  useEffect(() => {
    void getAllRecordedKeys().then(setRecorded);
    const away = () => {
      if (!document.hidden) return;
      voiceManager.stopSpeech();
      if (request.current) {
        request.current.abort();
        request.current = session.current = null;
        setState('idle');
        setCurrent(null);
        onRecording(false);
        setNotice('已停止录音，本次未保存。');
      }
    };
    document.addEventListener('visibilitychange', away);
    return () => {
      document.removeEventListener('visibilitychange', away);
      request.current?.abort();
      voiceManager.stopSpeech();
    };
  }, [onRecording]);

  async function toggle(key: VoiceKey) {
    if (state === 'saving') return;
    setNotice('');
    setDeleting(null);
    voiceManager.stopSpeech();
    if (current === key) {
      const recording = session.current?.stop();
      request.current?.abort();
      request.current = session.current = null;
      setState('saving');
      try {
        const blob = await recording;
        if (blob?.size) {
          await saveParentVoice(key, blob);
          setRecorded(await getAllRecordedKeys());
          setNotice('录音已保存在本机。');
        } else if (recording) setNotice('没有录到声音，请再试一次。');
      } catch { setNotice('录音保存失败，请检查本机存储空间。'); }
      setCurrent(null);
      setState('idle');
      onRecording(false);
      return;
    }
    setCurrent(key);
    onRecording(true);
    setState('waiting');
    const ticket = request.current = new AbortController();
    const mic = await startMicSession(() => {}, ticket.signal);
    if (ticket.signal.aborted) return;
    if (mic.recordable) {
      session.current = mic;
      setState('recording');
    } else {
      ticket.abort();
      request.current = null;
      setCurrent(null);
      onRecording(false);
      setState('idle');
      setNotice('无法录音。请在 HTTPS 或本机 localhost 页面允许麦克风权限。');
    }
  }

  async function remove(key: VoiceKey) {
    voiceManager.stopSpeech();
    try {
      await deleteParentVoice(key);
      setRecorded(await getAllRecordedKeys());
      setNotice('已恢复默认朗读。');
    } catch { setNotice('录音未能移除，请重试。'); }
    setDeleting(null);
  }

  return <section>
    <h3>爸妈专属配音工坊</h3>
    <p>录音只保存在本机，玩诗画和点贴纸时会优先播放。停止并保存会替换该句旧配音，退出或切到后台会放弃正在录制的声音。</p>
    <label>选内容<select disabled={busy} value={group} onChange={e => {
      voiceManager.stopSpeech(); setGroup(e.target.value); setNotice(''); setDeleting(null);
    }}>{groups.map(title => <option key={title}>{title}</option>)}</select></label>
    {notice && <p role="status">{notice}</p>}
    {VOICE_ENTRIES.filter(item => item.group === group).map(item => {
      const has = recorded.includes(item.key);
      const active = current === item.key;
      const listening = playing === item.key;
      return <div className="voice-item" key={item.key}>
        <div>{item.text}{has && <small>已录配音</small>}</div>
        <div className="parent-options">
          <button type="button" disabled={classroomMuted || (busy && !active) || state === 'saving'}
            aria-pressed={active} onClick={() => void toggle(item.key)}>
            {active ? <Square size={16} /> : <Mic size={16} />}
            {active ? state === 'waiting' ? '取消等待' : state === 'saving' ? '正在保存' : '停止保存' : has ? '重录' : '录音'}
          </button>
          <button type="button" disabled={classroomMuted || busy} onClick={() => {
            if (listening) { voiceManager.stopSpeech(); return; }
            soundEngine.unlockAudio();
            setPlaying(item.key);
            void voiceManager.speak(item.key).finally(() => setPlaying(key => key === item.key ? null : key));
          }}>{listening ? <><Square size={16}/>停止</> : <><Play size={16}/>试听</>}</button>
          {has && (deleting === item.key ? <>
            <button type="button" onClick={() => setDeleting(null)}>取消</button>
            <button type="button" className="danger" onClick={() => void remove(item.key)}>确认删除配音</button>
          </> : <button type="button" disabled={busy} onClick={() => setDeleting(item.key)}>恢复默认</button>)}
        </div>
      </div>;
    })}
  </section>;
}

function Sources() {
  return <section className="textbook-sources">
    <h3>课本与示范朗读</h3>
    <p>可在<a href="https://jc.pep.com.cn/?filed=小学&amp;subject=语文" target="_blank" rel="noopener noreferrer">人教社电子课本目录</a>免费选册，按页码查全文。分册链接通往国家智慧教育平台，阅读正文可能需要登录。</p>
    <ul>{POEM_LIST.map(poem => <li key={poem.id}>
      <strong>{poem.title}</strong>
      <span>{GRADE_LABELS[poem.grade]}{poem.semester} · 第{poem.textbookPage}页</span>
      <a href={poem.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`查阅《${poem.title}》电子课本`}>分册详情</a>
      <a href={poem.readingUrl} target="_blank" rel="noopener noreferrer" aria-label={`在央广网听${poem.reader}朗读《${poem.title}》`}>{poem.reader}朗读</a>
    </li>)}</ul>
    <h3>平板打开方式</h3>
    <p>在平板浏览器打开游戏网址，可使用“添加到主屏幕”。如从电脑启动本地服务，请在同一网络下访问开发服务器显示的局域网网址。普通局域网 HTTP 页面可以拍花跟读，录音需要 HTTPS 或本机 localhost。</p>
  </section>;
}
