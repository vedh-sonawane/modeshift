import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ScenegraphLayer } from '@deck.gl/mesh-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';
import { useStore } from '../store';
import { MODE_COLORS, type Mode } from '../lib/types';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OAKVILLE = { center: [-79.672, 43.447] as [number, number], zoom: 16.6, pitch: 62, bearing: -22 };
const STREET = { zoom: 17.4, pitch: 68 };   // fly-down target where real-scale traffic reads clearly
const N_VEHICLES = 1500;   // true-scale so they're small; more of them reads as real traffic

// real glTF models (frontend/public/models). +Z forward, +Y up.
const MODEL: Record<string, string> = { car: '/models/car.glb', bus: '/models/bus.glb', go: '/models/train.glb' };
// TRUE real-world scale (car ~4.5 m, bus ~12 m, GO coach ~26 m). Distance visibility is solved
// with sizeMinPixels on the layer, NEVER by inflating the mesh.
// Model extents (measured): car 4.21, bus 157.5, train 115 units. Factor to real metres
// (car ~4.5 m, bus ~12 m, GO coach ~26 m). Applied via getScale (sizeScale is ignored here).
const SIZE: Record<string, number> = { car: 1.07, bus: 0.0764, go: 0.226 };
const SPEED_UPS: Record<Mode, number> = { car: 0.0028, bus: 0.0022, go: 0.0044, bike: 0.0017, walk: 0.0011 };

// realistic North-American car-colour distribution (iSeeCars), assigned once per vehicle
const CAR_PALETTE: { p: number; rgb: number[] }[] = [
  { p: 0.26, rgb: [237, 237, 235] }, { p: 0.23, rgb: [21, 23, 26] }, { p: 0.23, rgb: [110, 114, 119] },
  { p: 0.08, rgb: [199, 203, 206] }, { p: 0.09, rgb: [40, 65, 92] }, { p: 0.07, rgb: [126, 28, 28] },
  { p: 0.04, rgb: [60, 74, 58] },
];
function carColorFor(id: number): number[] {
  const x = Math.abs(Math.sin(id * 78.233) * 43758.5453) % 1;
  let a = 0, base = CAR_PALETTE[0].rgb;
  for (const c of CAR_PALETTE) { a += c.p; if (x <= a) { base = c.rgb; break; } }
  const j = (k: number) => Math.max(0, Math.min(255, base[k] + (Math.floor(Math.abs(Math.sin(id * (k + 3) * 12.9)) * 12) - 6)));
  return [j(0), j(1), j(2)];
}
const BUS_COLOR = [242, 243, 243];   // Oakville Transit white body
const GO_COLOR = [20, 118, 74];      // GO green
const MODEL_FORWARD_OFFSET = 90;
const bearingToYaw = (bearing: number) => 90 - bearing + MODEL_FORWARD_OFFSET;

const KEEP_LABELS = new Set(['label_city', 'label_city_capital', 'label_town', 'label_village']);

function styleCity(map: maplibregl.Map) {
  const H = 1.0;   // honest low-rise heights (render_height + 8m default), no fake towers
  const set = (id: string, prop: string, val: unknown) => { try { if (map.getLayer(id)) map.setPaintProperty(id, prop, val as never); } catch { /* */ } };
  try {
    map.setLayerZoomRange('building-3d', 13, 24);
    map.setPaintProperty('building-3d', 'fill-extrusion-height', ['*', H, ['coalesce', ['get', 'render_height'], 8]] as never);
    map.setPaintProperty('building-3d', 'fill-extrusion-base', ['*', H, ['coalesce', ['get', 'render_min_height'], 0]] as never);
    // warm NEUTRAL stone ramp so the golden sun tints it without going orange/brown
    map.setPaintProperty('building-3d', 'fill-extrusion-color',
      ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8],
        0, '#ece5d4', 8, '#f1ecdd', 20, '#f5f0e5', 60, '#f8f4ea', 140, '#fcf8f0'] as never);
    map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 1.0);
    map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true);
  } catch { /* */ }
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'symbol' && !KEEP_LABELS.has(l.id)) { try { map.removeLayer(l.id); } catch { /* */ } }
  }
  set('background', 'background-color', '#ded3bd');
  set('water', 'fill-color', '#2b4f78');          // natural lake blue
  set('waterway_river', 'line-color', '#2b4f78');
  set('waterway_other', 'line-color', '#355f8c');
  set('park', 'fill-color', '#bccfa5'); set('landcover_grass', 'fill-color', '#c3d6aa'); set('landcover_wood', 'fill-color', '#aecb90');
  set('landuse_residential', 'fill-color', '#dcd2bb');
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'line' && (l.id.startsWith('road_') || l.id.startsWith('bridge_') || l.id.startsWith('tunnel_'))) {
      set(l.id, 'line-color', l.id.includes('casing') ? '#c3bdae' : '#e3ddcf');
    }
  }
  set('building', 'fill-color', '#e4dac6');
  // low WSW golden-hour sun (polar 83 = near horizon). Lit SW faces, shaded NE faces.
  try { map.setLight({ anchor: 'map', color: '#ffe0ac', intensity: 0.82, position: [1.5, 285, 83] }); } catch { /* */ }
  try {
    (map as unknown as { setSky: (o: unknown) => void }).setSky({
      'sky-color': '#5a7fb5', 'horizon-color': '#f3a95e', 'fog-color': '#ecc389',
      'sky-horizon-blend': 0.8, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.72,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0.9, 10, 0.7, 13, 0.55, 16, 0.4],
    });
  } catch { /* */ }
}

