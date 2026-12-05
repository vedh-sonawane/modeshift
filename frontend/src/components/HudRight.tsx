import { useStore } from '../store';

/**
 * STUB - right HUD column. Implementers render:
 *  - giant live CO2 tonnes/yr readout (tabular mono, animated roll) + Δ colour
 *  - mode-share bars that morph between baseline and simResult
 *  - equity by income band
 *  - annual cost + cost-per-tonne (label "estimate").
 * Reads `simResult` and `baseline` from the store.
 */
export default function HudRight() {
  const simResult = useStore((s) => s.simResult);
  const co2 = simResult?.co2_tonnes_yr ?? 0;
  const delta = simResult?.co2_change_pct ?? 0;

  return (
    <div className="glass tick-frame flex h-full flex-col gap-4 p-5">
      <div>
        <div className="hud-label">ANNUAL COMMUTE CO₂</div>
        <div className="readout mt-2 text-5xl">
          {co2.toLocaleString(undefined, { maximumFractionDigits: 0 })}
          <span className="ml-2 text-base text-dim">t/yr</span>
        </div>
        <div
          className="num mt-1 text-sm"
          style={{ color: delta <= 0 ? 'var(--co2-down)' : 'var(--warn)' }}
        >
          {delta > 0 ? '+' : ''}
          {delta.toFixed(1)}% vs baseline
        </div>
      </div>
      <div className="hud-label mt-auto">MODE SHARE · EQUITY · COST (stub)</div>
    </div>
  );
}
