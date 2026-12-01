import React from 'react';

interface IdleHintHandProps {
  visible: boolean;
  x: number;
  y: number;
  mode?: 'tap' | 'swipeX' | 'swipeUp';
}

export const IdleHintHand: React.FC<IdleHintHandProps> = ({
  visible,
  x,
  y,
  mode = 'tap',
}) => {
  if (!visible) return null;

  const animName =
    mode === 'swipeX' ? 'handSwipe' : mode === 'swipeUp' ? 'handSwipeUp' : 'handTap';

  return (
    <g transform={`translate(${x}, ${y})`} style={{ pointerEvents: 'none' }}>
      <circle
        cx="0"
        cy="0"
        r="40"
        fill="none"
        stroke="#F5CE5B"
        strokeWidth="4"
        opacity="0.85"
        style={{
          transformOrigin: '0px 0px',
          animation: 'ripplePulse 1.6s ease-out infinite',
        }}
      />
      <circle
        cx="0"
        cy="0"
        r="24"
        fill="#F5CE5B"
        opacity="0.24"
        className="anim-breathe"
      />
      <g
        style={{
          animation: `${animName} 1.45s ease-in-out infinite`,
        }}
      >
        {/* Cute rounded glove pointer */}
        <g transform="translate(8, 12)">
          <path
            d="M0 -8 C0 -14 8 -14 8 -8 L8 8 C12 6 18 8 18 13 C22 12 27 14 27 19 C30 19 34 21 34 27 L34 34 C34 45 25 52 14 52 C4 52 -4 45 -4 34 L-4 18 C-4 14 -1 12 0 12 Z"
            fill="#FFFDF7"
            stroke="#8B6F56"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          <circle cx="4" cy="-10" r="5" fill="#F29398" opacity="0.65" />
        </g>
      </g>
    </g>
  );
};
