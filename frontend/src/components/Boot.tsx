import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';

/**
 * STUB - boot sequence. Implementers replace with the cinematic
 * black -> scanline intro -> camera fly-in -> HUD reveal.
 * Contract: on completion (and once bootstrap data is present) call
 * `enterLive()` from the store to hand off to the live HUD. Skippable.
 */
export default function Boot() {
  const bootstrap = useStore((s) => s.bootstrap);
  const bootError = useStore((s) => s.bootError);
  const enterLive = useStore((s) => s.enterLive);
  const [elapsed, setElapsed] = useState(false);

  // Minimum on-screen time so the intro doesn't flash by, then hand off once
  // the bootstrap payload has arrived.
  useEffect(() => {
    const t = setTimeout(() => setElapsed(true), 1400);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (elapsed && bootstrap) enterLive();
  }, [elapsed, bootstrap, enterLive]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="scanlines absolute inset-0 z-50 flex flex-col items-center justify-center bg-base"
    >
      <div className="hud-label mb-3 anim-pulse">INITIALISING DIGITAL TWIN</div>
      <div className="readout text-4xl tracking-tightest">MODESHIFT</div>
      <div className="num mt-4 text-xs text-dim">
        {bootError
          ? `BOOTSTRAP ERROR - ${bootError}`
          : bootstrap
            ? 'LOADING OAKVILLE · 43.47°N 79.69°W'
            : 'CONNECTING TO SIMULATION CORE…'}
      </div>
      <button
        onClick={enterLive}
        className="num mt-8 border border-hairline px-3 py-1 text-[11px] uppercase tracking-label text-secondary transition hover:text-txt-primary"
      >
        Skip ↵
      </button>
    </motion.div>
  );
}
