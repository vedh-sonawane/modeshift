import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import type { Grievance, TownHallEvent, TownHallVerdict } from '../lib/types';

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

function sentimentColor(pct: number): string {
  if (pct >= 40) return '#5fd39a';
  if (pct >= 18) return '#e7c56a';
  return '#ef9a8f';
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
  const [verdict, setVerdict] = useState<TownHallVerdict | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const turnSeq = useRef(0);

  // Run the debate stream whenever the overlay opens with a policy applied.
  useEffect(() => {
    if (!open || !policy) return;
    const ctrl = new AbortController();
    setTurns([]);
    setGrievances([]);
    setVerdict(null);
    setStatus('running');
    turnSeq.current = 0;

    const onEvent = (e: TownHallEvent) => {
      if (e.verdict) setVerdict(e.verdict);
      if (e.grievances) setGrievances(e.grievances);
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
  }, [turns, verdict]);

  // Distinct speakers in appearance order -> the "panel" of participants.
  const speakers: string[] = [];
  for (const t of turns) if (!speakers.includes(t.name)) speakers.push(t.name);

  const GLASS = 'rgba(16,22,30,0.55)';
  const GLASS_BORDER = 'rgba(255,255,255,0.10)';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="pointer-events-auto absolute inset-0 flex flex-col"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
        >
          {/* Blurred clean-city environment behind glass: dark but hopeful, not gloomy */}
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: 'url(/assets/env_after.png)',
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(26px) saturate(1.1) brightness(0.62)',
              transform: 'scale(1.1)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(130% 100% at 50% -10%, rgba(10,16,24,0.35), rgba(6,10,15,0.80))',
              backdropFilter: 'blur(3px)',
            }}
          />

          {/* Header */}
          <div className="relative flex items-center justify-between px-8 pt-6">
            <div>
              <div className="hud-label" style={{ color: '#9fe8c6' }}>
                LIVE TOWN HALL
              </div>
              <h2 className="mt-1 text-xl text-white">
                {policy?.title ?? 'Policy debate'}
                <span className="num ml-3 text-sm" style={{ color: 'rgba(255,255,255,0.55)' }}>
                  {status === 'running' ? 'in session' : status === 'done' ? 'adjourned' : ''}
                </span>
              </h2>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="num rounded-lg px-4 py-2 text-xs text-white/80 ease-shift hover:text-white"
              style={{ background: GLASS, border: `1px solid ${GLASS_BORDER}`, backdropFilter: 'blur(14px)' }}
            >
              CLOSE
            </button>
          </div>

          {/* Participant panel */}
          <div className="relative flex flex-wrap gap-4 px-8 py-5">
            {speakers.map((name, i) => {
              const url = avatarUrl(assets, i);
              const active = name === activeName && status === 'running';
              return (
                <div key={name} className="flex flex-col items-center gap-2">
                  <div
                    className="relative h-16 w-16 overflow-hidden rounded-xl"
                    style={{
                      border: `1px solid ${active ? '#5fd39a' : GLASS_BORDER}`,
                      boxShadow: active ? '0 0 0 1px rgba(95,211,154,0.5), 0 0 22px rgba(95,211,154,0.35)' : 'none',
                      background: GLASS,
                    }}
                  >
                    {url ? (
                      <img src={url} alt={name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="num flex h-full w-full items-center justify-center text-lg text-white/70">
                        {initialsFor(name)}
                      </div>
                    )}
                    {active && (
                      <div className="anim-pulse absolute inset-x-0 bottom-0 h-1" style={{ background: '#5fd39a' }} />
                    )}
                  </div>
                  <div className="num max-w-[72px] truncate text-[11px] text-white/55">{name}</div>
                </div>
              );
            })}
          </div>

          {/* Transcript */}
          <div ref={scrollRef} className="relative flex-1 space-y-3 overflow-y-auto px-8 pb-4">
            {turns.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-3xl rounded-xl px-4 py-3"
                style={{ background: GLASS, border: `1px solid ${GLASS_BORDER}`, backdropFilter: 'blur(14px)' }}
              >
                <div className="hud-label mb-1" style={{ color: '#9fe8c6' }}>
                  {t.name}
                </div>
                <div className="text-[15px] leading-relaxed text-white/90">{t.text}</div>
              </motion.div>
            ))}
            {status === 'running' && !verdict && (
              <div className="anim-pulse num text-sm text-white/55">listening...</div>
            )}

            {/* Closing verdict: final statement + majority rating + next steps */}
            {verdict && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4 }}
                className="max-w-3xl rounded-2xl px-5 py-4"
                style={{
                  background: 'rgba(12,18,26,0.62)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  backdropFilter: 'blur(18px)',
                  boxShadow: '0 20px 60px rgba(0,0,0,0.45)',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="hud-label" style={{ color: '#9fe8c6' }}>
                    CHAIR'S VERDICT
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="num text-3xl font-semibold" style={{ color: sentimentColor(verdict.support_pct) }}>
                      {verdict.support_pct}%
                    </span>
                    <span className="num text-xs text-white/60">of drivers won over</span>
                  </div>
                </div>
                <div
                  className="num mt-1 inline-block rounded-md px-2 py-0.5 text-[11px]"
                  style={{ background: 'rgba(255,255,255,0.08)', color: sentimentColor(verdict.support_pct) }}
                >
                  {verdict.sentiment}
                </div>
                <p className="mt-3 text-[15px] leading-relaxed text-white/90">{verdict.statement}</p>
                {verdict.next_steps.length > 0 && (
                  <div className="mt-4">
                    <div className="hud-label mb-2 text-white/55">SUGGESTED NEXT STEPS</div>
                    <ol className="space-y-2">
                      {verdict.next_steps.map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm text-white/85">
                          <span className="num text-xs" style={{ color: '#9fe8c6' }}>
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span>{s}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </motion.div>
            )}
          </div>

          {/* Extracted grievances */}
          {grievances.length > 0 && (
            <div
              className="relative px-8 py-5"
              style={{ borderTop: '1px solid rgba(255,255,255,0.10)', background: 'rgba(8,12,18,0.35)', backdropFilter: 'blur(10px)' }}
            >
              <div className="hud-label mb-3 text-white/60">EXTRACTED GRIEVANCES</div>
              <div className="flex flex-wrap gap-2">
                {grievances.map((g: Grievance, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.05 }}
                    className="max-w-xs rounded-lg px-3 py-2"
                    style={{ background: GLASS, border: `1px solid ${GLASS_BORDER}`, backdropFilter: 'blur(14px)' }}
                  >
                    <div className="num text-[11px]" style={{ color: '#e7c56a' }}>
                      {g.who} · {g.severity}
                    </div>
                    <div className="mt-1 text-xs text-white/80">{g.problem}</div>
                    <div className="mt-1 text-xs text-white/55">wants: {g.requested_fix}</div>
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
