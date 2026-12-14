# UPFI Consolidated Catalog

A [CollectionBuilder-GH](https://collectionbuilder.github.io/) sandbox that centralizes the catalogs of the
**UPFI Film Archives and Library** (University of the Philippines Film Institute) in one static site on GitHub Pages.

Site (once Pages is on): https://mrlessegers.github.io/upfi-consolidated-catalog/

## What is in it

| Area | Pages | Notes |
|---|---|---|
| Home | `/` | Banner, search, a tile per format with counts and date ranges, recently catalogued items |
| Collections | `/collections.html` | Archive-style overview: formats, then every named collection with dates, counts and formats |
| Format pages | `/formats/digital.html`, `umatic`, `vhs`, `betamax`, `poster`, `still`, `script`, `prmaterial`, `object`, `document` | One HTML page per format, each with the browse sorter |
| Browse sorter | every format page and `/browse.html` | Search box, facet filters (collection, genre, form, object type, decade, etc.), “has media” switch, sort (title, date, accession no., recently catalogued), grid/list view, shareable URLs |
| Item pages | `/item.html?id=…` | CollectionBuilder item view, plus “Request access to this item” |
| Request access | `/request-access.html` | Public form for viewing, reproductions, permissions and cataloger accounts |
| Catalogers | `/cataloger/` | Sign-in and dashboard, then the add forms: **Add AV Material** (Digital, U-Matic, VHS, Betamax), **Add Posters**, **Add Stills**, **Add Script**, **Add PR Materials**, **Add Objects**, **Add Documents** |

All 809 existing records were imported (see *Sources* below). VHS, Betamax, Stills, Scripts and Objects start empty.

## How the “dynamic” parts work on a static site

CollectionBuilder sites are static: GitHub Pages serves files and nothing runs on a server. So:

- **Cataloger log-in = GitHub.** Each cataloger is a GitHub collaborator on this repository and signs in on
  `/cataloger/` with a fine-grained personal access token (Contents: read and write, this repository only).
  The site checks with GitHub that the account can write to the repository. The token stays in the browser.
- **Add forms commit to the repository.** Saving a record appends one row to `_data/upfi-catalog.csv`
  (and uploads an image to `objects/` if one is attached) through the GitHub API. Every save is a commit,
  so there is a full history of who catalogued what, and any change can be reverted. GitHub Pages rebuilds
  the site in 1–3 minutes and the record appears.
  The form checks required fields and duplicate accession numbers, keeps drafts in the browser,
  numbers records per format (`um00064`, `vh00001`, …) and retries automatically if two catalogers save at once.
- **Access requests go to a Google Sheet** through a Google Apps Script web app (see
  [docs/access-requests.md](docs/access-requests.md)), with an e-mail fallback.

Trade-offs: catalogers need a GitHub account and must renew their token when it expires; editing or deleting
existing records is done in the CSV on GitHub (linked from the dashboard), not through a form. If a
“Sign in with GitHub” button is preferred later, add a small OAuth proxy (e.g. a free Cloudflare Worker) and swap
the token box for it; nothing else changes.

## Admin setup

1. **Make the repository public, or use a paid plan.** GitHub Pages on a free account only works for public
   repositories. Settings → General → Danger Zone → Change visibility. (The catalog data is meant to be public anyway;
   cataloger tokens are never stored in the repository.)
2. **Turn on Pages:** Settings → Pages → Build and deployment → Source: *Deploy from a branch* → `main` / `(root)`.
3. **Add catalogers:** Settings → Collaborators → Add people (Write role). They then follow the steps on `/cataloger/`.
4. **Access requests:** follow [docs/access-requests.md](docs/access-requests.md), then set
   `access-request-endpoint` (and optionally `access-request-email`, `access-request-sheet`) in `_config.yml`.

## Customizing

- **Formats / modules:** `_data/catalog-modules.yml` sets each module's label, description, ID prefix, the fields of
  its add form (in order), required fields, object-type value list and the facets on its page. To add a format, add a
  module there and a page in `pages/formats/` (copy an existing one) and, for film-related materials, a form page in
  `pages/cataloger/`.
- **Fields:** `_data/catalog-fields.csv` holds each field's label, input type, value list and help text.
  A new field also needs a column in `_data/upfi-catalog.csv` and a row in `_data/config-metadata.csv` to show on item pages.
- **Look:** `_sass/_custom.scss` (colors, type) and `_data/theme.yml` (banner image, fonts).
- **Navigation:** `_data/config-nav.csv`.

## Standards

- Audiovisual fields follow the **FIAF Moving Image Cataloguing Manual** (2016).
- Posters, stills, scripts, PR materials, objects and documents follow the FIAF Cataloguing and Documentation
  Commission's [film-related materials schemes](https://github.com/FIAF/film-related-materials) (“Good” level plus
  selected “Best practice” elements).
