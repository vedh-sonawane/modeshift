# Photoreal 3D Tiles for MODESHIFT — deck.gl v9 + Cesium ion

Goal: render **Google Photorealistic 3D Tiles** of Oakville as the whole world, with
`ScenegraphLayer` vehicles + overlays drawn on top with correct occlusion, authenticated by
the **Cesium ion token** already in `backend/.env` (`CESIUM_ION_TOKEN`), with **$0** cost and
**no Google Maps Platform key**. Falls back to the current MapLibre OSM scene when no token.

Verified Dec 2026 against deck.gl v9 docs, loaders.gl v4, and the official visgl examples.

---

## 1. Does it work with just a Cesium ion token? YES.

- Google Photorealistic 3D Tiles are published on Cesium ion as **asset id `2275207`**.
  This asset is **already in every ion account** — you do not add it, you just reference it.
- Your ion **Default Token** (the `eyJ…` string in `CESIUM_ION_TOKEN`) already has read access
  to all assets on the account, including `2275207`. **No Google Maps Platform API key, no
  billing card, no extra sign-up.** This is the $0 path. Confirmed by Cesium community docs.
- Mechanism: ion gives you an authorized tileset endpoint + a `_CREDITS` session token, and
  **ion itself carries Google's licensing**. You still must *display* Google's attribution
  (see §5) — that is a hard requirement of the tiles, independent of how you authenticate.

Two valid auth paths, pick ONE:

| Path | Loader | Auth | Needs Google key? | Use |
|------|--------|------|-------------------|-----|
| **A. via Cesium ion** (recommended, $0) | `CesiumIonLoader` | ion token | **No** | MODESHIFT |
| B. direct Google endpoint | `Tiles3DLoader` | `X-GOOG-API-KEY` header | Yes (needs card) | avoid |

Path B is what the public `visgl/deck.gl/examples/website/google-3d-tiles` uses
(`loadOptions.fetch.headers['X-GOOG-API-KEY']`). **We use Path A** so no Google key is needed.

### CesiumIonLoader resolves the asset for you
`CesiumIonLoader` takes the ion **asset id + token** in `loadOptions['cesium-ion']`, calls
`https://api.cesium.com/v1/assets/{id}/endpoint?access_token=…` to get the real tileset URL +
per-tile auth, then streams tiles. So `data` can be a tiny placeholder; the loader rewrites it.
Pass `data: 'https://assets.cesium.com/2275207/tileset.json'` and the asset id in loadOptions.

---

## 2. Packages (already installed — verify only)

Your `frontend/node_modules` already contains, at versions matched to `deck.gl ^9`:

```
@deck.gl/geo-layers   9.4.2   (Tile3DLayer)
@loaders.gl/3d-tiles  4.5.5   (CesiumIonLoader, Tiles3DLoader)
@loaders.gl/tiles     4.5.5   (tileset traversal, pulled transitively)
```

deck.gl 9.4.x pins loaders.gl 4.5.x — do **not** mix a different loaders.gl major or you get
`Tile3DLayer: Failed to render layer of type cmpt` / loader-mismatch errors. If you ever need to
install explicitly:

```bash
cd frontend
npm i @deck.gl/geo-layers@9.4.2 @loaders.gl/3d-tiles@4.5.5 @loaders.gl/tiles@4.5.5
```

Also already present and used here: `@deck.gl/core`, `@deck.gl/mesh-layers`, `@deck.gl/layers`,
`@deck.gl/react`. For the photoreal path we move OFF `@deck.gl/mapbox` (MapboxOverlay) to a
standalone `<DeckGL>` with a `MapView` (no MapLibre basemap underneath — the tiles ARE the world).

---

## 3. The token: keep it server-side, hand a short-lived copy to the client

The ion token lives in `backend/.env` as `CESIUM_ION_TOKEN`. The browser needs *a* token to call
ion, so expose it through a tiny backend endpoint rather than hardcoding it in frontend source.

**Backend (FastAPI) — add to a router:**

