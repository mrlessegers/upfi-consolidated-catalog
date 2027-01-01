/**
 * UPFI Consolidated Catalog: Google Apps Script backend.
 *
 * One web app, bound to a Google Sheet ("UPFI Catalog Admin"), does two jobs:
 *
 *  1. Cataloger sign-in and saving. Catalogers sign in on the website with Google.
 *     The site sends their Google ID token here; this script checks it, checks the
 *     e-mail against the "Catalogers" tab, and only then commits the new record to
 *     the GitHub repository with the archive's own GitHub token (kept in Script
 *     properties, never sent to browsers).
 *
 *  2. Access requests. The public Request Access form posts here; each request is
 *     added to the "Requests" tab (and optionally e-mailed).
 *
 * Setup: see docs/catalog-backend.md in the repository.
 *
 * Script properties (Project settings > Script properties):
 *   GITHUB_TOKEN      fine-grained token, Contents: Read and write on the catalog repo only
 *   GOOGLE_CLIENT_ID  OAuth client ID (Web application) used by the website's Google button
 *   NOTIFY_EMAIL      optional; gets an e-mail for each access request
 *   SHEET_ID          only if the script is not bound to the sheet (the ID from the sheet's URL)
 */

var REPO = 'mrlessegers/upfi-consolidated-catalog';
var BRANCH = 'main';
var DATA_PATH = '_data/upfi-catalog.csv';
var OBJECTS_PATH = 'objects';
var CATALOGERS_TAB = 'Catalogers';
var REQUESTS_TAB = 'Requests';
var REQUEST_FIELDS = ['submitted', 'reference', 'request_type', 'name', 'email', 'affiliation',
  'role', 'items', 'preferred_dates', 'purpose', 'agree', 'page'];
var MAX_FILE_BYTES = 20 * 1024 * 1024;

/* ---------------- entry points ---------------- */

function doGet() {
  return ContentService.createTextOutput('UPFI catalog backend is running.');
}

function doPost(e) {
  var type = (e.postData && e.postData.type) || '';
  if (type.indexOf('application/x-www-form-urlencoded') === 0 || type.indexOf('multipart/form-data') === 0) {
    return accessRequest_(e.parameter || {});
  }
  var out;
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');
    var user = verifyUser_(body.idToken);
    if (body.action === 'whoami') {
      out = { ok: true, user: user };
    } else if (body.action === 'save') {
      out = saveRecord_(user, body);
    } else if (body.action === 'getRecord') {
      out = getRecord_(String(body.objectid || ''));
    } else if (body.action === 'update') {
      out = updateRecord_(user, body);
    } else if (ADMIN_ACTIONS[body.action]) {
      if (user.role !== 'Administrator') throw httpError_(403, 'Only administrators can do this.');
      out = ADMIN_ACTIONS[body.action](user, body);
    } else {
      throw httpError_(400, 'Unknown action.');
    }
  } catch (err) {
    out = { ok: false, status: err.status || 500, error: err.message || String(err) };
    if (err.duplicate) out.duplicate = err.duplicate;
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* Run once from the editor after pasting the script: creates the tabs. */
function setup() {
  var ss = ss_();
  var c = ss.getSheetByName(CATALOGERS_TAB) || ss.insertSheet(CATALOGERS_TAB);
  if (c.getLastRow() === 0) {
    c.appendRow(['email', 'name', 'role', 'active', 'notes']);
    c.appendRow([Session.getActiveUser().getEmail() || 'you@example.com', 'Catalog administrator', 'Administrator', true, 'Edit or add rows to give access']);
    c.setFrozenRows(1);
    c.getRange('D2:D500').insertCheckboxes();
  }
  var r = ss.getSheetByName(REQUESTS_TAB) || ss.insertSheet(REQUESTS_TAB);
  if (r.getLastRow() === 0) {
    r.appendRow(REQUEST_FIELDS.concat(['status', 'staff notes']));
    r.setFrozenRows(1);
  }
}

/* The admin sheet: the sheet this script is bound to, or SHEET_ID (script property) for a standalone script. */
function ss_() {
  var id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw httpError_(500, 'No admin sheet: open the script from the Google Sheet (Extensions > Apps Script) or set SHEET_ID.');
  return ss;
}

/* ---------------- who is signed in ---------------- */

function httpError_(status, msg) { var e = new Error(msg); e.status = status; return e; }

function verifyUser_(idToken) {
  if (!idToken) throw httpError_(401, 'Please sign in.');
  var clientId = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
  if (!clientId) throw httpError_(500, 'GOOGLE_CLIENT_ID is not set in the script properties.');
  var cache = CacheService.getScriptCache(), key = 'tok:' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)).slice(0, 40);
  var info = cache.get(key);
  if (info) { info = JSON.parse(info); } else {
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) throw httpError_(401, 'Your sign-in has expired. Please sign in again.');
    info = JSON.parse(res.getContentText());
    cache.put(key, JSON.stringify(info), 300);
  }
  if (info.aud !== clientId) throw httpError_(401, 'This sign-in was not made for the UPFI catalog.');
  if (String(info.email_verified) !== 'true') throw httpError_(401, 'Your Google e-mail address is not verified.');
  if (Number(info.exp) * 1000 < Date.now()) throw httpError_(401, 'Your sign-in has expired. Please sign in again.');

  var email = String(info.email || '').toLowerCase();
  var row = catalogers_().filter(function (c) { return c.email === email; })[0];
  if (!row) throw httpError_(403, email + ' is not on the catalogers list. Ask the catalog administrator to add this address.');
  return { email: email, name: row.name || info.name || email, picture: info.picture || '', role: row.role || 'Cataloger' };
}

