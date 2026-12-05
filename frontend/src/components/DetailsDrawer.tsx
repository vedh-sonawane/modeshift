import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, INCOME_LABEL, type Mode, type IncomeBand } from '../lib/types';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-7">
      <div className="mb-3 text-[13px] font-semibold text-txt-primary">{title}</div>
      {children}
    </div>
  );
}

export default function DetailsDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const calibration = useStore((s) => s.calibration);
  const sim = useStore((s) => s.simResult);
  const sources = useStore((s) => s.bootstrap?.sources ?? []);
  const perZone = [...(sim?.per_zone ?? [])].sort((a, b) => b.co2_tonnes - a.co2_tonnes);
  const maxZone = Math.max(1, ...perZone.map((z) => z.co2_tonnes));

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onClose} className="pointer-events-auto absolute inset-0 z-40" style={{ background: 'rgba(0,0,0,0.35)' }}
          />
          <motion.div
            initial={{ x: 400 }} animate={{ x: 0 }} exit={{ x: 400 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto absolute right-0 top-0 z-50 h-full w-[380px] overflow-y-auto p-7"
            style={{ background: 'rgba(8,11,15,0.96)', backdropFilter: 'blur(24px)', boxShadow: '-30px 0 80px -20px rgba(0,0,0,0.8)' }}
          >
            <div className="mb-6 flex items-center justify-between">
              <div className="text-base font-semibold">Model and evidence</div>
              <button onClick={onClose} className="text-[13px] text-txt-secondary ease-shift hover:text-txt-primary">Close</button>
            </div>

            <Section title="Calibration to 2021 Census">
              <div className="flex flex-col gap-2.5">
                {calibration.map((c) => {
                  const m = c.mode as Mode;
                  const ok = Math.abs(c.census_target - c.model_share) <= 0.002;
                  return (
                    <div key={c.mode}>
                      <div className="mb-1 flex justify-between text-[12px]">
                        <span>{MODE_LABEL[m] ?? c.mode}</span>
                        <span className="tabular-nums text-txt-dim">
                          census {(c.census_target * 100).toFixed(1)} / model {(c.model_share * 100).toFixed(1)}
                          {ok && <span className="ml-1" style={{ color: 'var(--co2-down)' }}>match</span>}
                        </span>
                      </div>
                      <div className="relative h-2 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                        <div className="absolute top-0 h-full w-0.5" style={{ left: `${Math.min(c.census_target * 100, 100)}%`, background: 'rgba(255,255,255,0.5)' }} />
                        <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.min(c.model_share * 100, 100)}%` }} style={{ background: MODE_HEX[m] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              {calibration[0]?.source && <div className="mt-2 text-[10px] leading-snug text-txt-dim">{calibration[0].source}</div>}
            </Section>

            {sim && sim.equity.length > 0 && (
              <Section title="Equity by income band">
                <div className="flex flex-col gap-2 text-[12px]">
                  {sim.equity.map((e) => {
                    const good = e.gen_cost_change_pct <= 0;
                    return (
                      <div key={e.income_band} className="flex items-center justify-between">
                        <span className="text-txt-secondary">{INCOME_LABEL[e.income_band as IncomeBand]}</span>
                        <span className="tabular-nums" style={{ color: good ? 'var(--co2-down)' : 'var(--warn)' }}>
                          {e.gen_cost_change_pct > 0 ? '+' : ''}{e.gen_cost_change_pct.toFixed(1)}% cost
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-1.5 text-[10px] text-txt-dim">Change in generalized travel cost. Negative is better off.</div>
              </Section>
            )}

            {perZone.length > 0 && (
              <Section title="CO2 by neighbourhood (t/yr)">
                <div className="flex flex-col gap-1.5">
                  {perZone.map((z) => (
                    <div key={z.zone} className="flex items-center gap-2">
                      <div className="w-28 truncate text-[12px] text-txt-secondary">{z.zone}</div>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                        <div className="h-full rounded-full" style={{ width: `${(z.co2_tonnes / maxZone) * 100}%`, background: 'rgba(60,220,240,0.5)' }} />
                      </div>
                      <div className="tabular-nums w-12 text-right text-[11px] text-txt-dim">{Math.round(z.co2_tonnes).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            <Section title="Data sources">
              <div className="flex flex-col gap-2">
                {sources.map((s) => (
                  <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="group">
                    <div className="text-[12px] text-txt-secondary group-hover:text-txt-primary">{s.name}</div>
                    <div className="text-[10px] text-txt-dim">{s.kind} · {s.license}</div>
                  </a>
                ))}
              </div>
            </Section>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
