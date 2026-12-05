import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, INCOME_LABEL, type Mode, type IncomeBand } from '../lib/types';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-8">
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
            onClick={onClose} className="pointer-events-auto absolute inset-0 z-40" style={{ background: 'rgba(0,0,0,0.5)' }}
          />
          <motion.div
            initial={{ x: 392 }} animate={{ x: 0 }} exit={{ x: 392 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            className="pointer-events-auto absolute right-0 top-0 z-50 h-full w-[384px] overflow-y-auto border-l border-hairline p-6"
            style={{ background: 'var(--surface-1)', boxShadow: 'var(--shadow-pop)' }}
          >
            <div className="mb-6 flex items-center justify-between">
              <div className="text-[15px] font-semibold">Model &amp; evidence</div>
              <button onClick={onClose} className="text-[13px] text-txt-secondary ease-shift hover:text-txt-primary">Close</button>
            </div>

            <Section title="Calibration to 2021 Census">
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-txt-dim">
                    <th className="pb-1.5 text-left font-medium">Mode</th>
                    <th className="pb-1.5 text-right font-medium">Census</th>
                    <th className="pb-1.5 text-right font-medium">Model</th>
                    <th className="pb-1.5 text-right font-medium">Residual</th>
                  </tr>
                </thead>
                <tbody className="num">
                  {calibration.map((c) => {
                    const resid = (c.model_share - c.census_target) * 100;
                    const ok = Math.abs(resid) <= 0.2;
                    return (
                      <tr key={c.mode} className="border-t border-hairline">
                        <td className="py-1.5">
                          <span className="inline-flex items-center gap-2 font-sans text-txt-secondary">
                            <span className="h-2 w-2 rounded-sm" style={{ background: MODE_HEX[c.mode as Mode] ?? '#888' }} />
                            {MODE_LABEL[c.mode as Mode] ?? c.mode}
                          </span>
                        </td>
                        <td className="py-1.5 text-right text-txt-secondary">{(c.census_target * 100).toFixed(1)}</td>
                        <td className="py-1.5 text-right text-txt-primary">{(c.model_share * 100).toFixed(1)}</td>
                        <td className="py-1.5 text-right" style={{ color: ok ? 'var(--positive)' : 'var(--caution)' }}>
                          {resid >= 0 ? '+' : ''}{resid.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {calibration[0]?.source && <div className="mt-2 text-[10px] leading-snug text-txt-faint">{calibration[0].source}</div>}
            </Section>

            {sim && sim.equity.length > 0 && (
              <Section title="Equity by income band">
                <div className="flex flex-col gap-2 text-[12px]">
                  {sim.equity.map((e) => {
                    const good = e.gen_cost_week_dollars <= 0;
                    return (
                      <div key={e.income_band} className="flex items-center justify-between">
                        <span className="text-txt-secondary">{INCOME_LABEL[e.income_band as IncomeBand]}</span>
                        <span className="num" style={{ color: good ? 'var(--positive)' : 'var(--negative)' }}>
                          {e.gen_cost_week_dollars > 0 ? '+' : ''}${Math.abs(e.gen_cost_week_dollars).toFixed(0)}/wk
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 text-[10px] leading-snug text-txt-faint">
                  Change in a typical commuter&apos;s weekly travel cost (fares, parking, and the dollar value
                  of time), by household income band. Positive means they pay more; negative means they save.
                </div>
              </Section>
            )}

            {perZone.length > 0 && (
              <Section title="CO₂ by neighbourhood (t/yr)">
                <div className="flex flex-col gap-1.5">
                  {perZone.map((z) => (
                    <div key={z.zone} className="flex items-center gap-2">
                      <div className="w-28 truncate text-[12px] text-txt-secondary">{z.zone}</div>
                      <div className="h-1 flex-1 overflow-hidden rounded-sm" style={{ background: 'var(--surface-2)' }}>
                        <div className="h-full rounded-sm" style={{ width: `${(z.co2_tonnes / maxZone) * 100}%`, background: 'var(--text-4)' }} />
                      </div>
                      <div className="num w-12 text-right text-[11px] text-txt-dim">{Math.round(z.co2_tonnes).toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            <Section title="Data sources">
              <div className="flex flex-col gap-2.5">
                {sources.map((s) => (
                  <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="group block">
                    <div className="text-[12px] text-txt-secondary group-hover:text-accent-text">{s.name}</div>
                    <div className="text-[10px] text-txt-faint">{s.kind} · {s.license}</div>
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
