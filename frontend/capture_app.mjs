// Drive the live MODESHIFT app through its key states and capture real 1620x1080 (3:2)
// screenshots into ../imgs for the Devpost gallery. Uses window.__ms (zustand store) to set
// deterministic states, and the real backend (/api/compile_policy cached, /api/simulate fast).
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'fs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
mkdirSync(OUT, { recursive: true });
const W = 1620, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new',
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--ignore-gpu-blocklist', '--enable-webgl', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CERR:', m.text().slice(0, 160)); });

async function shot(name) { await page.screenshot({ path: `${OUT}/${name}.png` }); console.log('shot', name); }

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));

// wait for bootstrap data, then skip the boot cinematic into the live scene
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => console.log('no residents'));
await page.evaluate(() => window.__ms.getState().enterLive());
console.log('live; letting photoreal tiles stream in...');
await sleep(22000);
await shot('01_hero');

// --- Apply the headline policy (cached compile + fast sim) ---
const applied = await page.evaluate(async () => {
  const text = 'Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO';
  const policy = await fetch('/api/compile_policy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json());
  const sim = await fetch('/api/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ policy }) }).then((r) => r.json());
  const s = window.__ms.getState();
  s.setPolicy(policy);
  s.applySimResult(sim.result, sim.modes);
  return { title: policy.title, co2: sim.result.co2_change_pct };
}).catch((e) => ({ error: String(e) }));
console.log('applied:', JSON.stringify(applied));

await sleep(1100);        // policy flash is mid-pop + street camera diving in
await shot('02_policy_flash');
await sleep(2600);        // street-level during the recolour ripple
await shot('03_street_ripple');
await sleep(4500);        // camera back to the hero framing, metrics settled
await shot('04_policy_applied');

// --- Resident dossier ---
await page.evaluate(() => {
  const rs = window.__ms.getState().residents;
  const mid = rs[Math.floor(rs.length * 0.5)];
  window.__ms.getState().selectResident(mid.id);
});
await sleep(2500);
await shot('05_dossier');

// --- Details drawer: calibration + evidence ---
await page.evaluate(() => { window.__ms.getState().selectResident(null); });
const clickedDetails = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Details');
  if (b) { b.click(); return true; } return false;
});
console.log('details clicked:', clickedDetails);
await sleep(1600);
await shot('06_details_calibration');
await page.keyboard.press('Escape').catch(() => {});
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /close/i.test(x.textContent.trim()));
  if (b) b.click();
}).catch(() => {});
await sleep(800);

// --- Town Hall (glassy redesign + closing verdict) ---
await page.evaluate(() => window.__ms.getState().setTownhallOpen(true));
console.log('town hall streaming...');
await sleep(16000);
await shot('07_townhall');
await sleep(34000);        // let the debate finish + chair verdict render
await shot('08_townhall_verdict');
await page.evaluate(() => window.__ms.getState().setTownhallOpen(false));
await sleep(800);

// --- Autopilot: open and run a short burst of real iterations ---
await page.evaluate(() => window.__ms.getState().setAutopilotOpen(true));
await sleep(600);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Run');
  if (b) b.click();
});
console.log('autopilot solving...');
await sleep(70000);        // capture a few streamed iteration nodes
await shot('09_autopilot');

await browser.close();
console.log('CAPTURE DONE');
