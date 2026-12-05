import { useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { AutopilotEvent } from '../lib/types';

const DEFAULT_GOAL =
  'Cut commute emissions 20% for under $5M a year without hurting low-income residents';

export default function Autopilot() {
  const nodes = useStore((s) => s.autopilotNodes);
  const best = useStore((s) => s.autopilotBest);
  const status = useStore((s) => s.autopilotStatus);
  const reset = useStore((s) => s.resetAutopilot);
  const pushNode = useStore((s) => s.pushAutopilotNode);
  const setStatus = useStore((s) => s.setAutopilotStatus);
  const setBest = useStore((s) => s.setAutopilotBest);
  const setPolicy = useStore((s) => s.setPolicy);
  const applySimResult = useStore((s) => s.applySimResult);
  const setTownhallOpen = useStore((s) => s.setTownhallOpen);
  const policy = useStore((s) => s.policy);

  const [goal, setGoal] = useState(DEFAULT_GOAL);
  const [expanded, setExpanded] = useState(false);

  const run = () => {
    reset();
    setExpanded(true);
    setStatus('running');
    const onEvent = (e: AutopilotEvent) => {
      if (e.node) pushNode(e.node);
      if (e.best) {
        setBest(e.best);
        setStatus('done');
      }
    };
    api.streamAutopilot({ goal, budget_annual: 5_000_000, protect_low_income: true }, onEvent).catch(
      () => setStatus('error'),
    );
  };

  const applyBest = async () => {
    if (!best) return;
    setPolicy(best.policy);
    const { result, modes } = await api.simulate(best.policy);
    applySimResult(result, modes);
  };

  return (
    <div className="glass tick-frame flex flex-col gap-3 px-5 py-3" style={{ width: expanded ? 720 : 560 }}>
      <div className="flex items-center gap-3">
        <div className="hud-label">AUTOPILOT</div>
        <input
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          className="num flex-1 bg-transparent text-xs text-secondary outline-none placeholder:text-dim"
          placeholder="optimization goal"
        />
        <button
          onClick={run}
          disabled={status === 'running'}
          className="num rounded-md px-3 py-1.5 text-xs ease-shift"
          style={{
            background: status === 'running' ? 'transparent' : 'rgba(60,220,240,0.12)',
            color: status === 'running' ? 'var(--text-dim)' : 'var(--good)',
            border: '1px solid var(--hairline)',
          }}
        >
          {status === 'running' ? 'SOLVING...' : 'RUN'}
        </button>
        <button
          onClick={() => setTownhallOpen(true)}
          disabled={!policy}
          className="num rounded-md px-3 py-1.5 text-xs ease-shift"
          style={{
            color: policy ? 'var(--text-secondary)' : 'var(--text-dim)',
            border: '1px solid var(--hairline)',
          }}
        >
          TOWN HALL
        </button>
      </div>

      {expanded && (
        <div className="flex items-stretch gap-1.5 overflow-x-auto pb-1">
          {nodes.map((n) => {
            const isBest = best?.iteration === n.iteration;
            return (
              <motion.div
                key={n.iteration}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`min-w-[108px] rounded-lg border px-2.5 py-2 ${isBest ? 'glass-active' : ''}`}
                style={{ borderColor: isBest ? 'rgba(176,240,80,0.35)' : 'var(--hairline)' }}
              >
                <div className="num text-[10px] text-dim">ITER {n.iteration}</div>
                <div
                  className="num text-lg"
                  style={{ color: n.co2_change_pct <= 0 ? 'var(--co2-down)' : 'var(--warn)' }}
                >
                  {n.co2_change_pct > 0 ? '+' : ''}
                  {n.co2_change_pct.toFixed(1)}%
                </div>
                <div className="num text-[10px] text-dim">
                  ${(n.annual_cost_dollars / 1_000_000).toFixed(1)}M · s{n.score.toFixed(0)}
                </div>
              </motion.div>
            );
          })}
          {best && (
            <button
              onClick={applyBest}
              className="num min-w-[88px] rounded-lg px-2.5 py-2 text-xs ease-shift"
              style={{ background: 'rgba(176,240,80,0.14)', color: 'var(--co2-down)', border: '1px solid rgba(176,240,80,0.3)' }}
            >
              APPLY BEST
            </button>
          )}
        </div>
      )}
    </div>
  );
}
