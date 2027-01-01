import React from 'react';
import { Lock } from 'lucide-react';

interface SleepyGuardOverlayProps {
  preview?: boolean;
  onRequestExtend: () => void;
}

export const SleepyGuardOverlay: React.FC<SleepyGuardOverlayProps> = ({ onRequestExtend, preview }) => {
  return (
    <div
      className="rest-screen" role="dialog" aria-modal="true" aria-label="护眼休息"
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 55,
        background: 'linear-gradient(180deg, #27384C 0%, #3A5068 65%, #4A6073 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#FAF3E3',
        padding: 24,
      }}
    >
      <button
        type="button"
        autoFocus
        onClick={onRequestExtend}
        className="toy-btn"
        style={{
          position: 'absolute',
          top: 20,
          right: 24,
          padding: '10px 16px',
          background: 'rgba(255, 253, 247, 0.16)',
          border: '2px solid rgba(255, 253, 247, 0.35)',
          color: '#FAF3E3',
          fontSize: 14,
          boxShadow: 'none',
        }}
      >
        <Lock size={16} />
        <span>{preview ? '结束预览' : '家长延时'}</span>
      </button>

      <svg width="340" height="240" viewBox="0 0 340 240" aria-hidden="true">
        {/* Twinkling Stars */}
        <circle cx="52" cy="48" r="3" fill="#F5CE5B" className="anim-breathe" />
        <circle cx="96" cy="28" r="2.2" fill="#FFFDF7" className="anim-breathe" />
        <circle cx="290" cy="54" r="3" fill="#F5CE5B" className="anim-breathe" />
        <circle cx="240" cy="34" r="2" fill="#FFFDF7" />
        {/* Crescent Moon */}
        <path
          d="M276 26 A26 26 0 1 0 302 62 A20 20 0 1 1 276 26 Z"
          fill="#F5CE5B"
        />

        {/* Soft Pillow & Sleeping Goose */}
        <ellipse cx="170" cy="196" rx="126" ry="26" fill="#526C82" opacity="0.6" />
        <rect x="76" y="132" width="188" height="62" rx="28" fill="#FAF3E3" />
        {/* Goose Head on Pillow */}
        <g transform="translate(115, 134)">
          <circle cx="0" cy="0" r="22" fill="#FFFDF9" />
          <path d="M-20 0 Q-34 2 -32 9 Q-28 14 -18 8 Z" fill="#F08B49" />
          {/* Closed happy sleeping eye */}
          <path
            d="M-6 -4 Q0 2 6 -4"
            fill="none"
            stroke="#4A3E35"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="5" cy="5" r="5" fill="#F29398" opacity="0.65" />
        </g>
        {/* Warm Patchwork Quilt */}
        <path
          d="M126 130 Q192 122 256 142 Q264 176 246 190 L122 190 Q116 156 126 130 Z"
          fill="#F29398"
        />
        <path
          d="M144 134 Q194 128 240 144"
          fill="none"
          stroke="#FAF3E3"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <circle cx="175" cy="162" r="10" fill="#F5CE5B" opacity="0.85" />
        <circle cx="218" cy="165" r="8" fill="#74C0BC" opacity="0.85" />

        {/* Zzz */}
        <text
          x="150"
          y="96"
          fill="#F5CE5B"
          fontSize="24"
          fontWeight="800"
          className="anim-float"
        >
          Zzz...
        </text>
      </svg>

      <h2 style={{ margin: '6px 0 8px', fontSize: 28, fontWeight: 800, letterSpacing: 2 }}>
        小眼睛休息时间到啦
      </h2>
      <p style={{ margin: 0, fontSize: 17, opacity: 0.9, textAlign: 'center', maxWidth: 420 }}>
        大白鹅盖好小被子去睡觉啦，一起看看窗外的风景吧！
      </p>
    </div>
  );
};
