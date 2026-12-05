import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

function useRoll(target: number, dur = 700): number {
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
    <div style={{ textShadow: '0 2px 30px rgba(0,0,0,0.9)' }}>
      <div className="text-[13px] font-medium tracking-tight text-txt-secondary">Oakville annual commute CO2</div>
      <div className="mt-1 flex items-baseline gap-3">
        <span
          className="tabular-nums leading-none"
          style={{ fontSize: 86, fontWeight: 600, letterSpacing: '-0.03em' }}
        >
          {Math.round(rolled).toLocaleString()}
        </span>
        <span className="text-xl text-txt-dim">t / yr</span>
      </div>
      {delta !== 0 && (
        <div className="mt-1 text-lg font-medium" style={{ color: down ? 'var(--co2-down)' : 'var(--warn)' }}>
          {down ? '↓' : '↑'} {Math.abs(delta).toFixed(1)}% vs baseline
          <span className="ml-2 align-middle text-[11px] text-txt-dim">estimate</span>
        </div>
      )}
    </div>
  );
}