interface Vehicle { id: number; pts: [number, number][]; cum: number[]; total: number; t: number; mode: Mode; carColor: number[]; }

function pointAt(v: Vehicle): { pos: [number, number]; heading: number } {
  const d = v.t % v.total;
  let i = 1;
  while (i < v.cum.length && v.cum[i] < d) i++;
  const a = v.pts[i - 1], b = v.pts[Math.min(i, v.pts.length - 1)];
  const segLen = v.cum[i] - v.cum[i - 1] || 1;
  const f = (d - v.cum[i - 1]) / segLen;
  const lat = a[1] + (b[1] - a[1]) * f;
  const toRad = Math.PI / 180;
  const dx = (b[0] - a[0]) * Math.cos(lat * toRad);
  const heading = Math.atan2(dx, b[1] - a[1]) * 180 / Math.PI;   // CW from north
  return { pos: [a[0] + (b[0] - a[0]) * f, lat], heading };
}

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const vehRef = useRef<Vehicle[]>([]);
  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const epochRef = useRef(0);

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
  const rippleRef = useRef(rippleSeq);
  const waveRef = useRef<{ t0: number } | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current, style: STYLE,
      center: OAKVILLE.center, zoom: OAKVILLE.zoom, pitch: OAKVILLE.pitch, bearing: OAKVILLE.bearing,
      antialias: true, attributionControl: false, maxPitch: 82,
    });
    // compact "i" attribution, bottom-left so it never overlaps the mode bar legend
    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
    mapRef.current = map;
    (window as unknown as { __map?: maplibregl.Map }).__map = map;   // dev hook for screenshots

    // deck lighting matched to the MapLibre west sun. Low ambient is the single biggest look fix:
    // 2.0+ washes out all directional shading and makes the scene read flat.
    const ambient = new AmbientLight({ color: [255, 243, 227], intensity: 1.45 });
    const sun = new DirectionalLight({ color: [255, 210, 150], intensity: 1.9, direction: [1.0, 0.45, -0.85] });
    const overlay = new MapboxOverlay({ interleaved: true, layers: [], effects: [new LightingEffect({ ambient, sun })] });
    map.addControl(overlay);
    overlayRef.current = overlay;

    map.on('load', () => {
      styleCity(map);
      lastRef.current = performance.now();
      const animate = () => { step(); rafRef.current = requestAnimationFrame(animate); };
      rafRef.current = requestAnimationFrame(animate);
    });

    return () => { cancelAnimationFrame(rafRef.current); map.remove(); mapRef.current = null; overlayRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!residents.length) return;
    const rp = routePaths || {};
    vehRef.current = residents.slice(0, N_VEHICLES).map((r) => {
      const road = rp[r.route] as [number, number][] | undefined;
      const pts: [number, number][] = road && road.length > 1 ? [r.home, ...road] : [r.home, r.work];
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = cum[cum.length - 1] || 1;
      const seed = Math.abs(Math.sin(r.id * 12.9898) * 43758.5453) % 1;
      return { id: r.id, pts, cum, total, t: seed * total, mode: r.mode, carColor: carColorFor(r.id) };
    });
  }, [residents, routePaths]);

  useEffect(() => { if (phaseLive === 'live' && mapRef.current) mapRef.current.easeTo({ ...OAKVILLE, duration: 2600, essential: true }); }, [phaseLive]);
  useEffect(() => {
    rippleRef.current = rippleSeq;
    if (rippleSeq > 0 && mapRef.current) {
      waveRef.current = { t0: performance.now() };   // start the mode-shift wave
      const m = mapRef.current;
      m.flyTo({ center: OAKVILLE.center, zoom: STREET.zoom, pitch: STREET.pitch, bearing: OAKVILLE.bearing + 16, duration: 2600, essential: true });
      window.setTimeout(() => m.easeTo({ ...OAKVILLE, duration: 3000, essential: true }), 5400);
    }
  }, [rippleSeq]);

  function step() {
    const overlay = overlayRef.current; if (!overlay) return;
    const now = performance.now();
    const dt = Math.min((now - lastRef.current) / 1000, 0.05);
    lastRef.current = now;
    epochRef.current++;

    const modes = modesRef.current, base = baseRef.current;
    const active = policyRef.current != null;
    const vehs = vehRef.current;
    const buckets: Record<string, unknown[]> = { car: [], bus: [], go: [] };
    const small: unknown[] = [];

    // mode-shift wave: a radius expanding from the city centre; a vehicle keeps its OLD
    // mode (and model) until the wave reaches it, then flips to its new mode.
    let waveR = Infinity;
    const wv = waveRef.current;
    if (wv) { const prog = (now - wv.t0) / 1900; waveR = prog * 0.12; if (prog > 1.5) waveRef.current = null; }
    const cx = OAKVILLE.center[0], cy = OAKVILLE.center[1];

    for (let i = 0; i < vehs.length; i++) {
      const v = vehs[i];
      const cur = (modes[v.id] ?? v.mode) as Mode;
      v.t += (SPEED_UPS[cur] ?? 0.003) * dt;
      const { pos, heading } = pointAt(v);
      const baseM = (base[v.id] ?? cur) as Mode;
      const passed = Math.hypot(pos[0] - cx, pos[1] - cy) <= waveR;
      const m = (active && !passed) ? baseM : cur;   // show old mode until the wave arrives
      const justSwitched = active && cur !== baseM && passed;
      const c = m === 'bus' ? BUS_COLOR : m === 'go' ? GO_COLOR : v.carColor;
      const row = { position: pos, heading, color: [c[0], c[1], c[2], 255], id: v.id, switched: justSwitched };
      if (m === 'car' || m === 'bus' || m === 'go') buckets[m].push(row);
      else small.push({ position: pos, color: MODE_COLORS[m] ?? [200, 200, 200], id: v.id });
    }

    const onClick = (info: { object?: { id: number } }) => { if (info.object) selectResident(info.object.id); };
    const vehLayer = (mode: string, data: unknown[]) => new ScenegraphLayer({
      id: `veh-${mode}`, data, scenegraph: MODEL[mode], sizeScale: 1,
      sizeMinPixels: mode === 'car' ? 3.5 : 4.5,
      _lighting: 'pbr', _animations: { '*': { playing: false } },
      getPosition: (d: { position: [number, number] }) => d.position,
      getOrientation: (d: { heading: number }) => [0, bearingToYaw(d.heading), 90],
      getColor: (d: { color: number[] }) => d.color,
      getScale: [SIZE[mode], SIZE[mode], SIZE[mode]],
      pickable: true, onClick,
      updateTriggers: { getPosition: epochRef.current, getOrientation: epochRef.current, getColor: epochRef.current, getScale: epochRef.current },
      parameters: { depthTest: true },
    } as never);

    overlay.setProps({
      layers: [
        vehLayer('car', buckets.car), vehLayer('bus', buckets.bus), vehLayer('go', buckets.go),
        new ScatterplotLayer({
          id: 'small', data: small,
          getPosition: (d: { position: [number, number] }) => d.position,
          getFillColor: (d: { color: number[] }) => d.color as never,
          getRadius: 14, radiusUnits: 'meters', radiusMinPixels: 2, radiusMaxPixels: 5,
          pickable: true, onClick,
          updateTriggers: { getPosition: epochRef.current, getFillColor: epochRef.current },
          parameters: { depthTest: true },
        } as never),
        new ScatterplotLayer({
          id: 'go-stations', data: goRef.current,
          getPosition: (s: { lng: number; lat: number }) => [s.lng, s.lat],
          getFillColor: [142, 123, 196, 255], getRadius: 60, radiusUnits: 'meters',
          radiusMinPixels: 4, radiusMaxPixels: 9, stroked: true, getLineColor: [255, 255, 255, 255], lineWidthMinPixels: 1.5,
          parameters: { depthTest: false },
        } as never),
      ] as never,
    });
  }

  return <div ref={containerRef} className="absolute inset-0" style={{ background: '#c7cdd4' }} />;
}
