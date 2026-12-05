import { useEffect, useState } from 'react';
import MapView from './MapView';            // MapLibre OSM scene (fallback, offline-safe)
import PhotorealMap from './PhotorealMap';  // Google Photorealistic 3D Tiles (Cesium ion)

/**
 * Picks the real-world basemap: Google Photorealistic 3D Tiles when a Cesium ion token is
 * configured and reachable, otherwise the MapLibre OpenFreeMap scene so the demo never dies.
 */
export default function Scene() {
  const [cfg, setCfg] = useState<{ enabled: boolean; url: string } | null>(null);
  useEffect(() => {
    fetch('/api/tiles-token')
      .then((r) => r.json())
      .then((d) => setCfg({ enabled: !!d.enabled && !!d.url, url: d.url || '' }))
      .catch(() => setCfg({ enabled: false, url: '' }));
  }, []);

  if (!cfg) return <div className="absolute inset-0" style={{ background: '#0b0d10' }} />;
  return cfg.enabled ? <PhotorealMap url={cfg.url} /> : <MapView />;
}
