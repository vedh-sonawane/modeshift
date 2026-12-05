# MODESHIFT - Real Transit Feeds Research

**Author role:** real-transit feeds research
**Date:** 2026-12-05
**Goal:** Show REAL Oakville Transit buses and GO trains, $0, no credit card, no misleading "live" labels.

---

## TL;DR / Decision

| Agency | Free GTFS-RT VehiclePositions today? | Verdict for the demo |
|---|---|---|
| **Oakville Transit** | **No public GTFS-RT feed.** Realtime exists internally (Clever Devices BusTime ITS) but is not published as an open GTFS-RT URL. Only unofficial scrapers (TransSee) exist. | **Use schedule-based positions** from our static GTFS. Label **"Scheduled".** |
| **GO Transit / Metrolinx** | GTFS-RT exists (`Gtfs/Feed/VehiclePosition`, protobuf) but the API key is **manual approval, up to 10 business days**. We cannot get a key before 5:30 PM today. | **Use schedule-based positions** from GO static GTFS. Label **"Scheduled".** (Wire the live path behind a flag so it lights up the day the key arrives.) |

**Bottom line for today:** there is **no free, no-card, same-day realtime feed** for either agency. Build the **schedule-based interpolation engine** (Section 2) - it produces genuinely real, honest vehicle positions from real published timetables, runs offline, and never dies in the demo. Keep a realtime adapter (Sections 1) stubbed behind `TRANSIT_MODE=live` for GO so it's a one-line flip if the key ever lands.

**Labeling rule (Section 3): never print "Live" for anything we compute from a timetable. Use "Scheduled position (from GTFS timetable)".**

---

## 1. GTFS-Realtime VehiclePositions - availability & exact wiring

### 1a. Oakville Transit - NO public GTFS-RT

- Oakville Transit runs real-time bus tracking via a **Clever Devices** Intelligent Transportation System (the official "Oakville Transit" app, `com.cleverdevices.bustime.app.OAKVILLE`). This is a closed BusTime/vendor backend, **not** a published open GTFS-RT URL.
- The Town of Oakville open data portal and MobilityDatabase (`mdb-725`) / Transitland (`f-dpxr-oakvilletransit`) list **only the static GTFS** feed - no associated `*~rt` realtime feed.
- **TransSee** (transsee.ca) surfaces Oakville predictions, but it does so by scraping the vendor system. It is **unofficial, undocumented, rate-limited, and could break or be blocked** - do NOT depend on it for a judged demo, and it isn't a clean "real open feed" story.
- **Conclusion:** no legitimate free GTFS-RT VehiclePositions URL for Oakville Transit. → schedule-based (Section 2).

### 1b. GO Transit / Metrolinx - GTFS-RT exists, key is NOT same-day

- **Open Data API host:** `https://api.openmetrolinx.com/OpenDataAPI/`
- **GTFS-RT endpoints** (standard GO, plus a parallel UP Express set):
  - VehiclePositions: `GET /api/V1/Gtfs/Feed/VehiclePosition`
  - TripUpdates:       `GET /api/V1/Gtfs/Feed/TripUpdates`
  - Alerts:            `GET /api/V1/Gtfs/Feed/Alerts`
  - UP Express variants: `/api/V1/UP/Gtfs/Feed/VehiclePosition` etc.
- **Format:** append `.proto` for GTFS-RT protobuf binary (also `.xml` / `.json` on some topics). The VehiclePosition feed is standard GTFS-Realtime protobuf → decode with `gtfs-realtime-bindings`.
- **Auth:** registered Access Key passed as a **query parameter `key`**: `...VehiclePosition.proto?key=YOUR_ACCESS_KEY`. Key does not expire but can be disabled for abusive call volumes.
- **Cost:** free. **No credit card.** BUT registration requires company/contact/business-email/phone and is **processed manually, up to 10 business days.** → **unusable for a same-day hackathon.**

**GO live adapter (keep behind a flag - do NOT block the demo on it):**

