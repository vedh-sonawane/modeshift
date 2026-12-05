import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useStore } from '../store';
import * as api from '../lib/api';
import { MODE_HEX, MODE_LABEL, INCOME_LABEL, type Mode, type ResidentDetail, type ChatMessage } from '../lib/types';

const MODES: Mode[] = ['car', 'bus', 'go', 'bike', 'walk'];

function ProbBars({ probs }: { probs: Partial<Record<Mode, number>> }) {
  return (
    <div className="flex flex-col gap-1">
      {MODES.map((m) => {
        const v = probs[m] ?? 0;
        if (v < 0.005) return null;
        return (
          <div key={m} className="flex items-center gap-2">
            <div className="num w-10 text-[10px] text-dim">{MODE_LABEL[m]}</div>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.06)' }}>
              <motion.div
                className="h-full rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${Math.round(v * 100)}%` }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                style={{ background: MODE_HEX[m] }}
              />
            </div>
            <div className="num w-8 text-right text-[10px] text-secondary">{Math.round(v * 100)}%</div>
          </div>
        );
      })}
    </div>
  );
}

export default function Dossier() {
  const selectedResidentId = useStore((s) => s.selectedResidentId);
  const selectResident = useStore((s) => s.selectResident);
  const policy = useStore((s) => s.policy);

  const [detail, setDetail] = useState<ResidentDetail | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedResidentId == null) return;
    setDetail(null);
    setMessages([]);
    api.getResident(selectedResidentId).then(setDetail).catch(() => setDetail(null));
  }, [selectedResidentId]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  if (selectedResidentId == null) return null;

  const send = async (text: string) => {
    const t = text.trim();
    if (!t || streaming || selectedResidentId == null) return;
    const next: ChatMessage[] = [...messages, { role: 'user', content: t }];
    setMessages([...next, { role: 'assistant', content: '' }]);
    setDraft('');
    setStreaming(true);
    try {
      await api.streamChat(
        selectedResidentId,
        next,
        (e) => {
          if (e.delta) {
            setMessages((prev) => {
              const copy = prev.slice();
              const last = copy[copy.length - 1];
              copy[copy.length - 1] = { ...last, content: last.content + e.delta };
              return copy;
            });
          }
        },
        { policy: policy ?? undefined },
      );
    } finally {
      setStreaming(false);
    }
  };

  const r = detail?.resident;

  return (
    <motion.div
      initial={{ opacity: 0, x: 16, filter: 'blur(6px)' }}
      animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
      className="glass glass-active tick-frame flex max-h-[70vh] flex-col p-4"
    >
      <div className="flex items-center justify-between">
        <div className="hud-label">RESIDENT DOSSIER</div>
        <button
          onClick={() => selectResident(null)}
          className="num text-xs text-dim ease-shift hover:text-primary"
        >
          CLOSE
        </button>
      </div>

      {r ? (
        <>
          <div className="num mt-2 text-sm text-primary">
            SYNTH-{String(r.id).padStart(4, '0')}
          </div>
          <div className="mt-0.5 text-[12px] text-secondary">
            {r.home_zone} to {r.work_place} · {r.distance_km.toFixed(0)} km · {INCOME_LABEL[r.income_band]}
            {r.has_car ? ' · car' : ' · no car'}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <div>
              <div className="hud-label mb-1.5">BEFORE</div>
              <ProbBars probs={detail!.before} />
            </div>
            <div>
              <div className="hud-label mb-1.5">AFTER</div>
              <ProbBars probs={detail!.after} />
            </div>
          </div>
        </>
      ) : (
        <div className="num mt-3 text-xs text-dim">loading dossier...</div>
      )}

      {/* chat */}
      <div ref={bodyRef} className="mt-3 flex-1 space-y-2 overflow-y-auto border-t pt-3" style={{ borderColor: 'var(--hairline)', minHeight: 80 }}>
        {messages.length === 0 && (
          <div className="text-[12px] text-dim">Ask this resident about their commute.</div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
            <span
              className="inline-block max-w-[85%] rounded-lg px-2.5 py-1.5 text-[12px]"
              style={{
                background: m.role === 'user' ? 'rgba(60,220,240,0.1)' : 'rgba(255,255,255,0.04)',
                color: m.role === 'user' ? 'var(--good)' : 'var(--text-primary)',
              }}
            >
              {m.content || (streaming ? '...' : '')}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center gap-2 border-t pt-2" style={{ borderColor: 'var(--hairline)' }}>
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send(draft)}
          placeholder="Ask a question"
          disabled={streaming}
          className="flex-1 bg-transparent text-[12px] text-primary outline-none placeholder:text-dim"
        />
        <button
          onClick={() => send(draft)}
          disabled={streaming}
          className="num text-[10px] ease-shift"
          style={{ color: streaming ? 'var(--text-dim)' : 'var(--good)' }}
        >
          SEND
        </button>
      </div>
    </motion.div>
  );
}
