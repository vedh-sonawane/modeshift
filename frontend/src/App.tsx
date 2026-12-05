import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from './store';

import Boot from './components/Boot';
import MapView from './components/MapView';
import CommandBar from './components/CommandBar';
import HudRight from './components/HudRight';
import HudLeft from './components/HudLeft';
import Dossier from './components/Dossier';
import TownHall from './components/TownHall';
import Autopilot from './components/Autopilot';

/* Shared entrance transition for every floating HUD panel. */
const panelIn = {
  initial: { opacity: 0, y: 12, filter: 'blur(6px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  exit: { opacity: 0, y: 12, filter: 'blur(6px)' },
  transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] as const },
};

export default function App() {
  const phase = useStore((s) => s.phase);
  const bootstrapApp = useStore((s) => s.bootstrapApp);

  // Kick off data load as soon as the app mounts; the Boot sequence runs in
  // parallel and reveals the live HUD when both it and the payload are ready.
  useEffect(() => {
    void bootstrapApp();
  }, [bootstrapApp]);

  const live = phase === 'live';

  return (
    <div className="relative h-full w-full overflow-hidden bg-base text-txt-primary">
      {/* Map is the hero - full-bleed behind everything. */}
      <MapView />

      {/* HUD layer - floating panels pinned to edges; map centre stays clear. */}
      <AnimatePresence>
        {live && (
          <div key="hud" className="pointer-events-none absolute inset-0 z-10">
            {/* top-centre command bar */}
            <motion.div
              {...panelIn}
              className="pointer-events-auto absolute left-1/2 top-5 -translate-x-1/2"
            >
              <CommandBar />
            </motion.div>

            {/* left column - calibration / evidence / zones */}
            <motion.div
              {...panelIn}
              transition={{ ...panelIn.transition, delay: 0.06 }}
              className="pointer-events-auto absolute left-5 top-24 bottom-24 w-[320px]"
            >
              <HudLeft />
            </motion.div>

            {/* right column - CO2 readout / mode shares / equity / cost */}
            <motion.div
              {...panelIn}
              transition={{ ...panelIn.transition, delay: 0.12 }}
              className="pointer-events-auto absolute right-5 top-24 bottom-24 w-[360px]"
            >
              <HudRight />
            </motion.div>

            {/* bottom - autopilot timeline */}
            <motion.div
              {...panelIn}
              transition={{ ...panelIn.transition, delay: 0.18 }}
              className="pointer-events-auto absolute bottom-5 left-1/2 -translate-x-1/2"
            >
              <Autopilot />
            </motion.div>

            {/* resident dossier + chat - pinned near selection, right-of-centre */}
            <div className="pointer-events-auto absolute right-[392px] top-24 w-[340px]">
              <Dossier />
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Town Hall is a full-bleed overlay above the HUD. The wrapper itself must
          not capture pointer events; TownHall enables them on its own overlay. */}
      <div className="pointer-events-none absolute inset-0 z-20">
        <TownHall />
      </div>

      {/* Boot sequence sits on top until it hands off to the live HUD. */}
      <AnimatePresence>{phase === 'boot' && <Boot key="boot" />}</AnimatePresence>
    </div>
  );
}
