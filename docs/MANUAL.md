# Manual of Operations

Step-by-step instructions for running the UPFI Consolidated Catalog: adding data, customizing the site, and managing
the whole database. Written for catalogers and administrators. For how the site is built, see the [README](../README.md);
for plans and open work, see the [HANDOFF](../HANDOFF.md).

> **Screenshots** were captured while the site was being built. Colors and small details may differ from the live
> site, but the layout and steps match. Screenshots of the dark mode, MARC editor and vocabulary lookups are marked as such.

**Contents**

1. [Roles and who can do what](#1-roles-and-who-can-do-what)
2. [Signing in](#2-signing-in)
3. [Adding records](#3-adding-records)
4. [Editing records](#4-editing-records)
5. [Authorities, vocabularies and links between records](#5-authorities-vocabularies-and-links-between-records)
6. [Access classification](#6-access-classification)
7. [MARC records](#7-marc-records)
8. [Managing people and requests (admin)](#8-managing-people-and-requests-admin)
9. [Managing the whole database](#9-managing-the-whole-database)
10. [Customizing the site](#10-customizing-the-site)
11. [Setup and maintenance (admin, once or yearly)](#11-setup-and-maintenance-admin-once-or-yearly)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Roles and who can do what

| Person | Can do | How they get there |
|---|---|---|
| Visitor | Browse, search, read records, send an access request | Nothing needed |
| Cataloger | Everything above, plus add and edit records, view and edit MARC | Their e-mail is on the **Catalogers** tab, *active* |
| Administrator | Everything above, plus manage catalogers and access requests | Role "Administrator" on the Catalogers tab |

The access classification tiers (QA Team, Institutional users, ...) are defined in [access-levels.md](access-levels.md)
but are **labels only** until the move to a private repo on Vercel. Until then, enter nothing Confidential or Sensitive.

## 2. Signing in

1. Open `/cataloger/` (menu: **Catalogers**).
2. Press the Google button and choose your Google account (Gmail or UP Mail).
3. If your e-mail is on the list, the dashboard opens. If not, ask an administrator to add you (section 8).

![Sign-in page](manual/img/signin.jpg)

The sign-in lasts about an hour. When it expires, sign in again; an unsaved form keeps its draft in your browser.

![Cataloger dashboard](manual/img/dashboard.jpg)

The dashboard has the Add buttons for every material type, a link to the data file on GitHub, and (for administrators) the Admin page.

## 3. Adding records

### 3.1 Which form for which material

| Material | Form |
|---|---|
| Digital, U-Matic, VHS, Betamax, Optical Media, Open Reel (audio), Cassette Tape | **Add AV Material** (choose the carrier at the top) |
| Posters | Add Posters |
| Stills | Add Stills |
| Scripts | Add Script |
| Public relations materials (brochures, flyers, programs) | Add Public Relations Materials |
| Objects | Add Objects |
| Documents | Add Documents |

### 3.2 Adding an AV record, step by step

1. On the dashboard, press **Add AV Material**.
2. Choose the **Carrier**. The fields change to match (for example disc type and region code for optical media, tape speed and
   transcript fields for open reel and cassette, broadcast standard for video). Required fields are marked with an asterisk.
3. Set the **Access classification** panel at the top (default Public). See section 6.
4. Fill the sections in order: *Identification*, *People and organizations*, *Date, place and language*,
   *Content and subjects*, *Physical and technical details*, *Condition, location and provenance*.
5. Attach an image if you have one (it is uploaded to `objects/`). Keep files small (about 1200 px wide for images).
6. Press **Save**. The form checks required fields and duplicate accession numbers.
7. Wait 1–3 minutes. GitHub Pages rebuilds and the record appears on its format page, in search and on Browse.

![Add AV Material form](manual/img/add-av.jpg)

![Form sections](manual/img/form-sections.jpg)

What to know while filling the form:

- **Accession / Item Number** (`identifier`) is the number written on the item. It must be unique.
- **Record ID** (`objectid`, like `um00064`) is numbered for you per format. You do not type it.
- **Dates** use EDTF: `1985`, `1985-03`, `1985-03-14`, `1985/1987` (range), `198X` (decade), `1985?` (uncertain).
  The date helper suggests a valid form. Avoid "Undated" and "1980s": they cannot be used in MARC.
- **Run time** uses `HH:MM:SS`.
- **Drafts** are kept in your browser as you type. If you close the tab, open the form again on the same computer.
- If two catalogers save at the same moment, the form retries by itself.

### 3.3 Adding a poster, still, script, PR material, object or document

The steps are the same; only the fields differ (for posters: dimensions, printing process and house, object type from Getty AAT, and so on).

![Add Posters form](manual/img/add-poster.jpg)

### 3.4 Credits

In **Credits** add one row per person: *name* and *role*. Roles come from the FIAFcore activity list and are stored as
`Name | Activity`. Names can be picked from the catalog, the Library of Congress, or Wikidata (section 5).

![Role-coded credits](manual/img/credits.jpg)

### 3.5 Transcripts (Cassette and Open Reel)

Paste the text into **Transcript** and choose **Transcript Source** (Manual, Machine reviewed, Machine not reviewed, From printed text).
For timed lines write `[00:01:15] SANTOS: text`. The item page shows a collapsible transcript with find-in-transcript and copy.

![Transcript on an item page](manual/img/transcript.jpg)

## 4. Editing records

1. Sign in, then open the item page.
2. Press **Edit record** (only signed-in catalogers see it). The form opens with the record's values (`?edit=<objectid>`).
3. Change what you need and press **Save**. The change becomes a commit and the site rebuilds in 1–3 minutes.
4. If someone else saved the same record while you were editing, the form tells you. Reload and repeat your change.

![Edit record](manual/img/edit-record.jpg)

Deleting a record is not available on the form; see section 9.3.

## 5. Authorities, vocabularies and links between records

| Field | What to do |
|---|---|
| Creator, Contributors, Adviser, Photographer, Publisher... | Type to search names already in the catalog; use **Search the Library of Congress name authorities** if not found; or **Add as typed** for a local name. LC names are saved with their URI. |
| Subjects (local) | Pick a term already used or add a new one |
| LC Subject Headings | Use the LCSH builder: main heading, then subdivisions (topical, geographic, form, chronological). Saved as `Heading--Subdivision` |
| Genre / Form | LCGFT list |
| Language | ISO 639 list |
| Country | ISO 3166 list |
| Place | GeoNames search (needs `geonames-username` in `_config.yml`) |
| Object type | Getty AAT (built-in list plus optional online search) |
| Wikidata (film) | Search by title, country, director or year; the Q-number is stored |

![LC name lookup](manual/img/name-lookup.jpg)

![LCSH builder](manual/img/lcsh.jpg)

**Linking related records.** In **Related Records**, search by title or accession number and add the matching records. The link
shows on both records. Records that share a **Related Event** are also linked on the item page.

![Related records picker](manual/img/related-form.jpg)

> The Library of Congress, Wikidata and GeoNames lookups need internet access from the cataloger's browser. If a lookup fails, use **Add as typed**.

## 6. Access classification

Every form begins with the **Access classification** panel.

| Choose | When |
|---|---|
| Public | Anything that can be open to everyone (default) |
| Internal | Low risk. Tick **Institutional use** if institutional users may see it |
| Confidential | Medium risk |
| Sensitive Confidential | High risk. Admin only |

![Access panel](manual/img/access-panel.jpg)

Each item page shows a tag with the level.

![Item tag](manual/img/access-tag.jpg)

**Important:** until the site moves to a private repository on Vercel, these are only labels. Anyone can read the data file.
When in doubt choose the higher level and ask the QA team, but do not type confidential content into the record yet.

## 7. MARC records

MARC is generated from the catalog fields and is visible to signed-in catalogers only.

1. Open an item page while signed in and scroll to **MARC record**. **Copy** copies the text.
2. Press **Edit MARC**. The editor shows one line per field, for example `=245  10$aTitle`.
3. Edit, add, delete or reorder lines. The checker under the editor and the red line highlights flag bad tags, wrong indicators
   (for example the second indicator of 100 must be blank) and a missing leader, 001 or 245.
4. Press **Save**. The edited record is stored in the `marc_record` column and wins over the generated version. A note
   "edited by a cataloger" appears on the record.
5. **Reset to generated** removes your edits.

![MARC editor](manual/img/marc-editor.jpg)

Rules: RDA (no 245 $h; carrier in 336/337/338). Names and relator codes are edited by hand. The holding code `PhUPFI` is a placeholder.
To make a file for loading into a library system, an administrator runs `python3 scripts/export_marc.py` (section 9.5).

## 8. Managing people and requests (admin)

### 8.1 Catalogers

1. Sign in as an Administrator and open **Catalogers → Admin** (`/cataloger/admin.html`).
2. **Add** a cataloger: e-mail address, name, role (Cataloger or Administrator), active.
3. To stop someone, untick active or remove them. Their past commits stay in the history.

![Manage catalogers](manual/img/admin-catalogers.jpg)

You can also edit the **Catalogers** tab of the Google Sheet "UPFI Consolidated Catalog User Access" directly.

### 8.2 Access requests

Visitors use **Request Access** to ask for research viewing on site.

![Request access form](manual/img/request-access.jpg)

Requests arrive in the **Requests** tab and on the Admin page. Set the status: new, in review, approved, scheduled, declined, done.

![Requests list](manual/img/admin-requests.jpg)

## 9. Managing the whole database

### 9.1 Where the data is

One file holds everything: `_data/upfi-catalog.csv` (one row per record). Images are in `objects/` or linked from the source repos.
Every change is a git commit, so the history is the audit trail and the undo button.

### 9.2 Routine care

- **Backups:** the repository is the backup. Also download the data from the **Data** page occasionally, or clone the repo.
- **Review:** use the format pages and Browse facets to find missing data (for example, filter by collection and sort by accession number).
- **Duplicates:** the form blocks duplicate accession numbers; check Browse sorted by accession number after imports.

### 9.3 Bulk edits and deletions

1. Open `_data/upfi-catalog.csv` on GitHub and press the pencil icon, or edit a downloaded copy in a spreadsheet and upload it back.
2. Keep the header row unchanged, keep one row per `objectid`, and use **UTF-8 CSV** with quotes around text that contains commas.
3. To delete a record, remove its row (and its image in `objects/`). Link fields (`related_records`) that point to it should be cleaned up.
4. Commit with a clear message. The site rebuilds in 1–3 minutes. If something breaks, revert the commit on GitHub.

### 9.4 Importing from the source catalogs

`scripts/import_sources.py` rebuilds the CSV from `UMaticDatabase`, `AVcollection` and `archivalcollections`. It **overwrites** the CSV, so
use it only before the catalog is in real use, or merge its output by hand.

### 9.5 MARC export

```
pip install pymarc
python3 scripts/export_marc.py
```

Output in `marc/` (not committed): `upfi.xml` (MARCXML), `upfi.mrc`, `report.txt` (problems such as unusable dates), `records.json`.
Non-Public records are exported with sensitive and free-text fields removed. Edited MARC (`marc_record`) is used as written.

### 9.6 Removing sample records (before launch)

Delete the rows whose accession number starts with `SAMPLE-` (21 records, collection "Sample records (sandbox)") and the files `objects/sample-*.jpg`.

### 9.7 Health checks

After a big change check: home page counts, each format page, one item page per format, search, a cataloger save, and the Pages build in the repo's **Actions** tab (green).

## 10. Customizing the site

After any change on GitHub, the live site updates in 1–3 minutes. Preview visual changes before publishing them.

### 10.1 Name, logo, text

| To change | Edit |
|---|---|
| Site title, tagline, description, logos | `_config.yml` (`title`, `tagline`, `description`, `organization-*`) |
| Home page text | `index.md`, `_layouts/home-upfi.html` |
| About page | `pages/about.md` |
| Footer | `_includes/upfi/footer.html` |

### 10.2 Colors, fonts, dark mode

- Colors: CSS variables at the top of `_sass/_custom.scss` (`--upfi-accent` is the maroon `#7b1113`). There are light and dark sets.
- Fonts: `base-font-family` and `font-cdn` in `_data/theme.yml`.
- Banner image: `featured-image` in `_data/theme.yml`.

![Dark mode](manual/img/dark-mode.jpg)

### 10.3 Menu

`_data/config-nav.csv` columns `display_name,stub,dropdown_parent`. Add a line to add a menu item; set `dropdown_parent` to `Formats` to place it in the Formats menu.

![Home page](manual/img/home.jpg)

### 10.4 Fields and forms

To add a field (example: "Donor"):
1. Add a `donor` column to `_data/upfi-catalog.csv`.
2. Add a row to `_data/catalog-fields.csv`: `donor,Donor,text,,Help text shown under the field,`.
3. Add `donor` to the module's `fields:` in `_data/catalog-modules.yml` (and to `required:` if it must be filled).
4. Add it to a section in `_data/catalog-groups.yml`.
5. Add it to `_data/config-metadata.csv` so it shows on item pages, and to `config-search.csv` to search it.

To change a dropdown's choices edit its `options` cell (values separated by `;`).

### 10.5 Formats (modules)

To add a format: add a module block in `_data/catalog-modules.yml`, copy a page in `pages/formats/`, add it to `config-nav.csv`, and
add a tile to the home page if wanted. Its records get an ID prefix and appear in the browse sorter.

![A format page with the browse sorter](manual/img/format-page.jpg)

### 10.6 Item page

Which fields show, and in which group, is `_data/config-metadata.csv`. The layout is `_layouts/item.html` and `pages/item.md`.

![Item page](manual/img/item-page.jpg)

### 10.7 Browse and search

Facet filters: `_data/config-browse.csv` and each module's `facets:`. Searchable fields: `_data/config-search.csv`.

## 11. Setup and maintenance (admin, once or yearly)

- **Publishing:** repo public → Settings → Pages → `main` / root. Full steps in the [README](../README.md#4-going-live-github-pages).
- **Backend and sign-in:** [catalog-backend.md](catalog-backend.md) (Google Sheet, Apps Script, GitHub token, Google OAuth client).
- **Yearly:** renew the GitHub fine-grained token (it expires in up to 1 year). If it lapses, saves fail with an error.
- **Changing `apps-script/Code.gs`:** paste it into the Apps Script project, then **Deploy → Manage deployments → Edit → New version**.
- **Moving the site (new URL or organization):** update `baseurl`/`url`, `catalog-repo`, `catalog-backend`, `google-client-id` in `_config.yml`,
  and the authorized JavaScript origins of the Google OAuth client. See the migration plan in the [HANDOFF](../HANDOFF.md#5-migration-to-the-official-upfifilmarchives-github-planned-not-started).

## 12. Troubleshooting

| Problem | Try |
|---|---|
| "Not authorised" at sign-in | Your e-mail is not on the Catalogers tab, or is not marked active. Ask an administrator |
| Save fails with a GitHub error | The backend token expired or lost access. Administrator renews it (section 11) |
| Saved record not visible | Wait 1–3 minutes, refresh with Ctrl+F5; check the Pages build in the repo's Actions tab |
| "Duplicate accession number" | Another record has the same number. Search Browse by that number |
| Form asks for sign-in again | The hour ended. Sign in again; your draft is kept |
| A vocabulary lookup shows nothing | Check your connection, then use **Add as typed** |
| Place search does nothing | `geonames-username` is blank in `_config.yml` |
| MARC editor flags a line in red | Hover or read the message under the editor; fix the tag or indicators |
| Site looks broken after an edit | Revert the last commit on GitHub (History → Revert) |
