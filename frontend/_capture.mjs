import puppeteer from 'puppeteer-core';
import fs from 'fs';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = 'C:\\Users\\sonaw\\Projects\\modeshift\\imgs';
fs.mkdirSync(OUT, { recursive: true });
const W = 1680, H = 1120;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const b = await puppeteer.launch({
  executablePath: EDGE, headless: 'new',
  userDataDir: 'C:\\Users\\sonaw\\Projects\\modeshift\\demo_cache\\pupcap',
  args: ['--no-sandbox', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const p = await b.newPage();
const shot = (name, clip) => p.screenshot({ path: `${OUT}\\${name}.png`, ...(clip ? { clip } : {}) }).then(() => console.log('shot', name));
const store = () => p.evaluate(() => window.__ms.getState());
const call = (fn, ...a) => p.evaluate((fn, a) => window.__ms.getState()[fn](...a), fn, a);
async function clickText(txt) {
  await p.evaluate((txt) => {
    const el = [...document.querySelectorAll('button')].find((b) => b.textContent.trim().includes(txt));
    if (el) el.click();
  }, txt);
}
async function policy(text) {
  await p.click('input'); await p.evaluate(() => { const i = document.querySelector('input'); if (i) i.value = ''; });
  await p.type('input', text, { delay: 3 }); await p.keyboard.press('Enter');
}

await p.goto('http://localhost:5173', { waitUntil: 'networkidle2', timeout: 45000 }).catch((e) => console.log('goto', e.message));

// boot (capture quickly on a fresh reload at the end); first wait for live
await sleep(11000);
await shot('01_overview');
await shot('09_downtown', { x: 330, y: 150, width: 900, height: 600 });
await shot('10_street', { x: 120, y: 360, width: 720, height: 480 });
await shot('11_lakefront', { x: 760, y: 430, width: 840, height: 560 });

await policy('Run the Dundas bus every 10 minutes and charge $10 a day to park at Oakville GO');
await sleep(13000);
await shot('02_policy_cobenefit');
await shot('12_result_detail', { x: 420, y: 10, width: 840, height: 560 });

await clickText('Details'); await sleep(1400); await shot('03_details_calibration'); await clickText('Close');
await sleep(600);

await clickText('Town Hall'); await sleep(20000); await shot('04_townhall'); await call('setTownhallOpen', false);
await sleep(800);

await call('selectResident', 742); await sleep(2500);
await p.evaluate(() => { const i = [...document.querySelectorAll('input')].pop(); if (i) i.focus(); });
await shot('06_resident_dossier');
await call('selectResident', null); await sleep(500);

await policy('Give every resident a $600 e-bike rebate, add bike lanes on Lakeshore and let people work from home 2 days a week');
await sleep(13000);
await shot('07_policy_package');

await clickText('Autopilot'); await sleep(1200); await clickText('Run'); await sleep(26000);
await shot('05_autopilot_timeline'); await call('setAutopilotOpen', false);
await sleep(800);
await shot('08_live_wide');

// architecture diagram
await p.goto('http://localhost:5173/arch.html', { waitUntil: 'networkidle2', timeout: 20000 }).catch(() => {});
await sleep(2500);
await shot('00_architecture');

// boot screen
await p.goto('http://localhost:5173', { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
await sleep(900);
await shot('13_boot');

console.log('ALL DONE');
await b.close();
