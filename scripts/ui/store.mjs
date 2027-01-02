// Pictures for the store listing, with sample data: `node scripts/ui/store.mjs` writes store/graphics
import { readFileSync } from 'node:fs';
import { open, sleep } from './chrome.mjs';

const OUT = 'store/graphics';
const app = await open({ width: 432, height: 768, scale: 2.5 });
const shot = async (name) => {
  await sleep(700);
  await app.shot(`${OUT}/${name}.png`);
};
await shot('1-log');
await app.tap('Nutrients');
await shot('2-nutrients');
await app.back(700);
await app.tap('Quick action');
await shot('3-add-food');
await app.back(700);
await app.tap('Body');
await shot('4-body');
await app.tap('Recipes');
await shot('5-recipes');

/** Draws a page of its own over the app */
const draw = async (name, width, height, body) => {
  await app.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await app.run(`const d=document.createElement('div');d.innerHTML=${JSON.stringify(body)};d.style.cssText='position:fixed;inset:0;z-index:99999';
    document.documentElement.append(d);await Promise.all([...d.querySelectorAll('img')].map((i)=>i.decode()))`);
  await shot(name);
};
// Google cuts the corners itself
const icon = readFileSync('public/icon.svg', 'utf8').replace('clip-path="url(#squircle)"', '').replace(/<use .*>/, '');
await draw('icon-512', 512, 512, `<div style="position:fixed;inset:0">${icon}</div>`);
const phone = (name, x, y) =>
  `<img src="data:image/png;base64,${readFileSync(`${OUT}/${name}.png`).toString('base64')}" style="position:absolute;left:${x}px;top:${y}px;width:236px;border-radius:26px;border:5px solid #2a2f3d;box-shadow:0 20px 60px #000a">`;
await draw('feature', 1024, 500, `<div style="position:fixed;inset:0;overflow:hidden;background:radial-gradient(circle at 25% 20%,#2b2547,#161a25 60%);color:#fff;font-family:Inter Variable,Inter,sans-serif">
  <div style="position:absolute;left:64px;top:128px;width:92px">${readFileSync('public/icon.svg', 'utf8')}</div>
  <div style="position:absolute;left:64px;top:236px;font-size:64px;font-weight:700">Joule</div>
  <div style="position:absolute;left:66px;top:322px;font-size:25px;line-height:1.35;color:#c9cbd6">Calories, macros and weight.<br>Fast, offline, no account.</div>
  ${phone('1-log', 508, 56)}${phone('4-body', 760, 120)}</div>`);
console.log(app.errors.length ? app.errors : 'ok');
await app.close();
process.exit(0);