function catalogers_() {
  var cache = CacheService.getScriptCache(), hit = cache.get('catalogers');
  if (hit) return JSON.parse(hit);
  var sh = ss_().getSheetByName(CATALOGERS_TAB);
  if (!sh) { setup(); sh = ss_().getSheetByName(CATALOGERS_TAB); }   // first use: create the tabs
  if (!sh || sh.getLastRow() < 2) return [];
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues();
  var list = vals.filter(function (v) { return v[0] && v[3] !== false && String(v[3]).toLowerCase() !== 'false'; })
    .map(function (v) { return { email: String(v[0]).trim().toLowerCase(), name: String(v[1] || ''), role: /admin/i.test(v[2]) ? 'Administrator' : 'Cataloger' }; });
  cache.put('catalogers', JSON.stringify(list), 60);   // edits to the tab apply within a minute
  return list;
}

/* ---------------- GitHub ---------------- */

function gh_(method, path, payload, accept) {
  var token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw httpError_(500, 'GITHUB_TOKEN is not set in the script properties.');
  var opt = {
    method: method, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + token, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  };
  if (payload) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(payload); }
  var res = UrlFetchApp.fetch('https://api.github.com' + path, opt), code = res.getResponseCode();
  var text = res.getContentText('UTF-8');
  if (code >= 300) {
    var msg = text; try { msg = JSON.parse(text).message; } catch (e) {}
    throw httpError_(code, 'GitHub: ' + msg);
  }
  return accept && accept.indexOf('raw') > -1 ? text : (text ? JSON.parse(text) : null);
}
function contentsPath_(p) { return '/repos/' + REPO + '/contents/' + p.split('/').map(encodeURIComponent).join('/'); }

function loadCatalog_() {
  var dir = DATA_PATH.split('/').slice(0, -1).join('/'), name = DATA_PATH.split('/').pop();
  var entry = (gh_('get', contentsPath_(dir) + '?ref=' + BRANCH) || []).filter(function (f) { return f.name === name; })[0];
  if (!entry) throw httpError_(500, 'Could not find ' + DATA_PATH + ' in ' + REPO + '.');
  var text = gh_('get', '/repos/' + REPO + '/git/blobs/' + entry.sha, null, 'application/vnd.github.raw+json');
  return { sha: entry.sha, text: text, rows: parseCSV_(text) };
}

/* ---------------- CSV (RFC 4180) ---------------- */

