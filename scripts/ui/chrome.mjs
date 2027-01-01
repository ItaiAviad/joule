// Drives the app in headless Chrome over the DevTools protocol, with sample data. No dependencies.
//   const app = await open({ width: 390, height: 844 });
//   await app.tap('Body'); await app.shot('out.png'); await app.close();
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { fillSampleData } from './sample.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const CHROME = process.env.CHROME ?? 'google-chrome';

/** One dev server for every page that is opened; `APP_URL` uses a running one instead */
let server;
async function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL;
  server ??= createServer({ root: ROOT, server: { port: 0, hmr: false, watch: null }, logLevel: 'error' }).then((s) => s.listen());
  return (await server).resolvedUrls.local[0];
}

export async function open({ width = 390, height = 844, scale = 2, touch = true, data = true, flags = [] } = {}) {
  const url = await appUrl();
  const profile = mkdtempSync(join(tmpdir(), 'joule-chrome-'));
  const chrome = spawn(
    CHROME,
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
      '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...flags, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );
  const port = await new Promise((resolve, reject) => {
    let log = '';
    chrome.on('error', reject);
    chrome.stderr.on('data', (d) => {
      log += d;
      const m = /127\.0\.0\.1:(\d+)/.exec(log);
      if (m) resolve(m[1]);
    });
  });
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));

  const waiting = new Map();
  const errors = [];
  let id = 0;
  ws.onmessage = ({ data: raw }) => {
    const m = JSON.parse(raw);
    if (m.id) {
      waiting.get(m.id)?.(m.result ?? m);
      waiting.delete(m.id);
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      waiting.set(++id, r);
      ws.send(JSON.stringify({ id, method, params }));
    });

  /** Runs code in the page; `return` gives a value back */
  const run = async (code) => {
    const r = await send('Runtime.evaluate', {
      expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true,
    });
    if (r.exceptionDetails) errors.push(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const load = async () => {
    await send('Page.navigate', { url });
    for (let i = 0; i < 100 && !(await run(`return Boolean(document.querySelector('nav'))`)); i++) await sleep(100);
    await sleep(900);
  };
  await load();
  if (data) {
    await run(`await (${fillSampleData})()`);
    await sleep(900); // the start-up copy is written a moment later
    await load();
  }

  /** Box and center of the visible control with this label, placeholder or first words; scrolls to it */
  const find = (name) =>
    run(`const name=${JSON.stringify(name)};
      const seen=(el)=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        if(!r.width||x<0||x>innerWidth||y<0||y>innerHeight)return;
        const top=document.elementFromPoint(x,y);
        return top&&(el.contains(top)||top.contains(el))?{x,y,width:r.width,height:r.height}:undefined};
      const all=[...document.querySelectorAll('button,input,label,[role=switch]')]
        .filter((el)=>el.ariaLabel===name||el.placeholder===name||el.innerText?.trim().startsWith(name));
      for(const el of all.toReversed()){const at=seen(el);if(at)return at}
      for(const el of all.toReversed()){
        el.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
        await new Promise((r)=>setTimeout(r,80));
        const at=seen(el);if(at)return at}`);
  const finger = (type, x, y) =>
    send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const press = async (x, y, hold = 30) => {
    if (touch) {
      await finger('touchStart', x, y);
      await sleep(hold);
      return finger('touchEnd');
    }
    const at = { x, y, button: 'left', clickCount: 1 };
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
    await sleep(hold);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
  };

  return {
    run, send, find, finger, press, errors,
    /** Presses a control by its name, then waits for the motion to end */
    tap: async (name, { wait = 450, hold } = {}) => {
      const at = await find(name);
      if (!at) throw new Error(`"${name}" is not on screen`);
      await press(at.x, at.y, hold);
      await sleep(wait);
    },
    swipe: async (x0, y0, x1, y1, steps = 10) => {
      await finger('touchStart', x0, y0);
      for (let i = 1; i <= steps; i++) {
        await finger('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
        await sleep(12);
      }
      await finger('touchEnd');
    },
    type: (text) => send('Input.insertText', { text }),
    /** Value of an expression on the store, `s` */
    store: (expr) =>
      run(`const {useAppStore}=await import('/src/store/useAppStore.ts');const s=useAppStore.getState();return ${expr}`),
    back: async (wait = 400) => {
      await run('window.__jouleHandleBack?.()');
      await sleep(wait);
    },
    shot: async (file, options = {}) => {
      const { data: image } = await send('Page.captureScreenshot', options);
      writeFileSync(file, Buffer.from(image, 'base64'));
    },
    close: async () => {
      ws.close();
      const gone = new Promise((r) => chrome.on('exit', r));
      chrome.kill();
      await gone;
      await sleep(200); // its helpers still write for a moment
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}

export const closeServer = async () => (await server)?.close();
