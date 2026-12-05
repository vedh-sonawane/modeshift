import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { Lever, Policy } from '../lib/types';

const EXAMPLES = [
  'Run the Dundas bus every 10 minutes and charge $10/day to park at Oakville GO',
  'Make transit free for low-income residents and add bike lanes on Lakeshore',
  'Run GO every 15 minutes and give a $600 e-bike subsidy',
];

function leverChip(l: Lever): string {
  switch (l.type) {
    case 'bus_headway':
      return `Bus ${l.headway_min}m${l.corridor ? ' - ' + l.corridor : ''}`;
    case 'new_bus_route':
      return `New route ${l.corridor} ${l.headway_min}m`;
    case 'transit_fare':
      return l.delta_dollars <= -900 ? `Free transit${l.group ? ' - ' + l.group : ''}` : `Fare ${l.delta_dollars >= 0 ? '+' : ''}$${l.delta_dollars}`;
    case 'parking_price':
      return `$${l.price_per_day}/day park - ${l.location}`;
    case 'bike_lanes':
      return `Bike lanes${l.corridors.length ? ' - ' + l.corridors.join(', ') : ''}`;
    case 'go_frequency':
      return `GO ${l.headway_min}m${l.line ? ' - ' + l.line : ''}`;
    case 'ebike_subsidy':
      return `E-bike $${l.amount_dollars}`;
    case 'remote_work':
      return `Remote ${l.days_per_week}d/wk`;
    default:
      return 'lever';
  }
}

export default function CommandBar() {
  const policy = useStore((s) => s.policy);
  const compiling = useStore((s) => s.compiling);
  const simulating = useStore((s) => s.simulating);
  const setCompiling = useStore((s) => s.setCompiling);
  const setSimulating = useStore((s) => s.setSimulating);
  const setPolicy = useStore((s) => s.setPolicy);
  const applySimResult = useStore((s) => s.applySimResult);
  const resetToBaseline = useStore((s) => s.resetToBaseline);

  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const busy = compiling || simulating;

  const submit = async (value: string) => {
    const t = value.trim();
    if (!t || busy) return;
    setError(null);
    setCompiling(true);
    try {
      const compiled: Policy = await api.compilePolicy(t);
      setPolicy(compiled);
      setCompiling(false);
      setSimulating(true);
      const { result, modes } = await api.simulate(compiled);
      applySimResult(result, modes);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCompiling(false);
      setSimulating(false);
    }
  };

  return (
    <div className={`glass tick-frame w-[600px] px-4 py-3 ${busy ? 'glass-active' : ''}`}>
      <div className="mb-2 flex items-center justify-between">
        <div className="hud-label">COMMAND</div>
        <div className="num text-[10px] text-dim">CTRL / CMD + K</div>
      </div>

      <div className="flex items-center gap-2">
        <div
          className="h-2 w-2 rounded-full"
          style={{ background: busy ? 'var(--good)' : 'var(--text-dim)' }}
        />
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit(text)}
          placeholder="Type a transport policy in plain English"
          disabled={busy}
          className="flex-1 bg-transparent text-sm text-primary outline-none placeholder:text-dim"
          style={{ fontFamily: 'var(--font-ui)' }}
        />
        {policy && (
          <button
            onClick={() => {
              resetToBaseline();
              setText('');
            }}
            className="num text-[10px] text-dim ease-shift hover:text-secondary"
          >
            RESET
          </button>
        )}
      </div>

      {/* status / error */}
      <div className="num mt-1 h-4 text-[11px]">
        {compiling && <span className="anim-pulse" style={{ color: 'var(--good)' }}>compiling policy with Claude...</span>}
        {simulating && <span className="anim-pulse" style={{ color: 'var(--good)' }}>re-deciding 4,000 commutes...</span>}
        {error && <span style={{ color: 'var(--warn)' }}>{error}</span>}
      </div>

      {/* examples (only before a policy is applied) */}
      {!policy && !busy && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => {
                setText(ex);
                submit(ex);
              }}
              className="rounded-md border px-2 py-1 text-left text-[11px] text-secondary ease-shift hover:text-primary"
              style={{ borderColor: 'var(--hairline)', maxWidth: 182 }}
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {/* parsed policy card */}
      <AnimatePresence>
        {policy && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-3 overflow-hidden border-t pt-3"
            style={{ borderColor: 'var(--hairline)' }}
          >
            <div className="text-sm text-primary">{policy.title}</div>
            <div className="mt-0.5 text-[12px] text-secondary">{policy.summary}</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {policy.levers.map((l, i) => (
                <span
                  key={i}
                  className="num rounded-md px-2 py-1 text-[11px]"
                  style={{
                    background: 'rgba(60,220,240,0.08)',
                    border: '1px solid var(--hairline)',
                    color: 'var(--good)',
                  }}
                >
                  {leverChip(l)}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
