import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'] });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto('http://localhost:4173/');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/1-menu.png` });
await page.tap('#startBtn', { force: true });
await page.evaluate(() => window.__game.god());
// simulate a finger drag in circles
const box = await page.locator('#game').boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height * 0.7;
const cdp = await ctx.newCDPSession(page);
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
await touch('touchStart', cx, cy);
for (let i = 0; i < 60; i++) { const a = i / 10; await touch('touchMove', cx + Math.cos(a) * 50, cy + Math.sin(a) * 50); await page.waitForTimeout(60); }
await page.screenshot({ path: `${out}/2-play.png` });
await touch('touchEnd');
const s1 = await page.evaluate(() => ({ st: window.__game.state, t: window.__game.t, en: window.__game.enemies, lv: window.__game.level, fps: window.__fps, p: window.__game.player }));
console.log('after drag', JSON.stringify(s1));
// pick level-up cards whenever they appear, skip to boss
await page.evaluate(() => window.__game.skipTo(170));
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(500);
  const st = await page.evaluate(() => window.__game.state);
  if (st === 'levelup') { await page.waitForTimeout(400); await page.locator('.card').first().tap({ force: true }); }
  if (i === 25) await page.screenshot({ path: `${out}/3-boss.png` });
}
const s2 = await page.evaluate(() => ({ st: window.__game.state, t: window.__game.t, en: window.__game.enemies, lv: window.__game.level, fps: window.__fps }));
console.log('boss phase', JSON.stringify(s2));
await page.evaluate(() => { window.__game.player.hp = 1; window.__game.player.maxHp = 100; });
await page.waitForTimeout(5000);
await page.screenshot({ path: `${out}/4-end.png` });
console.log('end state', await page.evaluate(() => window.__game.state));
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
