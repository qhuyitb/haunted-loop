// evolution check: spawn portals, bug tiers, hero forms + relics
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
const page = await ctx.newPage(); const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/'); await page.waitForTimeout(1500);
await page.tap('#startBtn', { force: true }); await page.waitForTimeout(500);
await page.evaluate(() => { const g = window.__game; g.god(); for (let i = 0; i < 8; i++) g.spawn('grunt', Math.cos(i) * 5, Math.sin(i) * 5 - 3); });
await page.waitForTimeout(250);
await page.screenshot({ path: `${out}/e1-portals.png` });
const pickAll = async () => { for (let i = 0; i < 40; i++) { const st = await page.evaluate(() => window.__game.state); if (st !== 'levelup') return; await page.waitForTimeout(500); await page.mouse.click(200, 700); } };
// give XP for ~level 11 to trigger two hero forms, pick every card
for (let k = 0; k < 10; k++) { await page.evaluate(() => { const p = window.__game.player; p.xp = p.need; window.__game.gain?.(0); }); await page.waitForTimeout(300); await pickAll(); }
await page.evaluate(() => window.__game.skipTo(125));
await page.waitForTimeout(3000); await pickAll();
const s = await page.evaluate(() => ({ st: window.__game.state, lv: window.__game.level, tier: window.__game.tier, form: window.__game.form, relics: window.__game.relics, tiers: window.__game.list.map((e) => e.tier).slice(0, 12) }));
console.log(JSON.stringify(s));
await page.screenshot({ path: `${out}/e2-evolved.png` });
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
