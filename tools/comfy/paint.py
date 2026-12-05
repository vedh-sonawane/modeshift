"""
MODESHIFT - headless ComfyUI FLUX-schnell (GGUF) asset painter for the Intel Arc GPU.

Drives the already-running ComfyUI server (http://127.0.0.1:8188) over its HTTP API:
builds a FLUX-schnell GGUF graph, queues one prompt per asset, polls /history, and
copies finished PNGs into assets/generated/ with a manifest.json the frontend consumes.

Everything is PRE-GENERATED at build time (the Arc paints ~1 image / 1.5-4 min), so the
live demo stays instant and offline-safe. Partial runs are fine: the manifest is written
after every image, so whatever finished is immediately usable.

Run:  py -3.12 tools/comfy/paint.py           # full prioritized batch
      py -3.12 tools/comfy/paint.py --only boot,avatars
"""
from __future__ import annotations
import json, sys, time, uuid, shutil, urllib.request, urllib.error
from pathlib import Path

COMFY = "http://127.0.0.1:8188"
COMFY_OUTPUT = Path(r"C:\Users\sonaw\ProtegeArt\ComfyUI\output")
REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "assets" / "generated"
OUT.mkdir(parents=True, exist_ok=True)
MANIFEST = OUT / "manifest.json"

UNET = "flux1-schnell-Q5_K_S.gguf"
T5 = "t5-v1_1-xxl-encoder-Q5_K_M.gguf"
CLIP_L = "clip_l.safetensors"
VAE = "ae.safetensors"

# Shared style spine so every asset reads as one cohesive, premium, mission-control world.
STYLE = ("cinematic, dark near-black background, volumetric haze, fine film grain, "
         "high dynamic range, precise, minimal, luxury data-product aesthetic, "
         "no text, no watermark, no logo")

# ---- bespoke asset manifest -------------------------------------------------
# key, filename, prompt, (w, h). seed is derived from index for reproducibility.
MODE_ACCENTS = [
    ("car", "warm amber-red"), ("bus", "electric cyan"), ("go", "deep violet"),
    ("bike", "acid lime"), ("walk", "soft white"),
]

def avatar(i: int, accent: str, descriptor: str):
    return (f"abstract faceted low-poly portrait bust of a {descriptor}, geometric crystalline "
            f"planes, single {accent} rim light against near-black, symmetrical, centered, "
            f"premium generative identity art, matte, {STYLE}")

ASSETS = []
# 1) Boot cinematic - the camera fly-in backdrop over the lake.
ASSETS.append(("boot_lake", "boot_lake",
    "aerial night view flying low over a vast dark lake toward a luminous lakeside town, "
    "glowing transit arteries threading through the grid, cold teal and amber city light, "
    "fog over the water, gods-eye cinematic establishing shot, " + STYLE, (1216, 704)))
ASSETS.append(("boot_grid", "boot_grid",
    "top-down abstract map of a coastal town at night, thin luminous road network, "
    "glowing nodes, dark cartographic data-viz, subtle contour lines, " + STYLE, (1024, 1024)))
# 2) Resident avatars - 12 archetypes, mode-accent coloured, abstract (never photos).
RESIDENTS = [
    "young commuter", "office worker", "retiree", "student", "parent", "nurse",
    "tradesperson", "teacher", "small-business owner", "tech worker",
    "transit rider", "cyclist",
]
for i, desc in enumerate(RESIDENTS):
    accent = MODE_ACCENTS[i % len(MODE_ACCENTS)][1]
    ASSETS.append((f"avatar_{i:02d}", f"avatar_{i:02d}", avatar(i, accent, desc), (768, 768)))
# 3) Textures / overlays for deck.gl + HUD.
ASSETS.append(("zone_glow", "zone_glow",
    "seamless dark topographic data texture, thin glowing cyan contour lines on near-black, "
    "subtle hex grid, tileable, " + STYLE, (1024, 1024)))
ASSETS.append(("hud_noise", "hud_noise",
    "seamless subtle dark carbon-fiber micro-grid texture, faint ticks and fiducials, "
    "near-black, tileable HUD overlay, " + STYLE, (1024, 1024)))
