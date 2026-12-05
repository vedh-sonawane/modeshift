# MODESHIFT - Data Sources

Retrieval date for all datasets: **2026-12-05**. $0 budget: only free/open endpoints were used (no API keys, no sign-ups).

| Dataset (file) | Source | Source URL | License | Retrieved | Real or Approx/Estimate |
|---|---|---|---|---|---|
| Oakville Transit GTFS (`gtfs_oakville.json`, raw in `raw/gtfs_oakville.zip` + `raw/gtfs_oakville/`) | Town of Oakville open data (via ArcGIS); MobilityDatabase mdb-725; Transitland f-dpxr-oakvilletransit | https://www.arcgis.com/sharing/rest/content/items/d78a1c1ad6a940009de8b68839a8f606/data | Town of Oakville Open Data (open, attribution) | 2026-12-05 | **Real** (routes, stops, shapes parsed directly from feed). Peak headways are **computed** from the feed (median departure gap at busiest stop, peak windows) - derived, not fabricated; method documented in file `_method`. |
| GO stations serving Oakville (`go_stations.json`) | Metrolinx / GO Transit; coordinates cross-checked on Wikipedia | https://www.gotransit.com/ ; https://en.wikipedia.org/wiki/Oakville_GO_Station ; https://en.wikipedia.org/wiki/Clarkson_GO_Station ; https://en.wikipedia.org/wiki/Bronte_GO_Station ; https://en.wikipedia.org/wiki/Appleby_GO_Station | Public operator data / Wikipedia (CC BY-SA) | 2026-12-05 | **Real** published coordinates. Oakville GO and Clarkson GO verified via WebFetch. |
| Oakville 2021 Census Profile (`census_oakville.json`, raw CSV `raw/oakville_cp.csv`) | Statistics Canada, 2021 Census of Population, Census Profile - Oakville CSD (DGUID 2021A00053524001), via StatCan SDMX REST API | https://api.statcan.gc.ca/census-recensement/profile/sdmx/rest/data/STC_CP,DF_CSD/A5.2021A00053524001.... (Accept: `application/vnd.sdmx.data+csv;labels=both`) ; profile page https://www12.statcan.gc.ca/census-recensement/2021/dp-pd/prof/details/page.cfm?Lang=E&DGUIDlist=2021A00053524001 | Statistics Canada Open Licence | 2026-12-05 | **Real** official counts (commute mode, duration, destination = 25% sample; household income = 100% data). Mode **shares (%)** are computed by MODESHIFT as count/total*100 from the official counts. |
| Oakville neighbourhood zones (`zones_oakville.geojson`) | MODESHIFT-generated approximate bounding areas (OSM had no boundaries) | Overpass API attempted: https://overpass.osm.ch/api/interpreter (returned 0 neighbourhood/suburb/admin9-10 features for Oakville) | ODbL would apply if OSM data were used; generated polygons are CC0 | 2026-12-05 | **Approximate** - all 10 polygons `properties.approximate=true`. No official/OSM boundaries exist; rectangles derived from major roads, Sixteen Mile Creek, QEW, and Lake Ontario shore. |

## Notes on method and caveats

- **GTFS feed period:** 2026-09-06 to 2026-12-27. Representative weekday service_id used for headways/shapes = `1_merged_2780045`.
- **GTFS headways:** peak windows 06:00-10:00 and 15:00-19:00; per route, median gap (minutes) between consecutive departures at the stop with the most peak departures. `null` where a route has no/insufficient weekday-peak service (e.g. night route 80N). A stop served by both directions can understate a single-direction headway - flagged in `_method`.
- **Census shares (real counts → computed %):** car driver 78.0%, car passenger 7.2%, public transit 7.1%, walked 3.7%, bicycle 0.5%, other 3.5% (of 54,320 total main-mode-of-commuting respondents).
- **Zones are visualization-only.** For production fidelity, replace with official Town of Oakville GIS neighbourhood boundaries if/when available.

## Gaps requiring human input

- None for the census figures (all four requested categories obtained in full).
- **Neighbourhood polygons are approximate**, not official - a human should substitute real Town of Oakville GIS boundaries if precise shapes are needed.

## 3D assets and fonts (added for the 3D city revamp)

| Asset | Source | License |
|---|---|---|
| Car (SUV) model | Quaternius via Poly Pizza (poly.pizza/m/xsMtZhBkxL) | CC0 |
| Bus model | "Poly by Google" via Poly Pizza (poly.pizza/m/4CPpvEmrMoF) | CC-BY |
| Commuter train model | "Poly by Google" via Poly Pizza (poly.pizza/m/7UGWg1k6Pwp) | CC-BY |
| Basemap vector tiles | OpenFreeMap (tiles.openfreemap.org) | Free, OpenStreetMap data (ODbL) |
| Hanken Grotesk / Fraunces / Geist Mono | Google Fonts / Vercel via @fontsource | OFL-1.1 |
