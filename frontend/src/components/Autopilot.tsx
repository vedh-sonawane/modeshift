import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { AutopilotEvent } from '../lib/types';

const DEFAULT_GOAL = 'Cut commute emissions 20% for under $5M a year without hurting low-income residents';

export default function Autopilot() {
  const open = useStore((s) => s.autopilotOpen);
  const setOpen = useStore((s) => s.setAutopilotOpen);
  const nodes = useStore((s) => s.autopilotNodes);
  const best = useStore((s) => s.autopilotBest);
  const status = useStore((s) => s.autopilotStatus);
  const reset = useStore((s) => s.resetAutopilot);
  const pushNode = useStore((s) => s.pushAutopilotNode);
  const setStatus = useStore((s) => s.setAutopilotStatus);
  const setBest = useStore((s) => s.setAutopilotBest);
  const setPolicy = useStore((s) => s.setPolicy);
  const applySimResult = useStore((s) => s.applySimResult);
  const [goal, setGoal] = useState(DEFAULT_GOAL);

  const run = () => {
    reset(); setStatus('running');
    api.streamAutopilot({ goal, budget_annual: 5_000_000, protect_low_income: true }, (e: AutopilotEvent) => {
      if (e.node) pushNode(e.node);
      if (e.best) { setBest(e.best); setStatus('done'); }
    }).catch(() => setStatus('error'));
  };

  const applyBest = async () => {
    if (!best) return;
    setPolicy(best.policy);
    const { result, modes } = await api.simulate(best.policy);
    applySimResult(result, modes);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto absolute bottom-16 left-1/2 w-[760px] -translate-x-1/2 rounded-2xl p-5"
          style={{ background: 'rgba(10,13,18,0.92)', backdropFilter: 'blur(28px)', boxShadow: '0 24px 70px -18px rgba(0,0,0,0.85)' }}
        >
          <div className="flex items-center justify-between">
            <div className="text-[14px] font-semibold">Autopilot</div>
            <button onClick={() => setOpen(false)} className="text-[12px] text-txt-dim ease-shift hover:text-txt-secondary">Close</button>
          </div>
          <div className="mt-3 flex items-center gap-3">
            <input value={goal} onChange={(e) => setGoal(e.target.value)}
              className="flex-1 rounded-xl px-4 py-2.5 text-[13px] text-txt-primary outline-none placeholder:text-txt-dim"
              style={{ background: 'rgba(255,255,255,0.04)' }} placeholder="Optimization goal" />
            <button onClick={run} disabled={status === 'running'}
              className="rounded-xl px-5 py-2.5 text-[13px] font-medium ease-shift"
              style={{ background: status === 'running' ? 'rgba(255,255,255,0.05)' : 'rgba(60,220,240,0.14)', color: status === 'running' ? 'var(--text-dim)' : 'var(--good)' }}>
              {status === 'running' ? 'Solving...' : 'Run'}
            </button>
          </div>

          {nodes.length > 0 && (
            <div className="mt-4 flex items-stretch gap-2 overflow-x-auto pb-1">
              {nodes.map((n) => {
                const isBest = best?.iteration === n.iteration;
                return (
                  <motion.div key={n.iteration} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className="min-w-[120px] rounded-xl px-3 py-2.5"
                    style={{ background: isBest ? 'rgba(176,240,80,0.12)' : 'rgba(255,255,255,0.04)', boxShadow: isBest ? '0 0 0 1px rgba(176,240,80,0.35)' : 'none' }}>
                    <div className="text-[10px] text-txt-dim">Iteration {n.iteration}</div>
                    <div className="tabular-nums text-lg font-semibold" style={{ color: n.co2_change_pct <= 0 ? 'var(--co2-down)' : 'var(--warn)' }}>
                      {n.co2_change_pct > 0 ? '+' : ''}{n.co2_change_pct.toFixed(1)}%
                    </div>
                    <div className="tabular-nums text-[10px] text-txt-dim">${(n.annual_cost_dollars / 1e6).toFixed(1)}M · score {n.score.toFixed(0)}</div>
                  </motion.div>
                );
              })}
              {best && (
                <button onClick={applyBest} className="min-w-[100px] rounded-xl px-3 text-[13px] font-medium ease-shift"
                  style={{ background: 'rgba(176,240,80,0.16)', color: 'var(--co2-down)' }}>
                  Apply best
                </button>
              )}
            </div>
          )}
          {best && <div className="mt-3 text-[12px] text-txt-secondary">Best plan: {best.policy.title}</div>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
