"""
Paint the GPU "environment realism" panel states + per-policy pop-up visuals on the
Intel Arc (FLUX-schnell GGUF via ComfyUI). Pre-generated so the live demo is instant.

Run:  py tools/comfy/paint_realism.py
Writes assets/generated/{env_before,env_after,policy_*}.png and updates manifest.json.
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
UNET, T5, CLIP_L, VAE = "flux1-schnell-Q5_K_S.gguf", "t5-v1_1-xxl-encoder-Q5_K_M.gguf", "clip_l.safetensors", "ae.safetensors"

STYLE = ("cinematic, photoreal painterly, golden hour, highly detailed, atmospheric, "
         "no text, no watermark")
# policy pop-ups: hand-drawn editorial illustration (NOT photoreal)
ILLO = ("loose editorial illustration, hand-drawn ink and watercolour, bold confident strokes, "
        "soft limited palette, clean off-white background, iconographic, minimal, flat, "
        "poster art, no text, no watermark")

ASSETS = [
    # environment panel: the same lakeside town, polluted -> clean (crossfaded live by CO2)
    ("env_before", "aerial view of a Canadian lakeside town choked with car traffic under a "
     "hazy brown smoggy sky, grey, congested highways, little greenery, " + STYLE, (1216, 704)),
    ("env_after", "aerial view of the same Canadian lakeside town with crystal clear blue sky, "
     "lush green tree-lined streets, people biking and walking, calm clean streets, hopeful, "
     "vibrant, " + STYLE, (1216, 704)),
    # per-policy pop-up cards (hand-drawn illustration style)
    ("policy_bike", "a single bicycle with a green bike-lane stripe, " + ILLO, (768, 768)),
    ("policy_bus", "a friendly city transit bus, teal and white livery, " + ILLO, (768, 768)),
    ("policy_go", "a commuter train, green and white, " + ILLO, (768, 768)),
    ("policy_parking", "a parked car with a bold dollar sign price tag above it, " + ILLO, (768, 768)),
    ("policy_congestion", "a car and a road toll gantry with a dollar sign, " + ILLO, (768, 768)),
    ("policy_walk", "a person walking on a wide leafy sidewalk, " + ILLO, (768, 768)),
    ("policy_ebike", "a person riding an e-bike with a small lightning bolt, " + ILLO, (768, 768)),
    ("policy_remote", "a cozy laptop and coffee mug by a window, work from home, " + ILLO, (768, 768)),
]


def graph(prompt, w, h, seed, prefix):
    return {
        "1": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": UNET}},
        "2": {"class_type": "DualCLIPLoaderGGUF", "inputs": {"clip_name1": T5, "clip_name2": CLIP_L, "type": "flux"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": "", "clip": ["2", 0]}},
        "6": {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
        "7": {"class_type": "KSampler", "inputs": {"seed": seed, "steps": 4, "cfg": 1.0, "sampler_name": "euler",
              "scheduler": "simple", "denoise": 1.0, "model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "latent_image": ["6", 0]}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["3", 0]}},
        "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": prefix, "images": ["8", 0]}},
    }


def post(path, payload):
    req = urllib.request.Request(COMFY + path, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def get(path):
    with urllib.request.urlopen(COMFY + path, timeout=30) as r:
        return json.loads(r.read())


def main():
    manifest = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    client = uuid.uuid4().hex
    todo = [a for a in ASSETS if a[0] not in manifest]
    print(f"[realism] {len(todo)} to paint (skip {len(ASSETS)-len(todo)} done)", flush=True)
    for idx, (key, prompt, (w, h)) in enumerate(todo):
        g = graph(prompt, w, h, 20000 + idx * 11, f"ms_{key}")
        try:
            pid = post("/prompt", {"prompt": g, "client_id": client})["prompt_id"]
        except urllib.error.HTTPError as e:
            print(f"[realism] {key}: submit failed {e.read().decode()[:200]}", file=sys.stderr); continue
        print(f"[realism] [{idx+1}/{len(todo)}] {key} queued", flush=True)
        t0 = time.time(); fn = None
        while time.time() - t0 < 600:
            time.sleep(4)
            try:
                hist = get(f"/history/{pid}")
            except Exception:
                continue
            if pid in hist and hist[pid].get("outputs", {}).get("9", {}).get("images"):
                fn = hist[pid]["outputs"]["9"]["images"][0]["filename"]; break
        if not fn:
            print(f"[realism] {key}: timeout", file=sys.stderr); continue
        src = COMFY_OUTPUT / fn
        for _ in range(10):
            if src.exists():
                shutil.copy2(src, OUT / f"{key}.png"); break
            time.sleep(1)
        manifest[key] = {"file": f"{key}.png", "w": w, "h": h}
        MANIFEST.write_text(json.dumps(manifest, indent=2))
        print(f"[realism] {key} DONE in {time.time()-t0:.0f}s", flush=True)
    print("[realism] complete", flush=True)


if __name__ == "__main__":
    main()
