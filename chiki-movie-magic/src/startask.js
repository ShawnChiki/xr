/* ---------------- opening the app on a computer: carry on, or start blank ----------------
   Asked before the last world is read, so choosing blank never waits for a heavy one. Not on phones or in the headset's browser, not when there's nothing
   saved, not right after the app's own Update. localStorage cmm.start = 'last': don't ask (APP › Settings turns it back on). */
let startWait = false;   // the question is up: nothing is loaded yet, so nothing may save
const onPC = () => !PHONE && !/OculusBrowser|Quest|Android|iPhone|iPad/i.test(navigator.userAgent) && matchMedia('(pointer:fine)').matches;
const startAsks = () => { try { return localStorage.getItem('cmm.start') !== 'last'; } catch(e){ return true; } };
function setStartAsks(on){ try { on ? localStorage.removeItem('cmm.start') : localStorage.setItem('cmm.start', 'last'); } catch(e){} }
function startSkips(){ let go = false; try { go = !!sessionStorage.getItem('cmm.cont'); sessionStorage.removeItem('cmm.cont'); } catch(e){} return go || !onPC() || !startAsks(); }
function startWhen(t){ if (!t) return ''; const d = new Date(t), day = x => new Date(x).toDateString(), at = d.toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'}); return day(t) === day(Date.now()) ? 'today, '+at : day(t) === day(Date.now() - 864e5) ? 'yesterday, '+at : d.toLocaleDateString('en-US', {month:'short', day:'numeric'})+', '+at; }
function startAsk(w){   // → 'last' | 'blank'
  return new Promise(done => { startWait = true; const el = document.createElement('div'); el.id = 'startask';
    el.innerHTML = '<div class="sa"><button id="saLast"><b>▶ Keep going</b><span></span><i></i></button><button id="saNew"><b>＋ Blank new world</b><i>your other worlds stay saved</i></button><label><input type="checkbox" id="saNo"> Always open my last world, don’t ask</label></div>';
    el.querySelector('#saLast span').textContent = w.name || 'My world'; el.querySelector('#saLast i').textContent = w.saved ? 'saved '+startWhen(w.saved) : ''; document.body.appendChild(el);
    const go = k => { removeEventListener('keydown', key, true); setStartAsks(!el.querySelector('#saNo').checked); el.remove(); startWait = false; done(k); };
    const key = e => { const k = e.key.toLowerCase(), on = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : ''; e.stopPropagation(); if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === 'n') go('blank'); else if (k === 'escape' || k === 'enter' && on !== 'saNew' && on !== 'saNo'){ e.preventDefault(); go('last'); } };
    addEventListener('keydown', key, true); el.querySelector('#saLast').onclick = () => go('last'); el.querySelector('#saNew').onclick = () => go('blank'); el.querySelector('#saLast').focus(); }); }
function startBlank(){   // not listed or saved until you make something in it
  state.worldId = Math.max(0, ...worldList.map(w => w.id)) + 1; state.worldGid = null; newScene('empty'); sceneDirty = false; }