function parseCSV_(text) {
  var rows = [], row = [], field = '', i = 0, q = false, c;
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  while (i < text.length) {
    c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i += 2; continue; } q = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { q = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\r') { i++; continue; }
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
    field += c; i++;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}
function csvField_(v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

/* ---------------- saving a record ---------------- */

function saveRecord_(user, body) {
  var prefix = String(body.prefix || ''), moduleKey = String(body.module || ''), rec = body.record || {};
  if (!/^[a-z]{2}$/.test(prefix) || !/^[a-z]+$/.test(moduleKey)) throw httpError_(400, 'Unknown format module.');
  if (!rec.title) throw httpError_(400, 'A title is required.');
  var file = body.file;
  if (file && file.b64 && file.b64.length * 0.75 > MAX_FILE_BYTES) throw httpError_(400, 'That file is larger than 20 MB.');

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw httpError_(503, 'Another record is being saved. Try again in a moment.');
  try {
    for (var attempt = 1; ; attempt++) {
      try { return saveOnce_(user, body, prefix, moduleKey, rec, file); }
      catch (err) { if ((err.status === 409 || err.status === 422) && !err.duplicate && attempt < 3) continue; throw err; }
    }
  } finally { lock.releaseLock(); }
}

function saveOnce_(user, body, prefix, moduleKey, values, file) {
  var cat = loadCatalog_(), header = cat.rows[0];
  var oi = header.indexOf('objectid'), ii = header.indexOf('identifier'), ti = header.indexOf('title');

  if (values.identifier && !body.allowDuplicate) {
    var want = String(values.identifier).trim().toLowerCase();
    for (var r = 1; r < cat.rows.length; r++) {
      if (String(cat.rows[r][ii] || '').trim().toLowerCase() === want) {
        var e = httpError_(409, 'Accession number ' + values.identifier + ' is already used by ' + cat.rows[r][oi] + ' (' + cat.rows[r][ti] + ').');
        e.duplicate = { objectid: cat.rows[r][oi], title: cat.rows[r][ti] };
        throw e;
      }
    }
  }
  var max = 0, re = new RegExp('^' + prefix + '(\\d+)$');
  for (var k = 1; k < cat.rows.length; k++) { var m = re.exec(cat.rows[k][oi] || ''); if (m) max = Math.max(max, parseInt(m[1], 10)); }
  var objectid = prefix + ('00000' + (max + 1)).slice(-5);

  var rec = {};
  Object.keys(values).forEach(function (f) { rec[f] = String(values[f] == null ? '' : values[f]).slice(0, 20000); });
  rec.objectid = objectid;
  rec.module = moduleKey;
  var hist = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd') + ' (Record created - ' + user.name + ', ' + user.email + ')';
  rec.record_history = rec.record_history ? rec.record_history + '; ' + hist : hist;

  if (file && file.b64) {
    var ext = String(file.name || 'bin').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    rec.filename = objectid + '.' + ext;
    rec.format = file.type || rec.format || 'application/octet-stream';
    gh_('put', contentsPath_(OBJECTS_PATH + '/' + rec.filename), {
      message: 'Catalog: add media for ' + objectid + ' (' + user.email + ')', content: file.b64, branch: BRANCH
    });
  }

  var text = cat.text;
  if (text.length && text[text.length - 1] !== '\n') text += '\n';
  text += header.map(function (h) { return csvField_(rec[h]); }).join(',') + '\n';
  var res = gh_('put', contentsPath_(DATA_PATH), {
    message: 'Catalog: add ' + objectid + ' ' + String(rec.title).slice(0, 60) + ' [' + String(body.label || moduleKey) + '] by ' + user.email,
    content: Utilities.base64Encode(text, Utilities.Charset.UTF_8),
    sha: cat.sha, branch: BRANCH
  });
  return { ok: true, objectid: objectid, filename: rec.filename || '', commitUrl: res && res.commit ? res.commit.html_url : '' };
}

/* ---------------- editing a record ---------------- */

/* Fields the website may not overwrite: the server keeps them. */
var LOCKED_FIELDS = ['objectid', 'module', 'record_history'];

/* A short fingerprint of a CSV row, so an edit can tell if someone else saved the record meanwhile. */
function rowRev_(row) {
  var s = row.join('\u0001'), h = 5381;
  for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36) + '-' + s.length.toString(36);
}
function findRow_(cat, objectid) {
  var oi = cat.rows[0].indexOf('objectid');
  for (var r = 1; r < cat.rows.length; r++) if (cat.rows[r][oi] === objectid) return r;
  return -1;
}
function getRecord_(objectid) {
  if (!/^[a-z]{2}\d+$/.test(objectid)) throw httpError_(400, 'That is not a record number.');
  var cat = loadCatalog_(), r = findRow_(cat, objectid);
  if (r < 0) throw httpError_(404, 'Record ' + objectid + ' is not in the catalog.');
  var rec = {}, header = cat.rows[0];
  header.forEach(function (h, j) { rec[h] = cat.rows[r][j] || ''; });
  return { ok: true, record: rec, rev: rowRev_(cat.rows[r]) };
}

function updateRecord_(user, body) {
  var objectid = String(body.objectid || '');
  if (!/^[a-z]{2}\d+$/.test(objectid)) throw httpError_(400, 'That is not a record number.');
  if (!body.record || !body.record.title) throw httpError_(400, 'A title is required.');
  var file = body.file;
  if (file && file.b64 && file.b64.length * 0.75 > MAX_FILE_BYTES) throw httpError_(400, 'That file is larger than 20 MB.');
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw httpError_(503, 'Another record is being saved. Try again in a moment.');
  try {
    for (var attempt = 1; ; attempt++) {
      try { return updateOnce_(user, body, objectid, file); }
      catch (err) { if ((err.status === 409 || err.status === 422) && !err.duplicate && !err.conflict && attempt < 3) continue; throw err; }
    }
  } finally { lock.releaseLock(); }
}

function updateOnce_(user, body, objectid, file) {
  var cat = loadCatalog_(), header = cat.rows[0], r = findRow_(cat, objectid);
  if (r < 0) throw httpError_(404, 'Record ' + objectid + ' is not in the catalog.');
  var row = cat.rows[r];
  while (row.length < header.length) row.push('');
  if (body.rev && body.rev !== rowRev_(cat.rows[r])) {
    var c = httpError_(409, 'Someone saved this record after you opened it. Reload the page to see their changes, then edit again.');
    c.conflict = true; throw c;
  }
  var values = body.record, ii = header.indexOf('identifier'), oi = header.indexOf('objectid'), ti = header.indexOf('title');
  if (values.identifier && !body.allowDuplicate) {
    var want = String(values.identifier).trim().toLowerCase();
    for (var k = 1; k < cat.rows.length; k++) {
      if (k !== r && String(cat.rows[k][ii] || '').trim().toLowerCase() === want) {
        var e = httpError_(409, 'Accession number ' + values.identifier + ' is already used by ' + cat.rows[k][oi] + ' (' + cat.rows[k][ti] + ').');
        e.duplicate = { objectid: cat.rows[k][oi], title: cat.rows[k][ti] };
        throw e;
      }
    }
  }
  var changed = [];
  Object.keys(values).forEach(function (f) {
    var j = header.indexOf(f);
    if (j < 0 || LOCKED_FIELDS.indexOf(f) > -1) return;
    var v = String(values[f] == null ? '' : values[f]).slice(0, 20000);
    if (row[j] !== v) { row[j] = v; changed.push(f); }
  });

  if (file && file.b64) {
    var ext = String(file.name || 'bin').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
    var fname = objectid + '.' + ext, path = OBJECTS_PATH + '/' + fname, put = { message: 'Catalog: replace media for ' + objectid + ' (' + user.email + ')', content: file.b64, branch: BRANCH };
    try { put.sha = gh_('get', contentsPath_(path) + '?ref=' + BRANCH).sha; } catch (x) { if (x.status !== 404) throw x; }
    gh_('put', contentsPath_(path), put);
    row[header.indexOf('filename')] = fname;
    row[header.indexOf('format')] = file.type || 'application/octet-stream';
    changed.push('media');
  }
  if (!changed.length) return { ok: true, objectid: objectid, unchanged: true, commitUrl: '' };

  var hi = header.indexOf('record_history');
  var hist = Utilities.formatDate(new Date(), 'Asia/Manila', 'yyyy-MM-dd') + ' (Record edited - ' + user.name + ', ' + user.email + ')';
  if (hi > -1) row[hi] = row[hi] ? row[hi] + '; ' + hist : hist;

  var text = cat.rows.map(function (rw) { return rw.map(csvField_).join(','); }).join('\n') + '\n';
  var res = gh_('put', contentsPath_(DATA_PATH), {
    message: 'Catalog: edit ' + objectid + ' ' + String(row[ti]).slice(0, 60) + ' (' + changed.slice(0, 8).join(', ') + (changed.length > 8 ? ', …' : '') + ') by ' + user.email,
    content: Utilities.base64Encode(text, Utilities.Charset.UTF_8),
    sha: cat.sha, branch: BRANCH
  });
  return { ok: true, objectid: objectid, changed: changed, commitUrl: res && res.commit ? res.commit.html_url : '' };
}

/* ---------------- admin: catalogers and access requests ---------------- */

var ADMIN_ACTIONS = {
  listCatalogers: function () { return { ok: true, catalogers: catalogerRows_() }; },
  saveCataloger: function (user, b) { return saveCataloger_(user, b.cataloger || {}); },
  removeCataloger: function (user, b) { return removeCataloger_(user, String(b.email || '').toLowerCase()); },
  listRequests: function () { return { ok: true, requests: requestRows_() }; },
  updateRequest: function (user, b) { return updateRequest_(user, b); },
  getSettings: function () { return { ok: true, request_access: loadSettings_().on }; },
  setRequestAccess: function (user, b) { return setRequestAccess_(user, b); },
  listHidden: function () { return { ok: true, hidden: loadHidden_().list }; },
  setCollectionHidden: function (user, b) { return setCollectionHidden_(user, b); }
};

/* ---------------- site settings (_data/site-settings.yml) ---------------- */

var SETTINGS_PATH = '_data/site-settings.yml';

function loadSettings_() {
  var f = gh_('get', contentsPath_(SETTINGS_PATH) + '?ref=' + BRANCH);
  var text = Utilities.newBlob(Utilities.base64Decode(f.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  return { sha: f.sha, on: !/^request_access:\s*false/m.test(text) };
}

function setRequestAccess_(user, b) {
  var on = !!b.enabled, cur = loadSettings_();
  var yml = '# Site-wide switches. Managed from Admin > Site settings.\nrequest_access: ' + (on ? 'true' : 'false') + '\n';
  gh_('put', contentsPath_(SETTINGS_PATH), {
    message: 'Request Access turned ' + (on ? 'on' : 'off') + ' (by ' + user.email + ')',
    content: Utilities.base64Encode(Utilities.newBlob(yml).getBytes()), sha: cur.sha, branch: BRANCH
  });
  return { ok: true, request_access: on };
}

/* ---------------- hidden collections (_data/hidden-collections.yml) ---------------- */

var HIDDEN_PATH = '_data/hidden-collections.yml';

function loadHidden_() {
  var f = gh_('get', contentsPath_(HIDDEN_PATH) + '?ref=' + BRANCH);
  var text = Utilities.newBlob(Utilities.base64Decode(f.content.replace(/\n/g, ''))).getDataAsString('UTF-8');
  var list = [], m = text.match(/^hidden:\s*\[(.*)\]/m);
  if (m) { list = m[1].split(',').map(function (x) { return x.replace(/["'\s]/g, ''); }).filter(String); }
  else { (text.match(/^\s*-\s*([a-z]+)/gm) || []).forEach(function (l) { list.push(l.replace(/[-\s]/g, '')); }); }
  return { sha: f.sha, list: list };
}

function setCollectionHidden_(user, b) {
  var key = String(b.key || '');
  if (!/^[a-z]+$/.test(key)) throw httpError_(400, 'Unknown collection.');
  var cur = loadHidden_(), list = cur.list.filter(function (k) { return k !== key; });
  if (b.hidden) list.push(key);
  list.sort();
  var yml = '# Collections (format modules) hidden from public view.\n' +
    '# Managed from Admin > Collections; edit by hand only if needed. Keys are from catalog-modules.yml.\n' +
    'hidden: [' + list.join(', ') + ']\n';
  gh_('put', contentsPath_(HIDDEN_PATH), {
    message: (b.hidden ? 'Hide' : 'Show') + ' collection ' + key + ' (by ' + user.email + ')',
    content: Utilities.base64Encode(Utilities.newBlob(yml).getBytes()), sha: cur.sha, branch: BRANCH
  });
  return { ok: true, hidden: list };
}
var REQUEST_STATUSES = ['new', 'in review', 'approved', 'scheduled', 'declined', 'done'];

function catalogersSheet_() {
  var sh = ss_().getSheetByName(CATALOGERS_TAB);
  if (!sh) { setup(); sh = ss_().getSheetByName(CATALOGERS_TAB); }
  return sh;
}
function catalogerRows_() {
  var sh = catalogersSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 5).getValues().map(function (v, i) {
    return { row: i + 2, email: String(v[0]).trim().toLowerCase(), name: String(v[1] || ''), role: /admin/i.test(v[2]) ? 'Administrator' : 'Cataloger',
      active: !(v[3] === false || String(v[3]).toLowerCase() === 'false'), notes: String(v[4] || '') };
  }).filter(function (c) { return c.email; });
}
function saveCataloger_(user, c) {
  var email = String(c.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError_(400, 'Enter a valid e-mail address.');
  var role = c.role === 'Administrator' ? 'Administrator' : 'Cataloger', active = c.active !== false;
  if (email === user.email && (role !== 'Administrator' || !active)) throw httpError_(400, 'You cannot remove your own administrator access.');
  var clean = function (v) { return String(v || '').replace(/^([=+\-@])/, "'$1").slice(0, 200); };
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var sh = catalogersSheet_(), hit = catalogerRows_().filter(function (r) { return r.email === email; })[0];
    var values = [[email, clean(c.name), role, active, clean(c.notes)]];
    if (hit) sh.getRange(hit.row, 1, 1, 5).setValues(values);
    else { sh.appendRow(values[0]); sh.getRange(sh.getLastRow(), 4).insertCheckboxes().setValue(active); }
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove('catalogers');
  return { ok: true, catalogers: catalogerRows_() };
}
function removeCataloger_(user, email) {
  if (email === user.email) throw httpError_(400, 'You cannot remove yourself.');
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var hit = catalogerRows_().filter(function (r) { return r.email === email; })[0];
    if (!hit) throw httpError_(404, email + ' is not on the list.');
    catalogersSheet_().deleteRow(hit.row);
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove('catalogers');
  return { ok: true, catalogers: catalogerRows_() };
}
function requestsSheet_() {
  var ss = ss_(), sh = ss.getSheetByName(REQUESTS_TAB);
  if (!sh) { setup(); sh = ss.getSheetByName(REQUESTS_TAB); }
  return sh;
}
function requestRows_() {
  var sh = requestsSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return [];
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var start = Math.max(2, sh.getLastRow() - 299);   // the latest 300
  return sh.getRange(start, 1, sh.getLastRow() - start + 1, head.length).getDisplayValues().map(function (v, i) {
    var o = { row: start + i }; head.forEach(function (h, j) { o[h] = v[j]; }); return o;
  }).reverse();
}
function updateRequest_(user, b) {
  var sh = requestsSheet_(), row = Number(b.row);
  if (!(row >= 2 && row <= sh.getLastRow())) throw httpError_(400, 'Unknown request.');
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  if (String(sh.getRange(row, head.indexOf('reference') + 1).getValue()) !== String(b.reference || '')) throw httpError_(409, 'The sheet changed. Reload and try again.');
  var si = head.indexOf('status'), ni = head.indexOf('staff notes');
  if (b.status != null && si > -1) {
    if (REQUEST_STATUSES.indexOf(b.status) === -1) throw httpError_(400, 'Unknown status.');
    sh.getRange(row, si + 1).setValue(b.status);
  }
  if (b.notes != null && ni > -1) sh.getRange(row, ni + 1).setValue(String(b.notes).replace(/^([=+\-@])/, "'$1").slice(0, 5000));
  return { ok: true };
}

/* ---------------- access requests (public form) ---------------- */

function accessRequest_(p) {
  try { if (!loadSettings_().on) return ContentService.createTextOutput('Requests are closed.'); } catch (e) {}
  var ss = ss_();
  var sheet = ss.getSheetByName(REQUESTS_TAB) || ss.insertSheet(REQUESTS_TAB);
  if (sheet.getLastRow() === 0) { sheet.appendRow(REQUEST_FIELDS.concat(['status', 'staff notes'])); sheet.setFrozenRows(1); }
  // Prefix "=" "+" "-" "@" so spreadsheet formulas cannot be injected from the public form.
  var row = REQUEST_FIELDS.map(function (f) { return String(p[f] || '').replace(/^([=+\-@])/, "'$1").slice(0, 5000); });
  sheet.appendRow(row.concat(['new', '']));
  var notify = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL');
  if (notify) {
    MailApp.sendEmail(notify, 'UPFI access request ' + (p.reference || ''),
      REQUEST_FIELDS.map(function (f) { return f + ': ' + (p[f] || ''); }).join('\n'));
  }
  return ContentService.createTextOutput('ok');
}
