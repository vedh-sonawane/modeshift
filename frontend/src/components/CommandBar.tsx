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
    <div className="w-[min(620px,94vw)]">
      <AnimatePresence>
        {focused && !busy && (
          <motion.div
            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
            className="panel mb-2 overflow-hidden p-1"
          >
            {EXAMPLES.map((ex) => (
              <button
                key={ex} onMouseDown={(e) => { e.preventDefault(); setText(ex); submit(ex); }}
                className="block w-full rounded-sm px-3 py-2 text-left text-[13px] text-txt-secondary ease-shift hover:bg-surface-2 hover:text-txt-primary"
              >
                {ex}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div
        className="flex items-center gap-3 rounded-md border px-4 py-3"
        style={{
          background: 'var(--surface-1)',
          borderColor: focused ? 'var(--accent)' : 'var(--hairline)',
          boxShadow: focused ? '0 0 0 3px var(--accent-weak), var(--shadow-panel)' : 'var(--shadow-panel)',
        }}
      >
        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: busy ? 'var(--accent)' : 'var(--text-4)' }} />
        <input
          ref={inputRef} value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)} onBlur={() => setTimeout(() => setFocused(false), 120)}
          onKeyDown={(e) => e.key === 'Enter' && submit(text)}
          placeholder="Describe a transport policy in plain English"
          disabled={busy}
          className="flex-1 bg-transparent text-[15px] text-txt-primary outline-none placeholder:text-txt-dim"
        />
        <span className="num shrink-0 rounded-sm border border-hairline-strong bg-surface-2 px-1.5 py-0.5 text-[10px] text-txt-dim">
          {busy ? '···' : 'Ctrl K'}
        </span>
      </div>

      <div className="mt-1.5 h-4 pl-4 text-[12px]">
        {compiling && <span className="anim-pulse" style={{ color: 'var(--accent-text)' }}>Claude is compiling the policy</span>}
        {simulating && <span className="anim-pulse" style={{ color: 'var(--accent-text)' }}>Re-deciding 4,000 commutes</span>}
        {error && <span style={{ color: 'var(--negative)' }}>{error}</span>}
      </div>
    </div>
  );
}
