import { artworkUrl } from '../../utils/assetUrls';
import type { PoemId } from '../../types';
import { POEMS } from '../../data/poems';

function image(src: string) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}

// SVG images must be self-contained when drawn on a canvas. Embed only the game's
// local, static motifs. The fish stickers have two separate painted layers.
async function renderSticker(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('width', '512');
  copy.setAttribute('height', '512');
  await Promise.all(Array.from(copy.querySelectorAll('image'), async element => {
    const url = new URL(element.href.baseVal, document.baseURI);
    if (url.origin !== location.origin) throw new Error('Unexpected sticker source');
    const response = await fetch(url);
    if (!response.ok) throw new Error('Missing motif');
    const blob = await response.blob();
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
    element.setAttribute('href', data);
  }));
  return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy)));
}

export async function saveDrawing(paper: PoemId, board: HTMLDivElement) {
  // Snapshot the current aspect ratio, crop, z-order and positions before any await.
  const frame = board.getBoundingClientRect();
  const scale = 1920 / Math.max(frame.width, frame.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(frame.width * scale);
  canvas.height = Math.round(frame.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) throw new Error('Cannot create drawing');
  const motifs = new Map<string, Promise<HTMLImageElement>>();
  const layers = [...board.querySelectorAll<HTMLButtonElement>('.free-piece')].map(piece => {
    const bounds = piece.getBoundingClientRect();
    const key = piece.dataset.sticker!;
    if (!motifs.has(key)) motifs.set(key, renderSticker(piece.querySelector('svg')!));
    return { bounds, art: motifs.get(key)!, z: Number(getComputedStyle(piece).zIndex) || 0 };
  }).sort((a, b) => a.z - b.z);
  const [backdrop] = await Promise.all([image(artworkUrl(paper)), ...motifs.values()]);
  const ratio = Math.max(canvas.width / backdrop.width, canvas.height / backdrop.height);
  const w = backdrop.width * ratio, h = backdrop.height * ratio;
  ctx.drawImage(backdrop, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  ctx.shadowColor = '#582e1936';
  ctx.shadowBlur = ctx.shadowOffsetY = 3 * scale;
  for (const { art, bounds } of layers) {
    ctx.drawImage(await art, (bounds.left - frame.left) * scale, (bounds.top - frame.top) * scale,
      bounds.width * scale, bounds.height * scale);
  }
  const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject()));
  const link = document.createElement('a');
  link.download = '我的诗画-' + POEMS[paper].title + '.png';
  link.href = URL.createObjectURL(png);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
