// Render polished MODESHIFT explainer cards (dark aesthetic) to 1620x1080 (3:2) PNGs in ../imgs.
// These complement the live-app screenshots for the Devpost gallery. All numbers are real
// (from the running backend: 4,000 residents, 74,623 t/yr baseline, census-matched calibration).
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync } from 'fs';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = '../imgs';
mkdirSync(OUT, { recursive: true });
// inline assets as base64 so they always render (file:// is blocked under setContent)
const img = (name) => 'data:image/png;base64,' + readFileSync(`../assets/generated/${name}.png`).toString('base64');
const W = 1620, H = 1080;

const CAR = '#E08A5B', BUS = '#56A8C9', GO = '#8E7BC4', BIKE = '#9DBE63', GOOD = '#5fd39a';
const FONT = "'Segoe UI', 'Hanken Grotesk', system-ui, sans-serif";
const MONO = "'Consolas', 'Geist Mono', ui-monospace, monospace";

const shell = (inner) => `<!doctype html><html><head><meta charset="utf8"><style>
  *{margin:0;padding:0;box-sizing:border-box}
  html,body{width:${W}px;height:${H}px;overflow:hidden}
  body{background:
      radial-gradient(90% 70% at 18% 8%, rgba(86,168,201,0.10), transparent 60%),
      radial-gradient(80% 70% at 92% 96%, rgba(142,123,196,0.10), transparent 55%),
      #080b10;
    font-family:${FONT}; color:#eef1f5; -webkit-font-smoothing:antialiased;}
  .wrap{position:absolute;inset:0;padding:96px 108px;display:flex;flex-direction:column}
  .kicker{font-family:${MONO};font-size:15px;letter-spacing:.32em;color:#8fa0b2;text-transform:uppercase}
  h1{font-size:92px;line-height:.98;letter-spacing:-.03em;font-weight:700;margin-top:18px}
  h2{font-size:52px;line-height:1.02;letter-spacing:-.02em;font-weight:650;margin-top:16px}
  .sub{font-size:26px;line-height:1.45;color:#aeb8c4;max-width:1080px;margin-top:26px;font-weight:350}
  .mono{font-family:${MONO}}
  .hair{height:1px;background:linear-gradient(to right,rgba(255,255,255,.18),rgba(255,255,255,0))}
  .foot{position:absolute;left:108px;bottom:70px;font-family:${MONO};font-size:15px;letter-spacing:.16em;color:#7c8a99;text-transform:uppercase}
  .tag{position:absolute;right:108px;bottom:70px;font-family:${MONO};font-size:15px;letter-spacing:.16em;color:#7c8a99;text-transform:uppercase}
  .grid{display:grid;gap:22px;margin-top:40px}
  .card{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.09);border-radius:18px;padding:30px 32px}
  .num{font-family:${MONO};font-weight:600}
  .step{display:flex;align-items:center;gap:26px;margin:0}
  .dot{width:13px;height:13px;border-radius:50%;flex:none}
  .arrow{color:#54616f;font-size:30px}
  table{border-collapse:collapse;width:100%;margin-top:14px}
  td,th{padding:16px 10px;text-align:right;font-family:${MONO};font-size:30px}
  th{color:#8fa0b2;font-weight:500;font-size:17px;letter-spacing:.14em;text-transform:uppercase;border-bottom:1px solid rgba(255,255,255,.12)}
  td:first-child,th:first-child{text-align:left;font-family:${FONT}}
  .ok{color:${GOOD}}
</style></head><body><div class="wrap">${inner}</div>
  <div class="foot">MODESHIFT</div><div class="tag">Hack the Ridge 2026 · Oakville</div></body></html>`;