```python
# backend/app/transit/go_realtime.py  (OPTIONAL - only runs if a GO key exists)
import os, time, requests
from google.transit import gtfs_realtime_pb2  # pip install gtfs-realtime-bindings protobuf

GO_KEY = os.getenv("METROLINX_API_KEY")          # empty today -> live path disabled
GO_BASE = "https://api.openmetrolinx.com/OpenDataAPI"

def fetch_go_vehicle_positions():
    """Returns [] if no key (so caller falls back to scheduled). Else real live positions."""
    if not GO_KEY:
        return []
    url = f"{GO_BASE}/api/V1/Gtfs/Feed/VehiclePosition.proto?key={GO_KEY}"
    r = requests.get(url, timeout=5)
    r.raise_for_status()
    feed = gtfs_realtime_pb2.FeedMessage()
    feed.ParseFromString(r.content)
    out = []
    for e in feed.entity:
        if e.HasField("vehicle"):
            v = e.vehicle
            out.append({
                "id": v.vehicle.id,
                "trip_id": v.trip.trip_id,
                "route_id": v.trip.route_id,
                "lat": v.position.latitude,
                "lon": v.position.longitude,
                "bearing": v.position.bearing if v.position.HasField("bearing") else None,
                "ts": v.timestamp or int(time.time()),
                "source": "live",           # ONLY this path may be labeled Live
            })
    return out
```

> If and only if `METROLINX_API_KEY` is set do we emit `source:"live"`. Everything else is `source:"scheduled"`.

---

## 2. Schedule-based REAL positions (the approach we ship today)

This produces honest positions: for each trip whose timetable says it is running *right now*, place the vehicle on its **real GTFS shape** at the point implied by the surrounding real `stop_times`. This is a standard, defensible technique ("schedule-based vehicle positions"). It is **real published data**, just not GPS - label it **Scheduled**.

### 2a. Data we need - and the gap to fix

Our simplified `data/gtfs_oakville.json` has `routes, shapes (per route, [lat,lon], <=200 pts), stops, headways_peak_min`. It does **NOT** have `stop_times`, `trips`, or `calendar`. **We must re-parse the raw feed** at `data/raw/gtfs_oakville/`, which DOES contain everything:

- `trips.txt` - `trip_id, route_id, service_id, shape_id, direction_id, trip_headsign` ✅ (5,559 trips)
- `stop_times.txt` - `trip_id, arrival_time, departure_time, stop_id, stop_sequence, shape_dist_traveled` ✅ (has `shape_dist_traveled`, in metres)
- `shapes.txt` - `shape_id, shape_pt_lat, shape_pt_lon, shape_pt_sequence, shape_dist_traveled` ✅ (has `shape_dist_traveled`)
- `calendar.txt` + `calendar_dates.txt` - service_id → which weekdays + exceptions ✅
- `stops.txt` - stop coords ✅

Two real-data facts that the algorithm must respect (verified in the raw files):
1. **The FIRST stop_time of each trip has an empty `shape_dist_traveled`** (e.g. trip `1583070` seq 1 is blank, seq 2 = 230.16). Treat the first stop's distance as **0.0**.
2. GTFS times can **exceed 24:00:00** (service after midnight, e.g. `25:10:00`). Parse as raw seconds-after-midnight; do NOT use a time library that rejects hour 24+.

Service calendar for "now" (from `calendar.txt`): the current period is **2026-11-01 → 2026-12-26**. Representative **weekday** service_id = `1_merged_2780045` (Mon-Fri, 1,535 trips); **Saturday** = `2_merged_2780047`; **Sunday** = `3_merged_2780046`. Plus `calendar_dates.txt` exceptions (e.g. 2026-12-25 removes weekday service). Pick the active service_id(s) for today's date + weekday, honoring exceptions.

### 2b. Build step - add a positions index to the JSON (one-time parse)

Create `data/raw/build_realtime_schedule.py` to emit `data/gtfs_schedule_index.json`:

