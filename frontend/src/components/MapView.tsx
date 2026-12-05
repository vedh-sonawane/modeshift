import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { SimpleMeshLayer } from '@deck.gl/mesh-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
import { AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';
import { CubeGeometry } from '@luma.gl/engine';
import { useStore } from '../store';
import { MODE_COLORS, type Mode } from '../lib/types';

const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const OAKVILLE = { center: [-79.672, 43.447] as [number, number], zoom: 15.0, pitch: 66, bearing: -22 };
const N_VEHICLES = 1400;
const SPEED = 0.00022;   // lng/lat units advanced per frame (constant world speed)

interface Vehicle {
  id: number;
  pts: [number, number][];
  cum: number[];
  total: number;
  t: number;
  mode: Mode;
}

const BOX = new CubeGeometry();   // unit cube, scaled into vehicle shapes per instance

// scale in metres-ish (x = travel direction length, y = width, z = height)
const MODE_SCALE: Record<Mode, [number, number, number]> = {
  car: [2.2, 1.1, 0.9],
  bus: [5.0, 1.5, 1.7],
  go: [12, 1.8, 2.0],
  bike: [1.0, 0.5, 0.9],
  walk: [0.7, 0.7, 1.4],
};

function pointAt(v: Vehicle): { pos: [number, number]; angle: number } {
  const d = v.t % v.total;
  let i = 1;
  while (i < v.cum.length && v.cum[i] < d) i++;
  const a = v.pts[i - 1], b = v.pts[Math.min(i, v.pts.length - 1)];
  const segLen = v.cum[i] - v.cum[i - 1] || 1;
  const f = (d - v.cum[i - 1]) / segLen;
  const lng = a[0] + (b[0] - a[0]) * f;
  const lat = a[1] + (b[1] - a[1]) * f;
  const angle = Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI; // bearing deg
  return { pos: [lng, lat], angle };
}

export default function MapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const vehRef = useRef<Vehicle[]>([]);
  const rafRef = useRef(0);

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

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current, style: STYLE,
      center: OAKVILLE.center, zoom: OAKVILLE.zoom, pitch: OAKVILLE.pitch, bearing: OAKVILLE.bearing,
      antialias: true, attributionControl: { compact: true }, maxPitch: 80,
    });
    mapRef.current = map;

    const ambient = new AmbientLight({ color: [255, 255, 255], intensity: 2.2 });
    const sun = new DirectionalLight({ color: [255, 245, 230], intensity: 2.6, direction: [-1, -2, -1] });
    const overlay = new MapboxOverlay({ interleaved: true, layers: [], effects: [new LightingEffect({ ambient, sun })] });
    map.addControl(overlay);
    overlayRef.current = overlay;

    map.on('load', () => {
      // OpenFreeMap liberty ships a 'building-3d' extrusion layer. Oakville is low-rise,
      // so exaggerate heights ~2.8x and warm the facades for a dramatic model-city look.
      const H = 2.8;
      try {
        map.setLayerZoomRange('building-3d', 13, 24);
        map.setPaintProperty('building-3d', 'fill-extrusion-height',
          ['*', H, ['coalesce', ['get', 'render_height'], 8]]);
        map.setPaintProperty('building-3d', 'fill-extrusion-base',
          ['*', H, ['coalesce', ['get', 'render_min_height'], 0]]);
        map.setPaintProperty('building-3d', 'fill-extrusion-color', '#dcd5c6');
        map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.97);
        map.setPaintProperty('building-3d', 'fill-extrusion-vertical-gradient', true);
      } catch (e) { /* style may vary */ }
      try { (map as unknown as { setSky: (o: unknown) => void }).setSky({ 'sky-color': '#9ec4e8', 'horizon-color': '#dfe9f2', 'fog-color': '#eef2f6', 'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.5 }); } catch (e) { /* older maplibre */ }

      const animate = () => { step(); rafRef.current = requestAnimationFrame(animate); };
      rafRef.current = requestAnimationFrame(animate);
    });

    return () => { cancelAnimationFrame(rafRef.current); map.remove(); mapRef.current = null; overlayRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // build vehicles from residents + road routes
  useEffect(() => {
    if (!residents.length) return;
    const rp = routePaths || {};
    const pick = residents.slice(0, N_VEHICLES);
    vehRef.current = pick.map((r) => {
      const road = (rp[r.route] as [number, number][] | undefined);
      const pts: [number, number][] = road && road.length > 1 ? [r.home, ...road] : [r.home, r.work];
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        const dl = pts[i][0] - pts[i - 1][0], da = pts[i][1] - pts[i - 1][1];
        cum.push(cum[i - 1] + Math.hypot(dl, da));
      }
      const total = cum[cum.length - 1] || 1;
      const seed = Math.abs(Math.sin(r.id * 12.9898) * 43758.5453) % 1;
      return { id: r.id, pts, cum, total, t: seed * total, mode: r.mode };
    });
  }, [residents, routePaths]);

  useEffect(() => { if (phaseLive === 'live' && mapRef.current) mapRef.current.easeTo({ ...OAKVILLE, duration: 2600, essential: true }); }, [phaseLive]);
  // cinematic punch into the streets when a policy applies
  useEffect(() => {
    rippleRef.current = rippleSeq;
    if (rippleSeq > 0 && mapRef.current) {
      const m = mapRef.current;
      m.flyTo({ center: OAKVILLE.center, zoom: 15.6, pitch: 74, bearing: OAKVILLE.bearing + 12, duration: 2200, essential: true });
      window.setTimeout(() => m.easeTo({ ...OAKVILLE, zoom: 14.6, duration: 2600, essential: true }), 4200);
    }
  }, [rippleSeq]);

  function step() {
    const overlay = overlayRef.current; if (!overlay) return;
    const modes = modesRef.current, base = baseRef.current;
    const active = policyRef.current != null;
    const vehs = vehRef.current;
    const data = new Array(vehs.length);
    for (let i = 0; i < vehs.length; i++) {
      const v = vehs[i];
      v.t += SPEED;
      const { pos, angle } = pointAt(v);
      const m = (modes[v.id] ?? v.mode) as Mode;
      const c = MODE_COLORS[m] ?? [200, 200, 200];
      const switched = active && modes[v.id] !== base[v.id];
      const alpha = active ? (switched ? 255 : 150) : 235;
      data[i] = { position: pos, angle, color: [c[0], c[1], c[2], alpha], scale: MODE_SCALE[m] || [1, 1, 1], id: v.id, switched };
    }

    overlay.setProps({
      layers: [
        new SimpleMeshLayer({
          id: 'vehicles', data, mesh: BOX,
          getPosition: (d: { position: [number, number] }) => d.position,
          getColor: (d: { color: number[] }) => d.color,
          getOrientation: (d: { angle: number }) => [0, -d.angle, 90],
          getScale: (d: { scale: [number, number, number]; switched: boolean }) => (d.switched ? [d.scale[0] * 1.5, d.scale[1] * 1.5, d.scale[2] * 1.5] : d.scale),
          sizeScale: 9,
          pickable: true,
          onClick: (info: { object?: { id: number } }) => { if (info.object) selectResident(info.object.id); },
          updateTriggers: { getColor: [rippleRef.current], getScale: [rippleRef.current] },
          parameters: { depthTest: true },
        } as never) as never,
        new ScatterplotLayer({
          id: 'go', data: goRef.current,
          getPosition: (s: { lng: number; lat: number }) => [s.lng, s.lat],
          getFillColor: [142, 123, 196, 255], getRadius: 70, radiusUnits: 'meters',
          radiusMinPixels: 4, radiusMaxPixels: 8, stroked: true, getLineColor: [240, 240, 245, 255], lineWidthMinPixels: 1.5,
          parameters: { depthTest: false },
        }) as never,
      ] as never,
    });
  }

  return <div ref={containerRef} className="absolute inset-0" style={{ background: '#aeb7c2' }} />;
}
