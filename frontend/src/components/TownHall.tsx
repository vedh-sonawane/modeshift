import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { Grievance, TownHallEvent } from '../lib/types';

/* A turn in the live transcript. */
interface Turn {
  id: number;
  name: string;
  text: string;
}

function avatarUrl(assets: Record<string, unknown> | undefined, idx: number): string | null {
  const key = `avatar_${String(idx % 12).padStart(2, '0')}`;
  if (assets && assets[key]) return `/assets/${key}.png`;
  return null;
}

/* Abstract geometric fallback when a painted avatar is not available. */
function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function TownHall() {
  const open = useStore((s) => s.townhallOpen);
  const setOpen = useStore((s) => s.setTownhallOpen);
  const policy = useStore((s) => s.policy);
  const assets = useStore((s) => s.bootstrap?.assets);
  const grievances = useStore((s) => s.grievances);
  const setGrievances = useStore((s) => s.setGrievances);
  const status = useStore((s) => s.townhallStatus);
  const setStatus = useStore((s) => s.setTownhallStatus);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [activeName, setActiveName] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const turnSeq = useRef(0);

  // Run the debate stream whenever the overlay opens with a policy applied.
  useEffect(() => {
    if (!open || !policy) return;
    const ctrl = new AbortController();
    setTurns([]);
    setGrievances([]);
    setStatus('running');
    turnSeq.current = 0;

    const onEvent = (e: TownHallEvent) => {
      if (e.grievances) {
        setGrievances(e.grievances);
      }
      if (e.speaker || e.delta) {
        const name = e.speaker?.name ?? activeName ?? 'Resident';
        setActiveName(name);
        setTurns((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.name === name) {
            const copy = prev.slice();
            copy[copy.length - 1] = { ...last, text: last.text + (e.delta ?? '') };
            return copy;
          }
          return [...prev, { id: turnSeq.current++, name, text: e.delta ?? '' }];
        });
      }
    };

    api
      .streamTownHall(policy, onEvent, ctrl.signal)
      .then(() => setStatus('done'))
      .catch(() => setStatus('error'));

    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, policy]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [turns]);

  // Distinct speakers in appearance order -> the "panel" of participants.
  const speakers: string[] = [];
  for (const t of turns) if (!speakers.includes(t.name)) speakers.push(t.name);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="pointer-events-auto absolute inset-0 flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          style={{ background: 'radial-gradient(120% 90% at 50% 0%, rgba(8,12,18,0.92), rgba(3,4,6,0.97))' }}
        >
          <div className="flex items-center justify-between px-8 pt-6">
            <div>
              <div className="hud-label">LIVE TOWN HALL</div>
              <h2 className="mt-1 text-xl">
                {policy?.title ?? 'Policy debate'}
                <span className="num ml-3 text-sm text-dim">
                  {status === 'running' ? 'in session' : status === 'done' ? 'adjourned' : ''}
                </span>
              </h2>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="glass num px-4 py-2 text-xs text-secondary ease-shift hover:text-primary"
            >
              CLOSE
            </button>
          </div>

          {/* Participant panel */}
          <div className="flex gap-4 px-8 py-5">
            {speakers.map((name, i) => {
              const url = avatarUrl(assets, i);
              const active = name === activeName && status === 'running';
              return (
                <div key={name} className="flex flex-col items-center gap-2">
                  <div
                    className={`relative h-16 w-16 overflow-hidden rounded-xl border ${
                      active ? 'glass-active' : ''
                    }`}
                    style={{ borderColor: 'var(--hairline)' }}
                  >
                    {url ? (
                      <img src={url} alt={name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="num flex h-full w-full items-center justify-center text-lg text-secondary">
                        {initialsFor(name)}
                      </div>
                    )}
                    {active && (
                      <div className="anim-pulse absolute inset-x-0 bottom-0 h-1" style={{ background: 'var(--good)' }} />
                    )}
                  </div>
                  <div className="num max-w-[72px] truncate text-[11px] text-dim">{name}</div>
                </div>
              );
            })}
          </div>

          {/* Transcript */}
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-8 pb-4">
            {turns.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-3xl"
              >
                <div className="hud-label mb-1">{t.name}</div>
                <div className="text-[15px] leading-relaxed text-primary">{t.text}</div>
              </motion.div>
            ))}
            {status === 'running' && (
              <div className="anim-pulse num text-sm text-dim">listening...</div>
            )}
          </div>

          {/* Extracted grievances */}
          {grievances.length > 0 && (
            <div className="border-t px-8 py-5" style={{ borderColor: 'var(--hairline)' }}>
              <div className="hud-label mb-3">EXTRACTED GRIEVANCES</div>
              <div className="flex flex-wrap gap-2">
                {grievances.map((g: Grievance, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.05 }}
                    className="glass max-w-xs px-3 py-2"
                  >
                    <div className="num text-[11px]" style={{ color: 'var(--warn)' }}>
                      {g.who} · {g.severity}
                    </div>
                    <div className="mt-1 text-xs text-secondary">{g.problem}</div>
                    <div className="mt-1 text-xs text-dim">wants: {g.requested_fix}</div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
