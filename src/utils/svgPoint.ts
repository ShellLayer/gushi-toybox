import type React from 'react';

export function clientToSvgPoint(
  svgEl: SVGSVGElement | null,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  if (!svgEl) return { x: 500, y: 312.5 };
  const rect = svgEl.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 500, y: 312.5 };
  const x = ((clientX - rect.left) / rect.width) * 1000;
  const y = ((clientY - rect.top) / rect.height) * 625;
  return {
    x: Math.max(0, Math.min(1000, x)),
    y: Math.max(0, Math.min(625, y)),
  };
}

export function clientToContainerPoint(
  containerEl: HTMLElement | null,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  if (!containerEl) return { x: 500, y: 312.5 };
  const rect = containerEl.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return { x: 500, y: 312.5 };
  return {
    x: ((clientX - rect.left) / rect.width) * 1000,
    y: ((clientY - rect.top) / rect.height) * 625,
  };
}

export function stopPointerPropagation(e: React.PointerEvent): void {
  e.stopPropagation();
}
