# UPFI Consolidated Catalog

A [CollectionBuilder-GH](https://collectionbuilder.github.io/) site (Jekyll, static, GitHub Pages) that brings the
catalogs of the **UPFI Film Archives and Library** (University of the Philippines Film Institute) into one place.

- Live sandbox: https://mrlessegers.github.io/upfi-consolidated-catalog/
- Status: **sandbox**. It is meant to move to the official `upfifilmarchives` GitHub organization and Vercel.
  What is planned, decided and still to build is in [HANDOFF.md](HANDOFF.md).

This README explains how the site works and how to change its basic parts. Step-by-step instructions for catalogers and admins, with screenshots, are in the
**[Manual of Operations](docs/MANUAL.md)**. If you are new, read
*How it works*, then jump to the *How to...* section you need.

---

## 1. How it works

### 1.1 The big picture

```
 Visitors ──► static pages on GitHub Pages (Jekyll builds HTML + JS from the CSV)
                     ▲
                     │ every save = one git commit → Pages rebuilds (1–3 min)
                     │
 Catalogers ─► /cataloger/ forms ─► Google sign-in ─► Apps Script web app ─► GitHub API ─► _data/upfi-catalog.csv
```

- **One data file.** All records live in one CSV, `_data/upfi-catalog.csv` (830 records, one row each).
  Jekyll turns it into item pages, format pages, search index and the browse data. There is no database.
- **Nothing runs on a server.** The site is plain files. The "dynamic" parts (sign-in, saving records, access requests)
  are done by a small Google Apps Script web app (`apps-script/Code.gs`) that holds the GitHub token.
  The token never reaches a browser.
- **Every save is a commit** that names the cataloger's e-mail, so there is a full history and any change can be reverted.

### 1.2 Records and formats

Each row has a `module` (the format), an `objectid` (`um00001`, `dg00316`, ...) and many optional fields.

| Module (`module`) | Prefix | What it holds | Page |
|---|---|---|---|
| `digital` | `dg` | Student thesis AV and other digital moving images (665) | `/formats/digital.html` |
| `umatic` | `um` | U-Matic tapes (63) | `/formats/umatic.html` |
| `vhs`, `betamax` | `vh`, `bm` | Video cassettes | `/formats/vhs.html`, `/formats/betamax.html` |
| `optical`, `openreel`, `cassette` | `od`, `or`, `ct` | Optical media, open-reel audio, audio cassette | `/formats/optical.html`, ... |
| `poster`, `still`, `script` | `ps`, `st`, `sc` | Film-related materials | `/formats/poster.html`, ... |
| `prmaterial` | `pr` | Public relations materials (72) | `/formats/prmaterial.html` |
| `object`, `document` | `ob`, `dc` | Institutional objects and documents | `/formats/object.html`, `/formats/document.html` |

Sample records (21) fill empty formats. They are marked `[Sample]`, have `SAMPLE-` accession numbers and images named
`objects/sample-*.jpg`. Remove them before launch (see HANDOFF).

### 1.3 Main pages

| Page | File | Notes |
|---|---|---|
| Home | `index.md` + `_layouts/home-upfi.html` | Banner, search, one tile per format, recent items |
| Collections | `pages/collections.md` | Formats, then every named collection |
| Format pages | `pages/formats/*.md` + `_layouts/format-browse.html` | Each has the **browse sorter** |
| Browse All, Subjects, Data, Search, About | `pages/*.md` | |
| Item page | `pages/item.md` + `_layouts/item.html` (`/item.html?id=...`) | Built in JavaScript from the data, with related records, transcript, MARC (catalogers only) |
| Request access | `pages/request-access.md` | Public form: research viewing on site only |
| Catalogers | `pages/cataloger/` | Dashboard, **one Add AV Material form** (Digital, U-Matic, VHS, Betamax, Optical, Open Reel, Cassette), Add Posters / Stills / Script / PR Materials / Objects / Documents, Admin, MARC editor |
| LC subjects | `pages/lc-subjects.md` | A–Z index of LC headings used |

The **browse sorter** is `assets/js/upfi-browse.js`: search box, facet filters (collection, genre, form, object type,
decade...), "has media" switch, sorting, grid/list view and shareable URLs. Facets per format are set in
`_data/catalog-modules.yml`.

### 1.4 Cataloging forms

- Forms are generated, not hand-written. `_layouts/catalog-form.html` + `assets/js/upfi-catalog.js` read:
  - `_data/catalog-modules.yml` – which fields each module has, their order, which are required, facets, ID prefix;
  - `_data/catalog-fields.csv` – each field's label, input type, value list, help text and authority type;
  - `_data/catalog-groups.yml` – the form sections (Identification, People, Date/place/language, Content, Physical and technical, Condition/location/provenance...).
- The form checks required fields and duplicate accession numbers, keeps drafts in the browser, numbers records per
  format and retries if two catalogers save at once.
- **Edit record**: signed-in staff see an "Edit record" link on an item page. It opens the same form with `?edit=<objectid>`
  (backend actions `getRecord` / `update`, with a row-revision check so two people cannot overwrite each other).
- **Access panel** at the top of each form: `classification` (Public / Internal / Confidential / Sensitive Confidential)
  and an Institutional Use tick for Internal. See [docs/access-levels.md](docs/access-levels.md).
  **These are labels only. Nothing is hidden** until the site moves to a private repo on Vercel.

### 1.5 Vocabularies and authorities (`assets/js/upfi-vocab.js`, `upfi-authority.js`, `upfi-related.js`)

- **Names** (creator, contributors, credits): local catalog names, then Library of Congress name authorities, then Wikidata. LC headings are stored with their URIs in `lc_authorities`.
- **Subjects:** local `subject` terms, and `lcsh_subject` with an LCSH builder (`Heading--Subdivision`).
- **Genre/form:** LCGFT. **Language:** ISO 639. **Country:** ISO 3166 (`country`). **Places:** GeoNames (needs `geonames-username` in `_config.yml`).
- **Object type:** Getty AAT (`object_type_aat`), with a built-in list in `_data/vocab-aat.csv`.
- **Dates:** EDTF helper. **Film:** Wikidata film lookup fills `wikidata`.
- **Credits** are role-coded: `Name | FIAFcore Activity` (`_data/fiafcore-activities.csv`).
- **Related records:** `related_records` holds object IDs (`a; b`); the item page shows a strip linking both ways and records with the same `related_event`.
- **Transcripts** (Cassette and Open Reel): `transcript` + `transcript_source`; lines like `[00:01:15] SANTOS: ...` show with timestamps; searchable.

The live LC, Wikidata and GeoNames lookups were written but could not be tested from the build sandbox. Test them
on the live site.

### 1.6 MARC 21

- Item pages show a **MARC record** section and an **Edit MARC** link to signed-in catalogers only
  (decision: not public until the Vercel move).
- `assets/js/upfi-marc.js` builds MARC in the browser from the catalog fields; `scripts/export_marc.py` does the same offline
  (MARCXML and binary `.mrc`, a report, into the git-ignored `marc/` folder). **Keep the two in step.**
- Editor: `/cataloger/marc.html?edit=<objectid>`. One line per field in MarcEdit mnemonic style (`=245  10$a...`), with
  line numbers and red error lines, indicator checks per tag and required leader/001/245 checks.
- A saved edit is stored in the CSV column `marc_record` and wins over the generated MARC. "Reset" clears it.
- RDA: no 245 $h; carrier comes from 336/337/338. Holding code `PhUPFI` is a placeholder. Names and relator codes are edited by hand.
- Non-Public records are exported with sensitive/free-text fields removed.

### 1.7 Sign-in, roles and the admin page

- Catalogers sign in with **Google**. Only e-mails on the **Catalogers** tab of the admin Google Sheet can save.
- `apps-script/Code.gs` (bound to the Sheet "UPFI Consolidated Catalog User Access") verifies the Google ID token, commits with a server-side `GITHUB_TOKEN`, stores access requests in the **Requests** tab.
  Actions: `whoami`, `save`, `getRecord`, `update`, plus admin actions.
- `/cataloger/admin.html` (Administrators): add/remove catalogers and review access requests.
- Setup steps: [docs/catalog-backend.md](docs/catalog-backend.md).
- **After any change to `Code.gs` you must paste it into the Apps Script project and redeploy:** Deploy → Manage deployments → Edit → New version. Committing it to GitHub does not update the live script.

---

## 2. Repository map

```
_config.yml               site title, URL, backend URL, Google client ID, GeoNames user, catalog paths
_data/
  upfi-catalog.csv        ALL records (the database)
  catalog-modules.yml     formats: fields, required, facets, prefixes
  catalog-fields.csv      field definitions (label, type, options, help)
  catalog-groups.yml      form sections
  config-metadata.csv     which fields appear on the item page
  config-browse.csv / config-search.csv / config-table.csv   browse facets, search index, data table
  config-nav.csv          the top menu
  theme.yml               banner image, fonts, colors of the base theme
  vocab-*.csv, fiafcore-activities.csv   built-in vocabularies
_layouts/  _includes/     page templates (home-upfi, format-browse, item, catalog-form, ...), _includes/upfi/ = UPFI header/footer/tiles
_sass/_custom.scss        UPFI look (colors, fonts, light/dark)
assets/js/                upfi-catalog (forms), upfi-browse, upfi-vocab, upfi-authority, upfi-related, upfi-marc
pages/                    all pages; pages/formats = format pages, pages/cataloger = staff pages
apps-script/Code.gs       the backend web app (runs in Google, not on GitHub Pages)
scripts/                  import_sources.py, export_marc.py, fiaf_migrate.py (not merged), all run locally
docs/                     catalog-backend.md, access-levels.md
objects/                  uploaded images (and sample images)
```

---

## 3. How to...

### Change the look

- **Colors and dark mode:** `_sass/_custom.scss`. Colors are CSS variables at the top: `--upfi-bg`, `--upfi-fg`, `--upfi-muted`,
  `--upfi-rule`, `--upfi-accent` (maroon `#7b1113`), plus a dark set. The light/dark switch is in the header
  (`_includes/upfi/header.html`); the dark palette is a muted charcoal on purpose, not near-black.
- **Fonts:** headings Zen Kaku Gothic New (heavy), body Inter. Change `base-font-family` and `font-cdn` in `_data/theme.yml` and the `$sans` / heading font variables in `_sass/_custom.scss`.
- **Banner image:** `featured-image` in `_data/theme.yml` (file in `assets/img/`).
- **Logos and name:** `title`, `tagline`, `organization-name`, `organization-logo-nav`, `organization-logo-banner` in `_config.yml`.
- **Design rules the owner asked for:** minimalist white/grey, no cream; maroon and gold accents; item-page actions are a quiet text-link row (no download buttons); no stats row on the home hero. Preview visual changes before publishing them.

### Change the menu

Edit `_data/config-nav.csv` (`display_name,stub,dropdown_parent`). A row with a `dropdown_parent` goes under that menu (the "Formats" menu).

### Change the home page and About

- Home: `index.md` and `_layouts/home-upfi.html`; format tiles in `_includes/upfi/format-tiles.html`.
- About: `pages/about.md`. Privacy: `pages/privacy.md`.

### Add or change a field

1. Add a column with the same name to `_data/upfi-catalog.csv` (header row).
2. Add a row to `_data/catalog-fields.csv` (`name,label,type,options,help,authority`).
3. Add the field name to the module's `fields:` list in `_data/catalog-modules.yml` (and `required:` if needed).
4. Put it in a section in `_data/catalog-groups.yml` (otherwise it lands in "Other details").
5. Add a row to `_data/config-metadata.csv` so it shows on item pages. Add it to `config-search.csv` to make it searchable and to `config-browse.csv` for a facet.

Changing a dropdown's choices: edit the `options` cell (values separated by `;`) in `catalog-fields.csv`.

### Add a new format (module)

1. Add a module block to `_data/catalog-modules.yml` (label, description, prefix, fields, required, facets).
2. Copy a page in `pages/formats/` (for example `poster.md`) and change the module key.
3. Add it to `_data/config-nav.csv` under Formats and to the home tiles if needed.
4. For the AV carriers, add a carrier choice in the Add AV Material form; for other materials copy a form in `pages/cataloger/`.
5. Add an ID prefix so new records are numbered (`xx00001`).

### Edit or delete existing records

Use **Edit record** on the item page (signed in). For bulk changes or deletions, edit `_data/upfi-catalog.csv` on GitHub
(keep the header and quoting intact, and keep one row per `objectid`).

### Add catalogers or handle access requests

Sign in as an Administrator, open `/cataloger/admin.html`. Or edit the **Catalogers** tab of the Google Sheet directly
(`email`, role, active).

### Re-import from the source catalogs

`python3 scripts/import_sources.py` rebuilds the CSV from `upfifilmarchives/UMaticDatabase`, `AVcollection` and
`archivalcollections`. **It overwrites the CSV**, so it would discard records added through the forms. Run it only before the catalog is in real use, or merge by hand.

### Export MARC

`python3 scripts/export_marc.py` writes `marc/upfi.xml`, `marc/upfi.mrc`, `marc/report.txt` (date problems etc.) and
`marc/records.json`. Requires `pymarc`. Output is git-ignored.

### Run the site locally

```
bundle install
bundle exec jekyll serve
```

Then open http://localhost:4000/upfi-consolidated-catalog/ (the `baseurl` in `_config.yml` matters; change it when the
site moves).