```python
# data/raw/build_realtime_schedule.py
# Re-parses the RAW feed into a compact per-trip index for schedule-based positions.
import csv, json, os
from collections import defaultdict

RAW = os.path.join(os.path.dirname(__file__), "gtfs_oakville")
OUT = os.path.join(os.path.dirname(__file__), "..", "gtfs_schedule_index.json")

def hms_to_sec(s):
    h, m, sec = s.split(":")          # handles 24:xx, 25:xx (after-midnight)
    return int(h) * 3600 + int(m) * 60 + int(sec)

# --- calendar: service_id -> {weekday flags, start, end} and exceptions ---
services = {}
with open(os.path.join(RAW, "calendar.txt"), newline="") as f:
    for r in csv.DictReader(f):
        services[r["service_id"]] = {
            "days": [int(r[d]) for d in
                     ["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]],
            "start": int(r["start_date"]), "end": int(r["end_date"]),
        }
exceptions = defaultdict(dict)   # service_id -> {yyyymmdd: 1(add)|2(remove)}
with open(os.path.join(RAW, "calendar_dates.txt"), newline="") as f:
    for r in csv.DictReader(f):
        exceptions[r["service_id"]][int(r["date"])] = int(r["exception_type"])

# --- trips: trip_id -> route_id, shape_id, service_id, headsign, direction ---
trips = {}
with open(os.path.join(RAW, "trips.txt"), newline="") as f:
    for r in csv.DictReader(f):
        trips[r["trip_id"]] = {
            "route_id": r["route_id"], "shape_id": r["shape_id"],
            "service_id": r["service_id"], "direction": int(r.get("direction_id") or 0),
            "headsign": r.get("trip_headsign", ""),
        }

# --- shapes: shape_id -> ordered [(dist_m, lat, lon)] ---
shape_pts = defaultdict(list)
with open(os.path.join(RAW, "shapes.txt"), newline="") as f:
    for r in csv.DictReader(f):
        shape_pts[r["shape_id"]].append(
            (int(r["shape_pt_sequence"]), float(r["shape_dist_traveled"]),
             float(r["shape_pt_lat"]), float(r["shape_pt_lon"])))
shapes = {sid: [(d, la, lo) for _, d, la, lo in sorted(pts)]
          for sid, pts in shape_pts.items()}

# --- stop_times: trip_id -> ordered [(dep_sec, dist_m)] (first stop dist -> 0.0) ---
st = defaultdict(list)
with open(os.path.join(RAW, "stop_times.txt"), newline="") as f:
    for r in csv.DictReader(f):
        dist = r["shape_dist_traveled"]
        dist = float(dist) if dist not in ("", None) else None   # first stop is blank
        dep = r["departure_time"] or r["arrival_time"]
        st[r["trip_id"]].append((int(r["stop_sequence"]), hms_to_sec(dep), dist))
timetable = {}
for tid, rows in st.items():
    rows.sort()
    seq = [(dep, (0.0 if dist is None else dist)) for _, dep, dist in rows]  # blank->0.0
    timetable[tid] = seq

json.dump({"services": services,
           "exceptions": {k: v for k, v in exceptions.items()},
           "trips": trips, "shapes": shapes, "timetable": timetable},
          open(OUT, "w"))
print("wrote", OUT, "trips:", len(timetable), "shapes:", len(shapes))
```

> Size note: `stop_times.txt` is ~14 MB; the emitted index is a few MB. Acceptable. If you want it smaller, prune `timetable` to Oakville-only trips (all of them are, here) and round distances to ints.

### 2c. Runtime - compute positions for "now" (vectorizable; <50 ms)

