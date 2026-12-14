---
title: Catalogers
layout: page
permalink: /cataloger/
sitemap: false
---
{%- assign all = site.data[site.metadata] | where_exp: 'item','item.objectid' -%}
{%- assign repo_url = 'https://github.com/' | append: site.catalog-repo -%}
<h1 class="upfi-title">Catalogers</h1>

<div id="loginPanel" class="row g-4">
  <div class="col-lg-6">
    <div class="upfi-panel">
      <h2 class="h4">Sign in</h2>
      <p>Catalogers sign in with their Google account. Only e-mail addresses on the catalogers list can add records.</p>
      <div id="gsiButton" class="my-3"></div>
      <div id="loginMsg" role="status" aria-live="polite"></div>
      <p class="small text-muted mb-0">Sign-in lasts about an hour, then Google asks again. Your Google password is never seen by this site.</p>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="upfi-panel upfi-panel-muted">
      <h2 class="h5">Need access?</h2>
      <p class="small">Ask the catalog administrator to add your e-mail address (Gmail or UP Mail) to the catalogers list. You can sign in as soon as it is added; no GitHub account is needed.</p>
      <p class="small mb-0">Wrong account? Use the Google button to choose another, or sign out of Google in this browser.</p>
    </div>
  </div>
</div>

<div id="dashboard" class="d-none">
  <div class="d-flex align-items-center gap-3 mb-4 upfi-panel">
    <img id="avatar" src="" alt="" width="56" height="56" class="rounded-circle" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">
    <div class="me-auto">
      <div class="h5 mb-0">Signed in as <span id="who"></span></div>
      <div class="text-muted small"><span id="role"></span> · <span id="email"></span></div>
    </div>
    <a class="btn btn-dark btn-sm upfi-admin-only d-none" href="{{ '/cataloger/admin.html' | relative_url }}">Admin</a>
    <button id="logoutBtn" class="btn btn-outline-secondary btn-sm">Sign out</button>
  </div>

  <h2 class="upfi-section-title">Add a record</h2>
  <div class="row g-3 mb-4">
    {%- assign forms = "av|Add AV Material|Digital, U-Matic, VHS, Betamax;optical|Add Optical Media|CDs, VCDs, DVDs, Blu-ray, LaserDiscs;openreel|Add Open Reel (Audio)|Quarter-inch and wider audiotape;cassette|Add Cassette Tape|Audio cassettes and microcassettes;poster|Add Posters|Release, event and festival posters;still|Add Stills|Production, publicity and on-set photographs;script|Add Script|Screenplays, treatments, dialogue lists;prmaterial|Add Public Relations Materials|Brochures, flyers, programmes, press kits;object|Add Objects|Equipment, costumes, props, memorabilia;document|Add Documents|Correspondence and institutional records" | split: ';' -%}
    {%- for f in forms -%}{%- assign p = f | split: '|' -%}
    <div class="col-sm-6 col-lg-3">
      <a class="upfi-addcard" href="{{ '/cataloger/add-' | append: p[0] | append: '.html' | relative_url }}">
        <span class="upfi-addcard-plus">+</span>
        <span class="fw-semibold">{{ p[1] }}</span>
        <span class="small text-muted">{{ p[2] }}</span>
      </a>
    </div>
    {%- endfor -%}
  </div>

  <h2 class="upfi-section-title">Edit a record</h2>
  <form id="editForm" class="mb-4">
    <div class="upfi-edit-box">
      <input class="form-control" id="editId" placeholder="Record number, e.g. um00012" autocomplete="off" aria-label="Record number">
      <button class="btn btn-outline-dark" type="submit">Edit</button>
    </div>
    <div class="form-text">Or open any item page and use <em>Edit record</em> under the image.</div>
    <div id="editMsg" class="small text-danger mt-1"></div>
  </form>

  <div class="row g-4">
    <div class="col-lg-7">
      <h2 class="upfi-section-title">Latest catalog changes</h2>
      <ul id="commits" class="list-group list-group-flush small"><li class="list-group-item">Loading…</li></ul>
    </div>
    <div class="col-lg-5">
      <h2 class="upfi-section-title">Records by format</h2>
      <table class="table table-sm">
        <tbody>
        {%- for m in site.data.catalog-modules.modules -%}{% assign n = all | where: 'module', m.key %}
          <tr><td><a href="{{ '/formats/' | append: m.key | append: '.html' | relative_url }}">{{ m.label }}</a></td><td class="text-end">{{ n.size }}</td></tr>
        {%- endfor -%}
          <tr class="fw-semibold"><td>Total</td><td class="text-end">{{ all.size }}</td></tr>
        </tbody>
      </table>
      <h2 class="upfi-section-title">Tools</h2>
      <ul class="small">
        <li><a href="{{ repo_url }}/blob/{{ site.catalog-branch }}/{{ site.catalog-data-path }}" target="_blank" rel="noopener">Catalog data file on GitHub</a> (to delete records)</li>
        <li class="upfi-admin-only d-none"><a href="{{ '/cataloger/admin.html' | relative_url }}">Admin: catalogers and access requests</a></li>
        {% if site.access-request-sheet and site.access-request-sheet != "" %}<li><a href="{{ site.access-request-sheet }}" target="_blank" rel="noopener">Access requests sheet</a></li>{% endif %}
        <li><a href="{{ '/data.html' | relative_url }}">Download the catalog data</a></li>
      </ul>
    </div>
  </div>
