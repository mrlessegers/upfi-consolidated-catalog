/*
 * UPFI catalog: heading pickers for the cataloger forms.
 * Modelled on the article form of mrlessegers/periodicals-sandbox.
 *
 *   data-authority="name|person|corporate"
 *       Search box over the names already used in this catalog. The list ends with
 *       "Search the Library of Congress name authorities for ..." (id.loc.gov LCNAF,
 *       personal and/or corporate names) and "+ Add ... as typed".
 *   data-authority="local"
 *       Local subject terms: search the terms already used, or add a new one.
 *   data-authority="lcsh"
 *       LC subject heading builder: a main heading (topic or place) from LCSH, then
 *       topical / geographic / form / chronological subdivisions, stored as LC writes
 *       them: "Motion pictures--Philippines--History"; several joined with "; ".
 *   data-authority="wikidata"
 *       Wikidata film search (title, year, director, country); stores the Q-number.
 *
 * The real form field stays in the page (hidden) and holds the value that is saved,
 * so drafts, the CSV download and saving work as before. Headings taken from LC are
 * remembered with their URIs in the hidden "lc_authorities" field: "Label <uri>; ...".
 */
(function () {
  "use strict";

  var LC_NAMES = "https://id.loc.gov/authorities/names/suggest2";
  var LCSH_BASE = "https://id.loc.gov/authorities/subjects/suggest2";
  var LCSH_COLL = "http://id.loc.gov/authorities/subjects/collection_";
  var LISTS = window.UPFI_LISTS || {};

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (html != null) { e.innerHTML = html; } return e; }
  function split(v) { return String(v || "").split(";").map(function (t) { return t.trim(); }).filter(Boolean); }
  function fire(input) { input.dispatchEvent(new Event("input", { bubbles: true })); }

  /* ---------------- network: id.loc.gov (fetch, JSONP fallback) and Wikidata ---------------- */
  var jsonpN = 0;
  function jsonp(url) {
    return new Promise(function (resolve, reject) {
      var cb = "upfiLc" + (++jsonpN) + "_" + Date.now(), s = document.createElement("script");
      var timer = setTimeout(function () { done(); reject(new Error("The Library of Congress did not answer. Try again in a moment.")); }, 10000);
      function done() { clearTimeout(timer); delete window[cb]; s.remove(); }
      window[cb] = function (d) { done(); resolve(d); };
      s.onerror = function () { done(); reject(new Error("The Library of Congress could not be reached. Try again in a moment.")); };
      s.src = url + "&callback=" + cb;
      document.head.appendChild(s);
    });
  }
  function lcGet(base, params) {
    var url = base + "?" + Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    return fetch(url, { headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) { throw new Error("HTTP " + r.status); } return r.json(); })
      .catch(function () { return jsonp(url); })
      .then(function (j) {
        return (j.hits || []).map(function (h) {
          return { label: String(h.aLabel || h.suggestLabel || h.label || "").replace(/^-+\s*/, ""), uri: String(h.uri || "").replace(/^https:/, "http:"), see: h.vLabel || "" };
        }).filter(function (h) { return h.label; });
      });
  }
  function uniq(hits) { var seen = {}; return hits.filter(function (h) { if (seen[h.label]) { return false; } seen[h.label] = 1; return true; }); }

  function lookupNames(q, type) {
    var p = { q: q, searchtype: "keyword", count: 12 };
    if (type === "person") { p.rdftype = "PersonalName"; }
    if (type === "corporate") { p.rdftype = "CorporateName"; }
    return lcGet(LC_NAMES, p);
  }
  /* kind: subject | place | topic | place2 | form | period | begins (same as the periodicals form) */
  function lookupLcsh(q, kind) {
    var n = kind === "begins" ? 40 : 15;
    if (kind === "begins") { return lcGet(LCSH_BASE, { q: q, count: n }); }
    if (kind === "place" || kind === "place2") {
      return Promise.all([
        lcGet(LC_NAMES, { q: q, searchtype: "keyword", rdftype: "Geographic", count: n }),
        lcGet(LCSH_BASE, { q: q, searchtype: "keyword", rdftype: "Geographic", count: n })
      ]).then(function (r) { return uniq(r[0].concat(r[1])); });
    }
    if (kind === "form") { return lcGet(LCSH_BASE, { q: q, searchtype: "keyword", memberOf: LCSH_COLL + "GenreFormSubdivisions", count: n }); }
    if (kind === "topic" || kind === "period") {
      return lcGet(LCSH_BASE, { q: q, searchtype: "keyword", memberOf: LCSH_COLL + "Subdivisions", rdftype: kind === "topic" ? "Topic" : "Temporal", count: n })
        .then(function (h) { return h.length ? h : lcGet(LCSH_BASE, { q: q, searchtype: "keyword", memberOf: LCSH_COLL + "Subdivisions", count: n }); });
    }
    return lcGet(LCSH_BASE, { q: q, searchtype: "keyword", count: n });
  }
  /* Wikidata films matching the words, with original title, year, directors and countries (as the periodicals form). */
  function lookupFilms(q) {
    var types = "wd:Q11424 wd:Q24862 wd:Q506240 wd:Q202866 wd:Q93204 wd:Q24869 wd:Q229390 wd:Q5398426 wd:Q21191270";
    var sparql =
      'SELECT ?film (SAMPLE(?lab) AS ?label) (SAMPLE(?ot) AS ?orig) (MIN(YEAR(?d)) AS ?year) (MIN(?num) AS ?rank) ' +
      '(GROUP_CONCAT(DISTINCT ?dirLabel; separator="|") AS ?dirs) (GROUP_CONCAT(DISTINCT ?cname; separator="|") AS ?countries) WHERE { ' +
      'SERVICE wikibase:mwapi { bd:serviceParam wikibase:api "EntitySearch"; wikibase:endpoint "www.wikidata.org"; ' +
      "mwapi:search " + JSON.stringify(q) + '; mwapi:language "en"; mwapi:limit "30". ?film wikibase:apiOutputItem mwapi:item. ?num wikibase:apiOrdinal true. } ' +
      "?film wdt:P31 ?type . VALUES ?type { " + types + " } " +
      'OPTIONAL { ?film rdfs:label ?lab . FILTER(LANG(?lab) = "en") } ' +
      "OPTIONAL { ?film wdt:P1476 ?ot } OPTIONAL { ?film wdt:P577 ?d } " +
      'OPTIONAL { ?film wdt:P57 ?dir . ?dir rdfs:label ?dirLabel . FILTER(LANG(?dirLabel) = "en") } ' +
      'OPTIONAL { ?film wdt:P495 ?c . ?c rdfs:label ?cname . FILTER(LANG(?cname) = "en") } ' +
      "} GROUP BY ?film ORDER BY ?rank LIMIT 12";
    return fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(sparql), { headers: { Accept: "application/sparql-results+json" } })
      .then(function (r) { if (!r.ok) { throw new Error("Wikidata did not answer (HTTP " + r.status + "). Try again in a moment."); } return r.json(); })
      .then(function (j) {
        return ((j.results || {}).bindings || []).map(function (b) {
          function v(k) { return b[k] ? b[k].value : ""; }
          return { qid: v("film").replace(/^.*\//, ""), label: v("label"), orig: v("orig"), year: v("year"),
            directors: v("dirs") ? v("dirs").split("|") : [], countries: v("countries") ? v("countries").split("|") : [] };
        });
      }, function (e) { throw new Error(e && /HTTP/.test(e.message) ? e.message : "Wikidata could not be reached. Try again in a moment."); });
  }
  function joinNames(list) { return list.length < 3 ? list.join(" and ") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]; }

  /* ---------------- LC URIs remembered in the hidden lc_authorities field ---------------- */
  var store = null;
  function readLinks() {
    var out = {}, re = /\s*([^;<]+?)\s*<([^>]+)>/g, m;
    while (store && (m = re.exec(store.value))) { out[m[1]] = m[2]; }
    return out;
  }
  function writeLinks(map) {
    if (!store) { return; }
    store.value = Object.keys(map).map(function (k) { return k + " <" + map[k] + ">"; }).join("; ");
  }
  function setLink(label, uri) { var m = readLinks(); if (uri) { m[label] = uri; } else { delete m[label]; } writeLinks(m); }
  function prune() {
    var used = {};
    document.querySelectorAll("[data-authority]").forEach(function (f) { split(f.value).forEach(function (t) { used[t] = 1; }); });
    document.querySelectorAll('[name="credits"]').forEach(function (f) { split(f.value).forEach(function (t) { used[t.split("|")[0].trim()] = 1; }); });
    var m = readLinks(), ch = false;
    Object.keys(m).forEach(function (k) { if (!used[k]) { delete m[k]; ch = true; } });
    if (ch) { writeLinks(m); }
  }

  /* ---------------- shared bits: chips, result panel ---------------- */
  var NAME_TITLES = { name: "Library of Congress name authorities", person: "Library of Congress personal names", corporate: "Library of Congress corporate names" };

  function drawChips(box, field, isLcsh) {
    var links = readLinks();
    box.innerHTML = split(field.value).map(function (h, i) {
      var uri = links[h];
      return '<span class="upfi-chip' + (uri ? " lc" : "") + (isLcsh ? " lcsh" : "") + '">' + esc(isLcsh ? lcDisplay(h) : h) +
        (uri ? ' <a href="' + esc(uri) + '" target="_blank" rel="noopener" title="' + esc(uri) + '">LC</a>' : "") +
        '<button type="button" title="Remove" data-i="' + i + '">&times;</button></span>';
    }).join("");
  }
  function addValue(field, h, uri) {
    var list = split(field.value);
    if (list.indexOf(h) === -1) { list.push(h); }
    field.value = list.join("; ");
    if (uri) { setLink(h, uri); }
    fire(field);
  }
  function panel(holder, title) {
    var p = holder.querySelector(":scope > .upfi-ext") || holder.appendChild(el("div", "upfi-ext"));
    p.innerHTML = '<div class="upfi-ext-h"><span>' + title + '</span><button type="button" title="Close">&times;</button></div><div class="upfi-ext-b"><div class="upfi-ext-msg">Searching…</div></div>';
    p.classList.add("open");
    p.querySelector(".upfi-ext-h button").onclick = function () { p.classList.remove("open"); };
    return { el: p, body: p.querySelector(".upfi-ext-b"), close: function () { p.classList.remove("open"); } };
  }

  /* local list search: every word must appear; headings starting with the words first */
  function searchList(list, q) {
    var words = norm(q).split(" ").filter(Boolean);
    return list.filter(function (x) { var n = norm(x[0]); return words.every(function (w) { return n.indexOf(w) > -1; }); })
      .sort(function (a, b) { return norm(a[0]).indexOf(words[0]) - norm(b[0]).indexOf(words[0]) || b[1] - a[1]; }).slice(0, 8);
  }

  /* ---------------- picker: names (LC) and local subjects ---------------- */
  function picker(field) {
    var kind = field.getAttribute("data-authority");
    var isName = kind !== "local";
    var list = isName ? (kind === "corporate" ? LISTS.corporate : kind === "person" ? LISTS.persons : (LISTS.persons || []).concat(LISTS.corporate || [])) : LISTS.subjects;
    list = list || [];
    var wrap = field.parentNode;
    field.classList.add("d-none");
    var ui = el("div", "upfi-pk");
    ui.innerHTML = '<div class="upfi-chips"></div><div class="upfi-pk-row"><input type="search" class="form-control" autocomplete="off" placeholder="' +
      (isName ? (kind === "corporate" ? "Search organisations, e.g. Regal Films" : "Search names, e.g. Brocka") : "Search subjects, e.g. family") + '"><div class="upfi-drop"></div></div>';
    field.insertAdjacentElement("afterend", ui);
    var chips = ui.querySelector(".upfi-chips"), input = ui.querySelector("input"), drop = ui.querySelector(".upfi-drop");
    var lab = wrap.querySelector("label");
    lab.appendChild(el("span", "upfi-auth-badge" + (isName ? "" : " local"), isName ? "LCNAF" : "Local"));
    input.id = field.id + "_q"; lab.setAttribute("for", input.id);
    var active = -1;

    function redraw() { drawChips(chips, field, false); }
    function close() { drop.classList.remove("open"); active = -1; }
    function draw() {
      var q = input.value.trim(); if (!q) { close(); return; }
      var hits = searchList(list, q);
      var html = hits.map(function (x) {
        return '<div class="opt" data-h="' + esc(x[0]) + '"><span>' + esc(x[0]) + '</span><small>' + x[1] + " record" + (x[1] == 1 ? "" : "s") + "</small></div>";
      }).join("");
      if (!hits.length) { html = '<div class="opt-msg">No heading in the catalog matches “' + esc(q) + "”.</div>"; }
      if (isName) { html += '<div class="opt ext" data-ext="1">Search the ' + NAME_TITLES[kind] + " for “" + esc(q) + "”</div>"; }
      html += '<div class="opt add" data-add="1">+ Add “' + esc(q) + "” as typed</div>";
      drop.innerHTML = html; drop.classList.add("open"); active = -1;
    }
    function choose(o) {
      var q = input.value.trim();
      if (o.dataset.ext) { lcNames(q); close(); return; }
      addValue(field, o.dataset.add ? q : o.dataset.h);
      input.value = ""; close(); input.focus();
    }
    function lcNames(q) {
      var p = panel(ui, esc(NAME_TITLES[kind]) + " · “" + esc(q) + "”");
      lookupNames(q, kind).then(function (hits) {
        if (!hits.length) { p.body.innerHTML = '<div class="upfi-ext-msg">No Library of Congress name matches. Try the surname only, or add the name as typed.</div>'; return; }
        p.body.innerHTML = hits.map(function (h, i) {
          return '<div class="xr" data-i="' + i + '"><div class="h">' + esc(h.label) + '</div><div class="src">' + esc(h.uri.replace(/^https?:\/\/id\.loc\.gov\/authorities\//, "")) +
            (h.see && h.see !== h.label ? " · also: " + esc(h.see) : "") + ' · <a href="' + esc(h.uri) + '" target="_blank" rel="noopener">view record</a></div></div>';
        }).join("");
        p.body.querySelectorAll(".xr").forEach(function (r) {
          r.addEventListener("click", function (e) {
            if (e.target.tagName === "A") { return; }
            var h = hits[+r.dataset.i]; addValue(field, h.label, h.uri); input.value = ""; p.close(); input.focus();
          });
        });
      }).catch(function (e) { p.body.innerHTML = '<div class="upfi-ext-msg">' + esc(e.message) + "</div>"; });
    }

    input.addEventListener("input", draw);
    input.addEventListener("focus", draw);
    input.addEventListener("blur", function () { setTimeout(close, 180); });
    input.addEventListener("keydown", function (ev) {
      var opts = drop.querySelectorAll(".opt");
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault(); active = Math.max(0, Math.min(opts.length - 1, active + (ev.key === "ArrowDown" ? 1 : -1)));
        opts.forEach(function (o, i) { o.classList.toggle("active", i === active); });
      } else if (ev.key === "Enter") { ev.preventDefault(); if (input.value.trim() && opts.length) { choose(opts[active < 0 ? 0 : active]); } }
      else if (ev.key === "Escape") { close(); }
    });
    drop.addEventListener("mousedown", function (ev) { var o = ev.target.closest(".opt"); if (o) { ev.preventDefault(); choose(o); } });
    chips.addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) { return; }
      var l = split(field.value); l.splice(+b.dataset.i, 1); field.value = l.join("; "); fire(field);
    });
    field.addEventListener("input", function () { prune(); redraw(); });
    field.upfiRefresh = redraw;
    redraw();
  }

  /* ---------------- LCSH builder: heading -- subdivision -- subdivision ---------------- */
  var LC_KINDS = {
    subject: ["Main heading: topic", "Search LCSH, e.g. motion pictures, film festivals"],
    place: ["Main heading: place", "Search LC place names, e.g. Philippines, Manila"],
    topic: ["Topical subdivision", "e.g. history, social aspects, criticism"],
    place2: ["Geographic subdivision", "e.g. Philippines, Manila"],
    form: ["Form subdivision", "e.g. drama, interviews, juvenile films"],
    period: ["Chronological subdivision", "e.g. 20th century, 1946-1986"]
  };
  var LC_LABEL = { subject: "topic", place: "place", topic: "topical", place2: "geographic", form: "form", period: "period", begins: "LCSH", local: "" };
  function lcDisplay(h) { return String(h).split(/\s*--\s*/).join(" -- "); }

  function lcshBuilder(field) {
    var wrap = field.parentNode, chain = [];
    field.classList.add("d-none");
    var lab = wrap.querySelector("label");
    lab.appendChild(el("span", "upfi-auth-badge", "LCSH"));
    var ui = el("div", "upfi-lcb-wrap");
    ui.innerHTML = '<div class="upfi-chips"></div><div class="upfi-lcb">' +
      '<div class="upfi-lcchain"></div>' +
      '<div class="upfi-lcq"><select class="form-select" aria-label="Part of the heading"></select><div class="upfi-pk-row"><input type="search" class="form-control" autocomplete="off"><div class="upfi-drop"></div></div>' +
      '<button type="button" class="btn btn-outline-dark upfi-lc-go">Search LC</button></div>' +
      '<div class="upfi-lcnext"></div>' +
      '<div class="upfi-lcact"><button type="button" class="btn btn-dark upfi-lc-add" disabled>Add heading</button>' +
      '<button type="button" class="btn btn-link upfi-lc-clear">Start again</button>' +
      '<span class="form-text m-0">Check that each subdivision may be used under the heading (LC Subject Headings Manual).</span></div></div>';
    field.insertAdjacentElement("afterend", ui);
    var chips = ui.querySelector(".upfi-chips"), box = ui.querySelector(".upfi-lcb"), cEl = ui.querySelector(".upfi-lcchain"),
      sel = ui.querySelector("select"), input = ui.querySelector("input"), drop = ui.querySelector(".upfi-drop"),
      next = ui.querySelector(".upfi-lcnext"), addBtn = ui.querySelector(".upfi-lc-add");
    input.id = field.id + "_q"; lab.setAttribute("for", input.id);
    var active = -1, fullUri = "";

    function lcString() { return chain.map(function (x) { return x.t; }).join("--"); }
    function kinds() { return chain.length ? ["topic", "place2", "form", "period"] : ["subject", "place"]; }
    function drawChain() {
      cEl.innerHTML = chain.length ? chain.map(function (x, i) {
        return (i ? '<span class="upfi-lcsep">--</span>' : "") + '<span class="upfi-lcseg' + (i ? "" : " main") + (x.typed ? " typed" : "") + '" title="' +
          esc(x.uri || (x.typed ? "Typed by the cataloger, not checked against LC" : "")) + '">' + esc(x.t) +
          (LC_LABEL[x.kind] ? " <small>" + LC_LABEL[x.kind] + (x.typed ? ", typed" : "") + "</small>" : "") +
          '<button type="button" title="Remove this' + (i < chain.length - 1 ? " and what follows" : "") + '" data-lci="' + i + '">&times;</button></span>';
      }).join("") : '<span class="empty">Start with a main heading, then add subdivisions.</span>';
      var keep = sel.value, ks = kinds();
      sel.innerHTML = ks.map(function (k) { return '<option value="' + k + '">' + LC_KINDS[k][0] + "</option>"; }).join("");
      if (ks.indexOf(keep) > -1) { sel.value = keep; }
      input.placeholder = LC_KINDS[sel.value][1];
      addBtn.disabled = !chain.length;
      addBtn.textContent = chain.length ? "Add “" + lcDisplay(lcString()) + "”" : "Add heading";
      drawNext();
    }
    /* subdivisions already used after this string in the catalog, and LC strings that begin with it */
    function drawNext() {
      if (!chain.length) { next.innerHTML = ""; return; }
      var pre = lcString() + "--", seen = {};
      (LISTS.lcsh || []).forEach(function (h) { if (h[0].indexOf(pre) === 0) { var nx = h[0].slice(pre.length).split("--")[0]; seen[nx] = (seen[nx] || 0) + h[1]; } });
      var used = Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; }).slice(0, 12);
      next.innerHTML = (used.length ? "Used in this catalog after it: " + used.map(function (u) { return '<button type="button" class="used" data-next="' + esc(u) + '">-- ' + esc(u) + "</button>"; }).join("") + " · " : "") +
        '<button type="button" class="lnk">LC headings that begin with “' + esc(lcDisplay(lcString())) + ' --”</button>';
      next.querySelectorAll(".used").forEach(function (b) { b.onclick = function () { push([{ t: b.dataset.next, kind: "local" }]); }; });
      next.querySelector(".lnk").onclick = function () { lookup("begins", lcString() + "--"); };
    }
    function set(segs, uri) { chain = segs; fullUri = uri || ""; drawChain(); input.value = ""; input.focus(); }
    function push(segs) { set(chain.concat(segs)); }
    function lcSplit(label, kind, uri) {
      return String(label).split(/\s*--\s*/).filter(Boolean).map(function (t, i) { return { t: t, kind: i ? (kind === "local" ? "local" : "begins") : kind, uri: i ? "" : uri }; });
    }
    /* "Manila (Philippines)" as a geographic subdivision is entered indirectly: --Philippines--Manila */
    function placeSub(label, uri) {
      var m = String(label).match(/^(.+?)\s*\(([^().]+)\)$/);
      return m ? [{ t: m[2], kind: "place2", uri: "" }, { t: m[1], kind: "place2", uri: uri }] : [{ t: label, kind: "place2", uri: uri }];
    }
    function choose(kind, label, uri) {
      if (kind === "subject" || kind === "place") { set(lcSplit(label, kind, uri), uri); return; }
      if (kind === "begins") {
        set(lcSplit(label, chain[0] ? chain[0].kind : "subject", chain[0] ? chain[0].uri : "").map(function (x, i) { return chain[i] && chain[i].t === x.t ? chain[i] : x; }), uri);
        return;
      }
      if (kind === "place2") { push(placeSub(label, uri)); return; }
      push([{ t: label, kind: kind, uri: uri }]);
    }
    function lookup(kind, q) {
      var title = kind === "begins" ? "LCSH headings beginning “" + esc(lcDisplay(q.replace(/--$/, ""))) + " --”" : "Library of Congress · " + esc(LC_KINDS[kind][0].toLowerCase()) + " · “" + esc(q) + "”";
      var p = panel(box, title);
      lookupLcsh(q, kind).then(function (hits) {
        hits = uniq(hits);
        if (!hits.length) {
          p.body.innerHTML = '<div class="upfi-ext-msg">' + (kind === "begins" ? "LC has no established headings that begin with this. Add subdivisions one at a time instead." :
            'No Library of Congress match. Try other words, or <button type="button" class="lnk">use “' + esc(q) + '” as typed</button> (it will be marked typed).') + "</div>";
          var b = p.body.querySelector(".lnk"); if (b) { b.onclick = function () { p.close(); asTyped(q); }; }
          return;
        }
        p.body.innerHTML = hits.map(function (h, i) {
          var shown = kind === "place2" ? "-- " + placeSub(h.label).map(function (x) { return x.t; }).join(" -- ") : (kind === "subject" || kind === "place" || kind === "begins" ? "" : "-- ") + lcDisplay(h.label);
          return '<div class="xr" data-i="' + i + '"><div class="h">' + esc(shown) + '</div><div class="src">' + esc(h.uri.replace(/^https?:\/\/id\.loc\.gov\/authorities\//, "")) +
            (h.see && h.see !== h.label ? " · also: " + esc(h.see) : "") + ' · <a href="' + esc(h.uri) + '" target="_blank" rel="noopener">view record</a></div></div>';
        }).join("");
        p.body.querySelectorAll(".xr").forEach(function (r) {
          r.addEventListener("click", function (e) { if (e.target.tagName === "A") { return; } var h = hits[+r.dataset.i]; p.close(); choose(kind, h.label, h.uri); });
        });
      }).catch(function (e) { p.body.innerHTML = '<div class="upfi-ext-msg">' + esc(e.message) + "</div>"; });
    }
    function asTyped(q) { var seg = { t: q, kind: sel.value, typed: true }; if (!chain.length) { set([seg]); } else { push([seg]); } }
    function close() { drop.classList.remove("open"); active = -1; }
    function draw() {
      var q = input.value.trim(); if (!q) { close(); return; }
      var html = "";
      if (!chain.length) {
        html = searchList(LISTS.lcsh || [], q).map(function (x) {
          return '<div class="opt" data-h="' + esc(x[0]) + '"><span>' + esc(lcDisplay(x[0])) + "</span><small>" + x[1] + " in catalog</small></div>";
        }).join("");
      }
      html += '<div class="opt ext" data-ext="1">Search the Library of Congress (' + esc(LC_KINDS[sel.value][0].toLowerCase()) + ") for “" + esc(q) + "”</div>" +
        '<div class="opt add" data-add="1">+ Use “' + esc(q) + "” as typed</div>";
      drop.innerHTML = html; drop.classList.add("open"); active = -1;
    }
    function pick(o) {
      var q = input.value.trim();
      close();
      if (o.dataset.ext) { lookup(sel.value, q); return; }
      if (o.dataset.add) { asTyped(q); return; }
      var h = o.dataset.h, uri = (LISTS.lcshUris || {})[h] || "";
      set(lcSplit(h, "subject", "").map(function (x, i) { return i ? Object.assign(x, { kind: "local" }) : x; }), uri);
    }
    input.addEventListener("input", draw);
    input.addEventListener("blur", function () { setTimeout(close, 180); });
    input.addEventListener("keydown", function (ev) {
      var opts = drop.querySelectorAll(".opt");
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault(); active = Math.max(0, Math.min(opts.length - 1, active + (ev.key === "ArrowDown" ? 1 : -1)));
        opts.forEach(function (o, i) { o.classList.toggle("active", i === active); });
      } else if (ev.key === "Enter") {
        ev.preventDefault(); var q = input.value.trim(); if (!q) { return; }
        if (active > -1 && opts[active]) { pick(opts[active]); } else { close(); lookup(sel.value, q); }
      } else if (ev.key === "Escape") { close(); }
    });
    drop.addEventListener("mousedown", function (ev) { var o = ev.target.closest(".opt"); if (o) { ev.preventDefault(); pick(o); } });
    sel.addEventListener("change", function () { input.placeholder = LC_KINDS[sel.value][1]; input.focus(); });
    ui.querySelector(".upfi-lc-go").onclick = function () { var q = input.value.trim(); if (q) { close(); lookup(sel.value, q); } else { input.focus(); } };
    ui.querySelector(".upfi-lc-clear").onclick = function () { chain = []; fullUri = ""; drawChain(); };
    cEl.addEventListener("click", function (ev) {
      var b = ev.target.closest("button[data-lci]"); if (!b) { return; }
      chain = chain.slice(0, +b.dataset.lci); fullUri = ""; drawChain();
    });
    addBtn.onclick = function () {
      if (!chain.length) { return; }
      /* link the whole string when LC established it as a whole, or when it is a single checked heading */
      var typed = chain.some(function (x) { return x.typed; });
      var uri = typed ? "" : (fullUri && chain.every(function (x) { return x.kind !== "topic" && x.kind !== "place2" && x.kind !== "form" && x.kind !== "period"; }) ? fullUri : (chain.length === 1 ? chain[0].uri : ""));
      addValue(field, lcString(), uri);
      chain = []; fullUri = ""; drawChain();
    };
    chips.addEventListener("click", function (ev) {
      var b = ev.target.closest("button"); if (!b) { return; }
      var l = split(field.value); l.splice(+b.dataset.i, 1); field.value = l.join("; "); fire(field);
    });
    function redraw() { drawChips(chips, field, true); }
    field.addEventListener("input", function () { prune(); redraw(); });
    field.upfiRefresh = redraw;
    drawChain(); redraw();
  }

  /* ---------------- Wikidata film ---------------- */
  function wikidata(field) {
    var wrap = field.parentNode, form = field.form;
    field.classList.add("d-none");
    var lab = wrap.querySelector("label");
    lab.appendChild(el("span", "upfi-auth-badge wd", "Wikidata"));
    var ui = el("div", "upfi-pk");
    ui.innerHTML = '<div class="upfi-chips"></div><div class="upfi-wd-row"><input type="search" class="form-control" autocomplete="off" placeholder="Film title, e.g. Insiang">' +
      '<button type="button" class="btn btn-outline-dark">Search Wikidata</button></div>';
    field.insertAdjacentElement("afterend", ui);
    var chips = ui.querySelector(".upfi-chips"), input = ui.querySelector("input");
    input.id = field.id + "_q"; lab.setAttribute("for", input.id);
    var labelKey = "upfiWd:" + location.pathname;
    function labels() { try { return JSON.parse(sessionStorage.getItem(labelKey) || "{}"); } catch (e) { return {}; } }
    function redraw() {
      var q = field.value.trim(), has = /^Q\d+$/.test(q);
      chips.innerHTML = has ? '<span class="upfi-chip wd">' + esc(labels()[q] || "Wikidata item") +
        ' <a href="https://www.wikidata.org/wiki/' + q + '" target="_blank" rel="noopener">' + q + '</a><button type="button" title="Remove">&times;</button></span>' : "";
      ui.querySelector(".upfi-wd-row").classList.toggle("d-none", has);
    }
    function go() {
      var q = input.value.trim(); if (q.length < 2) { input.focus(); return; }
      var p = panel(ui, "Wikidata · films · “" + esc(q) + "”");
      lookupFilms(q).then(function (hits) {
        if (!hits.length) { p.body.innerHTML = '<div class="upfi-ext-msg">No film of that title on Wikidata. Check the spelling or try the original title.</div>'; return; }
        p.body.innerHTML = hits.map(function (h, i) {
          var line = (h.label || h.orig) + " (" + [h.countries.join("/"), joinNames(h.directors), h.year].filter(Boolean).join(", ") + ")";
          return '<div class="xr" data-i="' + i + '"><div class="h">' + esc(line) + '</div><div class="src">Wikidata ' + esc(h.qid) +
            (h.orig && h.orig !== h.label ? " · original title: " + esc(h.orig) : "") +
            ' · <a href="https://www.wikidata.org/wiki/' + esc(h.qid) + '" target="_blank" rel="noopener">view</a></div></div>';
        }).join("");
        p.body.querySelectorAll(".xr").forEach(function (r) {
          r.addEventListener("click", function (e) {
            if (e.target.tagName === "A") { return; }
            var h = hits[+r.dataset.i], name = (h.label || h.orig) + (h.year ? " (" + h.year + ")" : "");
            var l = labels(); l[h.qid] = name + (h.directors.length ? ", dir. " + joinNames(h.directors) : ""); sessionStorage.setItem(labelKey, JSON.stringify(l));
            field.value = h.qid; fire(field);
            /* film-related materials (not AV records, which describe the film itself): fill Related Film if empty */
            var rw = form && form.querySelector('[name="related_work"]');
            var isAv = form && form.querySelector('[name="run_time"]');
            if (rw && !isAv && !rw.value.trim()) { rw.value = name; fire(rw); }
            input.value = ""; p.close();
          });
        });
      }).catch(function (e) { p.body.innerHTML = '<div class="upfi-ext-msg">' + esc(e.message) + "</div>"; });
    }
    ui.querySelector(".upfi-wd-row button").onclick = go;
    input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); go(); } });
    chips.addEventListener("click", function (ev) { if (ev.target.closest("button")) { field.value = ""; fire(field); } });
    field.addEventListener("input", redraw);
    field.upfiRefresh = redraw;
    redraw();
  }

  function init() {
    store = $("f_lc_authorities");
    document.querySelectorAll("[data-authority]").forEach(function (f) {
      var k = f.getAttribute("data-authority");
      if (k === "lcsh") { lcshBuilder(f); } else if (k === "wikidata") { wikidata(f); } else if (NAME_TITLES[k] || k === "local") { picker(f); }
    });
  }
  function refresh() { document.querySelectorAll("[data-authority]").forEach(function (f) { var k = f.getAttribute("data-authority"); if (f.upfiRefresh && (NAME_TITLES[k] || k === "local" || k === "lcsh" || k === "wikidata")) { f.upfiRefresh(); } }); }

  window.UPFIAuthority = { init: init, refresh: refresh, lookupNames: lookupNames, lookupLcsh: lookupLcsh, lookupFilms: lookupFilms };
})();