```python
# backend/app/routers/tiles.py
import os
from fastapi import APIRouter

router = APIRouter()

@router.get("/api/tiles-token")
def tiles_token():
    tok = os.environ.get("CESIUM_ION_TOKEN", "")
    # 2275207 = Google Photorealistic 3D Tiles (present in every ion account)
    return {"token": tok, "assetId": 2275207, "enabled": bool(tok)}
```

(Register with `app.include_router(tiles.router)`.) `enabled:false` when no token → frontend
auto-uses the MapLibre fallback in §6. The token is a read-scoped ion token; serving it to the
client is the normal pattern for ion (the same token ships in every CesiumJS web app). If you
want it tighter, mint a scoped child token in the ion dashboard and put THAT in the env var.

---

## 4. The photoreal scene component (drop-in)

`frontend/src/components/PhotorealMap.tsx`. Standalone `<DeckGL>` with a `MapView`. The
`Tile3DLayer` is the world; `ScenegraphLayer` vehicles render on top with correct depth because
the tiles layer declares `operation: 'terrain+draw'` and the vehicle layers are plain `draw`
layers that depth-test against it.

```tsx
import { useCallback, useMemo, useRef, useState } from 'react';
import DeckGL from '@deck.gl/react';
import { MapView, AmbientLight, DirectionalLight, LightingEffect } from '@deck.gl/core';
import { Tile3DLayer } from '@deck.gl/geo-layers';
import { ScenegraphLayer } from '@deck.gl/mesh-layers';
import { ScatterplotLayer } from '@deck.gl/layers';
import { CesiumIonLoader } from '@loaders.gl/3d-tiles';

// Oakville downtown, pitched cinematic view. zoom ~16–17 is street level for photoreal tiles.
const INITIAL_VIEW_STATE = {
  longitude: -79.672,
  latitude: 43.447,
  zoom: 16.5,
  pitch: 62,
  bearing: -22,
  minZoom: 2,
  maxZoom: 24,
};

const GOOGLE_3D_TILES_ASSET = 2275207;
// placeholder data URL; CesiumIonLoader rewrites it using the asset endpoint + token
const ION_TILESET_URL = `https://assets.cesium.com/${GOOGLE_3D_TILES_ASSET}/tileset.json`;

// deck lighting — Google tiles already bake real lighting/shadows, so keep deck light soft and
// only enough to shade the glTF vehicles; too much washes the tiles.
const lighting = new LightingEffect({
  ambient: new AmbientLight({ color: [255, 250, 244], intensity: 1.3 }),
  sun: new DirectionalLight({ color: [255, 240, 220], intensity: 1.6, direction: [1, 0.4, -0.85] }),
});

