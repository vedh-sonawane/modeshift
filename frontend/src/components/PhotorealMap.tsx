import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DeckGL from '@deck.gl/react';
import { MapView, AmbientLight, DirectionalLight, LightingEffect, FlyToInterpolator } from '@deck.gl/core';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { ScenegraphLayer } from '@deck.gl/mesh-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
import { _TerrainExtension as TerrainExtension } from '@deck.gl/extensions';
import { useStore } from '../store';
import { MODE_COLORS, type Mode } from '../lib/types';

const OAKVILLE = { longitude: -79.672, latitude: 43.447, zoom: 16.4, pitch: 60, bearing: -22 };
const STREET = { zoom: 17.6, pitch: 66 };
const N_VEHICLES = 900;
const terrainExt = new TerrainExtension();   // drape vehicles onto the real 3D-tile surface

const MODEL: Record<string, string> = { car: '/models/car.glb', bus: '/models/bus.glb', go: '/models/train.glb' };
// getScale factors. Models are boxy (bus 157x50x49, train 115x42x26 units); uniform scale by
// longest axis over-inflates width/height, so factors are tuned to realistic cross-sections:
// car ~4.5m, bus ~8m long / 2.5m wide / 2.5m tall, train ~8.3m long / 3m tall (no giant blocks).
const SIZE: Record<string, number> = { car: 1.07, bus: 0.051, go: 0.072 };
const SPEED_UPS: Record<Mode, number> = { car: 0.0028, bus: 0.0022, go: 0.0044, bike: 0.0017, walk: 0.0011 };
const CAR_PALETTE: { p: number; rgb: number[] }[] = [
  { p: 0.26, rgb: [237, 237, 235] }, { p: 0.23, rgb: [21, 23, 26] }, { p: 0.23, rgb: [110, 114, 119] },
  { p: 0.08, rgb: [199, 203, 206] }, { p: 0.09, rgb: [40, 65, 92] }, { p: 0.07, rgb: [126, 28, 28] }, { p: 0.04, rgb: [60, 74, 58] },
];
function carColorFor(id: number): number[] {
  const x = Math.abs(Math.sin(id * 78.233) * 43758.5453) % 1;
  let a = 0, base = CAR_PALETTE[0].rgb;
  for (const c of CAR_PALETTE) { a += c.p; if (x <= a) { base = c.rgb; break; } }
  const j = (k: number) => Math.max(0, Math.min(255, base[k] + (Math.floor(Math.abs(Math.sin(id * (k + 3) * 12.9)) * 12) - 6)));
  return [j(0), j(1), j(2)];
}
const BUS_COLOR = [22, 170, 128], GO_COLOR = [20, 118, 74];   // Oakville Transit teal-green; GO forest green
const MODEL_FORWARD_OFFSET = 90;
const bearingToYaw = (bearing: number) => 90 - bearing + MODEL_FORWARD_OFFSET;

interface Vehicle { id: number; pts: [number, number][]; cum: number[]; total: number; t: number; mode: Mode; carColor: number[]; }
function pointAt(v: Vehicle): { pos: [number, number]; heading: number } {
  const d = v.t % v.total;
  let i = 1; while (i < v.cum.length && v.cum[i] < d) i++;
  const a = v.pts[i - 1], b = v.pts[Math.min(i, v.pts.length - 1)];
  const seg = v.cum[i] - v.cum[i - 1] || 1; const f = (d - v.cum[i - 1]) / seg;
  const lat = a[1] + (b[1] - a[1]) * f; const r = Math.PI / 180;
  const heading = Math.atan2((b[0] - a[0]) * Math.cos(lat * r), b[1] - a[1]) * 180 / Math.PI;
  return { pos: [a[0] + (b[0] - a[0]) * f, lat], heading };
}

const lighting = new LightingEffect({
  ambient: new AmbientLight({ color: [255, 250, 244], intensity: 1.3 }),
  sun: new DirectionalLight({ color: [255, 240, 220], intensity: 1.6, direction: [1, 0.4, -0.85] }),
});

