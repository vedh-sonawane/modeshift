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

  // dark text with a soft white halo so it reads over sky, buildings or water
  const halo = '0 1px 1px rgba(255,255,255,0.9), 0 2px 18px rgba(255,255,255,0.75)';
  return (
    <div style={{ textShadow: halo }}>
      <div className="text-[13px] font-medium" style={{ color: '#3a3f47' }}>Oakville annual commute CO₂</div>
      <div className="mt-1 flex items-end gap-3">
        <span className="hero-number" style={{ fontSize: 86, color: '#15181d' }}>
          {Math.round(rolled).toLocaleString()}
        </span>
        <span className="num mb-2 text-sm" style={{ color: '#5b616b' }}>t CO₂ / yr</span>
      </div>
      {delta !== 0 && (
        <div className="num mt-1.5 text-[15px] font-medium" style={{ color: down ? '#2f7d52' : '#b4473f' }}>
          {down ? '▼' : '▲'} {Math.abs(delta).toFixed(1)}%
          <span className="ml-2" style={{ color: '#5b616b' }}>vs baseline · estimate</span>
        </div>
      )}
    </div>
  );
}