export default function PhotorealMap({ token }: { token: string }) {
  const [credits, setCredits] = useState('');
  const [viewState, setViewState] = useState(INITIAL_VIEW_STATE);
  const creditsRef = useRef('');

  // Aggregate Google's per-tile copyright from the currently-selected tiles (REQUIRED, see §5).
  const onTraversalComplete = useCallback((selectedTiles: any[]) => {
    const uniq = new Set<string>();
    for (const tile of selectedTiles) {
      const c = tile?.content?.gltf?.json?.asset?.copyright;
      if (c) c.split(';').forEach((s: string) => uniq.add(s.trim()));
    }
    const next = [...uniq].filter(Boolean).join('; ');
    if (next && next !== creditsRef.current) { creditsRef.current = next; setCredits(next); }
    return selectedTiles;
  }, []);

  const tiles = useMemo(
    () =>
      new Tile3DLayer({
        id: 'google-photoreal',
        data: ION_TILESET_URL,
        loader: CesiumIonLoader,
        loadOptions: {
          'cesium-ion': { accessToken: token, assetId: GOOGLE_3D_TILES_ASSET },
          tileset: {
            maximumScreenSpaceError: 16,       // ↑ = fewer/coarser tiles = faster. 8=crisp, 24=fast
            memoryAdjustedScreenSpaceError: true,
            maximumMemoryUsage: 400,            // MB cache budget; raise on a strong laptop
            onTraversalComplete,
          },
        },
        // KEY to occlusion: tiles act as the depth/terrain surface; vehicles depth-test on top
        operation: 'terrain+draw',
      }),
    [token, onTraversalComplete],
  );

  // your existing vehicle buckets → ScenegraphLayers. plain 'draw' layers depth-test vs the tiles.
  const vehicleLayers = useVehicleLayers(); // reuse the logic from MapView.tsx step()

  return (
    <div className="absolute inset-0">
      <DeckGL
        views={new MapView({ id: 'main', controller: { minPitch: 0, maxPitch: 82, inertia: 500 } })}
        viewState={viewState}
        onViewStateChange={(e: any) => setViewState(e.viewState)}
        effects={[lighting]}
        layers={[tiles, ...vehicleLayers]}
        parameters={{ depthTest: true }}
      />
      {/* REQUIRED Google attribution overlay, bottom of viewport */}
      <div
        style={{
          position: 'absolute', bottom: 4, left: 8, right: 8, textAlign: 'right',
          font: '11px/1.3 system-ui', color: 'rgba(255,255,255,0.85)',
          textShadow: '0 1px 2px rgba(0,0,0,0.9)', pointerEvents: 'none',
        }}
      >
        {credits || 'Data: Google'}
      </div>
    </div>
  );
}
```

### Vehicles on top with correct depth/occlusion — the rules
- The `Tile3DLayer` MUST have `operation: 'terrain+draw'`. This writes the photoreal mesh into the
  depth buffer (`terrain`) **and** renders it (`draw`). Everything after it depth-tests against it.
- Each `ScenegraphLayer`/`ScatterplotLayer` stays a normal `draw` layer with
  `parameters: { depthTest: true }` (your code already sets this). A vehicle behind a building is
  then correctly hidden; one in the street is visible. **Do not** set `operation:'terrain'` on the
  vehicles.
- Layer ORDER matters: put `tiles` first in the `layers` array, vehicles after.
- The vehicles are positioned in lng/lat only (z=0 ground). Photoreal tiles are true-height, so a
  flat-z car sits at ellipsoid height 0 and can float/sink on slopes. Oakville is near-flat so this
  is acceptable for the demo. For exactness, sample tile height via the terrain picking
  (`deck.pickObject({x,y})` → `.coordinate[2]`) and add it to `getPosition` z — optional polish.
- Keep `ScenegraphLayer` TRUE-SCALE values from the existing `MapView.tsx` (`SIZE`, `sizeMinPixels`)
  — they are unchanged; photoreal tiles are also true-scale so cars read correctly.

---

## 5. Attribution — mandatory, do not skip

Google's Photorealistic 3D Tiles licence requires the **copyright string returned in each tile**
to be shown to the user, aggregated and updated as the camera moves. The `onTraversalComplete`
handler above reads `tile.content.gltf.json.asset.copyright`, dedupes, and renders it in the
bottom overlay. Keep it visible (bottom-right strip). This applies whether you authenticate via
ion or via a Google key — it is a tiles requirement, not an auth one. Also keep a small "Imagery
© Google / Cesium ion" note in your Evidence panel for the judges.

---

## 6. Fallback to the current MapLibre OSM scene when no token

Do NOT delete `MapView.tsx`. Switch at the top level on the `/api/tiles-token` response.

```tsx
// frontend/src/components/Scene.tsx
import { useEffect, useState } from 'react';
import MapView from './MapView';          // existing MapLibre + MapboxOverlay scene
import PhotorealMap from './PhotorealMap'; // new photoreal path

