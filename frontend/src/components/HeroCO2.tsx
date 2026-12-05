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
  const policy = useStore((s) => s.policy);
  const co2 = sim?.co2_tonnes_yr ?? 0;
  const delta = sim?.co2_change_pct ?? 0;
  const benefit = policy ? (sim?.co_benefit_dollars_yr ?? 0) : 0;
  const rolled = useRoll(co2);
  const rolledBen = useRoll(benefit);
  const down = delta <= 0;

  // light text on the top scrim so it reads over any part of the photoreal city
  const halo = '0 1px 2px rgba(0,0,0,0.85), 0 2px 16px rgba(0,0,0,0.55)';
  return (
    <div style={{ textShadow: halo }}>
      <div className="text-[13px] font-semibold" style={{ color: '#cfd4db' }}>Oakville annual commute CO₂</div>
      <div className="mt-1 flex items-end gap-3">
        <span className="hero-number" style={{ fontSize: 'clamp(54px, 6.6vw, 92px)', color: '#f6f7f9' }}>
          {Math.round(rolled).toLocaleString()}
        </span>
        <span className="num mb-2 text-sm" style={{ color: '#aeb4bd' }}>t CO₂ / yr</span>
      </div>
      {delta !== 0 && (
        <div className="num mt-1.5 text-[16px] font-semibold" style={{ color: down ? '#5fd39a' : '#ff9a8f' }}>
          {down ? '▼' : '▲'} {Math.abs(delta).toFixed(1)}%
          <span className="ml-2" style={{ color: '#aeb4bd' }}>vs baseline · estimate</span>
        </div>
      )}
      {benefit > 0 && (
        <div className="mt-3">
          <div className="text-[12px] font-semibold" style={{ color: '#cfd4db' }}>Social co-benefit · health, air, safety</div>
          <div className="num text-2xl font-semibold" style={{ color: '#5fd39a' }}>
            +${(rolledBen / 1_000_000).toFixed(1)}M<span className="ml-1 text-sm" style={{ color: '#aeb4bd' }}>/ yr</span>
          </div>
        </div>
      )}
    </div>
  );
}
