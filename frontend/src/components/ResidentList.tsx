import { useState } from 'react';
import { useStore } from '../store';
import { MODE_HEX, MODE_LABEL } from '../lib/types';

/* A reliable way to open any resident without having to click a tiny moving vehicle on the map:
   a button that lists residents; picking one opens their dossier + chat. */
export default function ResidentList() {
  const residents = useStore((s) => s.residents);
  const selectResident = useStore((s) => s.selectResident);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const list = residents
    .filter((r) => !q || String(r.id).padStart(4, '0').includes(q) || r.mode.includes(q.toLowerCase()))
    .slice(0, 150);

  return (
    <div className="pointer-events-auto absolute right-7 top-[70px] z-20">
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-full px-4 py-2 text-[13px] font-medium ease-shift"
        style={{ background: 'rgba(255,255,255,0.82)', color: '#1e2228', boxShadow: '0 2px 10px rgba(30,30,40,0.18)' }}
      >
        Residents
      </button>
      {open && (
        <div
          className="mt-2 w-[270px] overflow-hidden rounded-xl"
          style={{ background: 'rgba(12,16,22,0.94)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(14px)' }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search id or mode"
            className="w-full bg-transparent px-3 py-2.5 text-[12px] text-white/90 outline-none placeholder:text-white/35"
            style={{ borderBottom: '1px solid rgba(255,255,255,0.1)' }}
          />
          <div className="max-h-[56vh] overflow-y-auto p-1.5">
            {list.map((r) => (
              <button
                key={r.id}
                onClick={() => { selectResident(r.id); setOpen(false); }}
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left ease-shift hover:bg-white/10"
              >
                <span className="num text-[12px] text-white/85">SYNTH-{String(r.id).padStart(4, '0')}</span>
                <span className="num text-[11px]" style={{ color: MODE_HEX[r.mode] }}>{MODE_LABEL[r.mode]}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
