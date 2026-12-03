import type { StickerId } from '../types';

type Motif = StickerId | 'rolled_leaf' | 'reed' | 'rain_cloud';

export function PaintedMotif({ id, x, y, width, height = width }: {
  id: Motif; x: number; y: number; width: number; height?: number;
}) {
  return <image href={`${import.meta.env.BASE_URL}art/motifs/${id}.webp`} x={x} y={y} width={width} height={height}
    preserveAspectRatio="xMidYMid meet" pointerEvents="none" />;
}

export function StickerArt({ stickerId, size = 96, locked = false, className }: {
  stickerId: StickerId; size?: number; locked?: boolean; className?: string;
}) {
  return <svg width={size} height={size} viewBox="0 0 120 120" className={className} aria-hidden="true"
    style={locked ? { filter: 'grayscale(1)', opacity: 0.35 } : undefined}>
    <circle cx="60" cy="60" r="57" fill="#fff8e7" fillOpacity=".94" stroke="#bda780" strokeWidth="1.8" />
    <circle cx="60" cy="60" r="53.5" fill="none" stroke="#d8c6a2" strokeWidth=".8" />
    <PaintedMotif id={stickerId} x={13} y={13} width={94} />
  </svg>;
}
