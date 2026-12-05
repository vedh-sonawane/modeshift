import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { TripsLayer } from '@deck.gl/geo-layers';
import { GeoJsonLayer, ScatterplotLayer } from '@deck.gl/layers';
import { useStore } from '../store';
import { MODE_COLORS, type Mode } from '../lib/types';

const CARTO_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const OAKVILLE = { center: [-79.705, 43.455] as [number, number], zoom: 11.6, pitch: 45, bearing: -14 };

const LOOP = 1000;
const TRIP_DURATION = 55;
const TRAIL = 36;         // short comet, not a long static line

interface Trip {
  id: number;
  path: [number, number][];
  timestamps: number[];
  start: number;
}

function phase(id: number): number {
  const x = Math.sin(id * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) * (LOOP - TRIP_DURATION);
}

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const tripsRef = useRef<Trip[]>([]);
  const timeRef = useRef(0);
  const rafRef = useRef(0);

  const residents = useStore((s) => s.residents);
  const routePaths = useStore((s) => s.bootstrap?.routePaths);
  const goStations = useStore((s) => s.bootstrap?.goStations ?? []);
  const zones = useStore((s) => s.bootstrap?.zones);
  const modesById = useStore((s) => s.modesById);
  const baseModesById = useStore((s) => s.baseModesById);
  const simResult = useStore((s) => s.simResult);
  const policy = useStore((s) => s.policy);
  const rippleSeq = useStore((s) => s.rippleSeq);
  const phaseLive = useStore((s) => s.phase);
  const selectResident = useStore((s) => s.selectResident);

  const modesRef = useRef(modesById); modesRef.current = modesById;
  const baseRef = useRef(baseModesById); baseRef.current = baseModesById;
  const policyRef = useRef(policy); policyRef.current = policy;
  const goRef = useRef(goStations); goRef.current = goStations;
  const zonesRef = useRef(zones); zonesRef.current = zones;
  const simRef = useRef(simResult); simRef.current = simResult;
  const rippleRef = useRef(rippleSeq);
  const rippleAtRef = useRef<{ t: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current, style: CARTO_DARK,
      center: OAKVILLE.center, zoom: OAKVILLE.zoom, pitch: OAKVILLE.pitch,
      bearing: OAKVILLE.bearing, antialias: true,
      attributionControl: { compact: true },
    });
    const overlay = new MapboxOverlay({ interleaved: true, layers: [] });
    map.addControl(overlay);
    mapRef.current = map; overlayRef.current = overlay;
    const animate = () => { timeRef.current = (timeRef.current + 1) % LOOP; push(); rafRef.current = requestAnimationFrame(animate); };
    map.on('load', () => { rafRef.current = requestAnimationFrame(animate); });
    return () => { cancelAnimationFrame(rafRef.current); map.remove(); mapRef.current = null; overlayRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // build road-following trips once residents + routes arrive
  useEffect(() => {
    if (!residents.length) return;
    const rp = routePaths || {};
    tripsRef.current = residents.map((r) => {
      const road = rp[r.route] as [number, number][] | undefined;
      const path: [number, number][] = road && road.length > 1 ? [r.home, ...road] : [r.home, r.work];
      const n = path.length;
      const start = phase(r.id);
      const timestamps = path.map((_, i) => start + (i / (n - 1)) * TRIP_DURATION);
      return { id: r.id, path, timestamps, start };
    });
  }, [residents, routePaths]);

  useEffect(() => { if (phaseLive === 'live' && mapRef.current) mapRef.current.easeTo({ ...OAKVILLE, duration: 2400, essential: true }); }, [phaseLive]);
  useEffect(() => { rippleRef.current = rippleSeq; if (rippleSeq > 0) rippleAtRef.current = { t: 0 }; }, [rippleSeq]);

  function push() {
    const overlay = overlayRef.current; if (!overlay) return;
    const t = timeRef.current;
    const modes = modesRef.current, base = baseRef.current;
    const active = policyRef.current != null;
    const layers: unknown[] = [];

    // zones: thin glowing outline + very faint CO2-tinted fill (no grey slabs)
    const sim = simRef.current;
    const zco2: Record<string, number> = {}; let maxc = 1;
    for (const z of sim?.per_zone ?? []) { zco2[z.zone] = z.co2_tonnes; maxc = Math.max(maxc, z.co2_tonnes); }
    if (zonesRef.current) {
      layers.push(new GeoJsonLayer({
        id: 'zones', data: zonesRef.current as never, extruded: false, filled: true, stroked: true,
        getFillColor: (f: { properties?: Record<string, unknown> }) => {
          const v = (zco2[String(f.properties?.zone ?? '')] ?? 0) / maxc;
          return [60, 220, 240, 8 + v * 20];
        },
        getLineColor: [60, 220, 240, 70], lineWidthMinPixels: 1, pickable: false,
        updateTriggers: { getFillColor: [sim?.label, maxc] },
      }) as never);
    }

    // commuter trails on real roads
    layers.push(new TripsLayer({
      id: 'commuters', data: tripsRef.current,
      getPath: (d: Trip) => d.path, getTimestamps: (d: Trip) => d.timestamps,
      getColor: (d: Trip) => {
        const m = (modes[d.id] ?? 'car') as Mode; const c = MODE_COLORS[m] ?? [255, 255, 255];
        if (active && modes[d.id] === base[d.id]) return [c[0], c[1], c[2], 45];     // unchanged: dim
        return [c[0], c[1], c[2], active ? 255 : 220];                               // switched / baseline
      },
      getWidth: (d: Trip) => (active && modes[d.id] !== base[d.id] ? 5 : 1.9),
      currentTime: t, trailLength: TRAIL, widthUnits: 'pixels', widthMinPixels: 1.9,
      capRounded: true, jointRounded: true, fadeTrail: true, pickable: true,
      onClick: (info: { object?: Trip }) => { if (info.object) selectResident(info.object.id); },
      updateTriggers: { getColor: [rippleRef.current], getWidth: [rippleRef.current] },
      parameters: { depthTest: false, blend: true, blendColorSrcFactor: 'src-alpha', blendColorDstFactor: 'one', blendColorOperation: 'add' },
    }) as never);

    // GO stations: small crisp glowing points
    layers.push(new ScatterplotLayer({
      id: 'go', data: goRef.current,
      getPosition: (s: { lng: number; lat: number }) => [s.lng, s.lat],
      getFillColor: [168, 120, 255, 255], getRadius: 90, radiusUnits: 'meters',
      radiusMinPixels: 3, radiusMaxPixels: 5, stroked: true, getLineColor: [210, 185, 255, 255],
      lineWidthMinPixels: 1.2,
      parameters: { depthTest: false, blend: true, blendColorSrcFactor: 'src-alpha', blendColorDstFactor: 'one', blendColorOperation: 'add' },
    }) as never);

    // recolour shockwave
    const r = rippleAtRef.current;
    if (r) {
      r.t += 1; const prog = r.t / 55;
      if (prog >= 1) rippleAtRef.current = null;
      else layers.push(new ScatterplotLayer({
        id: 'ripple', data: [OAKVILLE.center], getPosition: (c: [number, number]) => c,
        getRadius: 400 + prog * 11000, radiusUnits: 'meters', filled: false, stroked: true,
        getLineColor: [176, 240, 80, Math.round(170 * (1 - prog))], lineWidthMinPixels: 2,
        parameters: { depthTest: false },
      }) as never);
    }

    overlay.setProps({ layers: layers as never });
  }

  return <div ref={containerRef} className="absolute inset-0 bg-base" />;
}
