import { readFileSync, writeFileSync } from 'node:fs';

const port = process.env.CDP_PORT ?? '9223';
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = targets.find(t => t.type === 'page' && t.url.startsWith('app://'));
if (!page) { console.error('no page', targets); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r));
let id = 0;
const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails));
  return r.result?.result?.value;
}

const [cmd, a, b, c] = process.argv.slice(2);
try {
  if (cmd === 'eval' || cmd === 'evalfile') {
    const src = cmd === 'eval' ? a : readFileSync(a, 'utf8');
    const v = await evaluate(src);
    console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1));
  } else if (cmd === 'type') {
    for (const ch of a) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, unmodifiedText: ch, key: ch });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
      await new Promise(r => setTimeout(r, 40));
    }
    console.log('typed');
  } else if (cmd === 'key') {
    const keys = { Escape: 27, Enter: 13, Tab: 9, ArrowDown: 40, ArrowUp: 38, Backspace: 8 };
    const mods = Number(b ?? 0);
    const base = { key: a, code: a, windowsVirtualKeyCode: keys[a] ?? a.toUpperCase().charCodeAt(0), modifiers: mods };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base, ...(a === 'Enter' ? { text: '\r' } : {}) });
    if (a === 'Enter') await send('Input.dispatchKeyEvent', { type: 'char', ...base, text: '\r' });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
    console.log('key', a);
  } else if (cmd === 'click' || cmd === 'hover') {
    const rect = await evaluate(`const el = [...document.querySelectorAll(${JSON.stringify(a)})].find(e => e.offsetParent !== null || e.getClientRects().length); if (!el) return null; const r = el.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2};`);
    if (!rect) throw new Error('selector not found: ' + a);
    const button = b ?? 'left';
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.x, y: rect.y });
    if (cmd === 'click') {
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button, clickCount: 1, modifiers: Number(c ?? 0) });
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button, clickCount: 1, modifiers: Number(c ?? 0) });
    }
    console.log(cmd, rect);
  } else if (cmd === 'shot') {
    await send('Emulation.setDeviceMetricsOverride', { width: Number(process.env.SHOT_W ?? 1440), height: Number(process.env.SHOT_H ?? 900), deviceScaleFactor: 2, mobile: false });
    await new Promise(r => setTimeout(r, 400));
    let clip;
    if (b && b.startsWith('@')) {
      const [x, y, width, height] = b.slice(1).split(',').map(Number);
      clip = { x, y, width, height, scale: 1 };
    } else if (b) {
      const pad = Number(c ?? 0);
      const rect = await evaluate(`const el = document.querySelector(${JSON.stringify(b)}); if (!el) return null; const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height};`);
      if (!rect) throw new Error('selector not found: ' + b);
      const x = Math.max(0, rect.x - pad), y = Math.max(0, rect.y - pad);
      clip = { x, y, width: rect.w + 2 * pad, height: rect.h + 2 * pad, scale: 1 };
    }
    const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip } : {}) });
    if (!r.result) throw new Error(JSON.stringify(r));
    writeFileSync(a, Buffer.from(r.result.data, 'base64'));
    console.log('saved', a);
  } else if (cmd === 'raw') {
    const r = await send(a, b ? JSON.parse(b) : {});
    console.log(JSON.stringify(r));
  } else {
    throw new Error('commande inconnue : ' + cmd);
  }
} catch (e) { console.error(e.message); process.exitCode = 1; }
ws.close();
