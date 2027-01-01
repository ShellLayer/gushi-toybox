import { Gauge } from 'lucide-react';
import { textbookPlayer } from '../audio/textbookPlayer';

export function ReadingSpeed({ rate, setRate }: { rate: number; setRate: (rate: number) => void }) {
  return <label className="reading-speed"><Gauge size={17} aria-hidden="true" />语速
    <select aria-label="朗读语速" value={rate} onChange={e => {
      const value = Number(e.target.value);
      setRate(value);
      textbookPlayer.setRate(value);
    }}>
      <option value="0.75">慢速 0.75×</option>
      <option value="1">正常 1×</option>
      <option value="1.25">稍快 1.25×</option>
    </select>
  </label>;
}
