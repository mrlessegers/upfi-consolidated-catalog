---
title: Collections
layout: page
permalink: /collections.html
---
{%- assign all = site.data[site.metadata] | where_exp: 'item','item.objectid' -%}
<div class="upfi-intro mb-4">
  <h1 class="upfi-title">Collections</h1>
  <p class="lead">The UPFI Film Archives and Library holds moving images on film, videotape and digital files, together with the posters, stills, scripts, promotional materials, objects and records that document Philippine cinema and the history of the U.P. Film Center and Film Institute. This consolidated catalog brings the archive's separate databases together in one place.</p>
  <a class="btn btn-primary" href="{{ '/browse.html' | relative_url }}">Browse all {{ all.size }} records</a>
</div>

{% include upfi/format-tiles.html blurbs=true %}

<h2 class="upfi-section-title">All collections</h2>
<p class="text-muted">Named collections and series within the archive. Select one to see its records across every format.</p>
{%- assign bysource = all | group_by: 'source' | sort: 'name' -%}
<ul class="upfi-colllist list-unstyled">
{%- for s in bysource -%}{%- if s.name != "" -%}
  {%- assign dates = s.items | map: 'date' -%}
  {%- assign mods = s.items | map: 'module' | uniq -%}
  <li>
    <a class="h5 mb-1 d-inline-block" href="{{ '/browse.html' | relative_url }}?source={{ s.name | url_encode }}">{{ s.name }}</a>
    <div class="upfi-meta">{% include upfi/date-range.html dates=dates %} · {{ s.size }} record{% unless s.size == 1 %}s{% endunless %} · {% for k in mods %}{% assign mm = site.data.catalog-modules.modules | where: 'key', k | first %}{{ mm.label }}{% unless forloop.last %}, {% endunless %}{% endfor %}</div>
  </li>
{%- endif -%}{%- endfor -%}
</ul>
