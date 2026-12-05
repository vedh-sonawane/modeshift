import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store';
import type { Lever } from '../lib/types';

// lever type -> GPU-painted (ComfyUI FLUX) image key in assets/generated
const LEVER_IMG: Record<string, string> = {
  bike_lanes: 'policy_bike', ebike_subsidy: 'policy_ebike',
  bus_headway: 'policy_bus', new_bus_route: 'policy_bus', transit_fare: 'policy_bus',
  go_frequency: 'policy_go', park_and_ride: 'policy_go',
  parking_price: 'policy_parking', carpool_hov: 'policy_parking',
  congestion_charge: 'policy_congestion', walkability: 'policy_walk', remote_work: 'policy_remote',
};
const LABEL: Record<string, string> = {
  policy_bike: 'Bike lanes', policy_ebike: 'E-bike incentive', policy_bus: 'Better buses',
  policy_go: 'More GO service', policy_parking: 'Parking pricing', policy_congestion: 'Congestion charge',
  policy_walk: 'Walkability', policy_remote: 'Remote work',
};

export default function PolicyFlash() {
  const policy = useStore((s) => s.policy);
  const rippleSeq = useStore((s) => s.rippleSeq);
  const [shown, setShown] = useState<{ key: string; id: number } | null>(null);

  useEffect(() => {
    if (!policy || rippleSeq <= 0) return;
    const levers = policy.levers as Lever[];
    const key = levers.map((l) => LEVER_IMG[l.type]).find(Boolean);
    if (!key) return;
    setShown({ key, id: rippleSeq });
    const t = setTimeout(() => setShown(null), 2400);
    return () => clearTimeout(t);
  }, [rippleSeq, policy]);

  return (
    <AnimatePresence>
      {shown && (
        <motion.div
          key={shown.id}
          initial={{ opacity: 0, scale: 0.86, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 1.04, y: -8 }}
          transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }}
          className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="relative overflow-hidden rounded-2xl"
            style={{ background: '#f5f2ea', boxShadow: '0 30px 90px -20px rgba(0,0,0,0.85)', border: '1px solid rgba(255,255,255,0.18)' }}>
            <img src={`/assets/${shown.key}.png`} alt="" width={300} height={300}
              onError={(e) => { (e.currentTarget.closest('[class*=pointer-events]') as HTMLElement).style.display = 'none'; }}
              style={{ display: 'block', width: 300, height: 264, objectFit: 'contain', padding: 14 }} />
            <div className="flex items-center justify-between px-4 py-2.5"
              style={{ borderTop: '1px solid rgba(20,24,30,0.10)' }}>
              <span className="text-[14px] font-semibold" style={{ color: '#171a1f', letterSpacing: '-0.01em' }}>
                {LABEL[shown.key] ?? 'Policy applied'}
              </span>
              <span className="num text-[10px]" style={{ color: 'rgba(23,26,31,0.45)' }}>AI SKETCH</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