</div>

{% include upfi/config-js.html %}
<script>
(function () {
  var login = document.getElementById("loginPanel"), dash = document.getElementById("dashboard"), msg = document.getElementById("loginMsg");
  function esc(s) { return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function showDash() {
    var u = UPFI.getUser();
    login.classList.add("d-none"); dash.classList.remove("d-none");
    document.getElementById("who").textContent = u.name;
    document.getElementById("email").textContent = u.email;
    document.getElementById("role").textContent = u.role || "Cataloger";
    document.getElementById("avatar").src = u.picture || "";
    document.querySelectorAll(".upfi-admin-only").forEach(function (el) { el.classList.toggle("d-none", u.role !== "Administrator"); });
    UPFI.decorate();
    document.getElementById("editForm").onsubmit = function (ev) {
      ev.preventDefault();
      var id = document.getElementById("editId").value.trim().toLowerCase().replace(/^.*[?&]id=/, "").replace(/[#&].*$/, "");
      var url = /^[a-z]{2}\d+$/.test(id) ? UPFI.editUrl(id) : "";
      if (url) { location.href = url; } else { document.getElementById("editMsg").textContent = "Enter a record number such as um00012 (shown at the end of an item page's address)."; }
    };
    UPFI.recentCommits(10).then(function (list) {
      document.getElementById("commits").innerHTML = list.map(function (c) {
        var m = c.commit.message.split("\n")[0], by = (m.match(/ by (\S+@\S+)$/) || [])[1];
        return '<li class="list-group-item"><a href="' + c.html_url + '" target="_blank" rel="noopener">' + esc(m.replace(/ by \S+@\S+$/, "")) + '</a><br><span class="text-muted">' +
          esc(by || c.commit.author.name) + " · " + new Date(c.commit.author.date).toLocaleString() + "</span></li>";
      }).join("") || '<li class="list-group-item">No changes yet.</li>';
    }).catch(function (e) { document.getElementById("commits").innerHTML = '<li class="list-group-item text-muted">Could not load recent changes (' + esc(e.message) + ").</li>"; });
  }
  function signedIn() {
    var next = new URLSearchParams(location.search).get("next");
    if (next && next.charAt(0) === "/" && next.charAt(1) !== "/") { location.href = next; return; }
    msg.innerHTML = ""; showDash();
  }
  if (UPFI.isSignedIn()) { showDash(); }
  if (!UPFI.configured()) {
    msg.innerHTML = '<div class="alert alert-warning mb-0">Cataloger sign-in is not switched on yet. The administrator needs to finish the one-time setup (docs/catalog-backend.md in the repository).</div>';
  } else {
    UPFI.renderSignIn(document.getElementById("gsiButton"), signedIn, function (e) {
      msg.innerHTML = '<div class="alert alert-danger mb-0">' + esc(e.message) + "</div>";
    }).catch(function (e) { msg.innerHTML = '<div class="alert alert-danger mb-0">' + esc(e.message) + "</div>"; });
  }
  document.getElementById("logoutBtn").addEventListener("click", function () {
    UPFI.logout(); dash.classList.add("d-none"); login.classList.remove("d-none"); UPFI.decorate();
  });
})();
</script>
