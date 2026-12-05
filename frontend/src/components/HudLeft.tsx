import { useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL, type Mode } from '../lib/types';

export default function HudLeft() {
  const calibration = useStore((s) => s.calibration);
  const sources = useStore((s) => s.bootstrap?.sources ?? []);
  const perZone = useStore((s) => s.simResult?.per_zone ?? []);
  const [open, setOpen] = useState(true);

  const topZones = [...perZone].sort((a, b) => b.co2_tonnes - a.co2_tonnes).slice(0, 6);
  const maxZone = Math.max(1, ...topZones.map((z) => z.co2_tonnes));
  const source = calibration[0]?.source;

  return (
    <div className="glass tick-frame flex h-full flex-col gap-5 overflow-y-auto p-5">
      <div className="flex items-center justify-between">
        <div className="hud-label">MODEL EVIDENCE</div>
        <button onClick={() => setOpen(!open)} className="num text-[10px] text-dim ease-shift hover:text-secondary">
          {open ? 'HIDE' : 'SHOW'}
        </button>
      </div>

      {open && (
        <>
          {/* Calibration: census target vs calibrated model share */}
          <div>
            <div className="hud-label mb-2">CALIBRATION · CENSUS VS MODEL</div>
            <div className="flex flex-col gap-2">
              {calibration.map((c) => {
                const m = c.mode as Mode;
                return (
                  <div key={c.mode}>
                    <div className="mb-0.5 flex justify-between">
                      <span className="num text-[10px] text-secondary">{MODE_LABEL[m] ?? c.mode}</span>
                      <span className="num text-[10px] text-dim">
                        target {(c.census_target * 100).toFixed(1)} · model {(c.model_share * 100).toFixed(1)}
                      </span>
                    </div>
                    {/* target (ghost) over model (solid) */}
                    <div className="relative h-2.5 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                      <div
                        className="absolute top-0 h-full rounded-full"
                        style={{ width: `${Math.min(c.census_target * 100, 100)}%`, background: 'rgba(255,255,255,0.14)' }}
                      />
                      <motion.div
                        className="absolute top-0 h-full rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(c.model_share * 100, 100)}%` }}
                        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                        style={{ background: MODE_HEX[m] ?? '#fff', opacity: 0.85 }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            {source && <div className="num mt-2 text-[9px] leading-tight text-dim">{source}</div>}
          </div>

          {/* Zone CO2 breakdown */}
          {topZones.length > 0 && (
            <div>
              <div className="hud-label mb-2">CO2 BY ZONE · t/yr</div>
              <div className="flex flex-col gap-1.5">
                {topZones.map((z) => (
                  <div key={z.zone} className="flex items-center gap-2">
                    <div className="num w-24 truncate text-[10px] text-secondary">{z.zone}</div>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
                      <motion.div
                        className="h-full rounded-full"
                        animate={{ width: `${(z.co2_tonnes / maxZone) * 100}%` }}
                        style={{ background: 'rgba(60,220,240,0.5)' }}
                      />
                    </div>
                    <div className="num w-10 text-right text-[10px] text-dim">{Math.round(z.co2_tonnes)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Evidence sources */}
          <div className="mt-auto">
            <div className="hud-label mb-2">EVIDENCE · SOURCES</div>
            <div className="flex flex-col gap-1.5">
              {sources.map((s) => (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-start gap-2 ease-shift"
                >
                  <span className="mt-1 h-1 w-1 rounded-full" style={{ background: 'var(--good)' }} />
                  <span>
                    <span className="block text-[11px] text-secondary group-hover:text-primary">{s.name}</span>
                    <span className="num block text-[9px] text-dim">{s.kind} · {s.license}</span>
                  </span>
                </a>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
