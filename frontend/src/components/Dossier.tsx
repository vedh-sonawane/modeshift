import { useStore } from '../store';

/**
 * STUB - resident dossier + chat thread. Shown when a particle is selected.
 * Implementers:
 *  - on selectedResidentId change, api.getResident(id) -> show synthetic ID,
 *    home zone, job location, commute before→after probabilities
 *  - streaming chat via api.streamChat(id, messages, onEvent, {policy})
 *  - close control calls selectResident(null).
 */
export default function Dossier() {
  const selectedResidentId = useStore((s) => s.selectedResidentId);
  const selectResident = useStore((s) => s.selectResident);

  if (selectedResidentId == null) return null;

  return (
    <div className="glass glass-active tick-frame p-5">
      <div className="flex items-center justify-between">
        <div className="hud-label">RESIDENT DOSSIER</div>
        <button
          onClick={() => selectResident(null)}
          className="num text-xs text-dim transition hover:text-txt-primary"
        >
          ✕
        </button>
      </div>
      <div className="num mt-2 text-sm text-secondary">
        Resident #{selectedResidentId} · chat (stub)
      </div>
    </div>
  );
}
