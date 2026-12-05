import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { Policy } from '../lib/types';

const EXAMPLES = [
  'Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO',
  'Make transit free for low-income residents and add bike lanes on Lakeshore',
  'Add wide sidewalks in Old Oakville and a congestion charge downtown',
];

export default function CommandBar() {
  const compiling = useStore((s) => s.compiling);
  const simulating = useStore((s) => s.simulating);
  const setCompiling = useStore((s) => s.setCompiling);
  const setSimulating = useStore((s) => s.setSimulating);
  const setPolicy = useStore((s) => s.setPolicy);
  const applySimResult = useStore((s) => s.applySimResult);

  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = compiling || simulating;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = async (value: string) => {
    const t = value.trim();
    if (!t || busy) return;
    setError(null); setCompiling(true); inputRef.current?.blur();
    try {
      const compiled: Policy = await api.compilePolicy(t);
      setPolicy(compiled); setCompiling(false); setSimulating(true);
      const { result, modes } = await api.simulate(compiled);
      applySimResult(result, modes);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setCompiling(false); setSimulating(false);
    }
  };

  return (
    <div className="w-[620px]">
      <AnimatePresence>
        {focused && !busy && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }}
            className="mb-2 flex flex-col gap-1"
          >
            {EXAMPLES.map((ex) => (
              <button
                key={ex} onMouseDown={(e) => { e.preventDefault(); setText(ex); submit(ex); }}
                className="rounded-xl px-4 py-2 text-left text-[13px] text-txt-secondary ease-shift hover:text-txt-primary"
                style={{ background: 'rgba(10,13,18,0.82)', backdropFilter: 'blur(20px)' }}
              >
                {ex}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className="flex items-center gap-3 rounded-2xl px-5 py-3.5"
        style={{
          background: 'rgba(12,15,20,0.9)', backdropFilter: 'blur(28px)',
          boxShadow: focused ? '0 0 0 1px rgba(60,220,240,0.35), 0 24px 60px -16px rgba(0,0,0,0.85)' : '0 20px 50px -16px rgba(0,0,0,0.8)',
        }}
      >
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: busy ? 'var(--good)' : 'var(--text-dim)' }} />
        <input
          ref={inputRef} value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 120)}
          onKeyDown={(e) => e.key === 'Enter' && submit(text)}
          placeholder="Describe a transport policy in plain English"
          disabled={busy}
          className="flex-1 bg-transparent text-[15px] text-txt-primary outline-none placeholder:text-txt-dim"
        />
        <span className="shrink-0 text-[11px] text-txt-dim">{busy ? '' : '⌘K'}</span>
      </div>

      <div className="mt-1.5 h-4 pl-5 text-[12px]">
        {compiling && <span style={{ color: 'var(--good)' }}>Claude is compiling the policy...</span>}
        {simulating && <span style={{ color: 'var(--good)' }}>Re-deciding 4,000 commutes...</span>}
        {error && <span style={{ color: 'var(--warn)' }}>{error}</span>}
      </div>
    </div>
  );
}
