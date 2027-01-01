/// <reference lib="webworker" />

// Built as a standalone worker in the same directory as index.html.
// The game registers it only after a parent requests an offline copy.
const worker = self as unknown as ServiceWorkerGlobalScope;
declare const PACK_VERSION: string;
const scope = worker.registration.scope;
const prefix = 'gushi-pack:' + scope + '#';
const current = prefix + PACK_VERSION;

worker.addEventListener('activate', event => event.waitUntil(worker.clients.claim()));

async function stored(url: string) {
  const names = (await caches.keys()).filter(name => name.startsWith(prefix)).reverse();
  for (const name of names) {
    const cache = await caches.open(name);
    const hit = await cache.match(url);
    if (hit) return { hit, current: name === current };
  }
}

// Audio elements normally request a byte range, even for a short local MP3.
// An offline response must also support seeking to the middle of a verse.
async function withRange(response: Response, range: string | null) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range ?? '');
  if (!match || !(match[1] || match[2])) return response;
  const blob = await response.blob();
  const size = blob.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start > end || start >= size) return new Response(null, {
    status: 416, headers: { 'Content-Range': 'bytes */' + size },
  });
  return new Response(blob.slice(start, end + 1, blob.type), {
    status: 206,
    headers: {
      'Content-Type': blob.type || 'audio/mpeg', 'Accept-Ranges': 'bytes',
      'Content-Length': String(end - start + 1),
      'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
    },
  });
}

async function serve(request: Request, url: string, page: boolean) {
  const copy = await stored(url).catch(() => undefined);
  if (!copy) return fetch(request);
  // Always look for new HTML online. After an update prefer the new release's
  // files until the family explicitly refreshes its offline copy.
  if ((page || !copy.current) && worker.navigator.onLine) {
    try {
      const fresh = await fetch(request);
      if (fresh.ok || fresh.status < 500) return fresh;
    } catch { /* The browser may still report a connection on an isolated LAN. */ }
  }
  return withRange(copy.hit, request.headers.get('range'));
}

worker.addEventListener('fetch', event => {
  const { request } = event;
  // A new edition must fetch the actual media, even if last edition used the same filenames.
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers.has('X-Poetry-Pack')) return;
  const path = request.url.slice(scope.length).split('?')[0];
  const page = request.mode === 'navigate' && (!path || path === 'index.html');
  if (!page && !/^(?:assets\/[\w.-]+\.(?:js|css)|art\/(?:motifs\/)?[\w.-]+\.webp|(?:audio|reading-practice)\/[\w.-]+\.mp3|icon\.svg|manifest\.webmanifest)$/.test(path)) return;
  event.respondWith(serve(request, scope + (page ? 'index.html' : path), page));
});
