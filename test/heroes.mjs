// shop: buy + select each hero, play: weapon evolution (LV 5/10/15) + dash skill, screenshots
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/');
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('gold', 5000); });
await page.reload(); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 });
await page.tap('#shopBtn', { force: true }); await page.waitForTimeout(300);
await page.tap('[data-upg="hp"]', { force: true }); await page.tap('[data-upg="dmg"]', { force: true });
await page.screenshot({ path: `${out}/h-shop.png` });
const pickAll = async () => { for (let i = 0; i < 40; i++) { if ((await page.evaluate(() => window.__game.state)) !== 'levelup') return; await page.waitForTimeout(450); await page.mouse.click(200, 700); } };
for (const id of ['rogue', 'knight', 'barbarian', 'mage']) {
  if (!(await page.locator('#shop').isVisible())) { await page.tap('#shopBtn2', { force: true }); await page.waitForTimeout(200); }
  await page.tap(`[data-hero="${id}"]`, { force: true }); await page.waitForTimeout(1500);
  await page.tap('#shopBack', { force: true }); await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/h-${id}-menu.png` });
  await page.tap(await page.locator('#menu').isVisible() ? '#startBtn' : '#retryBtn', { force: true }); await page.waitForTimeout(400);
  await page.evaluate(() => { const g = window.__game; g.god(); g.zoom(0.55); });
  for (let k = 0; k < 16; k++) { await page.evaluate(() => { const p = window.__game.player; p.xp = p.need; window.__game.gain(0); }); await page.waitForTimeout(150); await pickAll(); }
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 10; i++) g.spawn('skeleton', Math.cos(i) * 3.5, Math.sin(i) * 3.5); });
  await page.waitForTimeout(900);
  await page.evaluate(() => window.__game.setHold(true)); await page.waitForTimeout(1700);
  await page.evaluate(() => window.__game.setHold(false)); await page.waitForTimeout(350);
  await page.screenshot({ path: `${out}/h-${id}-skill.png` });
  const s = await page.evaluate(() => ({ st: window.__game.state, lv: window.__game.level, form: window.__game.form, k: window.__game.kills }));
  console.log(id, JSON.stringify(s));
  await page.evaluate(() => { window.__game.player.maxHp = 1; window.__game.player.hp = 0.1; window.__game.player.inv = 0; window.__game.hurt?.(); });
  await page.evaluate(() => window.__game.die());
  await page.waitForFunction(() => window.__game.state === 'over', null, { timeout: 15000 });
}
console.log('gold left', await page.evaluate(() => localStorage.getItem('gold')), 'heroes', await page.evaluate(() => localStorage.getItem('heroes')));
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
