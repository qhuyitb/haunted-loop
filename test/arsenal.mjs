import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/'); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 }); await page.waitForTimeout(500); await page.screenshot({ path: out + '/A0-menu.png' });
await page.tap('#startBtn', { force: true });
await page.evaluate(() => {
  const g = window.__game; g.god();
  for (const id of ['boom', 'boom', 'missile', 'missile', 'fire', 'mine', 'orbit', 'chain']) g.upgrade(id);
  const types = ['grunt', 'runner', 'tank', 'dasher', 'spitter', 'eraser', 'splitter', 'elite'];
  types.forEach((ty, i) => { for (let k = 0; k < 3; k++) { const a = i * 0.8 + k * 0.2; g.spawn(ty, Math.cos(a) * (6 + k), Math.sin(a) * (6 + k)); } });
  let ang = 0; setInterval(() => { ang += 0.05 * 1.6; g.setInput(Math.cos(ang), Math.sin(ang)); }, 50);
});
let shots = 0;
while (true) {
  await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({ t: window.__game.t, st: window.__game.state, k: window.__game.kills, en: window.__game.enemies }));
  if (s.st === 'levelup') { await page.waitForTimeout(400); await page.locator('.card').first().tap({ force: true }); }
  if (s.t > 3 * (shots + 1) && shots < 3) { shots++; await page.screenshot({ path: `${out}/A${shots}.png` }); }
  if (s.t > 12) { console.log(JSON.stringify(s)); break; }
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