export default function PhotorealMap({ url }: { url: string }) {
  const googKey = useMemo(() => { try { return new URL(url).searchParams.get('key') || ''; } catch { return ''; } }, [url]);
  const residents = useStore((s) => s.residents);
  const routePaths = useStore((s) => s.bootstrap?.routePaths);
  const goStations = useStore((s) => s.bootstrap?.goStations ?? []);
  const modesById = useStore((s) => s.modesById);
  const baseModesById = useStore((s) => s.baseModesById);
  const policy = useStore((s) => s.policy);
  const rippleSeq = useStore((s) => s.rippleSeq);
  const phaseLive = useStore((s) => s.phase);
  const selectResident = useStore((s) => s.selectResident);

  const modesRef = useRef(modesById); modesRef.current = modesById;
  const baseRef = useRef(baseModesById); baseRef.current = baseModesById;
  const policyRef = useRef(policy); policyRef.current = policy;
  const goRef = useRef(goStations); goRef.current = goStations;
  const waveRef = useRef<{ t0: number } | null>(null);
  const vehRef = useRef<Vehicle[]>([]);
  const lastRef = useRef(performance.now());

  const [viewState, setViewState] = useState<Record<string, unknown>>({ ...OAKVILLE, minZoom: 2, maxZoom: 24 });
  const [vehLayers, setVehLayers] = useState<unknown[]>([]);
  const [credits, setCredits] = useState('');
  const creditsRef = useRef('');

  useEffect(() => {
    if (!residents.length) return;
    const rp = routePaths || {};
    // only residents with a real road polyline spawn a vehicle, so every vehicle rides an
    // actual street (no straight lines crossing yards, buildings or rooftops)
    const onRoad = residents.filter((r) => {
      const road = rp[r.route] as [number, number][] | undefined;
      return road && road.length > 1;
    }).slice(0, N_VEHICLES);
    vehRef.current = onRoad.map((r) => {
      const pts = rp[r.route] as [number, number][];
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = cum[cum.length - 1] || 1;
      const seed = Math.abs(Math.sin(r.id * 12.9898) * 43758.5453) % 1;
      return { id: r.id, pts, cum, total, t: seed * total, mode: r.mode, carColor: carColorFor(r.id) };
    });
  }, [residents, routePaths]);

  useEffect(() => {
    if (phaseLive === 'live') setViewState((v) => ({ ...v, ...OAKVILLE, transitionDuration: 2600, transitionInterpolator: new FlyToInterpolator() }));
  }, [phaseLive]);
  useEffect(() => {
    if (rippleSeq > 0) {
      waveRef.current = { t0: performance.now() };
      setViewState((v) => ({ ...v, ...OAKVILLE, ...STREET, bearing: OAKVILLE.bearing + 16, transitionDuration: 2600, transitionInterpolator: new FlyToInterpolator() }));
      window.setTimeout(() => setViewState((v) => ({ ...v, ...OAKVILLE, transitionDuration: 3000, transitionInterpolator: new FlyToInterpolator() })), 5600);
    }
  }, [rippleSeq]);

  const onTraversalComplete = useCallback((tiles: { content?: { gltf?: { json?: { asset?: { copyright?: string } } } } }[]) => {
    const uniq = new Set<string>();
    for (const t of tiles) { const c = t?.content?.gltf?.json?.asset?.copyright; if (c) c.split(';').forEach((s) => uniq.add(s.trim())); }
    const next = [...uniq].filter(Boolean).join(' · ');
    if (next && next !== creditsRef.current) { creditsRef.current = next; setCredits(next); }
    // expose tile-load stability so screenshot tooling can wait until the city is fully rendered
    const w = window as unknown as { __tilesN?: number; __tilesStableSince?: number };
    if (w.__tilesN !== tiles.length) { w.__tilesN = tiles.length; w.__tilesStableSince = performance.now(); }
    return tiles;
  }, []);

  // dev hook: let capture tooling park the camera at a precise viewpoint before screenshotting
  useEffect(() => { (window as unknown as { __setView?: typeof setViewState }).__setView = setViewState; }, []);

  const tiles = useMemo(() => new Tile3DLayer({
    id: 'google-photoreal', data: url,
    loadOptions: { fetch: { headers: { 'X-GOOG-API-KEY': googKey } }, tileset: { maximumScreenSpaceError: 16, memoryAdjustedScreenSpaceError: true, maximumMemoryUsage: 450, onTraversalComplete } },
    operation: 'terrain+draw',
  } as never), [url, googKey, onTraversalComplete]);

  useEffect(() => {
    let raf = 0;
    const step = () => {
      const now = performance.now();
      const dt = Math.min((now - lastRef.current) / 1000, 0.05); lastRef.current = now;
      const modes = modesRef.current, base = baseRef.current, active = policyRef.current != null;
      const vehs = vehRef.current;
      const buckets: Record<string, unknown[]> = { car: [], bus: [], go: [] }; const small: unknown[] = [];
      const hits: { position: [number, number]; id: number }[] = [];   // big flat pick targets
      let waveR = Infinity; const wv = waveRef.current;
      if (wv) { const prog = (now - wv.t0) / 1900; waveR = prog * 0.12; if (prog > 1.5) waveRef.current = null; }
      const cx = OAKVILLE.longitude, cy = OAKVILLE.latitude;
      for (let i = 0; i < vehs.length; i++) {
        const v = vehs[i]; const cur = (modes[v.id] ?? v.mode) as Mode;
        v.t += (SPEED_UPS[cur] ?? 0.003) * dt;
        const { pos, heading } = pointAt(v);
        const baseM = (base[v.id] ?? cur) as Mode;
        const passed = Math.hypot(pos[0] - cx, pos[1] - cy) <= waveR;
        const m = (active && !passed) ? baseM : cur;
        const c = m === 'bus' ? BUS_COLOR : m === 'go' ? GO_COLOR : v.carColor;
        const row = { position: pos, heading, color: [c[0], c[1], c[2], 255], id: v.id };
        if (m === 'car' || m === 'bus' || m === 'go') buckets[m].push(row);
        else small.push({ position: pos, color: MODE_COLORS[m] ?? [200, 200, 200], id: v.id });
        hits.push({ position: pos, id: v.id });
      }
      const onClick = (info: { object?: { id: number } }) => { if (info.object) selectResident(info.object.id); };
      // the 3D meshes are purely visual; picking is done by the flat hit-target layer below
      const vehLayer = (mode: string, data: unknown[]) => new ScenegraphLayer({
        id: `veh-${mode}`, data, scenegraph: MODEL[mode], sizeScale: 1, sizeMinPixels: mode === 'car' ? 3.5 : mode === 'bus' ? 4 : 5,
        _lighting: 'pbr', _animations: { '*': { playing: false } },
        getPosition: (d: { position: [number, number] }) => d.position,
        getOrientation: (d: { heading: number }) => [0, bearingToYaw(d.heading), 90],
        getColor: (d: { color: number[] }) => d.color, getScale: [SIZE[mode], SIZE[mode], SIZE[mode]],
        pickable: false, updateTriggers: { getPosition: now, getOrientation: now, getColor: now },
        parameters: { depthTest: true }, extensions: [terrainExt],
      } as never);
      setVehLayers([
        vehLayer('car', buckets.car), vehLayer('bus', buckets.bus), vehLayer('go', buckets.go),
        new ScatterplotLayer({ id: 'go-stations', data: goRef.current, getPosition: (s: { lng: number; lat: number }) => [s.lng, s.lat], getFillColor: [142, 123, 196, 255], getRadius: 55, radiusUnits: 'meters', radiusMinPixels: 4, radiusMaxPixels: 9, stroked: true, getLineColor: [255, 255, 255, 255], lineWidthMinPixels: 1.5, parameters: { depthTest: true }, extensions: [terrainExt] } as never),
        // generous, nearly-invisible flat circles that follow each vehicle: an easy click target
        new ScatterplotLayer({
          id: 'veh-hit', data: hits,
          getPosition: (d: { position: [number, number] }) => d.position,
          getRadius: 12, radiusUnits: 'pixels', radiusMinPixels: 12, radiusMaxPixels: 30,
          getFillColor: [255, 255, 255, 2],
          pickable: true, onClick, updateTriggers: { getPosition: now },
          parameters: { depthTest: false }, extensions: [terrainExt],
        } as never),
      ]);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="absolute inset-0" style={{ background: '#aab6c4' }}>
      <DeckGL
        views={new MapView({ id: 'main', controller: true, maxPitch: 82, inertia: 400 } as never) as never}
        viewState={viewState as never}
        onViewStateChange={(e: { viewState: Record<string, unknown> }) => setViewState(e.viewState)}
        effects={[lighting]}
        pickingRadius={14}
        getCursor={({ isHovering }: { isHovering: boolean }) => (isHovering ? 'pointer' : 'grab')}
        layers={[tiles, ...vehLayers] as never}
      />
      <div style={{ position: 'absolute', bottom: 3, right: 10, font: '10px/1.3 system-ui', color: 'rgba(255,255,255,0.8)', textShadow: '0 1px 2px rgba(0,0,0,0.9)', pointerEvents: 'none', maxWidth: '60vw', textAlign: 'right' }}>
        {credits || 'Imagery © Google · Cesium ion'}
      </div>
    </div>
  );
}
