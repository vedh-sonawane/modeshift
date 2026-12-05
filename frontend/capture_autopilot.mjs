// Dedicated Autopilot capture. The live deck.gl map never idles (vehicle rAF), so a full-map
// screenshot hangs CDP. We hide the map canvas (the Autopilot panel is the focus; the base dark
// bg reads fine) and neutralise backdrop-filter, then run a burst of real agent iterations.
import puppeteer from 'puppeteer-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
const W = 1620, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new', protocolTimeout: 120000,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--ignore-gpu-blocklist', '--enable-webgl', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.__ms.getState().enterLive());
await sleep(5000);
await page.addStyleTag({ content: '*{backdrop-filter:none !important;-webkit-backdrop-filter:none !important} canvas{visibility:hidden !important}' });

await page.evaluate(() => window.__ms.getState().setAutopilotOpen(true));
await sleep(700);
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Run');
  if (b) b.click();
});
console.log('autopilot solving...');
// poll for a healthy number of streamed iteration nodes (or stop at done), cap the wait
for (let i = 0; i < 24; i++) {
  await sleep(5000);
  const st = await page.evaluate(() => {
    const s = window.__ms.getState();
    return { n: s.autopilotNodes ? s.autopilotNodes.length : 0, status: s.autopilotStatus };
  }).catch(() => ({ n: 0, status: '?' }));
  console.log(`t=${(i + 1) * 5}s nodes=${st.n} status=${st.status}`);
  if (st.status === 'done' || st.n >= 6) break;
}
await sleep(1500);
await page.screenshot({ path: `${OUT}/09_autopilot.png` });
console.log('shot 09_autopilot');
await browser.close();
console.log('AP CAPTURE DONE');
