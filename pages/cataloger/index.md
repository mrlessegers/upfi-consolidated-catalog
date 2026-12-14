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
      <p>Catalogers sign in with a GitHub access token. Your GitHub account must be a collaborator on the catalog repository.</p>
      <form id="loginForm">
        <label for="token" class="form-label">GitHub access token</label>
        <input id="token" type="password" class="form-control" autocomplete="off" placeholder="github_pat_…" required>
        <div class="form-check my-2">
          <input class="form-check-input" type="checkbox" id="remember">
          <label class="form-check-label" for="remember">Keep me signed in on this computer</label>
        </div>
        <button class="btn btn-primary" type="submit" id="loginBtn">Sign in</button>
        <div id="loginMsg" class="mt-3" role="status" aria-live="polite"></div>
      </form>
      <p class="small text-muted mb-0">The token is stored only in this browser and is sent only to GitHub. Do not use “keep me signed in” on shared computers.</p>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="upfi-panel upfi-panel-muted">
      <h2 class="h5">First time? Get a token (2 minutes)</h2>
      <ol class="small mb-3">
        <li>Ask the catalog administrator to add your GitHub account as a collaborator, or <a href="{{ '/request-access.html' | relative_url }}?type=cataloger">request cataloger access</a>.</li>
        <li>Accept the invitation e-mail from GitHub.</li>
        <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub → New fine-grained token</a>.</li>
        <li>Name it “UPFI catalog”, set an expiry (90 days is sensible).</li>
        <li>Resource owner: <strong>{{ site.catalog-repo | split: '/' | first }}</strong>. Repository access: <strong>Only select repositories → {{ site.catalog-repo | split: '/' | last }}</strong>.</li>
        <li>Permissions → Repository permissions → <strong>Contents: Read and write</strong>. Leave everything else as is.</li>
        <li>Generate, copy the token and paste it here.</li>
      </ol>
      <p class="small mb-0">Lost or leaked token? Delete it in GitHub settings and create a new one.</p>
    </div>
  </div>
</div>

<div id="dashboard" class="d-none">
  <div class="d-flex align-items-center gap-3 mb-4 upfi-panel">
    <img id="avatar" src="" alt="" width="56" height="56" class="rounded-circle">
    <div class="me-auto">
      <div class="h5 mb-0">Signed in as <span id="who"></span></div>
      <div class="text-muted small"><span id="role"></span> · {{ site.catalog-repo }}</div>
    </div>
    <button id="logoutBtn" class="btn btn-outline-secondary btn-sm">Sign out</button>
  </div>

  <h2 class="upfi-section-title">Add a record</h2>
  <div class="row g-3 mb-4">
    {%- assign forms = "av|Add AV Material|Digital, U-Matic, VHS, Betamax;poster|Add Posters|Release, event and festival posters;still|Add Stills|Production, publicity and on-set photographs;script|Add Script|Screenplays, treatments, dialogue lists;prmaterial|Add PR Materials|Brochures, flyers, programmes, press kits;object|Add Objects|Equipment, costumes, props, memorabilia;document|Add Documents|Correspondence and institutional records" | split: ';' -%}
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

  <div class="row g-4">
    <div class="col-lg-7">
      <h2 class="upfi-section-title">Latest catalog changes</h2>
      <div id="pagesStatus" class="small mb-2"></div>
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
        <li><a href="{{ repo_url }}/blob/{{ site.catalog-branch }}/{{ site.catalog-data-path }}" target="_blank" rel="noopener">Catalog data file on GitHub</a> (to edit or delete existing records)</li>
        <li><a href="{{ repo_url }}/settings/access" target="_blank" rel="noopener">Manage catalogers (collaborators)</a> — administrators only</li>
        {% if site.access-request-sheet and site.access-request-sheet != "" %}<li><a href="{{ site.access-request-sheet }}" target="_blank" rel="noopener">Access requests sheet</a></li>{% endif %}
        <li><a href="{{ '/data.html' | relative_url }}">Download the catalog data</a></li>
      </ul>
    </div>
  </div>
</div>

{% include upfi/config-js.html %}
<script>
(function () {
  var login = document.getElementById("loginPanel"), dash = document.getElementById("dashboard");
  function esc(s) { return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function showDash() {
    var u = UPFI.getUser();
    login.classList.add("d-none"); dash.classList.remove("d-none");
    document.getElementById("who").textContent = u.name + " (" + u.login + ")";
    document.getElementById("role").textContent = u.role || "Cataloger";
    document.getElementById("avatar").src = u.avatar || "";
    UPFI.decorate();
    UPFI.recentCommits(10).then(function (list) {
      document.getElementById("commits").innerHTML = list.map(function (c) {
        return '<li class="list-group-item"><a href="' + c.html_url + '" target="_blank" rel="noopener">' + esc(c.commit.message.split("\n")[0]) + '</a><br><span class="text-muted">' +
          esc(c.author ? c.author.login : c.commit.author.name) + " · " + new Date(c.commit.author.date).toLocaleString() + "</span></li>";
      }).join("") || '<li class="list-group-item">No changes yet.</li>';
    }).catch(function (e) { document.getElementById("commits").innerHTML = '<li class="list-group-item text-danger">' + esc(e.message) + "</li>"; });
    UPFI.pagesStatus().then(function (b) {
      var s = b.status === "built" ? "Public site is up to date" : b.status === "building" ? "Public site is rebuilding now…" : "Last site build: " + b.status;
      document.getElementById("pagesStatus").textContent = s + " (" + new Date(b.updated_at).toLocaleString() + ").";
    }).catch(function () {});
  }
  if (UPFI.getToken() && UPFI.getUser()) { showDash(); }
  document.getElementById("loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var btn = document.getElementById("loginBtn"), m = document.getElementById("loginMsg");
    btn.disabled = true; m.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Checking with GitHub…';
    UPFI.login(document.getElementById("token").value, document.getElementById("remember").checked).then(function () {
      var next = new URLSearchParams(location.search).get("next");
      if (next && next.charAt(0) === "/" && next.charAt(1) !== "/") { location.href = next; return; }
      m.innerHTML = ""; showDash();
    }).catch(function (err) {
      m.innerHTML = '<div class="alert alert-danger mb-0">' + esc(err.message) + "</div>";
    }).finally(function () { btn.disabled = false; document.getElementById("token").value = ""; });
  });
  document.getElementById("logoutBtn").addEventListener("click", function () {
    UPFI.logout(); dash.classList.add("d-none"); login.classList.remove("d-none"); UPFI.decorate();
  });
})();
</script>
