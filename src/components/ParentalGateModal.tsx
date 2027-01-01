import React, { useMemo, useState } from 'react';
import { Modal } from './Modal';
import { Lock, X } from 'lucide-react';

interface ParentalGateModalProps {
  title?: string;
  onPass: () => void;
  onCancel: () => void;
}

export const ParentalGateModal: React.FC<ParentalGateModalProps> = ({
  title = '爸爸妈妈确认一下哦',
  onPass,
  onCancel,
}) => {
  const challenge = useMemo(() => {
    const a = 5 + Math.floor(Math.random() * 9);
    const b = 4 + Math.floor(Math.random() * 9);
    const answer = a + b;
    const wrongSet = new Set<number>();
    while (wrongSet.size < 3) {
      const offset = (Math.floor(Math.random() * 7) - 3) || 4;
      const cand = Math.max(2, answer + offset);
      if (cand !== answer) wrongSet.add(cand);
    }
    const options = [answer, ...Array.from(wrongSet)].sort(() => Math.random() - 0.5);
    return { a, b, answer, options };
  }, []);

  const [shake, setShake] = useState(false);
  const [wrong, setWrong] = useState(false);

  const handlePick = (val: number) => {
    if (val === challenge.answer) {
      onPass();
    } else {
      setWrong(true);
      setShake(true);
      window.setTimeout(() => setShake(false), 380);
    }
  };

  return (
    <Modal title={title} onClose={onCancel} className="parent-gate">
      <div
        className="paper-card gate-card"
        style={{
          width: 'min(420px, 100%)',
          padding: '24px 26px',
          textAlign: 'center',
          position: 'relative',
          transform: shake ? 'translateX(-6px)' : 'none',
          transition: 'transform 0.1s ease',
        }}
      >
        <button
          type="button"
          aria-label="关闭"
          onClick={onCancel}
          className="toy-btn"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            width: 44,
            height: 44,
            background: '#F2E7CF',
            color: '#6E5F52',
            boxShadow: 'none',
          }}
        >
          <X size={20} />
        </button>

        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: '50%',
            background: '#EFE4CA',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#6C8B9E',
            marginBottom: 10,
          }}
        >
          <Lock size={24} />
        </div>

        <h3 style={{ margin: '0 0 6px', fontSize: 20, color: '#4A3E35' }}>{title}</h3>
        <p role="status" style={{ margin: '0 0 18px', fontSize: 14, color: '#705743' }}>
          {wrong ? '答案不对，请家长再试一次。' : '请家长算出答案，进入家长功能'}
        </p>

        <div
          style={{
            fontSize: 32,
            fontWeight: 800,
            color: '#4A3E35',
            background: '#F5EBD6',
            borderRadius: 16,
            padding: '12px 18px',
            marginBottom: 18,
            letterSpacing: 2,
          }}
        >
          {challenge.a} + {challenge.b} = ?
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
          {challenge.options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => handlePick(opt)}
              className="toy-btn"
              style={{
                height: 52,
                fontSize: 22,
                background: '#FFFDF7',
                border: '2.5px solid #DECAA3',
                color: '#4A3E35',
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
};
