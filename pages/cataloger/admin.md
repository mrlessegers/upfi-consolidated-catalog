---
title: Admin
layout: page
permalink: /cataloger/admin.html
sitemap: false
---
<nav aria-label="breadcrumb"><ol class="breadcrumb small mb-2 upfi-admin-crumbs">
  <li class="breadcrumb-item"><a href="{{ '/cataloger/' | relative_url }}">Catalogers</a></li>
  <li class="breadcrumb-item active" aria-current="page">Admin</li>
</ol></nav>
<h1 class="upfi-title">Admin</h1>

<div id="adminGate" class="upfi-panel">
  <p class="mb-2" id="gateMsg">Sign in with an administrator account to manage catalogers and access requests.</p>
  <div id="adminGsi"></div>
</div>

<div id="adminApp" class="d-none">
  <ul class="nav upfi-admin-tabs mb-4" role="tablist">
    <li class="nav-item"><button class="nav-link active" data-tab="catalogers" type="button">Catalogers <span id="catCount" class="upfi-n"></span></button></li>
    <li class="nav-item"><button class="nav-link" data-tab="requests" type="button">Access requests <span id="reqCount" class="upfi-n"></span></button></li>
    <li class="nav-item"><button class="nav-link" data-tab="collections" type="button">Collections</button></li>
    <li class="nav-item"><button class="nav-link" data-tab="settings" type="button">Site settings</button></li>
  </ul>
  <div id="adminMsg" role="status" aria-live="polite"></div>

  <section id="tab-catalogers">
    <form id="addForm" class="upfi-admin-add" autocomplete="off">
      <input class="form-control" name="email" type="email" placeholder="E-mail (the Google account they sign in with)" required aria-label="E-mail">
      <input class="form-control" name="name" placeholder="Name" aria-label="Name">
      <select class="form-select" name="role" aria-label="Role"><option>Cataloger</option><option>Administrator</option></select>
      <button class="btn btn-dark" type="submit">Add cataloger</button>
    </form>
    <div class="table-responsive">
      <table class="table upfi-admin-table align-middle">
        <thead><tr><th>E-mail</th><th>Name</th><th>Role</th><th>Active</th><th></th></tr></thead>
        <tbody id="catRows"><tr><td colspan="5" class="text-muted">Loading…</td></tr></tbody>
      </table>
    </div>
    <p class="small text-muted">Changes apply within a minute. People sign in at <a href="{{ '/cataloger/' | relative_url }}">Catalogers</a> with Google; no GitHub account is needed.</p>
  </section>

  <section id="tab-collections" class="d-none">
    <p class="text-muted">Hide a collection to remove it from the home page, menus, browse and search. Records are not deleted; Show brings it back. The site rebuilds in a minute or two.</p>
    <div class="table-responsive">
      <table class="table upfi-admin-table align-middle">
        <thead><tr><th>Collection</th><th>Records</th><th>Status</th><th></th></tr></thead>
        <tbody id="colRows"><tr><td colspan="4" class="text-muted">Loading…</td></tr></tbody>
      </table>
    </div>
    <p class="small text-muted">Hiding is visibility only: the records remain in the public repository until the catalog moves to a private one.</p>
  </section>

  <section id="tab-settings" class="d-none">
    <div class="upfi-panel d-flex flex-wrap align-items-center gap-3">
      <div class="me-auto"><strong>Request Access</strong><div class="small text-muted">When off, the Request Access links and buttons disappear, the request page says requests are closed, and the backend rejects new requests.</div></div>
      <span id="raState" class="badge text-bg-secondary">…</span>
      <button id="raBtn" class="btn btn-dark btn-sm" type="button">…</button>
    </div>
  </section>

  <section id="tab-requests" class="d-none">
    <div class="upfi-admin-filter mb-3">
      <select id="reqFilter" class="form-select" aria-label="Show">
        <option value="open">Open (new, in review, approved, scheduled)</option>
        <option value="">All</option>
        <option>new</option><option>in review</option><option>approved</option><option>scheduled</option><option>declined</option><option>done</option>
      </select>
      <input id="reqSearch" class="form-control" type="search" placeholder="Search name, e-mail, items…" aria-label="Search requests">
    </div>
    <div id="reqList"><p class="text-muted">Loading…</p></div>
  </section>
