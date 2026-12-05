import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, INCOME_LABEL, type Mode, type IncomeBand } from '../lib/types';

const MODES: Mode[] = ['car', 'bus', 'go', 'bike', 'walk'];

/* Smoothly roll a number toward its target (tabular mono readout). */
function useRoll(target: number, dur = 700): number {
  const [val, setVal] = useState(target);
  const fromRef = useRef(target);
  const startRef = useRef(0);
  const rafRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    startRef.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - startRef.current) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = from + (target - from) * eased;
      setVal(cur);
      if (p < 1) rafRef.current = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target, dur]);
  return val;
}

export default function HudRight() {
  const simResult = useStore((s) => s.simResult);
  const baseline = useStore((s) => s.baseline);

  const co2 = simResult?.co2_tonnes_yr ?? 0;
  const delta = simResult?.co2_change_pct ?? 0;
  const rolled = useRoll(co2);

  const shares = simResult?.mode_shares ?? {};
  const baseShares = baseline?.mode_shares ?? {};
  const equity = simResult?.equity ?? [];
  const cost = simResult?.annual_cost_dollars ?? 0;
  const perTonne = simResult?.cost_per_tonne ?? null;

  return (
    <div className="glass tick-frame flex h-full flex-col gap-5 overflow-y-auto p-5">
      {/* CO2 readout */}
      <div>
        <div className="hud-label">ANNUAL COMMUTE CO2</div>
        <div className="readout mt-2 text-5xl leading-none">
          {Math.round(rolled).toLocaleString()}
          <span className="ml-2 text-base text-dim">t/yr</span>
        </div>
        <div className="num mt-1 text-sm" style={{ color: delta <= 0 ? 'var(--co2-down)' : 'var(--warn)' }}>
          {delta > 0 ? '+' : ''}
          {delta.toFixed(1)}% vs baseline
          {simResult?.is_estimate && <span className="ml-2 text-[10px] text-dim">estimate</span>}
        </div>
      </div>

      {/* mode share */}
      <div>
        <div className="hud-label mb-2">MODE SHARE</div>
        <div className="flex flex-col gap-1.5">
          {MODES.map((m) => {
            const v = shares[m] ?? 0;
            const b = baseShares[m] ?? 0;
            return (
              <div key={m} className="flex items-center gap-2">
                <div className="num w-12 text-[10px] text-secondary">{MODE_LABEL[m]}</div>
                <div className="relative h-2 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                  {/* baseline ghost marker */}
                  <div className="absolute top-0 h-full w-px" style={{ left: `${Math.min(b * 100, 100)}%`, background: 'rgba(255,255,255,0.35)' }} />
                  <motion.div
                    className="h-full rounded-full"
                    animate={{ width: `${Math.min(v * 100, 100)}%` }}
                    transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                    style={{ background: MODE_HEX[m] }}
                  />
                </div>
                <div className="num w-9 text-right text-[10px] text-secondary">{(v * 100).toFixed(1)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* equity */}
      {equity.length > 0 && (
        <div>
          <div className="hud-label mb-2">EQUITY · GEN. COST CHANGE BY INCOME</div>
          <div className="flex flex-col gap-1.5">
            {equity.map((e) => {
              const pct = e.gen_cost_change_pct;
              const good = pct <= 0;
              return (
                <div key={e.income_band} className="flex items-center gap-2">
                  <div className="num w-20 text-[10px] text-secondary">{INCOME_LABEL[e.income_band as IncomeBand]}</div>
                  <div className="relative h-2 flex-1 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                    <div className="absolute left-1/2 top-0 h-full w-px" style={{ background: 'rgba(255,255,255,0.2)' }} />
                    <motion.div
                      className="absolute top-0 h-full rounded-full"
                      animate={{ width: `${Math.min(Math.abs(pct) * 2.5, 50)}%` }}
                      style={{
                        background: good ? 'var(--co2-down)' : 'var(--warn)',
                        left: good ? undefined : '50%',
                        right: good ? '50%' : undefined,
                      }}
                    />
                  </div>
                  <div className="num w-10 text-right text-[10px]" style={{ color: good ? 'var(--co2-down)' : 'var(--warn)' }}>
                    {pct > 0 ? '+' : ''}{pct.toFixed(1)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* cost */}
      <div className="mt-auto border-t pt-3" style={{ borderColor: 'var(--hairline)' }}>
        <div className="flex items-end justify-between">
          <div>
            <div className="hud-label">ANNUAL COST</div>
            <div className="readout mt-1 text-xl">${(cost / 1_000_000).toFixed(1)}M<span className="ml-1 text-[10px] text-dim">/yr est.</span></div>
          </div>
          <div className="text-right">
            <div className="hud-label">$ / TONNE CO2</div>
            <div className="readout mt-1 text-xl">
              {perTonne != null ? `$${Math.round(perTonne).toLocaleString()}` : '--'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