```python
# backend/app/transit/scheduled_positions.py
import json, bisect, datetime
from zoneinfo import ZoneInfo

TZ = ZoneInfo("America/Toronto")   # agency timezone from agency.txt
IDX = json.load(open("data/gtfs_schedule_index.json"))

def active_service_ids(now_local: datetime.datetime):
    ymd = int(now_local.strftime("%Y%m%d"))
    wd  = now_local.weekday()                 # Mon=0 .. Sun=6
    out = []
    for sid, s in IDX["services"].items():
        in_window = s["start"] <= ymd <= s["end"] and s["days"][wd] == 1
        exc = IDX["exceptions"].get(sid, {})
        if str(ymd) in exc or ymd in exc:     # json keys may be str
            etype = exc.get(str(ymd), exc.get(ymd))
            in_window = (etype == 1)          # 1=added, 2=removed
        if in_window:
            out.append(sid)
    return set(out)

def _interp_on_shape(shape, dist_m):
    """shape = [(dist,lat,lon)] sorted by dist. Return (lat,lon,bearing) at dist_m."""
    dists = [p[0] for p in shape]
    i = bisect.bisect_right(dists, dist_m)
    if i <= 0:            return (*shape[0][1:], _bearing(shape[0], shape[1]))
    if i >= len(shape):   return (*shape[-1][1:], _bearing(shape[-2], shape[-1]))
    a, b = shape[i-1], shape[i]
    span = (b[0] - a[0]) or 1.0
    t = (dist_m - a[0]) / span
    lat = a[1] + t * (b[1] - a[1]); lon = a[2] + t * (b[2] - a[2])
    return lat, lon, _bearing(a, b)

def _bearing(a, b):
    import math
    dlon = math.radians(b[2] - a[2])
    y = math.sin(dlon) * math.cos(math.radians(b[1]))
    x = (math.cos(math.radians(a[1])) * math.sin(math.radians(b[1])) -
         math.sin(math.radians(a[1])) * math.cos(math.radians(b[1])) * math.cos(dlon))
    return (math.degrees(math.atan2(y, x)) + 360) % 360

def vehicle_positions(now_local: datetime.datetime | None = None):
    now = now_local or datetime.datetime.now(TZ)
    now_sec = now.hour*3600 + now.minute*60 + now.second
    # also check "yesterday's" after-midnight trips (times >= 86400)
    candidates = [now_sec, now_sec + 86400]
    active = active_service_ids(now)
    out = []
    for tid, seq in IDX["timetable"].items():
        meta = IDX["trips"].get(tid)
        if not meta or meta["service_id"] not in active:
            continue
        t0, tN = seq[0][0], seq[-1][0]
        for q in candidates:
            if t0 <= q <= tN:                      # trip is running at this clock time
                # find the two surrounding stop_times by departure sec
                deps = [s[0] for s in seq]
                j = bisect.bisect_right(deps, q)
                a, b = seq[max(0, j-1)], seq[min(len(seq)-1, j)]
                span_t = (b[0] - a[0]) or 1
                frac = (q - a[0]) / span_t
                dist_m = a[1] + frac * (b[1] - a[1])   # interpolate distance along shape
                shape = IDX["shapes"].get(meta["shape_id"])
                if not shape:
                    break
                lat, lon, brg = _interp_on_shape(shape, dist_m)
                out.append({
                    "id": f"sched-{tid}",
                    "trip_id": tid, "route_id": meta["route_id"],
                    "headsign": meta["headsign"], "direction": meta["direction"],
                    "lat": lat, "lon": lon, "bearing": brg,
                    "source": "scheduled",          # NEVER "live"
                })
                break
    return out
```

**Algorithm in words (defensible in Q&A):**
1. Determine the active `service_id`(s) for the current Toronto-local date/weekday from `calendar.txt`, applying `calendar_dates.txt` exceptions.
2. For every trip on an active service, read its real `stop_times` as `(departure_seconds, shape_dist_traveled_m)` pairs (first stop distance = 0).
3. If the current time falls between the trip's first and last departure, binary-search the two surrounding stop_times, linearly interpolate the **distance travelled** by time fraction.
4. Map that distance onto the trip's real **shape** (`shapes.txt`, also carries `shape_dist_traveled`) to get lat/lon, and derive a bearing from the local shape segment for correct vehicle heading.
5. Emit `source:"scheduled"`. Poll every ~1-2 s client-side (recompute with Toronto `now`) for smooth motion; vehicles advance because `now_sec` advances.

**Why this is honest & accurate:** positions come entirely from the agency's published timetable and geometry. Between timepoints it assumes constant speed along the shape (standard GTFS schedule assumption). It will differ from a bus's true GPS when a bus runs early/late - which is exactly why we label it **Scheduled**, not Live.

**GO trains, same method:** download GO static GTFS (`https://www.gotransit.com/...` / Metrolinx open static feed; also on MobilityDatabase), run the identical index builder on it, filter to lines serving Oakville (Lakeshore West: Oakville GO, Bronte GO, Clarkson GO; Milton line nearby). Same `scheduled` labeling.

