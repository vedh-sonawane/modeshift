import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import { type IncomeBand } from '../lib/types';

export default function ResultCard() {
  const policy = useStore((s) => s.policy);
  const sim = useStore((s) => s.simResult);
  const modesById = useStore((s) => s.modesById);
  const baseModesById = useStore((s) => s.baseModesById);
  const rippleSeq = useStore((s) => s.rippleSeq);
  const [dismissedAt, setDismissedAt] = useState(-1);

  const switched = useMemo(() => {
    let n = 0;
    for (const k in modesById) if (modesById[k] !== baseModesById[k]) n++;
    return n;
  }, [modesById, baseModesById]);

  const show = policy && sim && rippleSeq !== dismissedAt;
  if (!show) return null;

  const total = Object.keys(modesById).length || 1;
  const pct = Math.round((switched / total) * 100);
  const low = sim!.equity.find((e) => (e.income_band as IncomeBand) === 'low');
  const wk = low?.gen_cost_week_dollars ?? 0;
  const equityLine = Math.abs(wk) < 1
    ? 'Roughly neutral across income bands'
    : wk > 0
      ? `Low-income drivers pay about +$${Math.round(wk)}/week`
      : `Low-income residents save about $${Math.round(-wk)}/week`;
  const cost = sim!.annual_cost_dollars;

  return (
    <AnimatePresence>
      <motion.div
        key={rippleSeq}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
        className="panel w-[min(520px,94vw)] px-5 py-4"
      >
        <div className="flex items-start justify-between">
          <div className="text-[15px] font-semibold text-txt-primary">{policy!.title}</div>
          <button onClick={() => setDismissedAt(rippleSeq)} className="text-[12px] text-txt-dim ease-shift hover:text-txt-secondary">Dismiss</button>
        </div>
        <div className="mt-3 flex items-center gap-7">
          <Stat value={switched.toLocaleString()} label={`switched · ${pct}%`} />
          <Stat value={`${sim!.co2_change_pct > 0 ? '+' : ''}${sim!.co2_change_pct.toFixed(1)}%`}
                label="commute CO₂" color={sim!.co2_change_pct <= 0 ? 'var(--positive)' : 'var(--negative)'} />
          <Stat value={`${cost < 0 ? '+' : ''}$${Math.abs(cost / 1_000_000).toFixed(1)}M`}
                label={cost < 0 ? 'revenue / yr · est.' : 'cost / yr · est.'}
                color={cost < 0 ? 'var(--positive)' : undefined} />
          {sim!.cost_per_tonne != null && sim!.cost_per_tonne > 0 && <Stat value={`$${Math.round(sim!.cost_per_tonne).toLocaleString()}`} label="per tonne" />}
        </div>
        {equityLine && <div className="mt-3 border-t border-hairline pt-3 text-[12px] text-txt-secondary">{equityLine}</div>}
        {sim!.high_shift_flag && (
          <div className="mt-2 text-[11px]" style={{ color: 'var(--caution)' }}>
            Large modelled shift ({sim!.mode_shift_pct.toFixed(0)}%) — treat as an upper bound.
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <div>
      <div className="num text-xl" style={{ color: color ?? 'var(--text-1)' }}>{value}</div>
      <div className="mt-1 text-[11px] text-txt-dim">{label}</div>
    </div>
  );
}
