import { useStore } from '../store';

/**
 * STUB - the hero map. Implementers replace with MapLibre (CARTO Dark Matter
 * style, pitch ~50°, slight bearing, Lake Ontario in frame) + deck.gl overlay:
 * extruded zones, luminous GTFS routes, brighter GO line, and a TripsLayer of
 * thousands of commuter particles coloured by `modesById`. On `rippleSeq`
 * change, trigger the staggered recolour ripple outward from the affected
 * corridor. Clicking a particle calls `selectResident(id)`.
 */
export default function MapView() {
  const residents = useStore((s) => s.residents);
  const routes = useStore((s) => s.bootstrap?.routes ?? []);

  return (
    <div className="absolute inset-0 bg-base">
      {/* subtle radial so the near-black isn't dead flat before the map loads */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(1200px 800px at 50% 60%, rgba(60,220,240,0.04), transparent 70%)',
        }}
      />
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
        <div className="hud-label mb-2">MAP · DECK.GL + MAPLIBRE</div>
        <div className="num text-sm text-dim">
          {residents.length} residents · {routes.length} routes (stub)
        </div>
      </div>
    </div>
  );
}
