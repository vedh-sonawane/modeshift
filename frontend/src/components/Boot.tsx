import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';

const LINES = [
  'ESTABLISHING LINK · SIMULATION CORE',
  'LOADING OAKVILLE · 43.47 N 79.69 W',
  'SYNTHESIZING 4,000 COMMUTERS',
  'CALIBRATING TO 2021 CENSUS',
];

export default function Boot() {
  const bootstrap = useStore((s) => s.bootstrap);
  const bootError = useStore((s) => s.bootError);
  const enterLive = useStore((s) => s.enterLive);
  const assets = useStore((s) => s.bootstrap?.assets);

  const [elapsed, setElapsed] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setElapsed(true), 2400);
    const iv = setInterval(() => setStep((s) => Math.min(s + 1, LINES.length)), 480);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
  }, []);

  useEffect(() => {
    if (elapsed && bootstrap) enterLive();
  }, [elapsed, bootstrap, enterLive]);

  const lakeUrl = assets && assets['boot_lake'] ? '/assets/boot_lake.png' : null;

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, filter: 'blur(10px)' }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-50 overflow-hidden bg-base"
    >
      {/* AI-painted lake backdrop with a slow push-in */}
      {lakeUrl && (
        <motion.div
          className="absolute inset-0"
          initial={{ scale: 1.15, opacity: 0 }}
          animate={{ scale: 1.0, opacity: 0.5 }}
          transition={{ duration: 3.2, ease: [0.22, 1, 0.36, 1] }}
          style={{
            backgroundImage: `url(${lakeUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      {/* vignette + scanlines */}
      <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 90% at 50% 40%, transparent 30%, rgba(3,4,6,0.85) 100%)' }} />
      <div className="scanlines absolute inset-0 opacity-60" />

      <div className="relative flex h-full flex-col items-center justify-center">
        <motion.div
          initial={{ letterSpacing: '0.5em', opacity: 0 }}
          animate={{ letterSpacing: '0.12em', opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          className="readout text-5xl"
          style={{ fontWeight: 600 }}
        >
          MODESHIFT
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="hud-label mt-3"
        >
          AI DIGITAL TWIN · OAKVILLE COMMUTE
        </motion.div>

        {/* streaming status lines */}
        <div className="mt-8 h-24 w-[320px]">
          <AnimatePresence>
            {LINES.slice(0, step).map((l) => (
              <motion.div
                key={l}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="num mb-1 flex items-center gap-2 text-[11px] text-dim"
              >
                <span style={{ color: 'var(--good)' }}>›</span>
                {bootError ? `ERROR ${bootError}` : l}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <button
          onClick={enterLive}
          className="num mt-6 px-3 py-1 text-[11px] uppercase tracking-widest text-secondary ease-shift hover:text-primary"
          style={{ border: '1px solid var(--hairline)' }}
        >
          Enter
        </button>
      </div>
    </motion.div>
  );
}
