import { chromium, devices } from 'playwright';
const out = process.argv[2], secs = +(process.argv[3] || 200);
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/b0-menu.png` });
await page.tap('#startBtn', { force: true });
// one-button bot (rotating arrow): pick a wanted direction (circle the swarm, flee contact), hold while the arrow points close to it
await page.evaluate(() => { let ang = 0, holding = false; setInterval(() => {
  const g = window.__game, p = g.player; let fx = 0, fz = 0, cx = 0, cz = 0, n = 0;
  for (const e of g.list) { const dx = p.x - e.x, dz = p.z - e.z, d2 = dx * dx + dz * dz + 0.1; if (d2 < 6) { fx += dx / d2 * 2; fz += dz / d2 * 2; } if (d2 < 100) { cx += e.x; cz += e.z; n++; } }
  ang += 0.08;
  let mx = Math.cos(ang) + fx * 0.8, mz = Math.sin(ang) + fz * 0.8;
  if (n) { mx += (cx / n - p.x) * 0.03; mz += (cz / n - p.z) * 0.03; }
  mx += -p.x * 0.02; mz += -p.z * 0.02;
  let d = Math.atan2(mx, mz) - g.aim; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  holding = holding ? d < 1.2 : d < 0.35; g.setHold(holding);
}, 50); });
const start = Date.now(); let shot = 0;
while ((Date.now() - start) / 1000 < secs) {
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => ({ st: window.__game.state, t: +window.__game.t.toFixed(1), hp: Math.round(window.__game.player.hp), lv: window.__game.level, k: window.__game.kills, loops: window.__game.loops, best: window.__game.bestLoop, en: window.__game.enemies, fps: Math.round(window.__fps) }));
  if (s.st === 'scratch') { await page.tap('#revealBtn', { force: true }); await page.waitForTimeout(300); await page.tap('#collectBtn', { force: true }); }
  if (s.st === 'levelup') { await page.waitForTimeout(400); const n = await page.locator('.card').count(); await page.waitForTimeout(Math.random() * 1500); await page.mouse.click(200, 400); }
  if (Math.floor(s.t / 20) > shot) { shot = Math.floor(s.t / 20); console.log(JSON.stringify(s)); if (shot % 3 === 0) await page.screenshot({ path: `${out}/b-${s.t}.png` }); }
  if (s.st === 'over') { console.log('OVER', JSON.stringify(s)); await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/b-over.png` }); break; }
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