</div>

{% include upfi/config-js.html %}
<script>
(function () {
  var STATUSES = ["new", "in review", "approved", "scheduled", "declined", "done"];
  var gate = document.getElementById("adminGate"), app = document.getElementById("adminApp"), msg = document.getElementById("adminMsg");
  var cats = [], reqs = [];
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function flash(kind, text) { msg.innerHTML = '<div class="alert alert-' + kind + ' py-2">' + esc(text) + "</div>"; if (kind === "success") { setTimeout(function () { msg.innerHTML = ""; }, 2500); } }
  function fail(e) {
    if (e.status === 401) { UPFI.logout(); showGate("Your sign-in has expired. Please sign in again."); return; }
    flash("danger", e.message);
  }

  function showGate(text) {
    app.classList.add("d-none"); gate.classList.remove("d-none");
    if (text) { document.getElementById("gateMsg").textContent = text; }
    if (!UPFI.configured()) { document.getElementById("gateMsg").textContent = "Cataloger sign-in is not switched on yet."; return; }
    var el = document.getElementById("adminGsi"); el.innerHTML = "";
    UPFI.renderSignIn(el, start, function (e) { document.getElementById("gateMsg").textContent = e.message; });
  }
  function start() {
    var u = UPFI.getUser();
    if (!UPFI.isSignedIn()) { showGate(); return; }
    if (!u || u.role !== "Administrator") { showGate("You are signed in as " + (u ? u.email : "?") + ", which is not an administrator account."); return; }
    gate.classList.add("d-none"); app.classList.remove("d-none");
    loadCats(); loadReqs();
  }

  /* ---------- tabs ---------- */
  document.querySelectorAll(".upfi-admin-tabs [data-tab]").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".upfi-admin-tabs .nav-link").forEach(function (x) { x.classList.toggle("active", x === b); });
      document.getElementById("tab-catalogers").classList.toggle("d-none", b.dataset.tab !== "catalogers");
      document.getElementById("tab-requests").classList.toggle("d-none", b.dataset.tab !== "requests");
      document.getElementById("tab-collections").classList.toggle("d-none", b.dataset.tab !== "collections");
      document.getElementById("tab-settings").classList.toggle("d-none", b.dataset.tab !== "settings");
      msg.innerHTML = "";
    });
  });

  /* ---------- catalogers ---------- */
  function loadCats() { UPFI.call("listCatalogers").then(function (j) { cats = j.catalogers; drawCats(); }).catch(fail); }
  function drawCats() {
    var me = (UPFI.getUser() || {}).email;
    document.getElementById("catCount").textContent = cats.filter(function (c) { return c.active; }).length;
    document.getElementById("catRows").innerHTML = cats.length ? cats.map(function (c, i) {
      var self = c.email === me;
      return '<tr data-i="' + i + '"' + (c.active ? "" : ' class="upfi-inactive"') + '><td>' + esc(c.email) + (self ? ' <span class="upfi-you">you</span>' : "") + "</td>" +
        '<td><input class="form-control form-control-sm" data-k="name" value="' + esc(c.name) + '" aria-label="Name"></td>' +
        '<td><select class="form-select form-select-sm" data-k="role"' + (self ? " disabled" : "") + ' aria-label="Role"><option' + (c.role === "Cataloger" ? " selected" : "") + ">Cataloger</option><option" + (c.role === "Administrator" ? " selected" : "") + ">Administrator</option></select></td>" +
        '<td><div class="form-check form-switch m-0"><input class="form-check-input" type="checkbox" data-k="active"' + (c.active ? " checked" : "") + (self ? " disabled" : "") + ' aria-label="Active"></div></td>' +
        '<td class="text-end">' + (self ? "" : '<button type="button" class="btn btn-link btn-sm text-danger p-0" data-remove="1">Remove</button>') + "</td></tr>";
    }).join("") : '<tr><td colspan="5" class="text-muted">No catalogers yet.</td></tr>';
  }
  function saveCat(c) {
    return UPFI.call("saveCataloger", { cataloger: c }).then(function (j) { cats = j.catalogers; drawCats(); flash("success", "Saved " + c.email + "."); }).catch(function (e) { fail(e); drawCats(); });
  }
  document.getElementById("catRows").addEventListener("change", function (ev) {
    var tr = ev.target.closest("tr[data-i]"); if (!tr) { return; }
    var c = Object.assign({}, cats[+tr.dataset.i]), k = ev.target.dataset.k;
    c[k] = k === "active" ? ev.target.checked : ev.target.value;
    saveCat(c);
  });
  document.getElementById("catRows").addEventListener("click", function (ev) {
    if (!ev.target.dataset.remove) { return; }
    var c = cats[+ev.target.closest("tr").dataset.i];
    if (!confirm("Remove " + c.email + " from the catalogers list?")) { return; }
    UPFI.call("removeCataloger", { email: c.email }).then(function (j) { cats = j.catalogers; drawCats(); flash("success", "Removed " + c.email + "."); }).catch(fail);
  });
  document.getElementById("addForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, email = f.email.value.trim().toLowerCase();
    if (cats.some(function (c) { return c.email === email; })) { flash("warning", email + " is already on the list."); return; }
    saveCat({ email: email, name: f.name.value.trim(), role: f.role.value, active: true }).then(function () { f.reset(); });
  });

  /* ---------- access requests ---------- */
  function loadReqs() { UPFI.call("listRequests").then(function (j) { reqs = j.requests; drawReqs(); }).catch(fail); }
  function drawReqs() {
    var f = document.getElementById("reqFilter").value, q = document.getElementById("reqSearch").value.toLowerCase();
    var open = ["new", "in review", "approved", "scheduled"];
    document.getElementById("reqCount").textContent = reqs.filter(function (r) { return r.status === "new"; }).length || "";
    var list = reqs.filter(function (r) {
      var st = r.status || "new";
      if (f === "open" ? open.indexOf(st) === -1 : (f && st !== f)) { return false; }
      return !q || [r.name, r.email, r.affiliation, r.items, r.purpose, r.reference].join(" ").toLowerCase().indexOf(q) > -1;
    });
    document.getElementById("reqList").innerHTML = list.length ? list.map(function (r) {
      var i = reqs.indexOf(r), st = r.status || "new";
      return '<article class="upfi-req" data-i="' + i + '"><header><div><strong>' + esc(r.name) + '</strong> <a href="mailto:' + esc(r.email) + '?subject=' + encodeURIComponent("Your UPFI access request " + (r.reference || "")) + '">' + esc(r.email) + "</a>" +
        (r.affiliation ? ' <span class="text-muted">· ' + esc(r.affiliation) + "</span>" : "") + (r.role ? ' <span class="text-muted">· ' + esc(r.role) + "</span>" : "") +
        '<div class="small text-muted">' + esc(r.reference) + " · " + esc(r.submitted) + (r.preferred_dates ? " · prefers " + esc(r.preferred_dates) : "") + "</div></div>" +
        '<select class="form-select form-select-sm upfi-req-status st-' + st.replace(/\s/g, "-") + '" aria-label="Status">' + STATUSES.map(function (s) { return "<option" + (s === st ? " selected" : "") + ">" + s + "</option>"; }).join("") + "</select></header>" +
        (r.items ? '<div class="upfi-req-items">' + esc(r.items).replace(/\n/g, "<br>") + "</div>" : "") +
        '<p class="mb-2">' + esc(r.purpose) + "</p>" +
        '<textarea class="form-control form-control-sm" rows="1" placeholder="Staff notes (saved when you leave the box)">' + esc(r["staff notes"]) + "</textarea></article>";
    }).join("") : '<p class="text-muted">No requests here.</p>';
  }
  function updateReq(i, patch) {
    var r = reqs[i];
    return UPFI.call("updateRequest", Object.assign({ row: r.row, reference: r.reference }, patch)).then(function () {
      if (patch.status != null) { r.status = patch.status; } if (patch.notes != null) { r["staff notes"] = patch.notes; }
      flash("success", "Saved " + (r.reference || "request") + "."); drawReqs();
    }).catch(function (e) { fail(e); if (e.status === 409) { loadReqs(); } });
  }
  document.getElementById("reqList").addEventListener("change", function (ev) {
    var a = ev.target.closest(".upfi-req"); if (!a) { return; }
    if (ev.target.tagName === "SELECT") { updateReq(+a.dataset.i, { status: ev.target.value }); }
    if (ev.target.tagName === "TEXTAREA") { updateReq(+a.dataset.i, { notes: ev.target.value }); }
  });
  document.getElementById("reqFilter").addEventListener("change", drawReqs);
  document.getElementById("reqSearch").addEventListener("input", drawReqs);

  /* ---------- collections ---------- */
  var COLS = [{% for m in site.data.catalog-modules.modules %}{% assign n = site.data[site.metadata] | where: 'module', m.key %}{ key: {{ m.key | jsonify }}, label: {{ m.label | jsonify }}, n: {{ n.size }} }{% unless forloop.last %},{% endunless %}{% endfor %}];
  var hiddenNow = {{ site.data.hidden-collections.hidden | jsonify }} || [];
  function drawCols() {
    document.getElementById("colRows").innerHTML = COLS.map(function (c) {
      var h = hiddenNow.indexOf(c.key) > -1;
      return "<tr><td>" + esc(c.label) + "</td><td>" + c.n + "</td><td>" + (h ? '<span class="badge text-bg-secondary">Hidden</span>' : "Public") + '</td><td class="text-end"><button class="btn btn-sm ' + (h ? "btn-dark" : "btn-outline-dark") + '" data-key="' + c.key + '" data-hide="' + (h ? 0 : 1) + '" type="button">' + (h ? "Show" : "Hide") + "</button></td></tr>";
    }).join("");
  }
  function loadCols() { UPFI.call("listHidden").then(function (j) { hiddenNow = j.hidden; drawCols(); }).catch(function () { drawCols(); }); }
  document.getElementById("colRows").addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-key]"); if (!b) { return; }
    b.disabled = true;
    UPFI.call("setCollectionHidden", { key: b.dataset.key, hidden: b.dataset.hide === "1" }).then(function (j) {
      hiddenNow = j.hidden; drawCols(); flash("success", "Saved. The public site updates after the next rebuild.");
    }).catch(function (e) { fail(e); drawCols(); });
  });
  drawCols();

  var raOn = {{ site.data.site-settings.request_access | default: true | jsonify }};
  function drawRa() {
    document.getElementById("raState").textContent = raOn ? "On" : "Off";
    document.getElementById("raBtn").textContent = raOn ? "Turn off" : "Turn on";
  }
  document.getElementById("raBtn").addEventListener("click", function () {
    var b = this; b.disabled = true;
    UPFI.call("setRequestAccess", { enabled: !raOn }).then(function (j) {
      raOn = j.request_access; drawRa(); flash("success", "Saved. The public site updates after the next rebuild.");
    }).catch(fail).then(function () { b.disabled = false; });
  });
  drawRa();

  start();
  if (UPFI.isSignedIn()) { loadCols(); UPFI.call("getSettings").then(function (j) { raOn = j.request_access; drawRa(); }).catch(function () {}); }
})();
</script>