- **Headings and authorities** (the same approach as the periodicals sandbox's article form):
  - *Names* (Creator, Contributors, Thesis Adviser, Photographer, Related Person; Publisher, Related Organisation,
    Printing House, Manufacturer for corporate names): a search box over the names already in the catalog, then
    "Search the Library of Congress name authorities" (id.loc.gov LCNAF suggest2, personal or corporate), or
    "Add as typed".
  - *Subjects (local terms)* (`subject`): the catalog's own vocabulary; pick a term already used or add one.
  - *LC Subject Headings* (`lcsh_subject`): an LCSH builder. Pick a main heading (topic or place), then topical,
    geographic, form and chronological subdivisions (LC subdivision collections), see which subdivisions the
    catalog already uses after it, or list LC strings that begin with it. Stored as LC writes them,
    `Heading--Subdivision--Subdivision`, several joined with `; `. U-Matic subjects (already LCSH) live here.
  - *Wikidata (film)*: a Wikidata film search (title, country, director, year via the Wikidata Query Service);
    the Q-number goes in `wikidata`. On film-related material forms, an empty Related Film is filled too.

  Headings taken from LC are saved with their URIs in `lc_authorities` (`Label <uri>; Label <uri>`); the item
  page shows an LCSH / LCNAF link beside them. `/lc-subjects.html` is an A–Z index of LC headings, and
  `lcsh_subject` is a browse filter.

## Sources and import

`scripts/import_sources.py` built `_data/upfi-catalog.csv` from:

| Source repository | Records | Became |
|---|---|---|
| [upfifilmarchives/UMaticDatabase](https://github.com/upfifilmarchives/UMaticDatabase) | 63 | U-Matic (`um…`) |
| [upfifilmarchives/AVcollection](https://github.com/upfifilmarchives/AVcollection) | 665 | Digital (`dg…`), collection “UPFI Student Thesis AV Collection” |
| [upfifilmarchives/archivalcollections](https://github.com/upfifilmarchives/archivalcollections) | 81 | PR Materials (72), Posters (3), Documents (6) |

Mapping notes: genre abbreviations in the thesis data (Nar., Doc., Ani., Exp./Expe.) were expanded; “ND” dates were
blanked with a note; the archival `location` (shelf) became `shelf_location`; images stay hosted in the source
repositories and are linked, not copied. The original record ID is kept in **Record History**.

## Credits

Built on [CollectionBuilder-GH](https://github.com/CollectionBuilder/collectionbuilder-gh) (MIT License,
CollectionBuilder contributors / University of Idaho Library). See `LICENSE`.

## Sample records

15 stand-in records (3 each for VHS, Betamax, Stills, Scripts and Objects) fill the empty formats while the catalog is a
sandbox. Their titles start with `[Sample]`, their collection is “Sample records (sandbox)”, their accession numbers start
with `SAMPLE-` and their images are `objects/sample-*.jpg`. Delete those rows from `_data/upfi-catalog.csv` and those images
before launch.
