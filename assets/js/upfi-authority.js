/*
 * UPFI catalog: authority lookups for the cataloger forms.
 *
 * Inputs marked data-authority="lcsh|name|person|corporate|wikidata" get a
 * type-ahead list:
 *   lcsh       Library of Congress Subject Headings   (id.loc.gov)
 *   name       LC Name Authority File, any name       (id.loc.gov)
 *   person     LC Name Authority File, PersonalName   (id.loc.gov)
 *   corporate  LC Name Authority File, CorporateName  (id.loc.gov)
 *   wikidata   Wikidata items (films)                 (wikidata.org)
 *
 * Fields hold several terms separated by semicolons; the lookup works on the
 * term being typed. Picked LC headings are remembered with their URIs in the
 * hidden "lc_authorities" field as "Label <uri>; Label <uri>", which the item
 * page uses to link each name or subject to id.loc.gov. Free-text local terms
 * are still allowed.
 */
(function () {
  "use strict";

  var LC = "https://id.loc.gov/authorities/";
  var SOURCES = {
    lcsh: { name: "LCSH", url: function (q) { return LC + "subjects/suggest2?searchtype=keyword&count=10&q=" + encodeURIComponent(q); } },
    name: { name: "LCNAF", url: function (q) { return LC + "names/suggest2?searchtype=keyword&count=10&q=" + encodeURIComponent(q); } },
    person: { name: "LCNAF", url: function (q) { return LC + "names/suggest2?searchtype=keyword&rdftype=PersonalName&count=10&q=" + encodeURIComponent(q); } },
    corporate: { name: "LCNAF", url: function (q) { return LC + "names/suggest2?searchtype=keyword&rdftype=CorporateName&count=10&q=" + encodeURIComponent(q); } },
    wikidata: { name: "Wikidata", url: function (q) {
      return "https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&type=item&limit=10&language=en&uselang=en&search=" + encodeURIComponent(q);
    } }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* JSONP fallback for id.loc.gov in case a browser blocks the cross-site fetch */
  var jsonpN = 0;
  function jsonp(url) {
    return new Promise(function (resolve, reject) {
      var cb = "upfiLc" + (++jsonpN) + "_" + Date.now();
      var s = document.createElement("script");
      var timer = setTimeout(function () { cleanup(); reject(new Error("Lookup timed out")); }, 8000);
      function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
      window[cb] = function (data) { cleanup(); resolve(data); };
      s.onerror = function () { cleanup(); reject(new Error("Lookup failed")); };
      s.src = url + "&callback=" + cb;
      document.head.appendChild(s);
    });
  }
  function getJSON(url, allowJsonp) {
    return fetch(url, { headers: { "Accept": "application/json" } }).then(function (r) {
      if (!r.ok) { throw new Error("HTTP " + r.status); }
      return r.json();
    }).catch(function (e) { if (allowJsonp) { return jsonp(url); } throw e; });
  }

  function search(kind, q) {
    var src = SOURCES[kind];
    if (kind === "wikidata") {
      return getJSON(src.url(q), false).then(function (d) {
        return (d.search || []).map(function (h) {
          return { label: h.label || h.id, value: h.id, uri: "https://www.wikidata.org/wiki/" + h.id, note: h.description || "", code: h.id };
        });
      });
    }
    return getJSON(src.url(q), true).then(function (d) {
      return (d.hits || []).map(function (h) {
        var label = h.aLabel || h.suggestLabel || h.label;
        var note = (h.vLabel && h.vLabel !== label) ? "see also: " + h.vLabel : "";
        var uri = String(h.uri || "").replace(/^https:/, "http:");
        return { label: label, value: label, uri: uri, note: note, code: h.token || uri.split("/").pop() };
      }).filter(function (h) { return h.label && h.uri; });
    });
  }

  /* ---------- stored authority links ("Label <uri>; …") ---------- */
  var store = null;
  function readLinks() {
    var out = {};
    if (!store || !store.value) { return out; }
    var re = /\s*([^;<]+?)\s*<([^>]+)>/g, m;
    while ((m = re.exec(store.value))) { out[m[1]] = m[2]; }
    return out;
  }
  function writeLinks(map) {
    if (!store) { return; }
    store.value = Object.keys(map).map(function (k) { return k + " <" + map[k] + ">"; }).join("; ");
    store.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function termsIn(input) { return input.value.split(";").map(function (t) { return t.trim(); }).filter(Boolean); }

  /* drop links whose label no longer appears in any LC field */
  function prune() {
    var used = {};
    document.querySelectorAll("[data-authority]:not([data-authority=wikidata])").forEach(function (el) {
      termsIn(el).forEach(function (t) { used[t] = true; });
    });
    var map = readLinks(), changed = false;
    Object.keys(map).forEach(function (k) { if (!used[k]) { delete map[k]; changed = true; } });
    if (changed) { writeLinks(map); }
  }

  /* ---------- UI ---------- */
  function attach(input) {
    var kind = input.getAttribute("data-authority");
    if (!SOURCES[kind]) { return; }
    var multi = kind !== "wikidata";
    var wrap = input.parentNode;
    wrap.classList.add("upfi-auth-wrap");

    var badge = document.createElement("span");
    badge.className = "upfi-auth-badge";
    badge.textContent = SOURCES[kind].name;
    badge.title = "Type to search " + SOURCES[kind].name;
    wrap.querySelector("label").appendChild(badge);

    var list = document.createElement("div");
    list.className = "upfi-auth-list d-none";
    list.setAttribute("role", "listbox");
    input.insertAdjacentElement("afterend", list);

    var linked = document.createElement("div");
    linked.className = "upfi-auth-linked";
    list.insertAdjacentElement("afterend", linked);

    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");

    var hits = [], active = -1, timer = null, seq = 0;

    function current() {
      if (!multi) { return input.value.trim(); }
      var parts = input.value.split(";");
      return parts[parts.length - 1].trim();
    }
    function close() { list.classList.add("d-none"); input.setAttribute("aria-expanded", "false"); active = -1; }
    function render(msg) {
      if (msg) {
        list.innerHTML = '<div class="upfi-auth-msg">' + msg + "</div>";
      } else {
        list.innerHTML = hits.map(function (h, i) {
          return '<div class="upfi-auth-opt' + (i === active ? " active" : "") + '" role="option" data-i="' + i + '">' +
            '<span class="upfi-auth-label">' + esc(h.label) + "</span>" +
            (h.note ? '<span class="upfi-auth-note">' + esc(h.note) + "</span>" : "") +
            '<span class="upfi-auth-code">' + esc(h.code) + "</span></div>";
        }).join("");
      }
      list.classList.remove("d-none");
      input.setAttribute("aria-expanded", "true");
    }
    function choose(h) {
      if (multi) {
        var parts = input.value.split(";").map(function (t) { return t.trim(); });
        parts[parts.length - 1] = h.value;
        var seen = {};
        parts = parts.filter(function (t) { if (!t || seen[t]) { return false; } seen[t] = true; return true; });
        input.value = parts.join("; ") + "; ";
        var map = readLinks(); map[h.label] = h.uri; writeLinks(map);
      } else {
        input.value = h.value;
        input.dataset.wdLabel = h.label + (h.note ? " (" + h.note + ")" : "");
      }
      input.dispatchEvent(new Event("input", { bubbles: true }));
      close();
      showLinked();
      input.focus();
    }
    function showLinked() {
      if (multi) {
        var map = readLinks();
        var items = termsIn(input).filter(function (t) { return map[t]; });
        linked.innerHTML = items.map(function (t) {
          return '<a class="upfi-auth-chip" href="' + esc(map[t]) + '" target="_blank" rel="noopener" title="' + esc(map[t]) + '">' + esc(t) + " <span>" + esc(map[t].split("/").pop()) + "</span></a>";
        }).join("");
      } else {
        var v = input.value.trim();
        linked.innerHTML = /^Q\d+$/.test(v)
          ? '<a class="upfi-auth-chip" href="https://www.wikidata.org/wiki/' + v + '" target="_blank" rel="noopener">' + esc(input.dataset.wdLabel || "Open in Wikidata") + " <span>" + v + "</span></a>"
          : "";
      }
    }

    input.addEventListener("input", function (ev) {
      if (ev.isTrusted === false) { return; }
      prune(); showLinked();
      var q = current();
      clearTimeout(timer);
      if (q.length < 2 || (!multi && /^Q\d+$/.test(q))) { close(); return; }
      timer = setTimeout(function () {
        var my = ++seq;
        render("Searching " + SOURCES[kind].name + "…");
        search(kind, q).then(function (r) {
          if (my !== seq) { return; }
          hits = r; active = -1;
          if (!hits.length) { render("No " + SOURCES[kind].name + " match. A local term is fine; just keep typing."); return; }
          render();
        }).catch(function () {
          if (my !== seq) { return; }
          render(SOURCES[kind].name + " could not be reached. You can still type the heading by hand.");
        });
      }, 300);
    });
    input.addEventListener("keydown", function (ev) {
      if (list.classList.contains("d-none") || !hits.length) { return; }
      if (ev.key === "ArrowDown") { active = Math.min(hits.length - 1, active + 1); render(); ev.preventDefault(); }
      else if (ev.key === "ArrowUp") { active = Math.max(0, active - 1); render(); ev.preventDefault(); }
      else if (ev.key === "Enter" && active > -1) { choose(hits[active]); ev.preventDefault(); }
      else if (ev.key === "Escape") { close(); }
    });
    list.addEventListener("mousedown", function (ev) {
      var opt = ev.target.closest(".upfi-auth-opt");
      if (opt) { ev.preventDefault(); choose(hits[+opt.dataset.i]); }
    });
    input.addEventListener("blur", function () { setTimeout(close, 150); });
    input.upfiRefresh = showLinked;
    showLinked();
  }

  function init() {
    store = document.getElementById("f_lc_authorities");
    document.querySelectorAll("[data-authority]").forEach(attach);
  }
  /* re-draw the "linked" chips after a draft is restored or the form is cleared */
  function refresh() {
    document.querySelectorAll("[data-authority]").forEach(function (el) { if (el.upfiRefresh) { el.upfiRefresh(); } });
  }

  window.UPFIAuthority = { init: init, refresh: refresh, search: search };
})();
