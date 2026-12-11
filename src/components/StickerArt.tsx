import type { StickerId } from '../types';

type Motif = StickerId | 'rolled_leaf' | 'reed' | 'rain_cloud' | 'red_feet' | 'peach_petals'
  | 'fish_center' | 'home_village' | 'chase';

export function PaintedMotif({ id, x, y, width, height = width }: {
  id: Motif; x: number; y: number; width: number; height?: number;
}) {
  return <image href={`${import.meta.env.BASE_URL}art/motifs/${id}.webp`} x={x} y={y} width={width} height={height}
    preserveAspectRatio="xMidYMid meet" pointerEvents="none" />;
}

// Some original IDs also name props in the animated scenes. Only the collected picture changes.
const verseArt: Partial<Record<StickerId, Motif>> = {
  lotus_flower: 'red_feet', red_carp: 'fish_center', peach_blossom: 'peach_petals',
  hometown_window: 'home_village', suxinshi_stamp: 'chase',
};

const fishPositions: Partial<Record<StickerId, [number, number]>> = {
  fish_east: [1, 0], fish_west: [-1, 0], fish_south: [0, 1], fish_north: [0, -1],
};

export function StickerPicture({ id }: { id: StickerId }) {
  const offset = fishPositions[id];
  if (!offset) return <PaintedMotif id={verseArt[id] ?? id} x={12} y={12} width={96} />;
  const [dx, dy] = offset;
  return <>
    <PaintedMotif id="lotus_leaf" x={27 - dx * 19} y={27 - dy * 21} width={66} />
    <g transform={`translate(${60 + dx * 30} ${60 + dy * 25}) rotate(${dx ? -50 * dx : 0})`}>
      <PaintedMotif id="red_carp" x={-33} y={-33} width={66} />
    </g>
  </>;
}

export function StickerArt({ stickerId, size = 96, locked = false, className }: {
  stickerId: StickerId; size?: number; locked?: boolean; className?: string;
}) {
  return <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden="true"
    style={locked ? { filter: 'grayscale(1)', opacity: 0.35 } : undefined}>
    <circle cx="60" cy="60" r="57" fill="#fff8e7" fillOpacity=".96" stroke="#bda780" strokeWidth="1.8" />
    <circle cx="60" cy="60" r="53.5" fill="none" stroke="#d8c6a2" strokeWidth=".8" />
    <StickerPicture id={stickerId} />
  </svg>;
}
