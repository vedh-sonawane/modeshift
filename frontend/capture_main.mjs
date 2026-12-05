// Re-capture the live-app screenshots, waiting until the Google 3D tiles have FULLY settled before
// every shot (no more half-loaded shard frames). Uses window.__tilesStableSince (set in
// PhotorealMap.onTraversalComplete) and window.__setView to park the camera precisely.
import puppeteer from 'puppeteer-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
const W = 1620, H = 1080;
const C = { longitude: -79.672, latitude: 43.447 };
const HERO = { ...C, zoom: 16.4, pitch: 60, bearing: -22, minZoom: 2, maxZoom: 24 };
const STREET = { ...C, zoom: 17.5, pitch: 67, bearing: -14, minZoom: 2, maxZoom: 24 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new', protocolTimeout: 180000,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--ignore-gpu-blocklist', '--enable-webgl', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
async function shot(n) { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log('shot', n); }

// wait until no new tile traversal for idleMs and at least minN tiles are loaded
async function waitTiles(minN = 24, idleMs = 3800, timeout = 60000) {
  await page.waitForFunction((idle, mn) => {
    const w = window;
    return w.__tilesStableSince && (performance.now() - w.__tilesStableSince > idle) && (w.__tilesN || 0) > mn;
  }, { timeout, polling: 500 }, idleMs, minN).then(() => console.log('tiles settled')).catch(() => console.log('waitTiles timeout'));
}

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.__ms.getState().enterLive());
await sleep(4000);

// 01 hero
await page.evaluate((v) => window.__setView && window.__setView(v), HERO);
await waitTiles();
await sleep(1200);
await shot('01_hero');

// 03 street level (parked, fully loaded)
await page.evaluate((v) => window.__setView && window.__setView(v), STREET);
await sleep(1500);
await waitTiles();
await sleep(1200);
await shot('03_street');

// back to hero for the dossier shots
await page.evaluate((v) => window.__setView && window.__setView(v), HERO);
await sleep(1200);
await waitTiles();

// 05 dossier (card only, empty chat)
await page.evaluate(() => {
  const rs = window.__ms.getState().residents;
  const car = rs.find((r) => r.mode === 'car') || rs[Math.floor(rs.length * 0.5)];
  window.__ms.getState().selectResident(car.id);
});
await sleep(2500);
await waitTiles();
await shot('05_dossier');

// 02 resident chat (real streamed answer)
await page.evaluate(() => {
  const inp = document.querySelector('input[placeholder="Ask a question"]');
  if (!inp) return;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(inp, 'How do you get to work, and what do you think of this plan?');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.focus('input[placeholder="Ask a question"]').catch(() => {});
await page.keyboard.press('Enter');
console.log('streaming chat reply...');
await sleep(15000);
await waitTiles();
await shot('02_resident_chat');

// 04 policy applied (clear resident, apply, let the ripple camera return, then settle)
await page.evaluate(() => window.__ms.getState().selectResident(null));
await page.evaluate(async () => {
  const text = 'Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO';
  const policy = await fetch('/api/compile_policy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json());
  const sim = await fetch('/api/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ policy }) }).then((r) => r.json());
  window.__ms.getState().setPolicy(policy);
  window.__ms.getState().applySimResult(sim.result, sim.modes);
});
await sleep(9000);            // ripple dives to street and returns to hero (~5.6s) + settle start
await page.evaluate((v) => window.__setView && window.__setView(v), HERO);
await sleep(1500);
await waitTiles();
await sleep(1200);
await shot('04_policy_applied');

await browser.close();
console.log('MAIN CAPTURE DONE');
