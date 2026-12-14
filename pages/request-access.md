---
title: Request Access
layout: page
permalink: /request-access.html
---
{%- assign all = site.data[site.metadata] | where_exp: 'item','item.objectid' -%}
<div class="row g-4">
<div class="col-lg-8">
<h1 class="upfi-title">Request access</h1>
<p class="lead">Most holdings of the UPFI Film Archives and Library are available for research viewing on site, by appointment. Use this form to request viewing, a reproduction, permission to use material, or a cataloger account.</p>

<form id="accessForm" class="upfi-form" novalidate>
  <fieldset class="upfi-fieldset">
    <legend>About you</legend>
    <div class="row g-3">
      <div class="col-md-6"><label class="form-label" for="a_name">Full name *</label><input class="form-control" id="a_name" name="name" required autocomplete="name"></div>
      <div class="col-md-6"><label class="form-label" for="a_email">E-mail *</label><input class="form-control" id="a_email" name="email" type="email" required autocomplete="email"></div>
      <div class="col-md-6"><label class="form-label" for="a_aff">Institution / affiliation</label><input class="form-control" id="a_aff" name="affiliation" autocomplete="organization"></div>
      <div class="col-md-6"><label class="form-label" for="a_role">I am a…</label>
        <select class="form-select" id="a_role" name="role"><option>Student</option><option>Faculty / researcher</option><option>Filmmaker / producer</option><option>Archivist / librarian</option><option>Journalist / writer</option><option>UPFI staff</option><option>Other</option></select></div>
    </div>
  </fieldset>
  <fieldset class="upfi-fieldset">
    <legend>Your request</legend>
    <div class="row g-3">
      <div class="col-md-6"><label class="form-label" for="a_type">Type of request *</label>
        <select class="form-select" id="a_type" name="request_type" required>
          <option value="viewing">Research viewing on site</option>
          <option value="reproduction">Reproduction / digital copy</option>
          <option value="use">Use in a publication, exhibition or production</option>
          <option value="cataloger">Cataloger account (UPFI staff and volunteers)</option>
        </select></div>
      <div class="col-md-6" id="ghRow"><label class="form-label" for="a_gh">GitHub username</label><input class="form-control" id="a_gh" name="github" placeholder="Needed for cataloger accounts"></div>
      <div class="col-12" id="itemsRow">
        <label class="form-label" for="a_items">Items requested</label>
        <div id="itemChips" class="mb-2"></div>
        <textarea class="form-control" id="a_items" name="items" rows="2" placeholder="Accession numbers or titles, one per line"></textarea>
        <div class="form-text">Use the “Request access” button on an item page to add it here.</div>
      </div>
      <div class="col-md-6"><label class="form-label" for="a_dates">Preferred dates</label><input class="form-control" id="a_dates" name="preferred_dates" placeholder="e.g. weekdays in February"></div>
      <div class="col-12"><label class="form-label" for="a_purpose">Purpose of request *</label><textarea class="form-control" id="a_purpose" name="purpose" rows="4" required></textarea></div>
      <div class="col-12"><div class="form-check">
        <input class="form-check-input" type="checkbox" id="a_agree" name="agree" value="yes" required>
        <label class="form-check-label" for="a_agree">I agree to follow the archive's access and reproduction policies and to credit the UPFI Film Archives and Library. *</label>
      </div></div>
    </div>
  </fieldset>
  <div id="accessMsg" class="mb-3" role="status" aria-live="polite"></div>
  <button type="submit" class="btn btn-primary btn-lg">Send request</button>
</form>
</div>
<div class="col-lg-4">
  <div class="upfi-panel upfi-panel-muted">
    <h2 class="h5">What happens next</h2>
    <p class="small">Archive staff review requests and reply by e-mail, usually within a week. Viewing is by appointment at the UPFI Film Archives and Library, U.P. Diliman.</p>
    <p class="small mb-0">Access conditions differ per item; see “Access Conditions” and “Rights” on each record.</p>
  </div>
</div>
</div>