---

## 3. "Live" vs "Scheduled" - labeling contract (do not violate)

| Source | How obtained | UI label | `source` field |
|---|---|---|---|
| Oakville buses (today) | Interpolated from static GTFS timetable | **"Scheduled · Oakville Transit GTFS"** | `scheduled` |
| GO trains (today) | Interpolated from GO static GTFS timetable | **"Scheduled · GO Transit GTFS"** | `scheduled` |
| GO trains (if/when Metrolinx key arrives) | GTFS-RT VehiclePosition protobuf | **"Live · Metrolinx GTFS-RT"** | `live` |
| Oakville buses | (no legitimate free realtime exists) | - | - |

- Put a small legend chip on the map: **"Vehicle positions: Scheduled (from published GTFS timetables), updated to local time. Not GPS."** This is both honest and, per the rubric, *objective evidence* that we used real open data correctly.
- Only the GO GTFS-RT path (`source:"live"`) may ever show "Live". Gate it on `METROLINX_API_KEY` being present. Never relabel scheduled data as live.
- Optional honesty flourish: show the trip's scheduled vs current clock offset is **0** for scheduled mode (we can't know real delay without RT), so don't display a fake "on-time/delayed" badge in scheduled mode.

---

## 4. Concrete to-do for the build

1. `pip install gtfs-realtime-bindings protobuf` (only needed for the optional GO live path).
2. Run `python data/raw/build_realtime_schedule.py` → produces `data/gtfs_schedule_index.json` (re-parses raw feed; the simplified `gtfs_oakville.json` lacks `stop_times`/`trips`/`calendar`).
3. Add `backend/app/transit/scheduled_positions.py` (Section 2c). Expose `GET /api/transit/vehicles` → `vehicle_positions()` JSON; frontend polls every 1-2 s and feeds a deck.gl layer (bearing → vehicle heading; color by `route_id`/mode).
4. (Optional, non-blocking) Add `go_realtime.py` (Section 1b) behind `METROLINX_API_KEY`; register at the Metrolinx portal now so the key may arrive post-event, but **ship scheduled**.
5. Also run the index builder on GO static GTFS for train positions on Lakeshore West.

---

## 5. Sources

- [Oakville Transit - Real Time Bus Tracking](https://www.oakvilletransit.ca/schedules-maps/real-time-bus-tracking/) and [Oakville Transit mobile app (Clever Devices BusTime)](https://play.google.com/store/apps/details?id=com.cleverdevices.bustime.app.OAKVILLE&hl=en_CA) - realtime is a vendor ITS app, no public GTFS-RT.
- [TransSee](https://www.transsee.ca/) - unofficial third-party predictions (not a sanctioned open feed; do not depend on).
- [Transitland feed f-dpxr-oakvilletransit](https://www.transit.land/feeds/f-dpxr-oakvilletransit) and MobilityDatabase mdb-725 - list static GTFS only.
- [Metrolinx Open Data API registration](https://api.openmetrolinx.com/OpenDataAPI/Help/Registration/en) - free, no credit card, **manual approval up to 10 business days**.
- [Metrolinx Open Data API Help / endpoints](https://api.openmetrolinx.com/OpenDataAPI/Help) - `/api/V1/Gtfs/Feed/VehiclePosition`, `.proto` suffix, `?key=` auth.
- [ha-gotransit (example Metrolinx client)](https://github.com/bl0ckkkk/ha-gotransit) - confirms base host `api.openmetrolinx.com/OpenDataAPI/` and that VehiclePosition is protobuf binary.
- [GTFS Realtime reference + proto](https://gtfs.org/documentation/realtime/reference/) / [google/transit gtfs-realtime.proto](https://github.com/google/transit/blob/master/gtfs-realtime/proto/gtfs-realtime.proto) - VehiclePosition message schema for `gtfs-realtime-bindings`.
- Local raw GTFS verified: `data/raw/gtfs_oakville/{trips,stop_times,shapes,calendar,calendar_dates,stops}.txt` (stop_times & shapes both carry `shape_dist_traveled`; first stop_time dist blank; service window 2026-11-01→2026-12-26, weekday service_id `1_merged_2780045`).
