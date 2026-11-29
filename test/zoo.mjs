// every enemy type on screen: screenshots + no console errors
import { chromium, devices } from 'playwright';
const out = process.argv[2];
const browser = await chromium.launch({ executablePath: process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1254/chrome-headless-shell-linux64/chrome-headless-shell', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:4173/?z=' + (process.argv[4] || 1)); await page.waitForFunction(() => document.getElementById('startBtn').textContent === 'PLAY', null, { timeout: 60000 });
await page.tap('#startBtn', { force: true }); await page.waitForTimeout(300);
const types = process.argv[3] ? process.argv[3].split(',') : ['grunt', 'runner', 'snake', 'bat', 'ghost', 'wolf', 'skeleton', 'knight', 'shaman', 'bull', 'splitter', 'eraser'];
await page.evaluate(([types, R0]) => { const g = window.__game; g.god(); g.zoom(+(new URLSearchParams(location.search).get('z') || 1)); types.forEach((ty, i) => { const a = i / types.length * 6.28; g.spawn(ty, Math.cos(a) * R0, Math.sin(a) * R0 - 1.5); }); setInterval(() => g.power('freeze'), 2500); }, [types, +(process.argv[5] || 5.5)]);
for (let i = 1; i <= 3; i++) { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/z${i}.png` }); }
console.log(JSON.stringify(await page.evaluate(() => ({ en: window.__game.enemies, k: window.__game.kills, fps: Math.round(window.__fps) }))));
console.log('ERRORS', JSON.stringify(errors));
await browser.close();
