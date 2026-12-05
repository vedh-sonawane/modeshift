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
  const equityLine = low
    ? low.gen_cost_change_pct < -0.5
      ? `Low-income residents better off (${low.gen_cost_change_pct.toFixed(1)}%)`
      : low.gen_cost_change_pct > 0.5
        ? `Low-income residents pay more (+${low.gen_cost_change_pct.toFixed(1)}%)`
        : 'Roughly neutral across income bands'
    : '';

  return (
    <AnimatePresence>
      <motion.div
        key={rippleSeq}
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-[560px] rounded-2xl px-5 py-4"
        style={{ background: 'rgba(10,13,18,0.9)', backdropFilter: 'blur(24px)', boxShadow: '0 24px 60px -16px rgba(0,0,0,0.85)' }}
      >
        <div className="flex items-start justify-between">
          <div className="text-[15px] font-semibold">{policy!.title}</div>
          <button onClick={() => setDismissedAt(rippleSeq)} className="text-[12px] text-txt-dim ease-shift hover:text-txt-secondary">Dismiss</button>
        </div>
        <div className="mt-3 flex items-center gap-6">
          <Stat value={`${switched.toLocaleString()}`} label={`residents switched (${pct}%)`} />
          <Stat value={`${sim!.co2_change_pct > 0 ? '+' : ''}${sim!.co2_change_pct.toFixed(1)}%`}
                label="commute CO2" color={sim!.co2_change_pct <= 0 ? 'var(--co2-down)' : 'var(--warn)'} />
          <Stat value={`$${(sim!.annual_cost_dollars / 1_000_000).toFixed(1)}M`} label="per year, est." />
          {sim!.cost_per_tonne != null && <Stat value={`$${Math.round(sim!.cost_per_tonne).toLocaleString()}`} label="per tonne CO2" />}
        </div>
        {equityLine && <div className="mt-3 text-[12px] text-txt-secondary">{equityLine}</div>}
      </motion.div>
    </AnimatePresence>
  );
}

function Stat({ value, label, color }: { value: string; label: string; color?: string }) {
  return (
    <div>
      <div className="tabular-nums text-xl font-semibold" style={{ color: color ?? 'var(--text-primary)' }}>{value}</div>
      <div className="mt-0.5 text-[11px] text-txt-dim">{label}</div>
    </div>
  );
}
