// Measures the app on the phone after `npm run phone:debug`. It sends no taps.
//   node scripts/ui/phone.mjs idle | start [add-food|barcode|weigh-in] | film [add-food|...] out.png
//   or: import { connect, start } and run JavaScript in the page with `app.run('return ...')`
import { execFileSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ADB = join(process.env.ANDROID_HOME ?? join(homedir(), 'Android/Sdk'), 'platform-tools/adb');
const APP = 'app.joule.tracker';
const PORT = 9377;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const adb = (...args) => execFileSync(ADB, args, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
export const home = () => adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
export const stop = () => adb('shell', 'am', 'force-stop', APP);

/** Opens the app, or a shortcut with the flags of the launcher */
export const start = (shortcut) =>
  shortcut
    ? adb('shell', 'am', 'start', '-W', '-f', '0x10008000', '-a', 'android.intent.action.VIEW',
        '-d', `joule://shortcut/${shortcut}`, '-n', `${APP}/.ShortcutActivity`)
    : adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);

export async function connect() {
  const pid = adb('shell', 'pidof', APP).trim();
  adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
  const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
  const ws = new WebSocket(pages.find((p) => p.url.startsWith('https://localhost')).webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  const waiting = new Map();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m.result ?? m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      waiting.set(++id, r);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const run = async (code) => {
    const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
    return r.result?.value;
  };
  const close = () => {
    ws.close();
    adb('forward', '--remove', `tcp:${PORT}`);
  };
  return { send, run, close };
}

/** Load of the app's process, in percent of one processor */
export const cpu = (seconds = 5) =>
  Math.round(
    Number(
      adb('shell', `P=$(pidof ${APP}); t() { awk '{print $14+$15}' /proc/$P/stat; }; a=$(t); sleep ${seconds}; echo $(($(t)-a))`)
    ) / seconds
  );

async function idle() {
  start();
  await sleep(3000);
  const app = await connect();
  const moving = await app.run(
    `return document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? 'script').join(', ')`
  );
  app.close();
  await sleep(500);
  console.log(`running animations: ${moving || 'none'}\nopen: ${cpu()}% of one processor`);
  home();
  await sleep(2000);
  console.log(`in the background: ${cpu()}%`);
}

/** Milliseconds from the shortcut to each step that the app writes to the log */
async function times(shortcut) {
  for (const mode of ['closed', 'running', 'running']) {
    if (mode === 'closed') stop();
    else home();
    await sleep(1500);
    adb('logcat', '-c');
    adb('shell', 'log -t JoulePerf tap');
    start(shortcut);
    await sleep(3200);
    const steps = adb('logcat', '-d', '-v', 'epoch', '-s', 'JoulePerf')
      .split('\n')
      .map((l) => /([0-9.]+) .*JoulePerf: (.+?)(?: \+\d+)?$/.exec(l.trim()))
      .filter(Boolean);
    const zero = Number(steps[0][1]);
    console.log(mode, steps.slice(1).map((m) => `${m[2]} ${Math.round((m[1] - zero) * 1000)}`).join(' | '));
  }
  home();
}

/** The first second after the shortcut as one picture, 30 frames. Needs ffmpeg. */
async function film(shortcut, out) {
  const clip = join(tmpdir(), `joule-${process.pid}.mp4`);
  home();
  await sleep(1500);
  const recorder = spawn(ADB, ['shell', 'screenrecord --size 540x1170 --time-limit 3 /sdcard/joule-film.mp4'], { stdio: 'ignore' });
  const done = new Promise((r) => recorder.on('exit', r));
  await sleep(1000);
  start(shortcut);
  await done;
  adb('pull', '/sdcard/joule-film.mp4', clip);
  adb('shell', 'rm', '/sdcard/joule-film.mp4');
  const filter = "fps=30,select='gte(t,0.8)',scale=130:-1,tile=15x2";
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', clip, '-vf', filter, '-frames:v', '1', out]);
  rmSync(clip);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what, shortcut = 'add-food', out = 'film.png'] = process.argv.slice(2);
  if (what === 'idle') await idle();
  else if (what === 'start') await times(shortcut);
  else if (what === 'film') await film(shortcut, out);
  else console.log('usage: node scripts/ui/phone.mjs idle | start [shortcut] | film [shortcut] [out.png]');
}
