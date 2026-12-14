/*
 * UPFI catalog: cataloger sign-in and GitHub commits for a static CollectionBuilder site.
 *
 * Catalogers sign in with a GitHub fine-grained personal access token that has
 * "Contents: Read and write" on the catalog repository. The token stays in this
 * browser only (sessionStorage, or localStorage if "remember" is ticked) and is
 * sent only to api.github.com. Saving a record appends one row to the catalog CSV
 * (and optionally uploads an image to /objects) as a commit; GitHub Pages then
 * rebuilds the site.
 */
(function () {
  "use strict";
  var cfg = window.UPFI_CONFIG || {};
  var API = "https://api.github.com";
  var TOKEN_KEY = "upfiCatalogerToken";
  var USER_KEY = "upfiCatalogerUser";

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

  /* ---------------- encoding ---------------- */
  function utf8ToBase64(str) {
    var bytes = new TextEncoder().encode(str), bin = "", CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }
  function fileToBase64(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(",")[1]); };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(file);
    });
  }

  /* ---------------- auth ---------------- */
  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || "";
  }
  function getUser() {
    try { return JSON.parse(sessionStorage.getItem(USER_KEY) || localStorage.getItem(USER_KEY) || "null"); }
    catch (e) { return null; }
  }
  function logout() {
    [sessionStorage, localStorage].forEach(function (s) { s.removeItem(TOKEN_KEY); s.removeItem(USER_KEY); });
  }

  function api(path, opts, token) {
    opts = opts || {};
    var headers = Object.assign({
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Authorization": "Bearer " + (token || getToken())
    }, opts.headers || {});
    return fetch(API + path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      if (opts.raw && res.ok) { return res.text(); }
      return res.text().then(function (t) {
        var body = null;
        try { body = t ? JSON.parse(t) : null; } catch (e) { body = t; }
        if (!res.ok) {
          var err = new Error((body && body.message) || ("GitHub returned " + res.status));
          err.status = res.status; err.body = body; throw err;
        }
        return body;
      });
    });
  }

  function login(token, remember) {
    token = (token || "").trim();
    if (!token) { return Promise.reject(new Error("Paste your GitHub token first.")); }
    var user;
    return api("/user", {}, token).then(function (u) {
      user = { login: u.login, name: u.name || u.login, avatar: u.avatar_url };
      return api("/repos/" + cfg.repo, {}, token);
    }).then(function (repo) {
      if (!repo.permissions || !repo.permissions.push) {
        throw new Error("Signed in as " + user.login + ", but this account cannot write to " + cfg.repo + ". Ask the catalog administrator to add you as a collaborator.");
      }
      user.role = repo.permissions.admin ? "Administrator" : "Cataloger";
      var store = remember ? localStorage : sessionStorage;
      logout();
      store.setItem(TOKEN_KEY, token);
      store.setItem(USER_KEY, JSON.stringify(user));
      return user;
    }).catch(function (e) {
      if (e.status === 401) { throw new Error("GitHub did not accept that token. Check that it was copied in full and has not expired."); }
      if (e.status === 404) { throw new Error("This token cannot see " + cfg.repo + ". When creating the token, choose this repository under Repository access."); }
      throw e;
    });
  }

  /* ---------------- catalog data ---------------- */
  function contentsPath(p) {
    return "/repos/" + cfg.repo + "/contents/" + p.split("/").map(encodeURIComponent).join("/");
  }
  function loadCatalog() {
    var dir = cfg.dataPath.split("/").slice(0, -1).join("/");
    var name = cfg.dataPath.split("/").pop();
    return api(contentsPath(dir) + "?ref=" + encodeURIComponent(cfg.branch)).then(function (list) {
      var entry = (list || []).filter(function (f) { return f.name === name; })[0];
      if (!entry) { throw new Error("Could not find " + cfg.dataPath + " in " + cfg.repo + "."); }
      return api("/repos/" + cfg.repo + "/git/blobs/" + entry.sha, { raw: true, headers: { "Accept": "application/vnd.github.raw+json" } })
        .then(function (text) { return { sha: entry.sha, text: text, rows: parseCSV(text) }; });
    });
  }

  function nextId(rows, prefix) {
    var header = rows[0], idx = header.indexOf("objectid"), max = 0;
    var re = new RegExp("^" + prefix + "(\\d+)$");
    for (var r = 1; r < rows.length; r++) {
      var m = re.exec(rows[r][idx] || "");
      if (m) { max = Math.max(max, parseInt(m[1], 10)); }
    }
    var n = String(max + 1);
    while (n.length < 5) { n = "0" + n; }
    return prefix + n;
  }

  function findIdentifier(rows, identifier) {
    if (!identifier) { return null; }
    var h = rows[0], ii = h.indexOf("identifier"), oi = h.indexOf("objectid"), ti = h.indexOf("title");
    var want = identifier.trim().toLowerCase();
    for (var r = 1; r < rows.length; r++) {
      if ((rows[r][ii] || "").trim().toLowerCase() === want) {
        return { objectid: rows[r][oi], title: rows[r][ti] };
      }
    }
    return null;
  }

  function today() { return new Date().toISOString().slice(0, 10); }

  function mimeFromName(name) {
    var ext = (name.split(".").pop() || "").toLowerCase();
    return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
      tif: "image/tiff", tiff: "image/tiff", pdf: "application/pdf", mp3: "audio/mpeg", mp4: "video/mp4",
      m4v: "video/mp4", webm: "video/webm" }[ext] || "";
  }

  /*
   * saveRecord(moduleKey, values, file, opts) -> Promise<{objectid, commitUrl, filename}>
   *   values: {csvColumn: value}
   *   file:   optional File to upload to /objects
   *   opts.allowDuplicate: skip duplicate accession number check
   */
  function saveRecord(moduleKey, values, file, opts) {
    opts = opts || {};
    var mod = cfg.modules[moduleKey];
    if (!mod) { return Promise.reject(new Error("Unknown format module: " + moduleKey)); }
    var user = getUser() || { login: "unknown" };
    var attempt = 0;

    function run() {
      attempt++;
      return loadCatalog().then(function (cat) {
        var header = cat.rows[0];
        var dup = findIdentifier(cat.rows, values.identifier);
        if (dup && !opts.allowDuplicate) {
          var e = new Error("Accession number " + values.identifier + " is already used by " + dup.objectid + " (" + dup.title + ").");
          e.duplicate = dup; throw e;
        }
        var objectid = nextId(cat.rows, mod.prefix);
        var rec = Object.assign({}, values);
        rec.objectid = objectid;
        rec.module = moduleKey;
        if (mod.carrier && !rec.carrier) { rec.carrier = mod.carrier; }
        if (mod.analog_digital && !rec.analog_digital) { rec.analog_digital = mod.analog_digital; }
        var hist = today() + " (Record created - " + user.login + ")";
        rec.record_history = rec.record_history ? rec.record_history + "; " + hist : hist;

        var upload = Promise.resolve();
        if (file) {
          var ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
          var fname = objectid + "." + ext;
          rec.filename = fname;
          rec.format = file.type || mimeFromName(file.name) || "application/octet-stream";
          upload = fileToBase64(file).then(function (b64) {
            return api(contentsPath(cfg.objectsPath + "/" + fname), {
              method: "PUT",
              body: JSON.stringify({ message: "Catalog: add media for " + objectid, content: b64, branch: cfg.branch })
            });
          });
        } else if (rec.filename) {
          rec.format = rec.format || mimeFromName(rec.filename.split("?")[0]) || (rec.youtubeid || rec.vimeoid ? "video/embed" : "record");
        } else {
          rec.format = rec.youtubeid || rec.vimeoid ? "video/embed" : "record";
        }

        var unknown = Object.keys(rec).filter(function (k) { return rec[k] !== "" && header.indexOf(k) === -1; });
        if (unknown.length) {
          console.warn("UPFI: these fields are not columns in the catalog CSV and were not saved:", unknown);
        }

        var text = cat.text;
        if (text.length && text[text.length - 1] !== "\n") { text += "\n"; }
        text += csvRow(header, rec) + "\n";

        return upload.then(function () {
          return api(contentsPath(cfg.dataPath), {
            method: "PUT",
            body: JSON.stringify({
              message: "Catalog: add " + objectid + " " + (rec.title || "").slice(0, 60) + " [" + mod.label + "]",
              content: utf8ToBase64(text),
              sha: cat.sha,
              branch: cfg.branch
            })
          });
        }).then(function (res) {
          return { objectid: objectid, filename: rec.filename || "", commitUrl: res && res.commit ? res.commit.html_url : "" };
        });
      }).catch(function (e) {
        // Someone else saved at the same moment: reload and try again.
        if ((e.status === 409 || e.status === 422) && attempt < 3 && !e.duplicate) { return run(); }
        throw e;
      });
    }
    return run();
  }

  function recentCommits(n) {
    return api("/repos/" + cfg.repo + "/commits?path=" + encodeURIComponent(cfg.dataPath) + "&per_page=" + (n || 10) + "&sha=" + encodeURIComponent(cfg.branch));
  }
  function pagesStatus() {
    return api("/repos/" + cfg.repo + "/pages/builds/latest");
  }

  /* Show/hide elements marked for signed-in catalogers on any page. */
  function decorate() {
    var u = getUser();
    document.querySelectorAll(".upfi-cataloger-only").forEach(function (el) { el.classList.toggle("d-none", !u); });
    document.querySelectorAll(".upfi-public-only").forEach(function (el) { el.classList.toggle("d-none", !!u); });
    document.querySelectorAll("[data-upfi-user]").forEach(function (el) { el.textContent = u ? u.login : ""; });
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", decorate); } else { decorate(); }

  window.UPFI = {
    config: cfg, parseCSV: parseCSV, csvRow: csvRow, getToken: getToken, getUser: getUser,
    login: login, logout: logout, api: api, loadCatalog: loadCatalog, saveRecord: saveRecord,
    recentCommits: recentCommits, pagesStatus: pagesStatus, decorate: decorate, nextId: nextId
  };
})();