### Settings in `_config.yml` you will touch

| Key | Meaning |
|---|---|
| `baseurl`, `url` | Site path/domain. Change on any move |
| `catalog-repo`, `catalog-branch`, `catalog-data-path` | Where saved records are committed |
| `catalog-backend` | Apps Script web app `/exec` URL |
| `google-client-id` | Google sign-in OAuth client |
| `geonames-username` | Enables GeoNames place lookups (blank now) |
| `catalog-admin-sheet` | Link to the admin Sheet (blank now) |
| `access-request-endpoint`, `access-request-email` | Optional alternatives for access requests |

---

## 4. Going live (GitHub Pages)

1. The repo must be public (free GitHub Pages).
2. Settings → Pages → Deploy from branch → `main` / root.
3. Set up the backend: [docs/catalog-backend.md](docs/catalog-backend.md).
4. Add catalogers in the Sheet.

Moving to the official organization on Vercel with a private repo is planned; see [HANDOFF.md](HANDOFF.md).

## 5. Standards

- AV fields: **FIAF Moving Image Cataloguing Manual** (2016) and FIAFcore.
- Posters, stills, scripts, PR materials, objects, documents: FIAF film-related materials schemes ("Good" level plus selected "Best practice").
- MARC 21 with RDA (336/337/338), LCSH, LCGFT, Getty AAT.

## 6. Sources and credits

Imported: `upfifilmarchives/UMaticDatabase` (63 → U-Matic), `AVcollection` (665 → Digital, "UPFI Student Thesis AV Collection"),
`archivalcollections` (81 → 72 PR materials, 3 posters, 6 documents). Original record IDs are kept in Record History. Images stay in the source repos and are linked.

Built on [CollectionBuilder-GH](https://github.com/CollectionBuilder/collectionbuilder-gh) (MIT, University of Idaho Library). See `LICENSE`.
