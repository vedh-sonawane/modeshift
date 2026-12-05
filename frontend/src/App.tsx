import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './store';

import Boot from './components/Boot';
import Scene from './components/Scene';
import CommandBar from './components/CommandBar';
import HeroCO2 from './components/HeroCO2';
import ModeBar from './components/ModeBar';
import DetailsDrawer from './components/DetailsDrawer';
import ResultCard from './components/ResultCard';
import Dossier from './components/Dossier';
import TownHall from './components/TownHall';
import Autopilot from './components/Autopilot';
import PolicyFlash from './components/PolicyFlash';
import EnviroPanel from './components/EnviroPanel';
import ResidentList from './components/ResidentList';

export default function App() {
  const phase = useStore((s) => s.phase);
  const bootstrapApp = useStore((s) => s.bootstrapApp);
  const policy = useStore((s) => s.policy);
  const resetToBaseline = useStore((s) => s.resetToBaseline);
  const setTownhallOpen = useStore((s) => s.setTownhallOpen);
  const setAutopilotOpen = useStore((s) => s.setAutopilotOpen);
  const autopilotOpen = useStore((s) => s.autopilotOpen);
  const selectedResidentId = useStore((s) => s.selectedResidentId);
  const [drawer, setDrawer] = useState(false);

  useEffect(() => { void bootstrapApp(); }, [bootstrapApp]);
  const live = phase === 'live';

  return (
    <div className="fixed inset-0 overflow-hidden bg-base text-txt-primary">
      <Scene />

      <AnimatePresence>
        {live && (
          <div key="ui" className="pointer-events-none absolute inset-0">
            {/* top scrim so the hero + menu read clearly over the photoreal city */}
            <div className="absolute inset-x-0 top-0 h-44" style={{ background: 'linear-gradient(to bottom, rgba(6,9,14,0.62), rgba(6,9,14,0.12) 60%, transparent)' }} />
            <div className="absolute inset-x-0 bottom-0 h-24" style={{ background: 'linear-gradient(to top, rgba(6,9,14,0.5), transparent)' }} />

            {/* hero CO2, top-left */}
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="absolute left-8 top-7"
            >
              <HeroCO2 />
            </motion.div>

            {/* top-right controls, light pill with dark text */}
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
              className="pointer-events-auto absolute right-7 top-7 flex items-center gap-1 rounded-full px-1.5 py-1 text-[13px]"
              style={{ background: 'rgba(255,255,255,0.72)', backdropFilter: 'blur(10px)', boxShadow: '0 2px 10px rgba(30,30,40,0.14)' }}
            >
              {([
                ['Autopilot', () => setAutopilotOpen(!autopilotOpen), true],
                ['Town Hall', () => setTownhallOpen(true), !!policy],
                ...(policy ? [['Reset', resetToBaseline, true] as const] : []),
                ['Details', () => setDrawer(true), true],
              ] as [string, () => void, boolean][]).map(([label, fn, enabled]) => (
                <button key={label} onClick={fn} disabled={!enabled}
                  className="rounded-full px-3 py-1 font-medium ease-shift disabled:opacity-40"
                  style={{ color: '#2a2e35' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(30,34,42,0.08)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}>
                  {label}
                </button>
              ))}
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

            {/* GPU-painted environment projection, bottom-left. Hidden while a resident dossier is
                open so the two left-column panels never overlap. */}
            {selectedResidentId === null && (
              <div className="pointer-events-auto absolute bottom-20 left-6">
                <EnviroPanel />
              </div>
            )}

            {/* GPU-painted policy flash (centre, pops + fades on apply) */}
            <PolicyFlash />

            {/* reliable resident picker (no need to click a tiny moving vehicle) */}
            <ResidentList />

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
