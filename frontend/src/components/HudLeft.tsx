import { useStore } from '../store';

/**
 * STUB - left HUD column (collapsible). Implementers render:
 *  - Calibration panel (census target vs model share per mode, with source)
 *  - Evidence / Sources list (name, license, kind, link)
 *  - per-zone CO2 breakdown.
 * Reads `calibration`, `bootstrap.sources`, and `simResult.per_zone`.
 */
export default function HudLeft() {
  const calibration = useStore((s) => s.calibration);
  const sources = useStore((s) => s.bootstrap?.sources ?? []);

  return (
    <div className="glass tick-frame flex h-full flex-col gap-4 p-5">
      <div>
        <div className="hud-label">CALIBRATION · CENSUS VS MODEL</div>
        <div className="num mt-2 text-sm text-dim">
          {calibration.length} modes calibrated (stub)
        </div>
      </div>
      <div>
        <div className="hud-label">EVIDENCE · SOURCES</div>
        <div className="num mt-2 text-sm text-dim">{sources.length} sources (stub)</div>
      </div>
    </div>
  );
}
