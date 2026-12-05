import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store';

/* A GPU-painted (ComfyUI FLUX, Intel Arc) projection of Oakville's air + environment that
   crossfades from a hazy, car-choked "before" to a clean, green "after" as the policy drives
   CO2 down. Clearly labelled an AI-painted projection, never presented as a photo. */
export default function EnviroPanel() {
  const sim = useStore((s) => s.simResult);
  const policy = useStore((s) => s.policy);
  const [ok, setOk] = useState(true);
  const afterRef = useRef<HTMLImageElement>(null);

  // 0 at baseline, 1 at a ~18% cut or better
  const delta = sim?.co2_change_pct ?? 0;
  const t = Math.max(0, Math.min(1, -delta / 18));

  useEffect(() => {
    if (afterRef.current) afterRef.current.style.opacity = String(t);
  }, [t]);

  if (!ok) return null;
  return (
    <div className="w-[320px] overflow-hidden rounded-xl"
      style={{ background: 'var(--surface-1)', border: '1px solid var(--hairline)', boxShadow: 'var(--shadow-panel)' }}>
      <div className="relative" style={{ height: 196 }}>
        <img src="/assets/env_before.png" alt="" onError={() => setOk(false)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
        <img ref={afterRef} src="/assets/env_after.png" alt=""
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: t, transition: 'opacity 700ms cubic-bezier(0.2,0,0,1)' }} />
        <div className="absolute left-2.5 top-2 rounded-md px-2 py-1 text-[10px] font-medium"
          style={{ background: 'rgba(6,9,14,0.6)', color: '#dfe3e8' }}>
          AI-painted projection · Intel Arc
        </div>
        {policy && delta !== 0 && (
          <div className="absolute bottom-2 right-2.5 rounded-md px-2 py-1 text-[11px] font-semibold num"
            style={{ background: 'rgba(6,9,14,0.65)', color: delta < 0 ? '#5fd39a' : '#ff9a8f' }}>
            {delta < 0 ? '↓' : '↑'} {Math.abs(delta).toFixed(1)}% commute CO₂
          </div>
        )}
      </div>
      <div className="px-3 py-2 text-[12px] text-txt-secondary">
        Projected air &amp; greenery as commute emissions fall
      </div>
    </div>
  );
}
