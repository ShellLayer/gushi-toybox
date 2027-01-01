import { useEffect, useRef, useState } from 'react';
import { Download, Pause } from 'lucide-react';

type Resource = { file: string; bytes: number };
type Manifest = { version: string; resources: Resource[] };
const scope = new URL('./', location.href).href;
const prefix = 'gushi-pack:' + scope + '#';
const supported = window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
const packNames = async () => (await caches.keys()).filter(name => name.startsWith(prefix));

async function inspect() {
  const names = await packNames();
  const latest = names.at(-1);
  if (!latest) return 'empty';
  const cache = await caches.open(latest);
  // The entry point is written last and acts as a completion marker.
  if (!await cache.match(scope + 'index.html')) return 'partial';
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  return script && await cache.match(script.src) ? 'ready' : 'old';
}

async function save(signal: AbortSignal, onProgress: (percent: number) => void) {
  const result = await fetch(scope + 'poetry-pack.json', { cache: 'no-store', signal });
  if (!result.ok) throw Error('missing manifest');
  const { version, resources }: Manifest = await result.json();
  const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  const entry = resources.find(r => r.file === 'index.html');
  if (!entry || !script || !resources.some(r => scope + r.file === script.src)) throw Error('refresh');
  const registration = await navigator.serviceWorker.register(scope + 'poetry-sw.js', { scope });
  if (registration.scope !== scope) throw Error('wrong scope');
  await navigator.serviceWorker.ready;
  signal.throwIfAborted();

  const name = prefix + version;
  const cache = await caches.open(name);
  const queue = resources.filter(item => item !== entry);
  const total = resources.reduce((sum, item) => sum + item.bytes, 0);
  const existing = new Set((await cache.keys()).map(req => req.url));
  let done = 0;
  let percent = 0;
  async function copy({ file, bytes }: Resource) {
    signal.throwIfAborted();
    if (!/^[\w./-]+$/.test(file) || file.includes('..') || file.startsWith('/')) throw Error('invalid path');
    const url = scope + file;
    if (!existing.has(url)) {
      const response = await fetch(url, {
        cache: 'no-cache', mode: 'same-origin', redirect: 'error', signal,
        headers: { 'X-Poetry-Pack': version },
      });
      if (response.status !== 200 || (await response.clone().blob()).size !== bytes) throw Error(file);
      signal.throwIfAborted();
      await cache.put(url, response);
    }
    done += bytes;
    const next = Math.floor(100 * done / total);
    if (percent !== next) { percent = next; onProgress(next); }
  }
  // A small bounded queue keeps the page responsive and allows a partial save to resume.
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (queue.length) await copy(queue.pop()!);
  }));
  await copy(entry);
  for (const key of await packNames()) if (key !== name) await caches.delete(key);
}

export function OfflinePack() {
  const [state, setState] = useState<Awaited<ReturnType<typeof inspect>> | 'checking' | 'unavailable'>('checking');
  const [percent, setPercent] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const task = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!supported) return;
    let active = true;
    inspect().then(value => { if (active) setState(value); }, () => { if (active) setState('unavailable'); });
    return () => { active = false; task.current?.abort(); task.current = null; };
  }, []);

  async function start() {
    if (task.current) return;
    const controller = task.current = new AbortController();
    setPercent(0);
    setNotice('');
    try {
      await save(controller.signal, setPercent);
      setState('ready');
    } catch (error) {
      const paused = controller.signal.aborted;
      controller.abort();
      setNotice(paused ? '已暂停，进度会保留。' : error instanceof Error && error.message === 'refresh'
        ? '版本已更新，请刷新页面后再保存。' : '未保存完整，请检查网络和浏览器存储空间后重试。');
      setState(await inspect().catch(() => 'unavailable' as const));
    } finally {
      if (task.current === controller) {
        task.current = null;
        setPercent(null);
      }
    }
  }

  return <section>
    <h3>离线游戏</h3>
    {(!supported || state === 'unavailable') ? <p>请通过 HTTPS 或本机 localhost 打开，并允许浏览器保存网站数据。</p> : <>
      <p>约 31 MB，包含游戏、绘图和内置语音。教材在线示范仍需联网，离线可使用备用朗读或跟读提示。请在同一浏览器打开原网址。</p>
      <div className="parent-options" role="status">
        {percent !== null ? <>
          <progress value={percent} max={100} aria-label="离线保存进度" /> {percent}%
          <button type="button" onClick={() => task.current?.abort()}><Pause size={16} />暂停</button>
        </> : state === 'ready' ? <strong>已保存，可离线使用</strong> :
          <button type="button" disabled={state === 'checking'} onClick={() => void start()}><Download size={17} />
            {state === 'partial' ? '继续保存' : state === 'old' ? '更新离线资源' : '保存离线资源'}</button>}
      </div>
      {percent !== null && <p>离开此面板会暂停保存。</p>}
      {notice && <p role="status">{notice}</p>}
    </>}
  </section>;
}
