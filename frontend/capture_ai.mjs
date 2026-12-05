// Re-capture the two AI overlays (Town Hall verdict, Autopilot) that time out under software
// rendering. We neutralise backdrop-filter (brutally slow in swiftshader) and raise the protocol
// timeout; the semi-transparent panel backgrounds still read as glass over the blurred environment.
import puppeteer from 'puppeteer-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
const W = 1620, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new', protocolTimeout: 300000,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--ignore-gpu-blocklist', '--enable-webgl', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
async function shot(n) { await page.screenshot({ path: `${OUT}/${n}.png` }); console.log('shot', n); }

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.__ms.getState().enterLive());
await sleep(20000);
// kill backdrop-filter so software compositing stays fast
await page.addStyleTag({ content: '*{backdrop-filter:none !important;-webkit-backdrop-filter:none !important}' });

// apply the headline policy so both overlays have something to work with
await page.evaluate(async () => {
  const text = 'Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO';
  const policy = await fetch('/api/compile_policy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json());
  const sim = await fetch('/api/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ policy }) }).then((r) => r.json());
  window.__ms.getState().setPolicy(policy);
  window.__ms.getState().applySimResult(sim.result, sim.modes);
});
await sleep(5000);

// --- Town Hall: full debate + chair verdict. Hide the map canvas (the overlay covers it) so
//     the capture does not pay for 900 vehicles rendering in software underneath.
await page.evaluate(() => { const c = document.querySelector('canvas'); if (c) c.style.visibility = 'hidden'; });
await page.evaluate(() => window.__ms.getState().setTownhallOpen(true));
console.log('town hall streaming...');
await sleep(52000);
await shot('08_townhall_verdict');
await page.evaluate(() => window.__ms.getState().setTownhallOpen(false));
await page.evaluate(() => { const c = document.querySelector('canvas'); if (c) c.style.visibility = 'visible'; });
await sleep(1500);

// --- Autopilot: open, run a burst of real iterations (map visible behind the bottom panel)
await page.evaluate(() => window.__ms.getState().setAutopilotOpen(true));
await sleep(600);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Run');
  if (b) b.click();
});
console.log('autopilot solving...');
await sleep(72000);
await shot('09_autopilot');

await browser.close();
console.log('AI CAPTURE DONE');
