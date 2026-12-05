import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';

export default function Boot() {
  const bootstrap = useStore((s) => s.bootstrap);
  const bootError = useStore((s) => s.bootError);
  const enterLive = useStore((s) => s.enterLive);
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setElapsed(true), 2200);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (elapsed && bootstrap) enterLive();
  }, [elapsed, bootstrap, enterLive]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.6, ease: [0.2, 0, 0, 1] }}
      className="absolute inset-0 z-50 flex flex-col items-center justify-center"
      style={{ background: 'var(--bg)' }}
    >
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, ease: [0.2, 0, 0, 1] }}
        className="font-display"
        style={{ fontSize: 56, fontWeight: 520, letterSpacing: '-0.015em', color: 'var(--text-1)' }}
      >
        Modeshift
      </motion.div>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.8 }}
        className="mt-3 text-[13px] text-txt-dim"
      >
        {bootError ? `Could not reach the simulation core — ${bootError}` : 'An AI digital twin of Oakville’s commute'}
      </motion.div>

      <div className="mt-10 h-px w-40 overflow-hidden" style={{ background: 'var(--hairline)' }}>
        <motion.div
          className="h-full"
          style={{ background: 'var(--accent)' }}
          initial={{ x: '-100%' }}
          animate={{ x: bootstrap ? '0%' : '-30%' }}
          transition={{ duration: bootstrap ? 0.6 : 1.8, ease: [0.2, 0, 0, 1] }}
        />
      </div>
      <button onClick={enterLive} className="mt-8 text-[12px] text-txt-faint ease-shift hover:text-txt-secondary">
        Enter
      </button>
    </motion.div>
  );
}
