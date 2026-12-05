import { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { TripsLayer } from '@deck.gl/geo-layers';
import { GeoJsonLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import { useStore } from '../store';
import { MODE_COLORS, type Mode } from '../lib/types';

const CARTO_DARK = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const OAKVILLE = { center: [-79.695, 43.46] as [number, number], zoom: 11.2, pitch: 52, bearing: -17 };

const LOOP = 1200; // animation period (frames of currentTime)
const TRIP_DURATION = 60;
const TRAIL = 200;

interface Trip {
  id: number;
  path: [number, number][];
  start: number;
}

function hashStart(id: number): number {
  // deterministic, well-spread phase per resident so flow is continuous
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
  const routes = useStore((s) => s.bootstrap?.routes ?? []);
  const goStations = useStore((s) => s.bootstrap?.goStations ?? []);
  const zones = useStore((s) => s.bootstrap?.zones);
  const modesById = useStore((s) => s.modesById);
  const simResult = useStore((s) => s.simResult);
  const rippleSeq = useStore((s) => s.rippleSeq);
  const phase = useStore((s) => s.phase);
  const selectResident = useStore((s) => s.selectResident);

  // live refs so the rAF loop always sees the newest values
  const modesRef = useRef(modesById);
  modesRef.current = modesById;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  const goRef = useRef(goStations);
  goRef.current = goStations;
  const zonesRef = useRef(zones);
  zonesRef.current = zones;
  const simRef = useRef(simResult);
  simRef.current = simResult;
  const rippleSeqRef = useRef(rippleSeq);
  const rippleAtRef = useRef<{ t: number; center: [number, number] } | null>(null);

  // -- init map + overlay once --------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CARTO_DARK,
      center: OAKVILLE.center,
      zoom: OAKVILLE.zoom,
      pitch: OAKVILLE.pitch,
      bearing: OAKVILLE.bearing,
      antialias: true,
    });
    const overlay = new MapboxOverlay({ interleaved: true, layers: [] });
    map.addControl(overlay);
    mapRef.current = map;
    overlayRef.current = overlay;

    const animate = () => {
      timeRef.current = (timeRef.current + 1) % LOOP;
      pushLayers();
      rafRef.current = requestAnimationFrame(animate);
    };
    map.on('load', () => {
      rafRef.current = requestAnimationFrame(animate);
    });

    return () => {
      cancelAnimationFrame(rafRef.current);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // -- build trips when residents arrive ----------------------------------
  useEffect(() => {
    tripsRef.current = residents.map((r) => ({
      id: r.id,
      path: [r.home, r.work] as [number, number][],
      start: hashStart(r.id),
    }));
  }, [residents]);

  // -- gentle cinematic push when we go live ------------------------------
  useEffect(() => {
    if (phase === 'live' && mapRef.current) {
      mapRef.current.easeTo({ ...OAKVILLE, duration: 2600, essential: true });
    }
  }, [phase]);

  // -- trigger a recolour shockwave on policy apply -----------------------
  useEffect(() => {
    rippleSeqRef.current = rippleSeq;
    if (rippleSeq > 0) rippleAtRef.current = { t: 0, center: OAKVILLE.center };
  }, [rippleSeq]);

  // -- assemble + push all layers every frame -----------------------------
  function pushLayers() {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const t = timeRef.current;
    const modes = modesRef.current;
    const sim = simRef.current;

    const zco2: Record<string, number> = {};
    let maxCo2 = 1;
    for (const z of sim?.per_zone ?? []) {
      zco2[z.zone] = z.co2_tonnes;
      maxCo2 = Math.max(maxCo2, z.co2_tonnes);
    }

    const layers: unknown[] = [];

    if (zonesRef.current) {
      layers.push(
        new GeoJsonLayer({
          id: 'zones',
          data: zonesRef.current as never,
          extruded: true,
          filled: true,
          stroked: true,
          getElevation: (f: { properties?: Record<string, unknown> }) => {
            const name = String(f.properties?.zone ?? '');
            return 120 + ((zco2[name] ?? 0) / maxCo2) * 900;
          },
          getFillColor: [20, 120, 140, 26],
          getLineColor: [60, 220, 240, 60],
          lineWidthMinPixels: 1,
          opacity: 0.5,
          pickable: false,
          updateTriggers: { getElevation: [sim?.label, maxCo2] },
        }) as never,
      );
    }

    layers.push(
      new PathLayer({
        id: 'routes',
        data: routesRef.current.filter((r) => r.path && r.path.length > 1),
        getPath: (r: { path: [number, number][] }) => r.path,
        getColor: [60, 220, 240, 110],
        getWidth: 2,
        widthMinPixels: 1.2,
        capRounded: true,
        jointRounded: true,
        parameters: { depthTest: false },
      }) as never,
    );

    layers.push(
      new ScatterplotLayer({
        id: 'go',
        data: goRef.current,
        getPosition: (s: { lng: number; lat: number }) => [s.lng, s.lat],
        getFillColor: [168, 120, 255, 230],
        getRadius: 420,
        radiusMinPixels: 4,
        radiusMaxPixels: 12,
        stroked: true,
        getLineColor: [210, 180, 255, 255],
        lineWidthMinPixels: 1.5,
        parameters: { depthTest: false },
      }) as never,
    );

    layers.push(
      new TripsLayer({
        id: 'commuters',
        data: tripsRef.current,
        getPath: (d: Trip) => d.path,
        getTimestamps: (d: Trip) => [d.start, d.start + TRIP_DURATION],
        getColor: (d: Trip) => {
          const m = (modes[d.id] ?? 'car') as Mode;
          return MODE_COLORS[m] ?? [255, 255, 255];
        },
        currentTime: t,
        trailLength: TRAIL,
        widthMinPixels: 2.4,
        capRounded: true,
        jointRounded: true,
        fadeTrail: true,
        pickable: true,
        onClick: (info: { object?: Trip }) => {
          if (info.object) selectResident(info.object.id);
        },
        updateTriggers: { getColor: [rippleSeqRef.current] },
        parameters: { depthTest: false },
      }) as never,
    );

    const ripple = rippleAtRef.current;
    if (ripple) {
      ripple.t += 1;
      const prog = ripple.t / 60;
      if (prog >= 1) {
        rippleAtRef.current = null;
      } else {
        layers.push(
          new ScatterplotLayer({
            id: 'ripple',
            data: [ripple.center],
            getPosition: (c: [number, number]) => c,
            getRadius: 400 + prog * 12000,
            radiusUnits: 'meters',
            filled: false,
            stroked: true,
            getLineColor: [176, 240, 80, Math.round(200 * (1 - prog))],
            lineWidthMinPixels: 2,
            parameters: { depthTest: false },
          }) as never,
        );
      }
    }

    overlay.setProps({ layers: layers as never });
  }

  return <div ref={containerRef} className="absolute inset-0 bg-base" />;
}
