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
const OAKVILLE = { center: [-79.672, 43.447] as [number, number], zoom: 15.0, pitch: 66, bearing: -22 };
const N_VEHICLES = 2200;

// real glTF models (frontend/public/models). +Z forward, +Y up.
const MODEL: Record<string, string> = { car: '/models/car.glb', bus: '/models/bus.glb', go: '/models/train.glb' };
const SIZE: Record<string, number> = { car: 12, bus: 0.42, go: 0.95 };   // exaggerated so traffic reads from the flyover altitude
// units/sec along the route per mode (lng/lat units ~ 95 km each; tuned for lively but believable motion)
const SPEED_UPS: Record<Mode, number> = { car: 0.0034, bus: 0.0028, go: 0.0052, bike: 0.0020, walk: 0.0012 };
const MODEL_FORWARD_OFFSET = 90;
const bearingToYaw = (bearing: number) => 90 - bearing + MODEL_FORWARD_OFFSET;

const KEEP_LABELS = new Set(['label_city', 'label_city_capital', 'label_town', 'label_village']);

function styleCity(map: maplibregl.Map) {
  const H = 3.0;
  const set = (id: string, prop: string, val: unknown) => { try { if (map.getLayer(id)) map.setPaintProperty(id, prop, val as never); } catch { /* */ } };
  try {
    map.setLayerZoomRange('building-3d', 13, 24);
    map.setPaintProperty('building-3d', 'fill-extrusion-height', ['*', H, ['coalesce', ['get', 'render_height'], 8]] as never);
    map.setPaintProperty('building-3d', 'fill-extrusion-base', ['*', H, ['coalesce', ['get', 'render_min_height'], 0]] as never);
    map.setPaintProperty('building-3d', 'fill-extrusion-color',
      ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 8], 0, '#efe7d8', 40, '#f6efe2', 120, '#fbf6ec'] as never);
    map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.96);
    map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true);
  } catch { /* */ }
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'symbol' && !KEEP_LABELS.has(l.id)) { try { map.removeLayer(l.id); } catch { /* */ } }
  }
  set('background', 'background-color', '#e9e3d6');
  set('water', 'fill-color', '#1b3a6b');
  set('waterway_river', 'line-color', '#1b3a6b');
  set('waterway_other', 'line-color', '#244a82');
  set('park', 'fill-color', '#b8cba0'); set('landcover_grass', 'fill-color', '#bdd1a3'); set('landcover_wood', 'fill-color', '#a9c48a');
  set('landuse_residential', 'fill-color', '#e4ddcc');
  for (const l of map.getStyle().layers || []) {
    if (l.type === 'line' && (l.id.startsWith('road_') || l.id.startsWith('bridge_') || l.id.startsWith('tunnel_'))) {
      set(l.id, 'line-color', l.id.includes('casing') ? '#b7b0a2' : '#d7d2c7');
    }
  }
  set('building', 'fill-color', '#e8dfce');
  try { map.setLight({ anchor: 'map', color: '#ffdfae', intensity: 0.55, position: [1.5, 300, 78] }); } catch { /* */ }
  try {
    (map as unknown as { setSky: (o: unknown) => void }).setSky({
      'sky-color': '#2a5b9e', 'horizon-color': '#f6b26b', 'fog-color': '#e8c79a',
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.55, 'fog-ground-blend': 0.75,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 0, 10, 0.6, 13, 1.0],
    });
  } catch { /* */ }
}

interface Vehicle { id: number; pts: [number, number][]; cum: number[]; total: number; t: number; mode: Mode; }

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
      antialias: true, attributionControl: { compact: true }, maxPitch: 80,
    });
    mapRef.current = map;

    const ambient = new AmbientLight({ color: [255, 240, 220], intensity: 2.0 });
    const sun = new DirectionalLight({ color: [255, 223, 174], intensity: 2.4, direction: [-1, -0.4, -1] });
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
      return { id: r.id, pts, cum, total, t: seed * total, mode: r.mode };
    });
  }, [residents, routePaths]);

  useEffect(() => { if (phaseLive === 'live' && mapRef.current) mapRef.current.easeTo({ ...OAKVILLE, duration: 2600, essential: true }); }, [phaseLive]);
  useEffect(() => {
    rippleRef.current = rippleSeq;
    if (rippleSeq > 0 && mapRef.current) {
      waveRef.current = { t0: performance.now() };   // start the mode-shift wave
      const m = mapRef.current;
      m.flyTo({ center: OAKVILLE.center, zoom: 16.1, pitch: 76, bearing: OAKVILLE.bearing + 14, duration: 2400, essential: true });
      window.setTimeout(() => m.easeTo({ ...OAKVILLE, duration: 2800, essential: true }), 4600);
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
      const c = MODE_COLORS[m] ?? [200, 200, 200];
      const alpha = active ? (justSwitched ? 255 : cur !== baseM ? 150 : 115) : 235;
      const row = { position: pos, heading, color: [c[0], c[1], c[2], alpha], id: v.id, switched: justSwitched };
      if (m === 'car' || m === 'bus' || m === 'go') buckets[m].push(row);
      else small.push({ position: pos, color: [c[0], c[1], c[2], alpha], id: v.id });
    }

    const onClick = (info: { object?: { id: number } }) => { if (info.object) selectResident(info.object.id); };
    const vehLayer = (mode: string, data: unknown[]) => new ScenegraphLayer({
      id: `veh-${mode}`, data, scenegraph: MODEL[mode], sizeScale: SIZE[mode],
      _lighting: 'pbr', _animations: { '*': { playing: false } },
      getPosition: (d: { position: [number, number] }) => d.position,
      getOrientation: (d: { heading: number }) => [0, bearingToYaw(d.heading), 90],
      getColor: (d: { color: number[] }) => d.color,
      getScale: (d: { switched: boolean }) => (d.switched ? [1.5, 1.5, 1.5] : [1, 1, 1]),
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
