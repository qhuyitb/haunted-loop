// area flow: boss -> key -> gate -> next area (x2), screenshots of each area + time-of-day drift
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/'); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 });
await page.screenshot({ path: `${out}/a-menu.png` });
await page.tap('#startBtn', { force: true }); await page.waitForTimeout(300);
await page.evaluate(() => window.__game.god());
const st = () => page.evaluate(() => ({ st: window.__game.state, t: +window.__game.t.toFixed(1), area: window.__game.area, gate: window.__game.gateOpen, keys: window.__game.gems.filter((g) => g.kind === 'key').length, en: window.__game.enemies }));
const pickAll = async () => { for (let i = 0; i < 30; i++) { if ((await page.evaluate(() => window.__game.state)) !== 'levelup') return; await page.waitForTimeout(500); await page.mouse.click(200, 700); } };
for (let a = 0; a < 3; a++) {
  await page.waitForTimeout(1500); await pickAll();
  await page.screenshot({ path: `${out}/a${a}-start.png` });
  await page.evaluate(() => window.__game.skipTo(window.__game.t + 69)); await page.waitForTimeout(1500); await pickAll();
  await page.screenshot({ path: `${out}/a${a}-boss.png` });
  if (a === 2) break;
  await page.evaluate(() => window.__game.killBoss()); await page.waitForTimeout(1200); await pickAll();
  console.log('after boss', JSON.stringify(await st()));
  await page.evaluate(() => { const k = window.__game.gems.find((g) => g.kind === 'key'); const p = window.__game.player; if (k) { p.x = k.x; p.z = k.z; } });
  await page.waitForTimeout(800); await pickAll();
  console.log('key taken', JSON.stringify(await st()));
  await page.screenshot({ path: `${out}/a${a}-gate.png` });
  await page.evaluate(() => window.__game.toGate()); await page.waitForTimeout(1500); await pickAll();
  console.log('warped', JSON.stringify(await st()));
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
