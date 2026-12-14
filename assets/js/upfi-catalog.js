/*
 * UPFI catalog: cataloger sign-in and saving for a static CollectionBuilder site.
 *
 * Catalogers sign in with Google (Google Identity Services). The Google ID token
 * is sent to the catalog's Google Apps Script web app (apps-script/Code.gs), which
 * checks the e-mail against the Catalogers list in the admin Google Sheet and then
 * commits the new record to GitHub with the archive's own token. No GitHub account
 * or token is needed in the browser. Setup: docs/catalog-backend.md.
 */
(function () {
  "use strict";
  var cfg = window.UPFI_CONFIG || {};
  var SESSION_KEY = "upfiCatalogerSession";

  /* ---------------- CSV (RFC 4180) ---------------- */
  function parseCSV(text) {
    var rows = [], row = [], field = "", i = 0, q = false, c;
    if (text.charCodeAt(0) === 0xfeff) { text = text.slice(1); }
    while (i < text.length) {
      c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          q = false; i++; continue;
        }
        field += c; i++; continue;
      }
      if (c === '"') { q = true; i++; continue; }
      if (c === ",") { row.push(field); field = ""; i++; continue; }
      if (c === "\r") { i++; continue; }
      if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; i++; continue; }
      field += c; i++;
    }
    if (field !== "" || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  function csvField(v) {
    v = v == null ? "" : String(v);
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function csvRow(header, obj) {
    return header.map(function (h) { return csvField(obj[h]); }).join(",");
  }
  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(",")[1]); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(file);
    });
  }
  function mimeFromName(name) {
    var ext = (name.split(".").pop() || "").toLowerCase();
    return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
      tif: "image/tiff", tiff: "image/tiff", pdf: "application/pdf", mp3: "audio/mpeg", mp4: "video/mp4",
      m4v: "video/mp4", webm: "video/webm" }[ext] || "";
  }

  /* ---------------- session ---------------- */
  function configured() { return !!(cfg.backend && cfg.googleClientId); }
  function readSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  /* a signed-in session whose Google token is still valid for at least a minute */
  function session() {
    var s = readSession();
    return s && s.idToken && s.exp * 1000 > Date.now() + 60000 ? s : null;
  }
  function getUser() { var s = readSession(); return s ? s.user : null; }
  function isSignedIn() { return !!session(); }
  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    if (window.google && google.accounts && google.accounts.id) { google.accounts.id.disableAutoSelect(); }
  }
  function tokenExp(idToken) {
    try { return JSON.parse(atob(idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp || 0; } catch (e) { return 0; }
  }

  /* POST to the Apps Script backend. text/plain keeps it a "simple" request (no CORS preflight). */
  function call(action, payload, idToken) {
    if (!configured()) { return Promise.reject(new Error("Cataloger sign-in is not set up yet (see docs/catalog-backend.md).")); }
    var s = session();
    var body = Object.assign({ action: action, idToken: idToken || (s && s.idToken) || "" }, payload || {});
    return fetch(cfg.backend, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }, function () { throw new Error("The catalog server could not be reached. Check your connection and try again."); })
      .then(function (j) {
        if (!j || !j.ok) {
          var e = new Error((j && j.error) || "The catalog server returned an error.");
          e.status = j && j.status; if (j && j.duplicate) { e.duplicate = j.duplicate; }
          throw e;
        }
        return j;
      });
  }

  /* Called with the credential from the Google button: checks the e-mail list, then stores the session. */
  function loginWithGoogle(credential) {
    return call("whoami", {}, credential).then(function (j) {
      var s = { idToken: credential, exp: tokenExp(credential), user: j.user };
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
      decorate();
      return j.user;
    });
  }

  /* Load Google Identity Services once and draw a "Sign in with Google" button into el. */
  var gisReady = null;
  function loadGis() {
    if (gisReady) { return gisReady; }
    gisReady = new Promise(function (resolve, reject) {
      if (window.google && google.accounts && google.accounts.id) { resolve(); return; }
      var s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("Google sign-in could not be loaded.")); };
      document.head.appendChild(s);
    });
    return gisReady;
  }
  function renderSignIn(el, onUser, onError) {
    if (!configured()) { return Promise.reject(new Error("not configured")); }
    return loadGis().then(function () {
      google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        auto_select: true,
        callback: function (resp) {
          loginWithGoogle(resp.credential).then(onUser).catch(function (e) { logout(); (onError || console.error)(e); });
        }
      });
      google.accounts.id.renderButton(el, { theme: "outline", size: "large", text: "signin_with", shape: "rectangular", logo_alignment: "left" });
    });
  }

  /*
   * saveRecord(moduleKey, values, file, opts) -> Promise<{objectid, commitUrl, filename}>
   * The backend assigns the next objectid, checks the accession number, adds the
   * record history line with the cataloger's name and e-mail, and commits.
   */
  function saveRecord(moduleKey, values, file, opts) {
    opts = opts || {};
    var mod = cfg.modules[moduleKey];
    if (!mod) { return Promise.reject(new Error("Unknown format module: " + moduleKey)); }
    if (!session()) { var e = new Error("Your sign-in has expired."); e.status = 401; return Promise.reject(e); }
    var rec = Object.assign({}, values);
    if (mod.carrier && !rec.carrier) { rec.carrier = mod.carrier; }
    if (mod.analog_digital && !rec.analog_digital) { rec.analog_digital = mod.analog_digital; }
    if (!file) {
      rec.format = rec.filename ? (mimeFromName(rec.filename.split("?")[0]) || "record") : (rec.youtubeid || rec.vimeoid ? "video/embed" : "record");
    }
    var withFile = file ? fileToBase64(file).then(function (b64) {
      return { name: file.name, type: file.type || mimeFromName(file.name) || "application/octet-stream", b64: b64 };
    }) : Promise.resolve(null);
    return withFile.then(function (f) {
      return call("save", { module: moduleKey, prefix: mod.prefix, label: mod.label, record: rec, file: f, allowDuplicate: !!opts.allowDuplicate });
    });
  }

  /* Editing: fetch the live row from the catalog, then save only what changed. */
  function getRecord(objectid) {
    if (!session()) { var e = new Error("Your sign-in has expired."); e.status = 401; return Promise.reject(e); }
    return call("getRecord", { objectid: objectid });
  }
  /* The form page used to edit a record of this module (e.g. umatic -> /cataloger/add-av.html?edit=um00012). */
  function editUrl(objectid, moduleKey) {
    var forms = cfg.forms || {};
    if (!moduleKey) {
      var p = String(objectid).replace(/\d+$/, "");
      Object.keys(cfg.modules || {}).forEach(function (k) { if (cfg.modules[k].prefix === p) { moduleKey = k; } });
    }
    return forms[moduleKey] ? forms[moduleKey] + "?edit=" + encodeURIComponent(objectid) : "";
  }
  function updateRecord(objectid, rev, values, file, opts) {
    opts = opts || {};
    if (!session()) { var e = new Error("Your sign-in has expired."); e.status = 401; return Promise.reject(e); }
    var rec = Object.assign({}, values);
    if (opts.mediaChanged && !file) {
      rec.format = rec.filename ? (mimeFromName(rec.filename.split("?")[0]) || "record") : (rec.youtubeid || rec.vimeoid ? "video/embed" : "record");
    }
    var withFile = file ? fileToBase64(file).then(function (b64) {
      return { name: file.name, type: file.type || mimeFromName(file.name) || "application/octet-stream", b64: b64 };
    }) : Promise.resolve(null);
    return withFile.then(function (f) {
      return call("update", { objectid: objectid, rev: rev, record: rec, file: f, allowDuplicate: !!opts.allowDuplicate });
    });
  }

  /* Latest commits to the catalog data (public repository: no sign-in needed). */
  function recentCommits(n) {
    return fetch("https://api.github.com/repos/" + cfg.repo + "/commits?path=" + encodeURIComponent(cfg.dataPath) + "&per_page=" + (n || 10) + "&sha=" + encodeURIComponent(cfg.branch))
      .then(function (r) { if (!r.ok) { throw new Error("GitHub returned " + r.status); } return r.json(); });
  }

  /* Show/hide elements marked for signed-in catalogers on any page. */
  function decorate() {
    var u = isSignedIn() ? getUser() : null;
    document.querySelectorAll(".upfi-cataloger-only").forEach(function (el) { el.classList.toggle("d-none", !u); });
    document.querySelectorAll(".upfi-public-only").forEach(function (el) { el.classList.toggle("d-none", !!u); });
    document.querySelectorAll("[data-upfi-user]").forEach(function (el) { el.textContent = u ? u.name : ""; });
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", decorate); } else { decorate(); }

  window.UPFI = {
    config: cfg, parseCSV: parseCSV, csvRow: csvRow, configured: configured,
    isSignedIn: isSignedIn, getToken: function () { var s = session(); return s ? s.idToken : ""; }, getUser: getUser,
    renderSignIn: renderSignIn, loginWithGoogle: loginWithGoogle, logout: logout, call: call,
    saveRecord: saveRecord, getRecord: getRecord, updateRecord: updateRecord, editUrl: editUrl, recentCommits: recentCommits, decorate: decorate
  };
})();
