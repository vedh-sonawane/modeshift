import { motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, type Mode } from '../lib/types';

const MODES: Mode[] = ['car', 'bus', 'go', 'bike', 'walk'];

export default function ModeBar() {
  const sim = useStore((s) => s.simResult);
  const shares = sim?.mode_shares ?? {};

  return (
    <div className="px-6 pb-3 pt-6" style={{ background: 'linear-gradient(to top, rgba(3,4,6,0.85), transparent)' }}>
      <div className="mx-auto flex max-w-5xl items-center gap-4">
        <div className="flex h-2.5 flex-1 overflow-hidden rounded-full" style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.06)' }}>
          {MODES.map((m) => {
            const v = shares[m] ?? 0;
            return (
              <motion.div
                key={m}
                animate={{ width: `${Math.max(v * 100, 0)}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                style={{ background: MODE_HEX[m] }}
              />
            );
          })}
        </div>
        <div className="flex items-center gap-3 text-[11px] text-txt-secondary">
          {MODES.map((m) => (
            <span key={m} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: MODE_HEX[m] }} />
              {MODE_LABEL[m]} <span className="tabular-nums text-txt-dim">{((shares[m] ?? 0) * 100).toFixed(0)}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