export default function Scene() {
  const [cfg, setCfg] = useState<{ enabled: boolean; token: string } | null>(null);
  useEffect(() => {
    fetch('/api/tiles-token')
      .then((r) => r.json())
      .then((d) => setCfg({ enabled: !!d.enabled, token: d.token || '' }))
      .catch(() => setCfg({ enabled: false, token: '' }));   // network/offline → fallback
  }, []);

  if (!cfg) return <div className="absolute inset-0" style={{ background: '#0b0d10' }} />; // boot
  return cfg.enabled ? <PhotorealMap token={cfg.token} /> : <MapView />;
}
```

Render `<Scene />` wherever `<MapView />` is used today. Behaviour:
- Token present + reachable → photoreal Google tiles.
- No `CESIUM_ION_TOKEN`, or ion unreachable (demo Wi-Fi dies, offline) → the existing MapLibre
  OpenFreeMap scene, which needs no key and works offline-ish from cache. The demo never dies.

Optional belt-and-suspenders: wrap `PhotorealMap`'s `Tile3DLayer` `onTileError` to count failures
and, after N consecutive ion errors, flip a state that re-renders `<MapView />`.

---

## 7. Performance knobs for 60fps on a laptop

Set on `loadOptions.tileset`:
- `maximumScreenSpaceError`: the master dial. **16** is a good demo default. Lower (8–10) = crisper
  but more tiles/VRAM; higher (20–24) = faster. Raise it during camera flights, drop it at rest.
- `memoryAdjustedScreenSpaceError: true` — lets deck raise SSE automatically under memory pressure
  so it degrades gracefully instead of stuttering.
- `maximumMemoryUsage`: tile cache budget in MB (≈300–500 for a laptop). Bigger = less re-fetching
  when you orbit, more VRAM.
- Keep `minZoom`≈2 so a boot fly-in from altitude doesn't request the whole planet at full detail.
- Vehicle count: your `N_VEHICLES = 1500` is fine; photoreal tiles are the heavier cost. If frames
  drop, lower vehicle count before touching SSE — the tiles are what the judges came to see.
- During the autopilot/boot camera animation, bump `maximumScreenSpaceError` to ~24 then ease back
  to 16 when the camera settles (set it via a `useState` that feeds the memo dep) for smooth flights.

---

## 8. Gotchas verified

- **Don't** use `_GlobeView` for a street-level Oakville demo — use `MapView`; GlobeView is for
  whole-earth zoomed-out views and makes near-ground navigation awkward.
- `loadOptions['cesium-ion'].accessToken` is the exact key; `assetId` alongside it. Passing the
  token under `fetch.headers` is the *Google-key* path (Path B) — don't mix them.
- If you see `type cmpt` render errors, your `@loaders.gl/*` versions drifted from 4.5.x — reinstall
  to match (§2).
- The bare `https://assets.cesium.com/2275207/tileset.json` URL will 401 without the loader doing
  the endpoint handshake — that's expected; `CesiumIonLoader` performs the handshake using the
  token, so always pass `loader: CesiumIonLoader`.
- MapLibre is still a dependency for the fallback; keep it installed.

---

## Sources
- [deck.gl Tile3DLayer](https://deck.gl/docs/api-reference/geo-layers/tile-3d-layer)
- [deck.gl — Using with 3D Tiles (attribution, operation terrain+draw)](https://deck.gl/docs/developer-guide/base-maps/using-with-3d-tiles)
- [visgl/deck.gl google-3d-tiles example (onTraversalComplete, operation, views)](https://github.com/visgl/deck.gl/blob/master/examples/website/google-3d-tiles/app.jsx)
- [loaders.gl CesiumIonLoader](https://loaders.gl/docs/modules/3d-tiles/api-reference/cesium-ion-loader)
- [Cesium community — Google Photorealistic tiles asset 2275207 available to every account, default token has access](https://community.cesium.com/t/options-terrainassetid-2275207-is-not-found/29283)
- [Cesium community — Google Photorealistic tiles copyright attribution requirement](https://community.cesium.com/t/google-photorealistic-tiles-copyright-attribution/23999)
- [Google — Photorealistic 3D Tiles API (attribution policy)](https://developers.google.com/maps/documentation/tile/3d-tiles)
