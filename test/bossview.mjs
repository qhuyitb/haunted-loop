// boss entrance is on screen (camera intro) + monster skill icons
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/'); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 });
await page.tap('#startBtn', { force: true }); await page.waitForTimeout(300);
await page.evaluate(() => { const g = window.__game; g.god(); ['wolf', 'skeleton', 'grunt', 'snake', 'knight', 'runner'].forEach((ty, i) => { const a = i; g.spawn(ty, Math.cos(a) * 5, Math.sin(a) * 5); }); });
for (let i = 0; i < 5; i++) { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/v-skills${i}.png` }); }
for (const [i, a] of [[0, 0], [1, 1], [2, 2]].entries()) {
  await page.evaluate((n) => { const g = window.__game; if (n) g.warp(n); g.skipTo(g.t + 69.5); }, a[1]);
  for (let k = 0; k < 20 && (await page.evaluate(() => window.__game.state)) === 'levelup'; k++) { await page.waitForTimeout(400); await page.mouse.click(200, 700); }
  await page.waitForTimeout(1400); await page.screenshot({ path: `${out}/v-boss${a[1]}.png` }); await page.waitForTimeout(1200); await page.screenshot({ path: `${out}/v-boss${a[1]}b.png` });
  await page.evaluate(() => window.__game.killBoss());
  await page.waitForTimeout(1500);
  for (let k = 0; k < 20 && (await page.evaluate(() => window.__game.state)) === 'levelup'; k++) { await page.waitForTimeout(400); await page.mouse.click(200, 700); }
  if (a[1] === 2) break;
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
