// Capture a resident chat with a real streamed Claude answer (replaces the weak mid-camera-move
// flash frame). Select a central resident, ask a question, let the reply stream, screenshot.
import puppeteer from 'puppeteer-core';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
const W = 1620, H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new', protocolTimeout: 180000,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader',
         '--ignore-gpu-blocklist', '--enable-webgl', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));

await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch((e) => console.log('goto', e.message));
await page.waitForFunction(() => window.__ms && window.__ms.getState().residents.length > 0, { timeout: 40000 }).catch(() => {});
await page.evaluate(() => window.__ms.getState().enterLive());
await sleep(20000);

// pick a central car-commuter so the answer is interesting
await page.evaluate(() => {
  const rs = window.__ms.getState().residents;
  const car = rs.find((r) => r.mode === 'car') || rs[Math.floor(rs.length * 0.5)];
  window.__ms.getState().selectResident(car.id);
});
await sleep(2500);

const typed = await page.evaluate(() => {
  const inp = document.querySelector('input[placeholder="Ask a question"]');
  if (!inp) return false;
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(inp, 'How do you get to work, and what do you think of this plan?');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
});
console.log('typed:', typed);
await page.focus('input[placeholder="Ask a question"]').catch(() => {});
await page.keyboard.press('Enter');
console.log('asked; streaming reply...');
await sleep(14000);
await page.screenshot({ path: `${OUT}/02_resident_chat.png` });
console.log('shot 02_resident_chat');
await browser.close();
console.log('CHAT CAPTURE DONE');
