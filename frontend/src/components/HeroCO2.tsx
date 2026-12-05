import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

function useRoll(target: number, dur = 600): number {
  const [v, setV] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const tick = (now: number) => {
      const p = Math.min((now - start) / dur, 1);
      const e = 1 - Math.pow(1 - p, 3);
      setV(a + (target - a) * e);
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [target, dur]);
  return v;
}

export default function HeroCO2() {
  const sim = useStore((s) => s.simResult);
  const co2 = sim?.co2_tonnes_yr ?? 0;
  const delta = sim?.co2_change_pct ?? 0;
  const rolled = useRoll(co2);
  const down = delta <= 0;

  return (
    <div>
      <div className="hud-label">Oakville annual commute CO₂</div>
      <div className="mt-2 flex items-end gap-3">
        <span className="hero-number text-txt-primary" style={{ fontSize: 84 }}>
          {Math.round(rolled).toLocaleString()}
        </span>
        <span className="num mb-2 text-sm text-txt-dim">t CO₂ / yr</span>
      </div>
      {delta !== 0 && (
        <div className="num mt-2 text-[15px]" style={{ color: down ? 'var(--positive)' : 'var(--negative)' }}>
          {down ? '▼' : '▲'} {Math.abs(delta).toFixed(1)}%
          <span className="ml-2 text-txt-dim">vs baseline · estimate</span>
        </div>
      )}
    </div>
  );
}