const CARDS = {
  '10_title': `
    <div class="kicker">AI digital twin of a city's commute</div>
    <h1>MODESHIFT</h1>
    <div class="sub">Type a transport policy in plain English. Watch an AI rebuild Oakville's
      commute in real time, see the CO<span style="font-size:.7em">2</span> fall, and talk to the
      people it affects. Test a policy before the city spends a dollar.</div>
    <div style="margin-top:56px;display:flex;gap:16px;flex-wrap:wrap">
      <span class="card num" style="padding:14px 22px;color:${CAR}">4,000 synthetic residents</span>
      <span class="card num" style="padding:14px 22px;color:${BUS}">real GTFS + 2021 Census</span>
      <span class="card num" style="padding:14px 22px;color:${GO}">Google 3D photoreal city</span>
      <span class="card num" style="padding:14px 22px;color:${GOOD}">live Claude agents</span>
    </div>`,

  '11_howitworks': `
    <div class="kicker">How it works</div>
    <h2>Plain English in, a city's response out</h2>
    <div class="grid" style="margin-top:52px">
      <div class="step"><span class="dot" style="background:${BUS}"></span><div style="font-size:30px">You type a policy: <span class="mono" style="color:#cfe6f1">"run the Dundas bus every 10 min and charge $10/day to park at the GO"</span></div></div>
      <div class="step"><span class="dot" style="background:${GO}"></span><div style="font-size:30px">Claude compiles it into structured model levers (headway, parking price, fares)</div></div>
      <div class="step"><span class="dot" style="background:${CAR}"></span><div style="font-size:30px">A calibrated multinomial-logit model re-decides how all 4,000 residents commute</div></div>
      <div class="step"><span class="dot" style="background:${BIKE}"></span><div style="font-size:30px">The 3D city recolours, CO<span style="font-size:.7em">2</span> rolls down, equity + cost update live</div></div>
      <div class="step"><span class="dot" style="background:${GOOD}"></span><div style="font-size:30px">Residents debate it in a Town Hall; an Autopilot agent optimises toward your goal</div></div>
    </div>`,

  '12_calibration': `
    <div class="kicker">Objective evidence</div>
    <h2>Calibrated to the 2021 Census</h2>
    <div class="sub" style="margin-top:18px">The model's baseline commute mode-share is fit to Statistics
      Canada's 2021 Census Profile for Oakville. It matches the real numbers to within 0.1%.</div>
    <table>
      <tr><th>Mode</th><th>Census target</th><th>Model output</th><th>Match</th></tr>
      <tr><td style="color:${CAR}">Car</td><td>88.3%</td><td>88.3%</td><td class="ok">exact</td></tr>
      <tr><td style="color:${BUS}">Local bus</td><td>4.4%</td><td>4.4%</td><td class="ok">exact</td></tr>
      <tr><td style="color:${GO}">GO rail</td><td>2.9%</td><td>2.9%</td><td class="ok">exact</td></tr>
      <tr><td style="color:${BIKE}">Bike</td><td>0.5%</td><td>0.5%</td><td class="ok">exact</td></tr>
      <tr><td style="color:#c9cdd6">Walk</td><td>3.8%</td><td>3.8%</td><td class="ok">exact</td></tr>
    </table>`,

  '13_architecture': `
    <div class="kicker">Under the hood</div>
    <h2>Simulation + LLM + photoreal 3D</h2>
    <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:48px">
      <div class="card"><div class="num" style="color:${CAR};font-size:19px;letter-spacing:.1em">SIMULATION ENGINE</div>
        <div style="font-size:25px;margin-top:14px;line-height:1.4">FastAPI + NumPy. Vectorised multinomial-logit mode choice over 4,000 residents, full run under 300 ms.</div></div>
      <div class="card"><div class="num" style="color:${GO};font-size:19px;letter-spacing:.1em">CLAUDE AGENTS</div>
        <div style="font-size:25px;margin-top:14px;line-height:1.4">Policy compiler, in-character residents, Town Hall debate, and a self-revising Autopilot planner.</div></div>
      <div class="card"><div class="num" style="color:${BUS};font-size:19px;letter-spacing:.1em">3D FRONTEND</div>
        <div style="font-size:25px;margin-top:14px;line-height:1.4">React + deck.gl over Google Photorealistic 3D Tiles. Thousands of commuters driving the real streets.</div></div>
      <div class="card"><div class="num" style="color:${BIKE};font-size:19px;letter-spacing:.1em">GPU ART PIPELINE</div>
        <div style="font-size:25px;margin-top:14px;line-height:1.4">ComfyUI FLUX on an Intel Arc GPU paints the environment + policy visuals locally. $0 of paid APIs.</div></div>
    </div>`,

  '14_cobenefit': `
    <div class="kicker">The number a city actually cares about</div>
    <h2>Every policy, as a co-benefit ledger</h2>
    <div class="sub" style="margin-top:20px">MODESHIFT does not just show tonnes of CO<span style="font-size:.7em">2</span>.
      It converts each shift out of cars into dollars a municipality can defend: health gains from active travel,
      avoided collision and congestion costs, and the annual cost or revenue of the policy itself.</div>
    <div style="display:flex;gap:40px;margin-top:70px">
      <div><div class="num" style="font-size:72px;color:${GOOD}">74,623</div><div style="color:#9aa6b2;font-size:22px;margin-top:6px">baseline commute tonnes CO<span style="font-size:.7em">2</span> / yr</div></div>
      <div><div class="num" style="font-size:72px;color:${BUS}">$ / tonne</div><div style="color:#9aa6b2;font-size:22px;margin-top:6px">cost-effectiveness of each plan</div></div>
      <div><div class="num" style="font-size:72px;color:${BIKE}">+ equity</div><div style="color:#9aa6b2;font-size:22px;margin-top:6px">who gains and loses, by income band</div></div>
    </div>`,

  '15_data': `
    <div class="kicker">Real data, cited in the app</div>
    <h2>Grounded in open Oakville data</h2>
    <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:48px">
      <div class="card"><div style="font-size:27px;color:${BUS}">Oakville Transit GTFS</div><div style="color:#9aa6b2;font-size:20px;margin-top:8px">Real routes, stops and headways drawn on the map.</div></div>
      <div class="card"><div style="font-size:27px;color:${GO}">StatCan 2021 Census (Oakville CSD)</div><div style="color:#9aa6b2;font-size:20px;margin-top:8px">Commute mode share, income, destinations.</div></div>
      <div class="card"><div style="font-size:27px;color:${BIKE}">GO Transit / Metrolinx stations</div><div style="color:#9aa6b2;font-size:20px;margin-top:8px">Real station coordinates for rail access.</div></div>
      <div class="card"><div style="font-size:27px;color:${CAR}">Emission factors (labelled estimates)</div><div style="color:#9aa6b2;font-size:20px;margin-top:8px">Per passenger-km, shown as estimates with sources.</div></div>
    </div>
    <div class="sub" style="margin-top:34px;font-size:22px">No real personal data exists anywhere in the system. Every resident is synthetic.</div>`,

  '16_env_projection': `
    <div class="kicker">AI-painted projection · ComfyUI FLUX on Intel Arc</div>
    <h2>Watch the air clear as emissions fall</h2>
    <div style="display:flex;gap:26px;margin-top:44px">
      <div style="flex:1"><img src="${img('env_before')}" style="width:100%;border-radius:16px;border:1px solid rgba(255,255,255,.1)"><div class="mono" style="margin-top:12px;color:#d88f7f;font-size:19px;letter-spacing:.14em">BEFORE · CAR-CHOKED</div></div>
      <div style="flex:1"><img src="${img('env_after')}" style="width:100%;border-radius:16px;border:1px solid rgba(255,255,255,.1)"><div class="mono" style="margin-top:12px;color:${GOOD};font-size:19px;letter-spacing:.14em">AFTER · GREENER CITY</div></div>
    </div>
    <div class="sub" style="margin-top:28px;font-size:22px">A separate panel crossfades between these states in real time, driven by the simulated CO<span style="font-size:.7em">2</span> change. Clearly labelled a projection, never presented as a photo.</div>`,

  '17_policy_sketches': `
    <div class="kicker">Hand-painted policy visuals · generated locally on GPU</div>
    <h2>Every policy gets its own sketch</h2>
    <div style="display:flex;gap:24px;margin-top:52px">
      ${['policy_parking', 'policy_bike', 'policy_bus', 'policy_go'].map((k, i) => `
        <div style="flex:1;background:#f5f2ea;border-radius:16px;overflow:hidden">
          <img src="${img(k)}" style="width:100%;display:block;padding:14px;background:#f5f2ea">
          <div style="padding:12px 16px;color:#171a1f;font-size:21px;font-weight:600;border-top:1px solid rgba(20,24,30,.1)">${['Price parking', 'Bike lanes', 'Better buses', 'More GO'][i]}</div>
        </div>`).join('')}
    </div>
    <div class="sub" style="margin-top:34px;font-size:22px">When a policy is applied, its illustration flashes over the city. Painted ahead of time with FLUX so the live demo is instant.</div>`,
};

const browser = await puppeteer.launch({
  executablePath: EDGE, headless: 'new',
  args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-web-security', `--window-size=${W},${H}`],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
page.setDefaultTimeout(60000);
for (const [name, inner] of Object.entries(CARDS)) {
  await page.setContent(shell(inner), { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.complete ? 0 : i.decode().catch(() => 0))));
  await new Promise((r) => setTimeout(r, 500));
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('card', name);
}
await browser.close();
console.log('CARDS DONE');