ASSETS.append(("townhall_bg", "townhall_bg",
    "dark cinematic stage backdrop, soft volumetric spotlights, deep teal gradient into black, "
    "premium broadcast set, empty, " + STYLE, (1216, 704)))

GROUPS = {
    "boot": {"boot_lake", "boot_grid"},
    "avatars": {f"avatar_{i:02d}" for i in range(len(RESIDENTS))},
    "textures": {"zone_glow", "hud_noise", "townhall_bg"},
}


def graph(prompt: str, w: int, h: int, seed: int, prefix: str) -> dict:
    return {
        "1": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": UNET}},
        "2": {"class_type": "DualCLIPLoaderGGUF",
              "inputs": {"clip_name1": T5, "clip_name2": CLIP_L, "type": "flux"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "6": {"class_type": "EmptyLatentImage",
              "inputs": {"width": w, "height": h, "batch_size": 1}},
        "7": {"class_type": "KSampler",
              "inputs": {"seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler",
                         "scheduler": "simple", "denoise": 1.0,
                         "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0],
                         "latent_image": ["6", 0]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SaveImage",
              "inputs": {"filename_prefix": prefix, "images": ["8", 0]}},
    }


def _post(path: str, payload: dict) -> dict:
    req = urllib.request.Request(COMFY + path, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def _get(path: str) -> dict:
    with urllib.request.urlopen(COMFY + path, timeout=30) as r:
        return json.loads(r.read())


def wait_server(timeout=180):
    start = time.time()
    while time.time() - start < timeout:
        try:
            _get("/system_stats"); return True
        except Exception:
            time.sleep(2)
    return False


def load_manifest() -> dict:
    if MANIFEST.exists():
        try: return json.loads(MANIFEST.read_text())
        except Exception: pass
    return {}


def run(selected_groups: set[str] | None):
    print(f"[paint] waiting for ComfyUI at {COMFY} ...", flush=True)
    if not wait_server():
        print("[paint] server never came up", file=sys.stderr); sys.exit(1)
    client = uuid.uuid4().hex
    manifest = load_manifest()
    todo = [a for a in ASSETS if (selected_groups is None or any(
        a[0] in GROUPS[g] for g in selected_groups))]
    # Skip ones already done (resume-friendly).
    todo = [a for a in todo if a[0] not in manifest]
    print(f"[paint] {len(todo)} assets to paint (skipping {len(manifest)} done)", flush=True)

    for idx, (key, prefix, prompt, (w, h)) in enumerate(todo):
        seed = 10_000 + idx * 7
        g = graph(prompt, w, h, seed, f"ms_{prefix}")
        try:
            resp = _post("/prompt", {"prompt": g, "client_id": client})
        except urllib.error.HTTPError as e:
            print(f"[paint] {key}: submit failed {e.read().decode()[:300]}", file=sys.stderr)
            continue
        pid = resp["prompt_id"]
        print(f"[paint] [{idx+1}/{len(todo)}] {key} queued ({w}x{h}) pid={pid}", flush=True)
        t0 = time.time()
        img_file = None
        while time.time() - t0 < 600:
            time.sleep(4)
            try:
                hist = _get(f"/history/{pid}")
            except Exception:
                continue
            if pid not in hist:
                continue
            outs = hist[pid].get("outputs", {})
            imgs = outs.get("9", {}).get("images", [])
            if imgs:
                img_file = imgs[0]["filename"]
                break
            if hist[pid].get("status", {}).get("status_str") == "error":
                print(f"[paint] {key}: generation error", file=sys.stderr); break
        if not img_file:
            print(f"[paint] {key}: timed out / no image", file=sys.stderr); continue
        src = COMFY_OUTPUT / img_file
        dst = OUT / f"{key}.png"
        for _ in range(10):
            if src.exists():
                shutil.copy2(src, dst); break
            time.sleep(1)
        manifest[key] = {"file": f"{key}.png", "w": w, "h": h, "seed": seed}
        MANIFEST.write_text(json.dumps(manifest, indent=2))
        print(f"[paint] [{idx+1}/{len(todo)}] {key} DONE in {time.time()-t0:.0f}s -> {dst.name}",
              flush=True)
    print(f"[paint] complete. {len(manifest)} assets in manifest.", flush=True)


if __name__ == "__main__":
    groups = None
    if "--only" in sys.argv:
        groups = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    run(groups)
