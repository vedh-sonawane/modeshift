import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './store';

import Boot from './components/Boot';
import MapView from './components/MapView';
import CommandBar from './components/CommandBar';
import HeroCO2 from './components/HeroCO2';
import ModeBar from './components/ModeBar';
import DetailsDrawer from './components/DetailsDrawer';
import ResultCard from './components/ResultCard';
import Dossier from './components/Dossier';
import TownHall from './components/TownHall';
import Autopilot from './components/Autopilot';

export default function App() {
  const phase = useStore((s) => s.phase);
  const bootstrapApp = useStore((s) => s.bootstrapApp);
  const policy = useStore((s) => s.policy);
  const resetToBaseline = useStore((s) => s.resetToBaseline);
  const setTownhallOpen = useStore((s) => s.setTownhallOpen);
  const setAutopilotOpen = useStore((s) => s.setAutopilotOpen);
  const autopilotOpen = useStore((s) => s.autopilotOpen);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { void bootstrapApp(); }, [bootstrapApp]);
  const live = phase === 'live';

  return (
    <div className="relative h-full w-full overflow-hidden bg-base text-txt-primary">
      <MapView />

      <AnimatePresence>
        {live && (
          <div key="ui" className="pointer-events-none absolute inset-0">
            {/* legibility scrims over the bright 3D city (centre stays clear) */}
            <div className="absolute inset-x-0 top-0 h-44" style={{ background: 'linear-gradient(to bottom, rgba(6,8,12,0.55), transparent)' }} />
            <div className="absolute inset-x-0 bottom-0 h-60" style={{ background: 'linear-gradient(to top, rgba(6,8,12,0.65), transparent)' }} />

            {/* hero CO2, top-left, no box */}
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-8 top-7"
            >
              <HeroCO2 />
            </motion.div>

            {/* quiet top-right controls, text only */}
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
              className="pointer-events-auto absolute right-7 top-7 flex items-center gap-5 text-[13px]"
            >
              <button onClick={() => setAutopilotOpen(!autopilotOpen)} className="text-txt-secondary ease-shift hover:text-txt-primary">Autopilot</button>
              <button onClick={() => setTownhallOpen(true)} disabled={!policy}
                className="ease-shift disabled:opacity-40" style={{ color: policy ? 'var(--text-secondary)' : 'var(--text-dim)' }}>Town Hall</button>
              {policy && <button onClick={resetToBaseline} className="text-txt-secondary ease-shift hover:text-txt-primary">Reset</button>}
              <button onClick={() => setDrawer(true)} className="text-txt-secondary ease-shift hover:text-txt-primary">Details</button>
            </motion.div>

            {/* result card, top-centre (clear of the bottom controls) */}
            {!autopilotOpen && (
              <div className="pointer-events-auto absolute left-1/2 top-5 -translate-x-1/2">
                <ResultCard />
              </div>
            )}

            {/* single command input, bottom-centre (hidden while Autopilot is open) */}
            {!autopilotOpen && (
              <motion.div
                initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
                className="pointer-events-auto absolute bottom-14 left-1/2 -translate-x-1/2"
              >
                <CommandBar />
              </motion.div>
            )}

            {/* one thin mode-share bar along the bottom edge */}
            <div className="pointer-events-auto absolute inset-x-0 bottom-0">
              <ModeBar />
            </div>

            {/* resident dossier, pinned on the empty left side */}
            <div className="pointer-events-auto absolute left-6 top-40 w-[360px]">
              <Dossier />
            </div>

            {/* autopilot slides up when opened */}
            <Autopilot />
          </div>
        )}
      </AnimatePresence>

      <DetailsDrawer open={drawer} onClose={() => setDrawer(false)} />

      <div className="pointer-events-none absolute inset-0 z-30">
        <TownHall />
      </div>

      <AnimatePresence>{phase === 'boot' && <Boot key="boot" />}</AnimatePresence>
    </div>
  );
}
