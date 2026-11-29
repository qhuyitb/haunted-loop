// bounty meter -> scratch ticket: scratch by dragging, prize applied, back to play
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/'); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 });
await page.tap('#startBtn', { force: true }); await page.waitForTimeout(300);
for (let round = 0; round < 3; round++) {
  await page.evaluate(() => { window.__game.god(); window.__game.ticket(); });
  await page.waitForFunction(() => window.__game.state === 'scratch', null, { timeout: 10000 });
  await page.waitForTimeout(300);
  if (round === 0) await page.screenshot({ path: `${out}/s0-ticket.png` });
  const b = await page.locator('#foil').boundingBox();
  await page.mouse.move(b.x + 5, b.y + 5); await page.mouse.down();
  for (let y = 10; y < b.height; y += 22) for (const x of [10, b.width - 10]) await page.mouse.move(b.x + x, b.y + y, { steps: 6 });
  await page.mouse.up();
  const rev = await page.evaluate(() => ({ rev: window.__game.scratch.revealed, prize: window.__game.scratch.prize.text, cells: window.__game.scratch.cells.join('') }));
  if (round === 0) await page.screenshot({ path: `${out}/s1-revealed.png` });
  await page.tap('#collectBtn', { force: true }); await page.waitForTimeout(400);
  console.log(JSON.stringify({ ...rev, st: await page.evaluate(() => window.__game.state), gold: await page.evaluate(() => window.__game.gold) }));
  for (let i = 0; i < 10 && (await page.evaluate(() => window.__game.state)) === 'levelup'; i++) { await page.waitForTimeout(500); await page.mouse.click(200, 700); }
}
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
