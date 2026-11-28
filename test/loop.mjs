import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:4173/'); await page.waitForTimeout(600);
await page.tap('#startBtn', { force: true });
await page.evaluate(() => { const g = window.__game; g.god(); g.player.x = 3.2; g.player.z = 0; for (let i = 0; i < 12; i++) g.spawn(i % 3 ? 'grunt' : 'tank', (i % 4) * 0.6 - 0.9, Math.floor(i / 4) * 0.6 - 0.6); for (const e of g.list) e.speed = 0; });
// run a circle of radius ~3.2 around origin: input = tangent direction
await page.evaluate(() => { window.__circ = setInterval(() => { const g = window.__game, p = g.player; const a = Math.atan2(p.z, p.x); const r = Math.hypot(p.x, p.z); g.setInput(-Math.sin(a) + (3.2 - r) * 0.5 * Math.cos(a), Math.cos(a) + (3.2 - r) * 0.5 * Math.sin(a)); }, 30); });
let shot = false;
while (true) { await page.waitForTimeout(150); const st = await page.evaluate(() => ({ t: window.__game.t, l: window.__game.loops, s: window.__game.state }));
  if (st.s === 'levelup') { await page.waitForTimeout(400); await page.locator('.card').first().tap({ force: true }); }
  if (st.l > 0 && !shot) { shot = true; await page.waitForTimeout(120); await page.screenshot({ path: `${out}/L-mid.png` }); }
  if (st.t > 9) break; }
const r = await page.evaluate(() => ({ st: window.__game.state, loops: window.__game.loops, best: window.__game.bestLoop, kills: window.__game.kills, en: window.__game.enemies }));
await page.screenshot({ path: `${out}/L-end.png` });
console.log(JSON.stringify(r), 'ERR', JSON.stringify(errors));
await browser.close();
