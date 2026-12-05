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
          initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
          className="panel pointer-events-auto absolute bottom-14 left-1/2 w-[min(780px,94vw)] -translate-x-1/2 p-5"
        >
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[14px] font-semibold">Autopilot</div>
              <div className="text-[12px] text-txt-dim">An agent proposes, simulates, reads the result, and revises.</div>
            </div>
            <button onClick={() => setOpen(false)} className="text-[12px] text-txt-dim ease-shift hover:text-txt-secondary">Close</button>
          </div>

          <div className="mt-3 flex items-center gap-2.5">
            <input value={goal} onChange={(e) => setGoal(e.target.value)}
              className="flex-1 rounded-md border border-hairline px-3 py-2.5 text-[13px] text-txt-primary outline-none placeholder:text-txt-dim focus:border-accent"
              style={{ background: 'var(--surface-2)' }} placeholder="Optimization goal" />
            <button onClick={run} disabled={status === 'running'}
              className="rounded-md px-5 py-2.5 text-[13px] font-medium text-txt-primary ease-shift"
              style={{ background: status === 'running' ? 'var(--surface-2)' : 'var(--accent)', color: status === 'running' ? 'var(--text-3)' : '#fff' }}>
              {status === 'running' ? 'Solving' : 'Run'}
            </button>
          </div>

          {nodes.length > 0 && (
            <div className="relative mt-5">
              <div className="absolute left-0 right-0 top-[18px] h-px" style={{ background: 'var(--hairline)' }} />
              <div className="relative flex items-stretch gap-2 overflow-x-auto pb-1">
                {nodes.map((n) => {
                  const isBest = best?.iteration === n.iteration;
                  return (
                    <motion.div key={n.iteration} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                      className="min-w-[116px] rounded-md border p-2.5"
                      style={{ background: 'var(--surface-1)', borderColor: isBest ? 'var(--accent)' : 'var(--hairline)' }}>
                      <div className="flex items-center gap-1.5 text-[10px] text-txt-dim">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: isBest ? 'var(--accent)' : 'var(--text-4)' }} />
                        Iteration {n.iteration}
                      </div>
                      <div className="num mt-1.5 text-lg" style={{ color: n.co2_change_pct <= 0 ? 'var(--positive)' : 'var(--negative)' }}>
                        {n.co2_change_pct > 0 ? '+' : ''}{n.co2_change_pct.toFixed(1)}%
                      </div>
                      <div className="num text-[10px] text-txt-dim">${(n.annual_cost_dollars / 1e6).toFixed(1)}M · s{n.score.toFixed(0)}</div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {best && (
            <div className="mt-4 flex items-center justify-between border-t border-hairline pt-3">
              <div className="text-[12px] text-txt-secondary">Best plan: <span className="text-txt-primary">{best.policy.title}</span></div>
              <button onClick={applyBest} className="rounded-md px-4 py-2 text-[13px] font-medium text-white ease-shift" style={{ background: 'var(--accent)' }}>
                Apply to map
              </button>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
