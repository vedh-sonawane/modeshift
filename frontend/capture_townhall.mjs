// Dedicated Town Hall capture: open the overlay, wait until the debate actually finishes and the
// chair's verdict renders, scroll it into view, then screenshot. Backdrop-filter neutralised and
// map canvas hidden so software rendering stays fast.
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

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.__ms.getState().enterLive());
await sleep(6000);
await page.addStyleTag({ content: '*{backdrop-filter:none !important;-webkit-backdrop-filter:none !important}' });

await page.evaluate(async () => {
  const text = 'Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO';
  const policy = await fetch('/api/compile_policy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json());
  const sim = await fetch('/api/simulate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ policy }) }).then((r) => r.json());
  window.__ms.getState().setPolicy(policy);
  window.__ms.getState().applySimResult(sim.result, sim.modes);
});
await sleep(2500);
await page.evaluate(() => { const c = document.querySelector('canvas'); if (c) c.style.visibility = 'hidden'; });
await page.evaluate(() => window.__ms.getState().setTownhallOpen(true));
console.log('town hall streaming; waiting for verdict...');

// wait until the stream is done (status 'done' fires after the verdict event)
await page.waitForFunction(() => window.__ms.getState().townhallStatus === 'done', { timeout: 150000 })
  .then(() => console.log('debate adjourned')).catch(() => console.log('timeout waiting for done'));
await sleep(2500);
// scroll the transcript to the verdict at the bottom
await page.evaluate(() => {
  const sc = document.querySelector('[class*="overflow-y-auto"]');
  if (sc) sc.scrollTo({ top: sc.scrollHeight });
});
await sleep(1500);
await page.screenshot({ path: `${OUT}/08_townhall_verdict.png` });
console.log('shot 08_townhall_verdict');

await browser.close();
console.log('TH CAPTURE DONE');
