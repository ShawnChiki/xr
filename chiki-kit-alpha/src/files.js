// =====================================================================================================
// FILES: My designs (several named saves, each with a little picture), kept in this browser (IndexedDB), and
// Lock design so nothing changes by accident. Like Sanuk Site's Files library. A saved design is sceneData()
// (the same data as undo, autosave and project files) plus its name, time, picture and lock.
// =====================================================================================================
const FILES = { list: [], imgs: new Map(), cur: null, delArm: null, delT: 0, ready: false, mem: new Map() };
let filesDB = null;
function filesOpenDB() {
  if (filesDB) return filesDB;
  filesDB = new Promise((res) => {
    try { const r = indexedDB.open(APP.key + '.files', 1); r.onupgradeneeded = () => r.result.createObjectStore('designs', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }
    catch (e) { res(null); }   // no IndexedDB here: designs live only until the page closes
  });
  return filesDB;
}
async function filesTx(mode, fn) {
  const db = await filesOpenDB();
  if (!db) return fn(null);
  return new Promise((res) => { const tx = db.transaction('designs', mode), st = tx.objectStore('designs'), r = fn(st); tx.oncomplete = () => res(r && r.result); tx.onerror = () => res(null); });
}
async function filesRefresh() {
  const all = (await filesTx('readonly', (st) => (st ? st.getAll() : null))) || [...FILES.mem.values()];
  FILES.list = all.filter((d) => !String(d.id).startsWith('tl:')).map((d) => ({ id: d.id, name: d.name, at: d.at, thumb: d.thumb, lock: !!d.lock })).sort((a, b) => b.at - a.at);
  for (const d of FILES.list) if (d.thumb && !FILES.imgs.has(d.id + d.at)) { const im = new Image(); im.onload = () => dirtyAll(); im.src = d.thumb; FILES.imgs.set(d.id + d.at, im); }
  FILES.ready = true; dirtyAll();
}
async function filesThumb() {   // a small JPEG of the 3D view
  try { const b = await pictureBlob(); if (!b) return null; const bm = await createImageBitmap(b), W = 360, H = 225, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), k = Math.max(W / bm.width, H / bm.height); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(bm, (W - bm.width * k) / 2, (H - bm.height * k) / 2, bm.width * k, bm.height * k);
    return cv.toDataURL('image/jpeg', 0.8); } catch (e) { return null; }
}
async function filesSave(asNew) {
  if (sceneEmpty() && clayEmpty()) return toast('Nothing to save yet');
  const old = !asNew && FILES.cur && FILES.list.find((d) => d.id === FILES.cur);
  const n = FILES.list.length + 1, id = old ? old.id : Date.now().toString(36), name = old ? old.name : `Design ${n}`;
  const rec = { id, name, at: Date.now(), thumb: await filesThumb(), lock: !!S.lockDesign, data: JSON.parse(JSON.stringify(sceneData({ imgs: true }))) };
  const ok = await filesTx('readwrite', (st) => (st ? st.put(rec) : FILES.mem.set(id, rec)));
  FILES.cur = id; if (TL.key !== id) tlSaveAs(id); await filesRefresh(); toast(ok === null && filesDB ? 'Could not save here' : `Saved: ${name}`); buzz(0.4, 25);
}
async function filesOpenOne(id) {
  const d = await filesTx('readonly', (st) => (st ? st.get(id) : null)) || FILES.mem.get(id); if (!d || !d.data) return toast('That design is missing');
  filesLoading = true; beginEdit(); applyScene(d.data); FILES.cur = id; changed(); filesLoading = false; tlLoad(id);
  set('lockDesign', !!d.lock); toast(`Opened: ${d.name}${d.lock ? ' (locked)' : ''}`); buzz(0.4, 25);
}
async function filesDelete(id) {
  if (FILES.delArm !== id || performance.now() > FILES.delT) { FILES.delArm = id; FILES.delT = performance.now() + 3000; toast('Tap Delete again to delete it'); setTimeout(dirtyAll, 3100); dirtyAll(); return; }
  FILES.delArm = null; await filesTx('readwrite', (st) => (st ? st.delete(id) : FILES.mem.delete(id))); if (FILES.cur === id) FILES.cur = null; await filesRefresh(); toast('Deleted');
}
async function filesRename(id) {
  const d0 = FILES.list.find((d) => d.id === id); if (!d0) return; const name = (prompt('Name this design', d0.name) || '').trim().slice(0, 40); if (!name) return;
  const d = await filesTx('readonly', (st) => (st ? st.get(id) : null)) || FILES.mem.get(id); if (!d) return; d.name = name;
  await filesTx('readwrite', (st) => (st ? st.put(d) : FILES.mem.set(id, d))); await filesRefresh();
}
async function filesSetLock(v) {   // the lock travels with the saved design
  if (!FILES.cur) return; const d = await filesTx('readonly', (st) => (st ? st.get(FILES.cur) : null)) || FILES.mem.get(FILES.cur); if (!d || !!d.lock === !!v) return;
  d.lock = !!v; await filesTx('readwrite', (st) => (st ? st.put(d) : FILES.mem.set(d.id, d))); filesRefresh();
}
onSet.lockDesign = (v) => filesSetLock(v);
// Lock design: any edit that starts while it's on is put straight back (undo's snapshot), with a note
var filesLoading = false, lockPending = false;   // (var: undo and changed() ask before this part has run)
function lockBlocks() { if (!S.lockDesign || filesLoading) return false; toast('This design is locked: Files › Lock design'); buzz(0.3, 40); return true; }
const filesWhen = (t) => { const d = new Date(t), now = new Date(); return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }); };
function filesPage(L) {
  if (!FILES.ready) filesRefresh();
  const cur = FILES.cur && FILES.list.find((d) => d.id === FILES.cur);
  L.section('This design');
  L.text(cur ? cur.name : 'Not saved yet', { size: 30, weight: 800, after: 6 });
  L.buttons([{ label: cur ? 'Save' : 'Save it', icon: 'save', kind: 'primary', on: () => filesSave(false) }, { label: 'Save as new', icon: 'copy', on: () => filesSave(true) }], 70, 12, 170);
  if (cur && !inXR) L.buttons([{ label: 'Rename', icon: 'pen', on: () => filesRename(cur.id) }, { label: FILES.delArm === cur.id && performance.now() < FILES.delT ? 'Tap again' : 'Delete', icon: 'x', kind: FILES.delArm === cur.id && performance.now() < FILES.delT ? 'danger' : undefined, on: () => filesDelete(cur.id) }], 62, 12, 170);
  else if (cur) L.buttons([{ label: FILES.delArm === cur.id && performance.now() < FILES.delT ? 'Tap again to delete' : 'Delete it', icon: 'x', kind: FILES.delArm === cur.id && performance.now() < FILES.delT ? 'danger' : undefined, on: () => filesDelete(cur.id) }], 62, 12, 200);
  L.settings('files');
  L.section('My designs');
  if (!FILES.list.length) L.text('Designs you save show here with a picture. Tap one to open it (Undo brings back what was here).', { size: 22, col: '#444' });
  else L.cards(FILES.list.map((d) => ({ img: FILES.imgs.get(d.id + d.at), label: d.name + (d.lock ? ' 🔒' : ''), sub: filesWhen(d.at), active: d.id === FILES.cur, on: () => filesOpenOne(d.id) })), inXR ? 2 : 2);
  L.help('Saved in this browser on this device. To move a design to another device, use Export › Project, or link the devices on Players.');
}
