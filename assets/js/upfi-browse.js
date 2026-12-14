/* UPFI browse sorter: search, facets, sort, grid/list view, URL state. */
(function () {
  "use strict";
  var items = window.upfiItems || [];
  var facetDefs = window.upfiFacetDefs || [];
  var modules = (window.UPFI_CONFIG && window.UPFI_CONFIG.modules) || {};
  var PAGE = 36;

  var els = {
    q: document.getElementById("upfiQ"),
    form: document.getElementById("upfiSearch"),
    media: document.getElementById("upfiMedia"),
    facets: document.getElementById("upfiFacets"),
    reset: document.getElementById("upfiReset"),
    count: document.getElementById("upfiCount"),
    sort: document.getElementById("upfiSort"),
    results: document.getElementById("upfiResults"),
    more: document.getElementById("upfiMore"),
    empty: document.getElementById("upfiEmpty"),
    active: document.getElementById("upfiActive"),
    views: document.querySelectorAll("[data-view]")
  };

  var KEY = { source: "s", object_type: "ot", module: "m" };
  function keyOf(f) { return KEY[f] || f; }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function year(d) { var m = /(\d{4})/.exec(d || ""); return m ? parseInt(m[1], 10) : null; }
  function decade(d) { var y = year(d); return y ? Math.floor(y / 10) * 10 + "s" : ""; }
  function split(v) {
    return String(v || "").split(";").map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function valuesOf(it, f) {
    if (f === "decade") { return it._dec ? [it._dec] : []; }
    if (f === "module") { return it.m ? [it.m] : []; }
    return split(it[keyOf(f)]);
  }
  function label(f, v) { return f === "module" && modules[v] ? modules[v].label : v; }

  items.forEach(function (it) {
    it._dec = decade(it.d);
    it._y = year(it.d);
    it._hay = [it.t, it.c, it.i, it.s, it.ot, it.desc, it.x, it.d, it.tr || ""].join(" ").toLowerCase();
  });

  /* ---------- state ---------- */
  var state = { q: "", sort: "title", view: "grid", media: false, sel: {}, shown: PAGE };

  function readUrl() {
    var p = new URLSearchParams(location.search);
    state.q = p.get("q") || "";
    if (!state.q && location.hash.length > 1) {
      var h = decodeURIComponent(location.hash.slice(1));
      if (h !== "maincontent") { state.q = h; }
    }
    state.sort = p.get("sort") || "title";
    state.view = p.get("view") || localStorage.getItem("upfiView") || "grid";
    state.media = p.get("media") === "1";
    state.sel = {};
    facetDefs.forEach(function (fd) {
      var v = p.get(fd.field);
      if (v) { state.sel[fd.field] = v.split("|"); }
    });
  }
  function writeUrl() {
    var p = new URLSearchParams();
    if (state.q) { p.set("q", state.q); }
    if (state.sort !== "title") { p.set("sort", state.sort); }
    if (state.view !== "grid") { p.set("view", state.view); }
    if (state.media) { p.set("media", "1"); }
    Object.keys(state.sel).forEach(function (f) {
      if (state.sel[f].length) { p.set(f, state.sel[f].join("|")); }
    });
    var qs = p.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
  }

  /* ---------- filtering ---------- */
  function matches(it, skipFacet) {
    if (state.media && !it.img && !it.yt) { return false; }
    if (state.q) {
      var terms = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var t = 0; t < terms.length; t++) {
        if (it._hay.indexOf(terms[t]) === -1) { return false; }
      }
    }
    for (var f in state.sel) {
      if (f === skipFacet || !state.sel[f].length) { continue; }
      var vals = valuesOf(it, f);
      var ok = state.sel[f].some(function (s) { return vals.indexOf(s) !== -1; });
      if (!ok) { return false; }
    }
    return true;
  }

  function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function sortItems(list) {
    var s = state.sort;
    var norm = function (t) { return t.toLowerCase().replace(/^[\[\]"'“‘(\s]+/, "").replace(/^(the|a|an|ang|mga) /, ""); };
    var byTitle = function (a, b) { return cmp(norm(a.t), norm(b.t)); };
    list.sort(function (a, b) {
      switch (s) {
        case "title-desc": return -byTitle(a, b);
        case "date": return (a._y == null) - (b._y == null) || cmp(a.d, b.d) || byTitle(a, b);
        case "date-desc": return (a._y == null) - (b._y == null) || -cmp(a.d, b.d) || byTitle(a, b);
        case "identifier": return cmp(a.i, b.i) || byTitle(a, b);
        case "added-desc": return b.n - a.n;
        case "module": return cmp(label("module", a.m), label("module", b.m)) || byTitle(a, b);
        default: return byTitle(a, b);
      }
    });
    return list;
  }

  /* ---------- rendering ---------- */
  function placeholder(it) {
    var mod = modules[it.m] ? modules[it.m].label : "Record";
    return '<div class="upfi-ph"><span>' + esc(mod) + '</span></div>';
  }
  function thumb(it) {
    if (it.img) { return '<img loading="lazy" src="' + esc(it.img) + '" alt="">'; }
    if (it.yt) { return '<img loading="lazy" src="https://img.youtube.com/vi/' + esc(it.yt) + '/hqdefault.jpg" alt="">'; }
    return placeholder(it);
  }
  function meta(it) {
    var bits = [];
    if (it.d) { bits.push(esc(it.d)); }
    if (it.rt) { bits.push(esc(it.rt)); }
    if (it.i) { bits.push('<span class="upfi-acc">' + esc(it.i) + "</span>"); }
    return bits.join(" · ");
  }
  function badge(it) {
    var m = modules[it.m];
    return m ? '<span class="upfi-badge upfi-badge-' + esc(m.group) + '">' + esc(it.ot || m.label) + "</span>" : "";
  }
  function card(it) {
    var href = window.upfiItemBase + encodeURIComponent(it.id);
    if (state.view === "list") {
      return '<div class="col-12"><a class="upfi-row" href="' + href + '">' +
        '<div class="upfi-row-thumb">' + thumb(it) + "</div>" +
        '<div class="upfi-row-body">' + badge(it) +
        '<h3 class="upfi-card-title">' + esc(it.t) + "</h3>" +
        '<div class="upfi-meta">' + meta(it) + "</div>" +
        (it.c ? '<div class="upfi-creator">' + esc(it.c) + "</div>" : "") +
        (it.desc ? '<p class="upfi-desc">' + esc(it.desc) + "</p>" : "") +
        (it.s ? '<div class="upfi-coll">' + esc(it.s) + "</div>" : "") +
        "</div></a></div>";
    }
    return '<div class="col-sm-6 col-xl-4"><a class="upfi-card" href="' + href + '">' +
      '<div class="upfi-card-img">' + thumb(it) + "</div>" +
      '<div class="upfi-card-body">' + badge(it) +
      '<h3 class="upfi-card-title">' + esc(it.t) + "</h3>" +
      '<div class="upfi-meta">' + meta(it) + "</div>" +
      (it.c ? '<div class="upfi-creator">' + esc(it.c) + "</div>" : "") +
      "</div></a></div>";
  }

  function renderFacets() {
    var html = "";
    facetDefs.forEach(function (fd) {
      var counts = {};
      items.forEach(function (it) {
        if (!matches(it, fd.field)) { return; }
        valuesOf(it, fd.field).forEach(function (v) { counts[v] = (counts[v] || 0) + 1; });
      });
      var sel = state.sel[fd.field] || [];
      sel.forEach(function (v) { if (!(v in counts)) { counts[v] = 0; } });
      var vals = Object.keys(counts);
      if (!vals.length) { return; }
      if (fd.field === "decade") { vals.sort(); }
      else { vals.sort(function (a, b) { return counts[b] - counts[a] || cmp(a, b); }); }
      var open = sel.length > 0 || facetDefs.indexOf(fd) < 3;
      html += '<details class="upfi-facet"' + (open ? " open" : "") + '><summary class="upfi-facet-title">' + esc(fd.label) + "</summary><ul>";
      vals.forEach(function (v, idx) {
        var id = "f_" + fd.field + "_" + idx;
        var on = sel.indexOf(v) !== -1;
        html += '<li class="' + (idx >= 10 && !on ? "upfi-more-val d-none" : "") + '"><input class="form-check-input" type="checkbox" id="' + id + '" data-f="' + esc(fd.field) + '" value="' + esc(v) + '"' + (on ? " checked" : "") + '> <label for="' + id + '">' + esc(label(fd.field, v)) + ' <span class="upfi-n">' + counts[v] + "</span></label></li>";
      });
      html += "</ul>";
      if (vals.length > 10) { html += '<button type="button" class="btn btn-link btn-sm p-0 upfi-show-all">Show all ' + vals.length + "</button>"; }
      html += "</details>";
    });
    els.facets.innerHTML = html;
  }

  function renderActive() {
    var chips = [];
    if (state.q) { chips.push(['q', '', '“' + state.q + '”']); }
    if (state.media) { chips.push(['media', '', 'Has media']); }
    Object.keys(state.sel).forEach(function (f) {
      state.sel[f].forEach(function (v) { chips.push([f, v, label(f, v)]); });
    });
    els.active.innerHTML = chips.map(function (c) {
      return '<button type="button" class="btn btn-sm upfi-chip" data-f="' + esc(c[0]) + '" data-v="' + esc(c[1]) + '">' + esc(c[2]) + ' <span aria-hidden="true">&times;</span><span class="visually-hidden"> remove filter</span></button>';
    }).join(" ");
  }

  var current = [];
  function render(resetPaging) {
    if (resetPaging) { state.shown = PAGE; }
    current = sortItems(items.filter(function (it) { return matches(it); }));
    els.count.textContent = current.length.toLocaleString() + (current.length === 1 ? " record" : " records") +
      (current.length !== items.length ? " of " + items.length.toLocaleString() : "");
    els.results.innerHTML = current.slice(0, state.shown).map(card).join("");
    els.results.className = "row g-3 upfi-view-" + state.view;
    els.more.classList.toggle("d-none", current.length <= state.shown);
    els.more.textContent = "Show more (" + (current.length - state.shown) + " remaining)";
    els.empty.classList.toggle("d-none", current.length > 0);
    els.views.forEach(function (b) { b.classList.toggle("active", b.dataset.view === state.view); });
    els.sort.value = state.sort;
    els.q.value = state.q;
    els.media.checked = state.media;
    renderFacets();
    renderActive();
    writeUrl();
  }

  /* ---------- events ---------- */
  els.form.addEventListener("submit", function () { state.q = els.q.value.trim(); render(true); });
  els.q.addEventListener("search", function () { state.q = els.q.value.trim(); render(true); });
  els.media.addEventListener("change", function () { state.media = els.media.checked; render(true); });
  els.sort.addEventListener("change", function () { state.sort = els.sort.value; render(true); });
  els.views.forEach(function (b) {
    b.addEventListener("click", function () { state.view = b.dataset.view; localStorage.setItem("upfiView", state.view); render(false); });
  });
  els.more.addEventListener("click", function () { state.shown += PAGE; render(false); });
  els.reset.addEventListener("click", function () { state.q = ""; state.media = false; state.sel = {}; render(true); });
  els.facets.addEventListener("change", function (e) {
    var t = e.target; if (!t.dataset.f) { return; }
    var arr = state.sel[t.dataset.f] || (state.sel[t.dataset.f] = []);
    if (t.checked) { arr.push(t.value); } else { arr.splice(arr.indexOf(t.value), 1); }
    render(true);
  });
  els.facets.addEventListener("click", function (e) {
    if (!e.target.classList.contains("upfi-show-all")) { return; }
    e.target.parentNode.querySelectorAll(".upfi-more-val").forEach(function (li) { li.classList.remove("d-none"); });
    e.target.remove();
  });
  els.active.addEventListener("click", function (e) {
    var b = e.target.closest(".upfi-chip"); if (!b) { return; }
    var f = b.dataset.f, v = b.dataset.v;
    if (f === "q") { state.q = ""; } else if (f === "media") { state.media = false; }
    else { state.sel[f].splice(state.sel[f].indexOf(v), 1); }
    render(true);
  });
  window.addEventListener("hashchange", function () { readUrl(); render(true); });

  readUrl();
  render(true);
})();