<script>
var upfiTitles = {
  {%- for i in all -%}{{ i.objectid | jsonify }}:[{{ i.identifier | default: '' | jsonify }},{{ i.title | truncate: 90 | jsonify }}]{% unless forloop.last %},{% endunless %}{%- endfor -%}
};
</script>
{% include upfi/config-js.html %}
<script>
(function () {
  var cfg = UPFI.config, form = document.getElementById("accessForm"), msg = document.getElementById("accessMsg");
  var p = new URLSearchParams(location.search);
  function esc(s) { return String(s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* items passed from item pages (?items=id1,id2) */
  var ids = (p.get("items") || "").split(",").filter(function (x) { return upfiTitles[x]; });
  var stored = JSON.parse(sessionStorage.getItem("upfiRequestItems") || "[]");
  ids = stored.concat(ids).filter(function (x, i, a) { return a.indexOf(x) === i && upfiTitles[x]; });
  sessionStorage.setItem("upfiRequestItems", JSON.stringify(ids));
  function drawChips() {
    document.getElementById("itemChips").innerHTML = ids.map(function (id) {
      var t = upfiTitles[id];
      return '<span class="upfi-chip d-inline-flex align-items-center gap-2 px-3 py-1 me-1 mb-1">' + esc(t[0] ? t[0] + " — " : "") + esc(t[1]) +
        ' <button type="button" class="btn-close" aria-label="Remove" data-id="' + esc(id) + '"></button></span>';
    }).join("");
  }
  drawChips();
  document.getElementById("itemChips").addEventListener("click", function (e) {
    if (!e.target.dataset.id) { return; }
    ids.splice(ids.indexOf(e.target.dataset.id), 1);
    sessionStorage.setItem("upfiRequestItems", JSON.stringify(ids)); drawChips();
  });

  var typeSel = document.getElementById("a_type");
  if (p.get("type")) { typeSel.value = p.get("type"); }
  function syncType() {
    var cat = typeSel.value === "cataloger";
    document.getElementById("ghRow").classList.toggle("d-none", !cat);
    document.getElementById("itemsRow").classList.toggle("d-none", cat);
  }
  typeSel.addEventListener("change", syncType); syncType();

  function payload() {
    var d = {};
    new FormData(form).forEach(function (v, k) { d[k] = String(v).trim(); });
    d.items = ids.map(function (id) { var t = upfiTitles[id]; return id + " | " + t[0] + " | " + t[1]; }).concat(d.items ? d.items.split("\n") : []).join("\n");
    d.submitted = new Date().toISOString();
    d.page = location.href.split("?")[0];
    return d;
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!form.checkValidity()) { form.classList.add("was-validated"); msg.innerHTML = '<div class="alert alert-danger">Please complete the required fields.</div>'; return; }
    var d = payload();
    var ref = "UPFI-AR-" + d.submitted.slice(0, 10).replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
    d.reference = ref;
    var done = function (how) {
      sessionStorage.removeItem("upfiRequestItems");
      form.reset(); ids = []; drawChips(); syncType();
      msg.innerHTML = '<div class="alert alert-success"><strong>Thank you.</strong> ' + how + " Your reference is <strong>" + ref + "</strong>.</div>";
    };
    if (cfg.accessEndpoint) {
      msg.innerHTML = '<div class="alert alert-secondary"><span class="spinner-border spinner-border-sm"></span> Sending…</div>';
      fetch(cfg.accessEndpoint, { method: "POST", mode: "no-cors", body: new URLSearchParams(d) })
        .then(function () { done("Your request was sent to the archive staff."); })
        .catch(function () { msg.innerHTML = '<div class="alert alert-danger">The request could not be sent. Please try again later.</div>'; });
    } else if (cfg.accessEmail) {
      var body = Object.keys(d).map(function (k) { return k + ": " + d[k]; }).join("\n");
      location.href = "mailto:" + cfg.accessEmail + "?subject=" + encodeURIComponent("Access request " + ref + " (" + d.request_type + ")") + "&body=" + encodeURIComponent(body);
      done("Your e-mail program should open with the request filled in; please press Send there.");
    } else {
      msg.innerHTML = '<div class="alert alert-warning">Online requests are not switched on yet for this catalog. Please contact the UPFI Film Archives and Library directly.</div>';
    }
  });
})();
</script>
