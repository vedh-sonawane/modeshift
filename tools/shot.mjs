// Drive Edge (headless, swiftshader) to screenshot the running app after it settles.
import puppeteer from 'puppeteer-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = process.argv[2] || 'http://localhost:5173';
const OUT = process.argv[3] || 'demo_cache/shot_live.png';
const WAIT = Number(process.argv[4] || 9000);

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'new',
  args: [
    '--no-sandbox',
    '--enable-unsafe-swiftshader',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--ignore-gpu-blocklist',
    '--window-size=1680,1050',
  ],
  defaultViewport: { width: 1680, height: 1050 },
});
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE.ERR:', m.text()); });
await page.goto(URL, { waitUntil: 'networkidle2', timeout: 30000 }).catch((e) => console.log('goto:', e.message));
await new Promise((r) => setTimeout(r, WAIT));
await page.screenshot({ path: OUT });
console.log('shot written:', OUT);
await browser.close();
