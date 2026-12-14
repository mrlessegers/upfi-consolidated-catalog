/*
 * UPFI catalog: controlled vocabularies for the cataloger forms (preview).
 *
 *   data-authority="lcgft"     Library of Congress Genre/Form Terms (id.loc.gov genreForms)
 *   data-authority="aat"       Getty Art & Architecture Thesaurus (vocab.getty.edu SPARQL)
 *   data-authority="geonames"  GeoNames places (needs a free GeoNames username in _config.yml: geonames-username)
 *   data-authority="iso639"    ISO 639-2 languages (static list, Philippine languages first)
 *   credits rows               each name from the catalog (local), LC name authorities or Wikidata
 *   [name=date]                EDTF date helper (Extended Date/Time Format, Library of Congress)
 *   data-vocab-badge           a source tag on plain dropdowns (FIAF, PBCore, ISO 3166)
 *
 * Like the LC pickers, the field itself stays in the page (hidden) and holds the labels that are
 * saved; the chosen term's URI goes into the hidden lc_authorities field as "Label <uri>".
 */
(function () {
  "use strict";
  var CFG = window.UPFI_VOCAB || {};
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function split(v) { return String(v || "").split(";").map(function (t) { return t.trim(); }).filter(Boolean); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (html != null) { e.innerHTML = html; } return e; }
  function fire(input) { input.dispatchEvent(new Event("input", { bubbles: true })); }

  /* ---------- URIs in the shared hidden lc_authorities field ---------- */
  function store() { return document.getElementById("f_lc_authorities"); }
  function links() {
    var out = {}, re = /\s*([^;<]+?)\s*<([^>]+)>/g, m, s = store();
    while (s && (m = re.exec(s.value))) { out[m[1]] = m[2]; }
    return out;
  }
  function setLink(label, uri) {
    var s = store(); if (!s) { return; }
    var m = links(); if (uri) { m[label] = uri; } else { delete m[label]; }
    s.value = Object.keys(m).map(function (k) { return k + " <" + m[k] + ">"; }).join("; ");
  }

  /* ---------- the vocabularies ---------- */
  var SOURCES = {
    lcgft: { badge: "LCGFT", title: "Library of Congress Genre/Form Terms", hint: "Search genre/form terms, e.g. documentary films",
      search: function (q) {
        var url = "https://id.loc.gov/authorities/genreForms/suggest2?searchtype=keyword&count=10&q=" + encodeURIComponent(q);
        return fetch(url).then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.json(); }).then(function (j) {
          return (j.hits || []).map(function (h) { return { label: h.aLabel, uri: String(h.uri).replace(/^http:/, "https:"), note: h.vLabel && h.vLabel !== h.aLabel ? "also: " + h.vLabel : "" }; });
        }, function () { throw new Error("The Library of Congress could not be reached. Try again in a moment."); });
      } },
    aat: { badge: "AAT", title: "Getty Art & Architecture Thesaurus", hint: "Search object types, e.g. posters, brochures, lobby cards",
      search: function (q) {
        var sparql = 'PREFIX skos: <http://www.w3.org/2004/02/skos/core#> PREFIX aat: <http://vocab.getty.edu/aat/> PREFIX gvp: <http://vocab.getty.edu/ontology#> ' +
          'PREFIX xl: <http://www.w3.org/2008/05/skos-xl#> PREFIX luc: <http://www.ontotext.com/owlim/lucene#> PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#> ' +
          'select ?s ?label ?scope where { ?s a skos:Concept; skos:inScheme aat: ; luc:term "' + q.replace(/["\\]/g, "") + '*" ; gvp:prefLabelGVP/xl:literalForm ?label . ' +
          'optional { ?s skos:scopeNote/rdf:value ?scope . filter(lang(?scope)="en") } } limit 10';
        var ctl = window.AbortController ? new AbortController() : null; if (ctl) { setTimeout(function () { ctl.abort(); }, 12000); }
        return fetch("https://vocab.getty.edu/sparql.json?query=" + encodeURIComponent(sparql), ctl ? { signal: ctl.signal } : {})
          .then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.json(); }).then(function (j) {
            return j.results.bindings.map(function (b) { return { label: b.label.value, uri: b.s.value, note: b.scope ? b.scope.value.slice(0, 140) + (b.scope.value.length > 140 ? "…" : "") : "" }; });
          }, function () { throw new Error("Getty's online search did not answer (it is often slow or offline). Pick from the built-in Getty AAT terms above, or add the term as a local term."); });
      } },
    geonames: { badge: "GeoNames", title: "GeoNames places", hint: "Search places, e.g. Quezon City",
      search: function (q) {
        if (!CFG.geonamesUser) { return Promise.reject(new Error("Add a free GeoNames username to _config.yml (geonames-username) to search places.")); }
        return fetch("https://secure.geonames.org/searchJSON?maxRows=10&username=" + encodeURIComponent(CFG.geonamesUser) + "&q=" + encodeURIComponent(q))
          .then(function (r) { return r.json(); }).then(function (j) {
            return (j.geonames || []).map(function (g) {
              var label = g.name + (g.fcode && /^PCL/.test(g.fcode) ? "" : " (" + g.countryName + ")");
              return { label: label, uri: "https://sws.geonames.org/" + g.geonameId + "/", note: [g.adminName1, g.countryName].filter(Boolean).join(", ") + (g.fcodeName ? " · " + g.fcodeName : "") };
            });
          }, function () { throw new Error("GeoNames could not be reached. Try again in a moment."); });
      } },
    iso639: { badge: "ISO 639", title: "ISO 639-2 languages", hint: "Pick languages, e.g. Filipino, Cebuano", local: true }
  };

  /* ---------- chip picker: catalog terms first, then the vocabulary ---------- */
  function picker(field, kind) {
    var usedLang = {}; ((CFG.used || {}).language || []).forEach(function (x) { usedLang[x[0]] = x[1]; });
    var src = SOURCES[kind], list = kind === "iso639" ? (CFG.iso639 || []).map(function (l) { return [l[1], usedLang[l[1]] || 0, "https://id.loc.gov/vocabulary/iso639-2/" + l[0], l[0], l[2]]; })
      : ((CFG.used || {})[field.name] || []).map(function (x) { return [x[0], x[1]]; });
    if (kind === "aat") {
      var have = {}; list.forEach(function (x) { have[x[0]] = x; });
      (CFG.aat || []).forEach(function (a) { var u = "http://vocab.getty.edu/aat/" + a[1]; if (have[a[0]]) { have[a[0]][2] = u; have[a[0]][3] = a[1]; } else { list.push([a[0], 0, u, a[1]]); } });
    }
    field.classList.add("d-none");
    var wrap = field.parentNode, lab = wrap.querySelector("label");
    lab.appendChild(el("span", "upfi-auth-badge v-" + kind, src.badge));
    var ui = el("div", "upfi-pk");
    ui.innerHTML = '<div class="upfi-chips"></div><div class="upfi-pk-row"><input type="search" class="form-control" autocomplete="off" placeholder="' + esc(src.hint) + '"><div class="upfi-drop"></div></div>';
    field.insertAdjacentElement("afterend", ui);
    var chips = ui.querySelector(".upfi-chips"), input = ui.querySelector("input"), drop = ui.querySelector(".upfi-drop"), active = -1;
    input.id = field.id + "_q"; lab.setAttribute("for", input.id);

    function redraw() {
      var l = links();
      chips.innerHTML = split(field.value).map(function (h, i) {
        var uri = l[h];
        return '<span class="upfi-chip' + (uri ? " v v-" + kind : "") + '">' + esc(h) + (uri ? ' <a href="' + esc(uri) + '" target="_blank" rel="noopener" title="' + esc(uri) + '">' + esc(src.badge) + "</a>" : "") +
          '<button type="button" title="Remove" data-i="' + i + '">&times;</button></span>';
      }).join("");
    }
    function add(h, uri) {
      var l = split(field.value); if (l.indexOf(h) === -1) { l.push(h); }
      field.value = l.join("; "); if (uri) { setLink(h, uri); } fire(field); redraw();
    }
    function close() { drop.classList.remove("open"); active = -1; }
    function draw() {
      var q = norm(input.value); if (!q && kind !== "iso639") { close(); return; }
      var words = q.split(" ").filter(Boolean);
      var hits = list.filter(function (x) { var n = norm(x[0]); return words.every(function (w) { return n.indexOf(w) > -1; }); });
      if (kind === "iso639") { hits.sort(function (a, b) { return (b[1] - a[1]) || ((b[4] ? 1 : 0) - (a[4] ? 1 : 0)); }); }
      if (kind === "aat") { hits.sort(function (a, b) { return (b[1] - a[1]) || ((norm(a[0]).indexOf(words[0]) === 0 ? 0 : 1) - (norm(b[0]).indexOf(words[0]) === 0 ? 0 : 1)) || a[0].localeCompare(b[0]); }); }
      hits = hits.slice(0, 8);
      var html = hits.map(function (x, i) {
        return '<div class="opt" data-i="' + i + '"><span>' + esc(x[0]) + "</span><small>" + (kind === "iso639" ? (x[1] ? x[1] + " record" + (x[1] == 1 ? "" : "s") + " · " : x[4] ? "Philippine language · " : "") + esc(x[3]) : kind === "aat" && x[3] ? (x[1] ? x[1] + " record" + (x[1] == 1 ? "" : "s") + " · " : "") + "AAT " + esc(x[3]) : x[1] + " record" + (x[1] == 1 ? "" : "s")) + "</small></div>";
      }).join("");
      if (!hits.length) { html = '<div class="opt-msg">No match' + (kind === "iso639" ? "" : kind === "aat" ? " in the built-in Getty terms or the catalog" : " in the catalog") + ".</div>"; }
      if (src.search && input.value.trim()) { html += '<div class="opt ext" data-ext="1">Search ' + esc(src.title) + (kind === "aat" ? " online" : "") + " for “" + esc(input.value.trim()) + "”</div>"; }
      if (kind !== "iso639" && input.value.trim()) { html += '<div class="opt add" data-add="1">+ Add “' + esc(input.value.trim()) + "” as a local term</div>"; }
      drop.innerHTML = html; drop.classList.add("open"); drop._hits = hits; active = -1;
    }
    function choose(o) {
      var q = input.value.trim();
      if (o.dataset.ext) { remote(q); close(); return; }
      if (o.dataset.add) { add(q); } else { var x = drop._hits[+o.dataset.i]; add(x[0], x[2]); }
      input.value = ""; close(); input.focus();
    }
    function remote(q) {
      var p = ui.querySelector(":scope > .upfi-ext") || ui.appendChild(el("div", "upfi-ext"));
      p.innerHTML = '<div class="upfi-ext-h"><span>' + esc(src.title) + " · “" + esc(q) + '”</span><button type="button" title="Close">&times;</button></div><div class="upfi-ext-b"><div class="upfi-ext-msg">Searching…</div></div>';
      p.classList.add("open"); p.querySelector(".upfi-ext-h button").onclick = function () { p.classList.remove("open"); };
      var body = p.querySelector(".upfi-ext-b");
      src.search(q).then(function (hits) {
        if (!hits.length) { body.innerHTML = '<div class="upfi-ext-msg">No ' + esc(src.badge) + " term matches. Try another word, or add it as a local term.</div>"; return; }
        body.innerHTML = hits.map(function (h, i) {
          return '<div class="xr" data-i="' + i + '"><div class="h">' + esc(h.label) + '</div><div class="src">' + esc(h.uri.replace(/^https?:\/\//, "")) + (h.note ? " · " + esc(h.note) : "") +
            ' · <a href="' + esc(h.uri) + '" target="_blank" rel="noopener">view</a></div></div>';
        }).join("");
        body.querySelectorAll(".xr").forEach(function (r) {
          r.addEventListener("click", function (e) { if (e.target.tagName === "A") { return; } var h = hits[+r.dataset.i]; add(h.label, h.uri); input.value = ""; p.classList.remove("open"); });
        });
      }).catch(function (e) { body.innerHTML = '<div class="upfi-ext-msg">' + esc(e.message) + "</div>"; });
    }
    input.addEventListener("input", draw); input.addEventListener("focus", draw);
    input.addEventListener("blur", function () { setTimeout(close, 180); });
    input.addEventListener("keydown", function (ev) {
      var opts = drop.querySelectorAll(".opt");
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); active = Math.max(0, Math.min(opts.length - 1, active + (ev.key === "ArrowDown" ? 1 : -1))); opts.forEach(function (o, i) { o.classList.toggle("active", i === active); }); }
      else if (ev.key === "Enter") { ev.preventDefault(); if (opts.length) { choose(opts[active < 0 ? 0 : active]); } }
      else if (ev.key === "Escape") { close(); }
    });
    drop.addEventListener("mousedown", function (ev) { var o = ev.target.closest(".opt"); if (o) { ev.preventDefault(); choose(o); } });
    chips.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (!b) { return; } var l = split(field.value); l.splice(+b.dataset.i, 1); field.value = l.join("; "); fire(field); redraw(); });
    field.addEventListener("input", redraw);
    field.upfiRefresh = redraw;
    redraw();
    if (kind === "aat") { aatSuggest(field, add, list); }
  }

  /* suggest the Getty AAT term for the UPFI object type picked in the same form */
  var AAT_FOR = { "Brochure": "brochures", "Brochure booklet": "brochures", "Folded brochure": "brochures", "Brochure poster": "posters", "Event flyer": "leaflets (printed works)",
    "Programme": "programs (documents)", "Invitation card": "invitations", "Ticket": "admission tickets", "Catalogue": "catalogs (documents)",
    "Theatrical release poster": "posters", "Advance/teaser poster": "posters", "Re-release poster": "posters", "Festival poster": "posters", "Event poster": "posters",
    "On set": "photographs", "Production still": "photographs", "Publicity still": "photographs", "Behind the scenes": "photographs", "Portrait": "photographs", "Event photograph": "photographs",
    "Correspondence": "correspondence", "Report": "reports", "Minutes": "minutes (administrative records)", "Award/trophy": "awards" };
  function aatSuggest(field, add, list) {
    var sel = document.querySelector('#catalogForm [name="object_type"]'); if (!sel) { return; }
    var box = el("div", "upfi-aat-sug"); field.parentNode.querySelector(".upfi-pk").insertAdjacentElement("afterend", box);
    function upd() {
      var t = AAT_FOR[sel.value], hit = t && list.filter(function (x) { return x[0] === t; })[0];
      if (!hit || split(field.value).indexOf(t) > -1) { box.innerHTML = ""; return; }
      box.innerHTML = 'Suggested for “' + esc(sel.value) + '”: <button type="button" class="lnk">' + esc(t) + '</button> <small>AAT ' + esc(hit[3]) + "</small>";
      box.querySelector("button").onclick = function () { add(hit[0], hit[2]); upd(); };
    }
    sel.addEventListener("change", upd); field.addEventListener("input", upd); upd();
  }

  /* ---------- Credits: each name from the catalog (local), LC names or Wikidata ---------- */
  function wdPeople(q) {
    return fetch("https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=en&type=item&limit=8&search=" + encodeURIComponent(q))
      .then(function (r) { return r.json(); }).then(function (j) {
        return (j.search || []).map(function (s) { return { label: s.label, uri: "http://www.wikidata.org/entity/" + s.id, id: s.id, note: s.description || "" }; });
      }, function () { throw new Error("Wikidata could not be reached. Try again in a moment."); });
  }
  function crNames() {
    var L = window.UPFI_LISTS || {}, c = {};
    (L.persons || []).concat(L.corporate || []).forEach(function (x) { c[x[0]] = (c[x[0]] || 0) + x[1]; });
    return Object.keys(c).map(function (k) { return [k, c[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function srcOf(uri) { return !uri ? "local" : uri.indexOf("wikidata.org") > -1 ? "wd" : "lc"; }
  function creditRows() {
    var names = null;
    document.querySelectorAll(".upfi-cr-row").forEach(function (row) {
      if (row.querySelector(".cr-src")) { return; }
      var input = row.querySelector(".cr-name"), wrap = el("div", "cr-namewrap"), drop = el("div", "upfi-drop"), active = -1;
      input.parentNode.insertBefore(wrap, input); wrap.appendChild(input); wrap.appendChild(drop);
      input.placeholder = "Search names, e.g. Brocka";
      var b = el("button", "cr-src"); b.type = "button";
      row.insertBefore(b, row.querySelector(".cr-del"));
      function mark() {
        var n = input.value.trim(), u = links()[n], k = srcOf(u);
        b.className = "cr-src is-" + (n ? k : "none");
        b.textContent = !n ? "" : k === "wd" ? u.split("/").pop() : k === "lc" ? "LCNAF" : "Local";
        b.title = !n ? "" : u ? "Linked to " + u + ". Click to unlink." : "A local name, not linked to LC or Wikidata.";
      }
      function pick(label, uri) {
        var old = input.value.trim(); if (old && old !== label) { setLink(old, ""); }
        input.value = label; setLink(label, uri || ""); input.dispatchEvent(new Event("input", { bubbles: true })); mark(); close();
      }
      function close() { drop.classList.remove("open"); active = -1; }
      function draw() {
        var q = input.value.trim(), w = norm(q).split(" ").filter(Boolean); if (!q) { close(); return; }
        names = names || crNames();
        var known = (window.UPFI_LISTS || {}).lcshUris || {};
        var hits = names.filter(function (x) { var n = norm(x[0]); return w.every(function (t) { return n.indexOf(t) > -1; }); }).slice(0, 6);
        drop._hits = hits;
        drop.innerHTML = '<div class="opt-h">In the catalog</div>' + (hits.length ? hits.map(function (x, i) {
          var u = known[x[0]] || links()[x[0]];
          return '<div class="opt" data-i="' + i + '"><span>' + esc(x[0]) + '</span><small>' + (u ? (srcOf(u) === "wd" ? "Wikidata · " : "LC · ") : "") + x[1] + " record" + (x[1] == 1 ? "" : "s") + "</small></div>";
        }).join("") : '<div class="opt-msg">No name in the catalog matches.</div>') +
          '<div class="opt ext" data-ext="lc">Search Library of Congress names for “' + esc(q) + '”</div>' +
          '<div class="opt ext wd" data-ext="wd">Search Wikidata for “' + esc(q) + '”</div>' +
          '<div class="opt add" data-add="1">Keep “' + esc(q) + '” as a local name</div>';
        drop.classList.add("open"); active = -1;
      }
      function choose(o) {
        var q = input.value.trim();
        if (o.dataset.ext) { remote(o.dataset.ext, q); close(); return; }
        if (o.dataset.add) { pick(q, ""); return; }
        var x = drop._hits[+o.dataset.i], known = (window.UPFI_LISTS || {}).lcshUris || {};
        pick(x[0], known[x[0]] || links()[x[0]] || "");
      }
      function remote(kind, q) {
        var box = row.closest(".upfi-credits-edit"), p = box.querySelector(":scope > .upfi-ext") || box.appendChild(el("div", "upfi-ext"));
        var wq = q.indexOf(",") > -1 ? q.split(",").slice(0, 2).reverse().join(" ").trim() : q;
        p.innerHTML = '<div class="upfi-ext-h"><span>' + (kind === "wd" ? "Wikidata people and organisations · “" + esc(wq) : "Library of Congress names · “" + esc(q)) + '”</span><button type="button" title="Close">&times;</button></div><div class="upfi-ext-b"><div class="upfi-ext-msg">Searching…</div></div>';
        p.classList.add("open"); p.querySelector(".upfi-ext-h button").onclick = function () { p.classList.remove("open"); };
        var body = p.querySelector(".upfi-ext-b");
        var go = kind === "wd" ? wdPeople(wq) : window.UPFIAuthority.lookupNames(q, "name").then(function (h) { return h.map(function (x) { return { label: x.label, uri: x.uri, id: x.uri.split("/").pop(), note: x.see ? "also: " + x.see : "" }; }); },
          function () { throw new Error("The Library of Congress could not be reached. Try again in a moment."); });
        go.then(function (hits) {
          if (!hits.length) { body.innerHTML = '<div class="upfi-ext-msg">No match. Keep it as a local name; that is fine for most student crews.</div>'; return; }
          body.innerHTML = hits.map(function (h, i) { return '<div class="xr" data-i="' + i + '"><div class="h">' + esc(h.label) + ' <small class="text-muted">' + esc(h.id) + '</small></div><div class="src">' + esc(h.note) + (h.note ? " · " : "") + '<a href="' + esc(kind === "wd" ? "https://www.wikidata.org/wiki/" + h.id : h.uri) + '" target="_blank" rel="noopener">view</a></div></div>'; }).join("");
          body.querySelectorAll(".xr").forEach(function (r) { r.addEventListener("click", function (e) { if (e.target.tagName === "A") { return; } var h = hits[+r.dataset.i];
            /* LC: use the authorized form; Wikidata: keep the name as typed (inverted), link the Q-number */
            pick(kind === "wd" ? q : h.label, h.uri); p.classList.remove("open"); }); });
        }).catch(function (e) { body.innerHTML = '<div class="upfi-ext-msg">' + esc(e.message) + "</div>"; });
      }
      input.addEventListener("input", function () { mark(); draw(); });
      input.addEventListener("focus", draw);
      input.addEventListener("blur", function () { setTimeout(close, 180); });
      input.addEventListener("keydown", function (ev) {
        var opts = drop.querySelectorAll(".opt"); if (!drop.classList.contains("open")) { return; }
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); active = Math.max(0, Math.min(opts.length - 1, active + (ev.key === "ArrowDown" ? 1 : -1))); opts.forEach(function (o, i) { o.classList.toggle("active", i === active); }); }
        else if (ev.key === "Enter") { ev.preventDefault(); if (active > -1) { choose(opts[active]); } else { close(); } }
        else if (ev.key === "Escape") { close(); }
      });
      drop.addEventListener("mousedown", function (ev) { var o = ev.target.closest(".opt"); if (o) { ev.preventDefault(); choose(o); } });
      b.addEventListener("click", function () { var n = input.value.trim(); if (n && links()[n]) { setLink(n, ""); mark(); } else { input.focus(); draw(); } });
      mark();
    });
  }

  /* ---------- EDTF date helper ---------- */
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function edtf(v) {
    v = String(v || "").trim(); if (!v) { return null; }
    if (v.indexOf("/") > -1) { var a = v.split("/"); var x = edtf(a[0] || ".."), y = edtf(a[1] || ".."); return x && y ? { ok: true, text: (a[0] && a[0] !== ".." ? x.text : "open start") + " to " + (a[1] && a[1] !== ".." ? y.text : "open end") } : { ok: false }; }
    if (v === "..") { return { ok: true, text: "open" }; }
    var m = /^(\d{2})(\d|X)(X?)$/.exec(v);
    if (/^\d{3}X$/.test(v)) { return { ok: true, text: "the " + v.slice(0, 3) + "0s" }; }
    if (/^\d{2}XX$/.test(v)) { return { ok: true, text: (+v.slice(0, 2) + 1) + "th century" }; }
    m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?([?~%])?$/.exec(v);
    if (!m) { return { ok: false }; }
    var t = (m[3] ? +m[3] + " " : "") + (m[2] ? MONTHS[+m[2] - 1] + " " : "") + m[1];
    if (m[2] && !(+m[2] >= 1 && +m[2] <= 12)) { return { ok: false }; }
    var q = m[4] === "~" ? "about " : m[4] === "?" ? "possibly " : m[4] === "%" ? "possibly about " : "";
    return { ok: true, text: q + t };
  }
  window.UPFIEdtf = edtf;
  function edtfHelper(input) {
    var lab = input.parentNode.querySelector("label"); if (lab) { lab.appendChild(el("span", "upfi-auth-badge v-edtf", "EDTF")); }
    var out = el("div", "upfi-edtf"); input.insertAdjacentElement("afterend", out);
    function upd() {
      var v = input.value.trim(), r = edtf(v);
      if (!v) { out.innerHTML = '<span class="muted">Examples: 1985 · 1985-04-12 · 1985~ (about) · 1985? (uncertain) · 198X (the 1980s) · 1982-01/1982-03</span>'; return; }
      if (/^\d{3}0s$/.test(v)) { out.innerHTML = '<span class="warn">EDTF writes a decade as ' + v.slice(0, 3) + 'X.</span> <button type="button" class="lnk">Use ' + v.slice(0, 3) + "X</button>"; out.querySelector("button").onclick = function () { input.value = v.slice(0, 3) + "X"; fire(input); upd(); }; return; }
      out.innerHTML = r && r.ok ? '<span class="ok">✓ Reads as: ' + esc(r.text) + "</span>" : '<span class="warn">Not a valid EDTF date.</span>';
    }
    input.addEventListener("input", upd); input.upfiEdtf = upd; upd();
  }

  function init() {
    document.querySelectorAll("[data-authority]").forEach(function (f) { var k = f.getAttribute("data-authority"); if (SOURCES[k]) { picker(f, k); } });
    document.querySelectorAll("[data-vocab-badge]").forEach(function (f) {
      var lab = f.parentNode.querySelector("label"); if (lab) { lab.appendChild(el("span", "upfi-auth-badge v-" + f.getAttribute("data-vocab-badge").toLowerCase().replace(/\W+/g, ""), f.getAttribute("data-vocab-badge"))); }
    });
    document.querySelectorAll('#catalogForm [name="date"]').forEach(edtfHelper);
    creditRows();
    var rows = document.querySelector(".upfi-cr-rows");
    if (rows) { new MutationObserver(creditRows).observe(rows, { childList: true }); }
  }
  function refresh() {
    document.querySelectorAll("[data-authority]").forEach(function (f) { if (SOURCES[f.getAttribute("data-authority")] && f.upfiRefresh) { f.upfiRefresh(); } });
    document.querySelectorAll('#catalogForm [name="date"]').forEach(function (i) { if (i.upfiEdtf) { i.upfiEdtf(); } });
    creditRows();
  }
  window.UPFIVocab = { init: init, refresh: refresh, edtf: edtf };
})();
