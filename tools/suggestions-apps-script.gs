// Chiki XR Suggestions: Google Apps Script for the "Chiki XR Suggestions" Sheet.
// Setup (once): open the Sheet › Extensions › Apps Script, replace everything with this file, Save,
// then Deploy › New deployment › type "Web app" › Execute as: Me › Who has access: Anyone › Deploy, and allow it.
// Copy the Web app URL (ends in /exec) into URL at the top of suggest.js.
// Each app writes to the tab with its name; a new app gets a new tab copied from the first one.

const MAX_LEN = 1000;
const PER_APP_PER_10_MIN = 30;   // more than this from one app in 10 minutes is ignored (spam)
const PER_6_HOURS = 400;         // and more than this across all apps in 6 hours

function doPost(e) {
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (d.website) return reply('ok');                                     // a bot filled the hidden box
    const app = String(d.app || '').replace(/[^\p{L}\p{N} &.'\-]/gu, '').trim().slice(0, 60);
    const text = String(d.text || '').trim().slice(0, MAX_LEN);
    if (!app || text.length < 3) return reply('empty');

    const cache = CacheService.getScriptCache();
    const kApp = 'app:' + app, nApp = Number(cache.get(kApp) || 0);
    const kAll = 'all', nAll = Number(cache.get(kAll) || 0);
    if (nApp >= PER_APP_PER_10_MIN || nAll >= PER_6_HOURS) return reply('busy');
    cache.put(kApp, String(nApp + 1), 600);
    cache.put(kAll, String(nAll + 1), 21600);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      let sh = ss.getSheetByName(app);
      if (!sh) {
        const first = ss.getSheets()[0];
        sh = ss.insertSheet(app, ss.getSheets().length, { template: first });
        if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, sh.getMaxColumns()).clearContent();
      }
      const safe = (s) => (/^[=+\-@]/.test(s) ? "'" + s : s);   // never run anything typed in as a formula
      sh.appendRow([new Date(), safe(text), safe(String(d.device || '').slice(0, 40)), safe(String(d.version || '').slice(0, 40))]);
    } finally {
      lock.releaseLock();
    }
    return reply('ok');
  } catch (err) {
    return reply('error');
  }
}

function doGet() { return reply('Chiki XR suggestions are on'); }

function reply(s) {
  return ContentService.createTextOutput(JSON.stringify({ result: s })).setMimeType(ContentService.MimeType.JSON);
}
