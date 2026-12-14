/*
 * UPFI catalog: Related Records picker for the cataloger forms.
 * The field (type "records") holds record numbers separated by semicolons, e.g. "pr00041; ps00001".
 * window.UPFI_RECORDS = [[objectid, title, type label, date], ...] is written by the form layout.
 */
(function () {
  "use strict";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  function split(v) { return String(v || "").split(";").map(function (t) { return t.trim(); }).filter(Boolean); }
  var REC = {}, LIST = (window.UPFI_RECORDS || []);
  LIST.forEach(function (r) { REC[r[0]] = r; r.n = norm(r[0] + " " + r[1] + " " + r[3]); });
  var self = (new URLSearchParams(location.search).get("edit") || "").trim();

  function picker(field) {
    var box = document.createElement("div"); box.className = "upfi-rel";
    box.innerHTML = '<div class="upfi-rel-list"></div><div class="upfi-pk-row"><input type="search" class="form-control" autocomplete="off" placeholder="Search records by title or number, e.g. MIFF 1982 or um00006"><div class="upfi-drop"></div></div>';
    field.insertAdjacentElement("afterend", box);
    var list = box.querySelector(".upfi-rel-list"), input = box.querySelector("input"), drop = box.querySelector(".upfi-drop"), active = -1;
    var lab = field.parentNode.querySelector("label"); input.id = field.id + "_q"; if (lab) { lab.setAttribute("for", input.id); }
    function card(id) {
      var r = REC[id];
      return '<div class="upfi-rel-card"><span class="t">' + esc(r ? r[2] : "Not in the catalog") + "</span><b>" + esc(r ? r[1] : id) + '</b><small>' + esc(id) + (r && r[3] ? " · " + esc(r[3]) : "") + '</small><button type="button" title="Remove link" data-id="' + esc(id) + '">&times;</button></div>';
    }
    function redraw() { list.innerHTML = split(field.value).map(card).join(""); }
    function set(ids) { field.value = ids.join("; "); field.dispatchEvent(new Event("input", { bubbles: true })); redraw(); }
    function close() { drop.classList.remove("open"); active = -1; }
    function draw() {
      var q = norm(input.value), w = q.split(" ").filter(Boolean); if (!w.length) { close(); return; }
      var have = split(field.value);
      var hits = LIST.filter(function (r) { return r[0] !== self && have.indexOf(r[0]) === -1 && w.every(function (t) { return r.n.indexOf(t) > -1; }); }).slice(0, 10);
      drop._hits = hits;
      drop.innerHTML = hits.length ? hits.map(function (r, i) {
        return '<div class="opt" data-i="' + i + '"><span>' + esc(r[1]) + '</span><small>' + esc(r[2]) + " · " + esc(r[0]) + (r[3] ? " · " + esc(r[3]) : "") + "</small></div>";
      }).join("") : '<div class="opt-msg">No record matches.</div>';
      drop.classList.add("open"); active = -1;
    }
    function choose(o) { var r = drop._hits[+o.dataset.i]; set(split(field.value).concat([r[0]])); input.value = ""; close(); input.focus(); }
    input.addEventListener("input", draw); input.addEventListener("focus", draw);
    input.addEventListener("blur", function () { setTimeout(close, 180); });
    input.addEventListener("keydown", function (ev) {
      var opts = drop.querySelectorAll(".opt");
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); active = Math.max(0, Math.min(opts.length - 1, active + (ev.key === "ArrowDown" ? 1 : -1))); opts.forEach(function (o, i) { o.classList.toggle("active", i === active); }); }
      else if (ev.key === "Enter") { ev.preventDefault(); if (opts.length) { choose(opts[active < 0 ? 0 : active]); } }
      else if (ev.key === "Escape") { close(); }
    });
    drop.addEventListener("mousedown", function (ev) { var o = ev.target.closest(".opt"); if (o) { ev.preventDefault(); choose(o); } });
    list.addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (b) { set(split(field.value).filter(function (x) { return x !== b.dataset.id; })); } });
    if (field.form) { field.form.addEventListener("reset", function () { setTimeout(function () { field.value = ""; redraw(); }); }); }
    field.upfiRel = redraw; redraw();
  }
  function init() { document.querySelectorAll('[data-records]').forEach(picker); }
  function refresh() { document.querySelectorAll('[data-records]').forEach(function (f) { if (f.upfiRel) { f.upfiRel(); } }); }
  window.UPFIRelated = { init: init, refresh: refresh };
})();
