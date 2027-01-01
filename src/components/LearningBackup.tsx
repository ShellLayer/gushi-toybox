import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { LIBRARY } from '../data/library';
import { entryKey } from '../data/libraryTypes';
import { changeProgress, exportLearning, isTemporaryProgress, readLearningCopy } from '../storage/progressStore';
import type { ProgressState } from '../types';

export function LearningBackup({ progress }: { progress: ProgressState }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [copy, setCopy] = useState<ReturnType<typeof readLearningCopy> | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  function download() {
    const blob = new Blob([exportLearning(progress)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = '古诗小乐园-进度-' + new Date().toLocaleDateString('sv-SE') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }

  async function preview(file: File) {
    setBusy(true);
    setNotice('');
    try {
      if (file.size > 256 * 1024) throw Error('Too large');
      setCopy(readLearningCopy(await file.text(), new Set(LIBRARY.map(entryKey))));
    } catch {
      setNotice('无法识别此文件，请选择游戏导出的进度备份。当前进度未修改。');
    } finally { setBusy(false); }
  }

  async function restore() {
    if (!copy || busy) return;
    setBusy(true);
    try {
      await changeProgress(current => ({ ...copy, settings: current.settings }));
      setNotice(isTemporaryProgress() ? '浏览器无法保存，已仅在当前页面恢复。' : '已恢复学习进度和贴画。');
      setCopy(null);
    } catch {
      setNotice('恢复失败，请检查浏览器是否允许保存网站数据。');
    } finally { setBusy(false); }
  }

  return <section>
    <h3>备份与换设备</h3>
    <p>导出学习进度、贴纸和自由贴画。在另一台设备上选择这个文件即可恢复。备份不含录音及家长设置。</p>
    <input hidden type="file" accept=".json,application/json" aria-label="选择进度备份" ref={fileInput}
      onChange={event => {
        const file = event.target.files?.[0];
        if (file) void preview(file);
        event.target.value = '';
      }} />
    {copy && <p role="alert">备份中有 {copy.completedPoems.length} 首已读诗、{copy.practisedReadings.length} 篇课本练习、
      {copy.unlockedStickers.length} 张贴纸。恢复会替换当前进度和画布，可以先导出当前进度。</p>}
    <div className="parent-options">
      <button type="button" disabled={busy} onClick={download}><Download size={17} />导出当前进度</button>
      {copy ? <>
        <button type="button" disabled={busy} onClick={() => setCopy(null)}>取消恢复</button>
        <button type="button" className="danger" disabled={busy} onClick={() => void restore()}>确认替换并恢复</button>
      </> : <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={17} />从备份恢复</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
  </section>;
}
