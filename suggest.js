// Chiki XR suggestions: a box that sends a suggestion to Shawn's "Chiki XR Suggestions" Google Sheet,
// one tab per app (a new app gets its own tab the first time someone writes in).
// Use: <script src="../suggest.js" data-app="App Name" data-button></script>
//   data-app     the app's name, as on its launcher card (the Sheet tab name)
//   data-button  also show a small "Suggest" button in the bottom-right corner (apps without their own spot for it)
// From code: ChikiSuggest.open('App Name') opens the box; ChikiSuggest.ready says whether sending is set up.
// The Sheet is written by a Google Apps Script web app (tools/suggestions-apps-script.gs); its address goes in URL below.
(() => {
  const URL = '';   // the Apps Script web app address (https://script.google.com/macros/s/…/exec)
  const me = document.currentScript, APP = (me && me.dataset.app) || document.title || 'Unknown app';
  const KEY = 'chikiSuggest.sent';
  const sentLog = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter((t) => Date.now() - t < 864e5); } catch (e) { return []; } };
  const device = () => { const u = navigator.userAgent; return /OculusBrowser|Quest/i.test(u) ? 'Quest' : /iPad|Tablet/i.test(u) ? 'Tablet' : /iPhone|Android.*Mobile/i.test(u) ? 'Phone' : 'Computer'; };

  async function send(text, app = APP) {
    text = String(text || '').trim().slice(0, 1000);
    if (text.length < 3) return { ok: false, why: 'Write a few words first' };
    if (!URL) return { ok: false, why: 'Suggestions aren’t switched on yet' };
    const log = sentLog();
    if (log.length >= 10) return { ok: false, why: 'That’s plenty for today, thank you! Try again tomorrow' };
    if (log.length && Date.now() - log[log.length - 1] < 20000) return { ok: false, why: 'One moment before the next one' };
    try {
      await fetch(URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ app, text, device: device(), version: document.lastModified || '', website: '' }) });
      log.push(Date.now()); try { localStorage.setItem(KEY, JSON.stringify(log)); } catch (e) { /* fine */ }
      return { ok: true };
    } catch (e) { return { ok: false, why: 'Couldn’t send it. Are you online?' }; }
  }

  let box = null;
  function open(app = APP) {
    if (box) { box.remove(); box = null; }
    const css = 'font:600 16px system-ui,sans-serif;color:#0b0b0b;';
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(11,11,11,.45);' + css;
    box.innerHTML = `<div style="background:#fff;border:4px solid #0b0b0b;border-radius:18px;box-shadow:8px 8px 0 #0b0b0b;padding:18px;width:min(480px,92vw);box-sizing:border-box">
      <div style="font:900 22px system-ui,sans-serif;margin-bottom:6px">Suggest something</div>
      <div style="margin-bottom:10px;color:#444;font-weight:500">What would make ${app.replace(/[<>&]/g, '')} better? Shawn reads every one.</div>
      <textarea maxlength="1000" rows="5" style="width:100%;box-sizing:border-box;border:3px solid #0b0b0b;border-radius:12px;padding:10px;${css}font-weight:500;resize:vertical"></textarea>
      <input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
      <div class="msg" style="min-height:22px;margin:8px 0;color:#E8212B"></div>
      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button data-k="x" style="${css}padding:10px 16px;border:3px solid #0b0b0b;border-radius:12px;background:#fff;cursor:pointer">Close</button>
        <button data-k="go" style="${css}font-weight:800;padding:10px 18px;border:3px solid #0b0b0b;border-radius:12px;background:#FFD400;cursor:pointer">Send</button>
      </div></div>`;
    document.body.appendChild(box);
    const ta = box.querySelector('textarea'), msg = box.querySelector('.msg'), go = box.querySelector('[data-k=go]');
    const close = () => { if (box) { box.remove(); box = null; } };
    box.addEventListener('pointerdown', (e) => { if (e.target === box) close(); });
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    box.addEventListener('keyup', (e) => e.stopPropagation());
    box.querySelector('[data-k=x]').onclick = close;
    go.onclick = async () => {
      if (box.querySelector('[name=website]').value) return close();   // a bot filled the hidden box
      go.disabled = true; msg.style.color = '#444'; msg.textContent = 'Sending…';
      const r = await send(ta.value, app); go.disabled = false;
      if (r.ok) { msg.style.color = '#19B34A'; msg.textContent = 'Sent. Thank you!'; ta.value = ''; setTimeout(close, 1400); }
      else { msg.style.color = '#E8212B'; msg.textContent = r.why; }
    };
    setTimeout(() => ta.focus(), 30);
  }

  window.ChikiSuggest = { open, send, get ready() { return !!URL; }, app: APP };
  if (me && me.hasAttribute('data-button') && URL) addEventListener('DOMContentLoaded', () => {
    const b = document.createElement('button'); b.textContent = '💡 Suggest';
    b.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:9000;font:800 15px system-ui,sans-serif;padding:9px 14px;border:3px solid #0b0b0b;border-radius:14px;background:#FFD400;color:#0b0b0b;box-shadow:4px 4px 0 #0b0b0b;cursor:pointer';
    b.onclick = () => open(); document.body.appendChild(b);
  });
})();
