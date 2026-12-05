/* ============================================================================
   MODESHIFT - global state (zustand)
   One store holds everything the HUD + map read. Feature agents call these
   actions; they should NOT reach into set() directly from components.
   ========================================================================== */
import { create } from 'zustand';
import * as api from './lib/api';
import type {
  AutopilotNode,
  BootstrapPayload,
  CalibrationRow,
  Grievance,
  Mode,
  Policy,
  ResidentParticle,
  SimResult,
} from './lib/types';

export type Phase = 'boot' | 'live';

/** Lightweight status for an in-flight async feature. */
export type FeatureStatus = 'idle' | 'running' | 'done' | 'error';

export interface ModeAssignment {
  [residentId: number]: Mode;
}

export interface ModeshiftState {
  /* ---- lifecycle ---- */
  phase: Phase;
  bootError: string | null;

  /* ---- world ---- */
  bootstrap: BootstrapPayload | null;
  residents: ResidentParticle[];
  calibration: CalibrationRow[];

  /* ---- baseline + current scenario ---- */
  baseline: SimResult | null;
  simResult: SimResult | null; // latest run (baseline until a policy applies)
  policy: Policy | null; // compiled + applied policy (null = baseline)
  compiling: boolean;
  simulating: boolean;

  /* ---- per-resident modes (baseline + current) for the recolour ripple ---- */
  baseModesById: ModeAssignment;
  modesById: ModeAssignment;
  /** Monotonic counter bumped when modes change, so the map can trigger a ripple. */
  rippleSeq: number;

  /* ---- selection / dossier ---- */
  selectedResidentId: number | null;

  /* ---- overlays ---- */
  townhallOpen: boolean;
  townhallStatus: FeatureStatus;
  grievances: Grievance[];

  autopilotOpen: boolean;
  autopilotStatus: FeatureStatus;
  autopilotNodes: AutopilotNode[];
  autopilotBest: AutopilotNode | null;

  commandOpen: boolean;

  /* ---- actions ---- */
  bootstrapApp: () => Promise<void>;
  enterLive: () => void;

  setPolicy: (policy: Policy | null) => void;
  setCompiling: (v: boolean) => void;
  setSimulating: (v: boolean) => void;
  /** Apply a finished simulation: updates result + per-resident modes + ripple. */
  applySimResult: (result: SimResult, modes: Array<{ id: number; mode: Mode }>) => void;
  resetToBaseline: () => void;

  selectResident: (id: number | null) => void;

  setCommandOpen: (v: boolean) => void;
  setTownhallOpen: (v: boolean) => void;
  setTownhallStatus: (s: FeatureStatus) => void;
  setGrievances: (g: Grievance[]) => void;

  setAutopilotOpen: (v: boolean) => void;
  setAutopilotStatus: (s: FeatureStatus) => void;
  pushAutopilotNode: (node: AutopilotNode) => void;
  setAutopilotBest: (node: AutopilotNode | null) => void;
  resetAutopilot: () => void;
}

function modesFromParticles(residents: ResidentParticle[]): ModeAssignment {
  const out: ModeAssignment = {};
  for (const r of residents) out[r.id] = r.mode;
  return out;
}

export const useStore = create<ModeshiftState>((set, get) => ({
  phase: 'boot',
  bootError: null,

  bootstrap: null,
  residents: [],
  calibration: [],

  baseline: null,
  simResult: null,
  policy: null,
  compiling: false,
  simulating: false,

  baseModesById: {},
  modesById: {},
  rippleSeq: 0,

  selectedResidentId: null,

  townhallOpen: false,
  townhallStatus: 'idle',
  grievances: [],

  autopilotOpen: false,
  autopilotStatus: 'idle',
  autopilotNodes: [],
  autopilotBest: null,

  commandOpen: false,

  async bootstrapApp() {
    try {
      const data = await api.getBootstrap();
      const base = modesFromParticles(data.residents);
      set({
        bootstrap: data,
        residents: data.residents,
        calibration: data.calibration,
        baseline: data.baseline,
        simResult: data.baseline,
        baseModesById: base,
        modesById: base,
        bootError: null,
      });
    } catch (err) {
      set({ bootError: err instanceof Error ? err.message : String(err) });
    }
  },

  enterLive() {
    set({ phase: 'live' });
  },

  setPolicy(policy) {
    set({ policy });
  },
  setCompiling(v) {
    set({ compiling: v });
  },
  setSimulating(v) {
    set({ simulating: v });
  },

  applySimResult(result, modes) {
    const next: ModeAssignment = { ...get().modesById };
    for (const { id, mode } of modes) next[id] = mode;
    set((s) => ({
      simResult: result,
      modesById: next,
      rippleSeq: s.rippleSeq + 1,
      simulating: false,
    }));
  },

  resetToBaseline() {
    const { baseline, baseModesById } = get();
    set((s) => ({
      policy: null,
      simResult: baseline,
      modesById: { ...baseModesById },
      rippleSeq: s.rippleSeq + 1,
      grievances: [],
    }));
  },

  selectResident(id) {
    set({ selectedResidentId: id });
  },

  setCommandOpen(v) {
    set({ commandOpen: v });
  },
  setTownhallOpen(v) {
    set({ townhallOpen: v });
  },
  setTownhallStatus(s) {
    set({ townhallStatus: s });
  },
  setGrievances(g) {
    set({ grievances: g });
  },

  setAutopilotOpen(v) {
    set({ autopilotOpen: v });
  },
  setAutopilotStatus(s) {
    set({ autopilotStatus: s });
  },
  pushAutopilotNode(node) {
    set((s) => ({ autopilotNodes: [...s.autopilotNodes, node] }));
  },
  setAutopilotBest(node) {
    set({ autopilotBest: node });
  },
  resetAutopilot() {
    set({ autopilotNodes: [], autopilotBest: null, autopilotStatus: 'idle' });
  },
}));

// Dev-only hook so screenshot tooling can drive UI states deterministically.
if (typeof window !== 'undefined') {
  (window as unknown as { __ms?: typeof useStore }).__ms = useStore;
}
