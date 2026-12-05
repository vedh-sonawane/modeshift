import { motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, type Mode } from '../lib/types';

const MODES: Mode[] = ['car', 'bus', 'go', 'bike', 'walk'];

export default function ModeBar() {
  const sim = useStore((s) => s.simResult);
  const shares = sim?.mode_shares ?? {};

  return (
    <div className="border-t border-hairline px-6 py-3" style={{ background: 'rgba(10,11,13,0.82)' }}>
      <div className="mx-auto flex max-w-5xl items-center gap-5">
        <span className="hud-label shrink-0">Mode share</span>
        <div className="flex h-2 flex-1 gap-px overflow-hidden rounded-sm">
          {MODES.map((m) => {
            const v = shares[m] ?? 0;
            return (
              <motion.div
                key={m}
                animate={{ width: `${Math.max(v * 100, 0)}%` }}
                transition={{ duration: 0.26, ease: [0.2, 0, 0, 1] }}
                style={{ background: MODE_HEX[m] }}
              />
            );
          })}
        </div>
        <div className="hidden min-w-0 shrink items-center gap-x-4 gap-y-1 text-[12px] text-txt-secondary sm:flex sm:flex-wrap">
          {MODES.map((m) => (
            <span key={m} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-sm" style={{ background: MODE_HEX[m] }} />
              {MODE_LABEL[m]} <span className="num text-txt-dim">{((shares[m] ?? 0) * 100).toFixed(0)}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
