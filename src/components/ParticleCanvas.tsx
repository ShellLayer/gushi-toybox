import React, { useEffect, useImperativeHandle, useRef } from 'react';

export interface ParticleCanvasHandle {
  spawnRipple: (x: number, y: number, color?: string) => void;
  spawnSplash: (x: number, y: number) => void;
  spawnNoteBubbles: (x: number, y: number, count?: number) => void;
  spawnPetals: (x: number, y: number, count?: number) => void;
  spawnConfetti: (x?: number, y?: number, count?: number) => void;
  spawnSparkles: (x: number, y: number, color?: string) => void;
}

type ParticleKind = 'ripple' | 'droplet' | 'bubble' | 'petal' | 'confetti' | 'sparkle';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  rotation: number;
  vRot: number;
}

const CONFETTI_COLORS = ['#F29398', '#F5CE5B', '#74C0BC', '#5E9A78', '#E56B55', '#8DA9C4'];
const PETAL_COLORS = ['#F8C6CA', '#F29398', '#FDE2E4', '#F5A9B0'];

export const ParticleCanvas = React.forwardRef<ParticleCanvasHandle>(function ParticleCanvas(
  _props,
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  const ensureLoop = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      particlesRef.current.length = 0;
      return;
    }
    if (rafRef.current !== null) return;
    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafRef.current = null;
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const list = particlesRef.current;

      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          list.splice(i, 1);
          continue;
        }

        const progress = p.life / p.maxLife;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;

        if (p.kind === 'droplet' || p.kind === 'confetti') {
          p.vy += 0.22;
        } else if (p.kind === 'petal') {
          p.vx += Math.sin(p.life * 0.12) * 0.08;
          p.vy += 0.03;
        } else if (p.kind === 'bubble') {
          p.vx += Math.sin(p.life * 0.14) * 0.07;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha * (1 - progress));

        if (p.kind === 'ripple') {
          const r = p.size + progress * 48;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, 4 * (1 - progress));
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.45, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'droplet') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - progress * 0.3), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'bubble') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.5;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.22, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'confetti') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        } else if (p.kind === 'sparkle') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          const s = p.size * (1 - progress * 0.4);
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(0, 0, s, 0);
          ctx.quadraticCurveTo(0, 0, 0, s);
          ctx.quadraticCurveTo(0, 0, -s, 0);
          ctx.quadraticCurveTo(0, 0, 0, -s);
          ctx.fill();
        }

        ctx.restore();
      }

      if (list.length > 0) {
        rafRef.current = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(render);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  useImperativeHandle(ref, () => ({
    spawnRipple(x, y, color = '#FFFFFF') {
      particlesRef.current.push({
        kind: 'ripple',
        x,
        y,
        vx: 0,
        vy: 0,
        size: 14,
        alpha: 0.85,
        life: 0,
        maxLife: 38,
        color,
        rotation: 0,
        vRot: 0,
      });
      ensureLoop();
    },
    spawnSplash(x, y) {
      particlesRef.current.push({
        kind: 'ripple',
        x,
        y,
        vx: 0,
        vy: 0,
        size: 16,
        alpha: 0.9,
        life: 0,
        maxLife: 40,
        color: '#FFFFFF',
        rotation: 0,
        vRot: 0,
      });
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI * (0.15 + Math.random() * 0.7);
        const speed = 2.5 + Math.random() * 4;
        particlesRef.current.push({
          kind: 'droplet',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 4 + Math.random() * 4,
          alpha: 0.9,
          life: 0,
          maxLife: 32 + Math.floor(Math.random() * 14),
          color: i % 2 === 0 ? '#BEEAE6' : '#FFFFFF',
          rotation: 0,
          vRot: 0,
        });
      }
      ensureLoop();
    },
    spawnNoteBubbles(x, y, count = 6) {
      for (let i = 0; i < count; i++) {
        particlesRef.current.push({
          kind: 'bubble',
          x: x + (Math.random() - 0.5) * 40,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 1.4,
          vy: -1.4 - Math.random() * 1.5,
          size: 10 + Math.random() * 8,
          alpha: 0.9,
          life: 0,
          maxLife: 70 + Math.floor(Math.random() * 25),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rotation: 0,
          vRot: 0,
        });
      }
      ensureLoop();
    },
    spawnPetals(x, y, count = 16) {
      for (let i = 0; i < count; i++) {
        particlesRef.current.push({
          kind: 'petal',
          x: x + (Math.random() - 0.5) * 220,
          y: y + (Math.random() - 0.5) * 80,
          vx: (Math.random() - 0.5) * 2.2 - 0.4,
          vy: 1.0 + Math.random() * 1.6,
          size: 7 + Math.random() * 5,
          alpha: 0.95,
          life: 0,
          maxLife: 95 + Math.floor(Math.random() * 40),
          color: PETAL_COLORS[i % PETAL_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.12,
        });
      }
      ensureLoop();
    },
    spawnConfetti(x = 500, y = 260, count = 36) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.2 + Math.random() * 6.5;
        particlesRef.current.push({
          kind: 'confetti',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3.2,
          size: 8 + Math.random() * 6,
          alpha: 1,
          life: 0,
          maxLife: 75 + Math.floor(Math.random() * 35),
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.25,
        });
      }
      ensureLoop();
    },
    spawnSparkles(x, y, color = '#F5CE5B') {
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
        const speed = 1.6 + Math.random() * 2.4;
        particlesRef.current.push({
          kind: 'sparkle',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 9 + Math.random() * 5,
          alpha: 0.95,
          life: 0,
          maxLife: 34 + Math.floor(Math.random() * 12),
          color,
          rotation: 0,
          vRot: 0.08,
        });
      }
      ensureLoop();
    },
  }));

  return (
    <canvas
      ref={canvasRef}
      width={1000}
      height={625}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 22,
      }}
    />
  );
});
