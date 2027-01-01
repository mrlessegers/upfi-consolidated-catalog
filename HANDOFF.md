# Handoff: UPFI Consolidated Catalog

Everything planned and discussed so far, what is live, what is waiting, and what to build next.
Written 2027-01-01 from the project chat, project notes, this repository and its pull requests.
For how the site works, see [README.md](README.md); for day-to-day steps, see [docs/MANUAL.md](docs/MANUAL.md).

## 1. Purpose

Centralize the catalogs of the UPFI Film Archives and Library in one CollectionBuilder site, in the spirit of
[Chicago Film Archives](https://www.chicagofilmarchives.org/collections/): a page per format, a browse sorter, cataloger log-in,
add forms per material type, and a request-access route for researchers. It is a **sandbox** owned by ADRIAN
(`mrlessegers`); the real home will be the `upfifilmarchives` organization on GitHub plus Vercel.

## 2. What is live on `main`

| Area | State |
|---|---|
| Data | 830 records merged from UMaticDatabase (63), AVcollection (665), archivalcollections (81 → PR materials 72, posters 3, documents 6), plus 21 `[Sample]` records |
| Formats | Digital, U-Matic, VHS, Betamax, Optical Media, Open Reel (Audio), Cassette Tape, Posters, Stills, Scripts, PR Materials, Objects, Documents; one page each with the browse sorter |
| Add forms | One **Add AV Material** form with carrier choices (Digital, U-Matic, VHS, Betamax, Optical, Open Reel, Cassette; fields change per carrier); separate forms for Posters, Stills, Script, PR Materials, Objects, Documents. Grouped sections, plain required asterisks (PR #2) |
| Sign-in | Google sign-in + e-mail allow-list through Apps Script (decided 2026-12-14). Admin page for catalogers and requests. Edit record from the item page |
| Request access | "Research viewing on site" only (other request types removed on request) |
| Look | Minimalist white/grey, heavy Zen Kaku Gothic New headings, Inter body, maroon/gold accents, muted charcoal dark mode with header switch |
| Vocabularies | LCSH builder, LC/Wikidata names, LCGFT, ISO 639, ISO 3166, GeoNames, Getty AAT (built-in list), EDTF, Wikidata film lookup |
| Credits | Role-coded `Name | FIAFcore Activity` |
| Related records | `related_records` picker + item-page strip |
| Transcripts | Cassette and Open Reel; collapsible, searchable |
| Access classification | Labels only (PR #1): Public / Internal / Confidential / Sensitive Confidential + Institutional Use tick, tag on item pages. All 830 set to Public |
| MARC 21 | Generated in browser, shown to signed-in catalogers only, editable (`marc_record`), validated editor (PRs #3–#6) |

## 3. Decisions made (keep these)

- **Hosting/sign-in:** Google sign-in + allow-list. Apps Script holds the GitHub token. *The institutional Google Drive does not allow Apps Script*, so for the official move the preferred backend is **Vercel serverless functions** (see §5), with a shared UPFI Gmail running Apps Script as fallback.
- **Access tiers** (from UP Diliman data classification):
  | Role | Sees |
  |---|---|
  | Admin | Everything |
  | UPFI QA Team | Confidential, Internal, Public (never Sensitive Confidential) and may edit what they can see |
  | Catalogers | Internal and Public (no Confidential) |
  | Institutional users | Public + Internal records with Institutional Use = Yes |
  | Public | Public only |
  Sensitive Confidential is **Admin only**. Enforcement waits for the Vercel + private repo move; until then do **not** enter confidential or sensitive material (including the Staff Note field), because the repo and CSV are public.
- **MARC:** target is import into a library system (Koha/Alma/OCLC), full RDA; no 245 $h; carrier via 336/337/338; holder University of the Philippines Film Institute; org code `PhUPFI` is a placeholder; names and relator codes edited manually; restricted records exported with sensitive parts removed. MARC visible to signed-in catalogers only for now; later public for Public records only; no MARC files published until the Vercel move.
- **FIAF alignment** (report "UPFI catalog vs FIAFcore and the FIAF Cataloguing Manual", 7 recommendations): only role-coded credits were published. The other 6 are built on branch `fiaf-preview` and wait for approval. "Narrative" stays a local genre term. FIAFcore has no U-matic/VHS/Betamax terms.
- **Design:** previews before publishing visual changes; no download buttons on item pages; no stats row on the home hero.
- **Authorities approach:** follows ADRIAN's `periodicals-sandbox` (name pickers, LCSH builder, Wikidata via WDQS, URIs in `lc_authorities`).

## 4. Branches and PRs

Merged PRs: #1 access classification labels, #2 form layout, #3–#6 MARC export/editor. Other branches:

| Branch | What it holds | Status |
|---|---|---|
| `fiaf-preview` | 6 unpublished FIAF alignment changes (`scripts/fiaf_migrate.py`) | Wait for ADRIAN. Far behind `main`; will need a rebase |
| `access-preview`, `claude/project-thread-qru6nq` | Access classification work | Already merged via PR #1; can be deleted |
| `media-types-preview`, `related-preview`, `transcript-preview`, `vocab-preview` | Earlier previews | Their content is live on `main`; can be deleted |
| `claude/project-thread-4g35wj`, `claude/project-thread-o27jhz` | Form polish, MARC | Merged; can be deleted |

Preview screenshots are in the project's shared folder (`screenshots/`, `marc-preview/`).

## 5. Migration to the official `upfifilmarchives` GitHub (planned, not started)

A visual plan exists: "UPFI catalog on Vercel: planned setup" (artifact https://claude.ai/artifact/3Hd6yKg6FbceLpWb3jnG17).

1. **Prepare:** choose a private repo name (suggested `upfifilmarchives/consolidated-catalog`); confirm org admin rights, private repos and Vercel's GitHub app; decide what to do with `fiaf-preview`.
2. **Clean data:** remove the 21 `[Sample]` records and `objects/sample-*.jpg`; re-check the source repos for new records (do **not** blindly re-run `import_sources.py`, it overwrites the CSV); clear personal references in `_config.yml`.
3. **Move the repo:** GitHub *Transfer ownership* (keeps history and redirects) is recommended; alternative is a mirror push. Make it private and turn off the old Pages site.
4. **Vercel:** import the repo (Jekyll builds natively, output `_site`); custom domain; update `url`/`baseurl`.
5. **Backend:** port `Code.gs` to Vercel API routes (for example `/api/commit`, `/api/get-record`, `/api/update-record`, `/api/request-access`). Verify the Google ID token (audience = OAuth client ID). Keep the allow-list as `catalogers.json` in the private repo (edited by the admin page) or read a Sheet. Commit with an org-owned GitHub App or fine-grained token (env vars `GITHUB_APP_ID`, `GITHUB_APP_KEY`, `GOOGLE_CLIENT_ID`). Keep the row-revision conflict check (use the file SHA). Store access requests in a file or GitHub issues.
   Fallback: shared UPFI Gmail running Apps Script.
6. **Real access control:** build a public data subset at deploy time (Public records only) and serve other records by role after sign-in. Decide the method (Vercel functions check role vs. password protection).
7. **Verify:** green build; sign-in, add and edit from a cataloger account; a rejected non-listed e-mail; access request arrives; Public shows to anonymous visitors and other classes are hidden; test the LC, Wikidata and GeoNames lookups.
8. **Cut over:** update links in the upstream org repos; archive the personal sandbox repo.

Open decisions: transfer vs. fresh push; the auth method for hiding restricted records; who owns the Google Cloud OAuth client and Sheet.

## 6. Still to build or finish

**Must do before launch**
- [ ] Remove the 21 `[Sample]` records and sample images.
- [ ] Vercel move, private repo, backend port, role enforcement (section 5).
- [ ] Set `geonames-username` in `_config.yml`; test LC/Wikidata/GeoNames lookups live (never tested from the build sandbox).
- [ ] Fill `catalog-admin-sheet` in `_config.yml` (blank).

**Decisions waiting on ADRIAN**
- [ ] Publish the remaining 6 FIAF alignment changes from `fiaf-preview`?
- [ ] Real MARC organization code to replace `PhUPFI` (when an ILS exists).
- [ ] Should MARC become public for Public records after the Vercel move?

**Ideas discussed, not built**
- [ ] Bulk "reclassify many records" tool for access classification.
- [ ] Per-role sign-in (Admin, QA, Cataloger, Institutional user) and per-role hiding.
- [ ] Timed transcripts (WebVTT) that follow playing audio.
- [ ] GitHub Action to regenerate MARC on each catalog change; per-item MARCXML link; test import into Koha/Alma with a real import profile.
- [ ] Better MARC: name inversion and relator codes are manual today; 37 records have dates the 008 cannot use ("1980s", "Undated") listed in `marc/report.txt`; full 306 duration check.
- [ ] Museum-of-film objects: the Objects module exists, but real museum records and photos are still to come.
- [ ] VHS and Betamax catalogs: no source data was provided, so those formats only have samples.
- [ ] Media hosting: CollectionBuilder-GH keeps files in the repo; large AV files need outside hosting (Internet Archive is already used for logos).
- [ ] Editing through forms for deleting records (today delete = edit the CSV).
- [ ] Google sign-in lasts about an hour before re-auth; consider a longer session after the backend port.

## 7. Risks and gotchas

- **Public repo = public data.** Labels are not protection. Nothing Confidential or Sensitive goes in until the private-repo move.
- `import_sources.py` overwrites `_data/upfi-catalog.csv`.
- `Code.gs` changes need a manual paste and redeploy; the repo copy is not live code.
- `export_marc.py` and `upfi-marc.js` must stay in step.
- The GitHub token for the script expires (up to 1 year); set a renewal reminder.
- `baseurl` is the Pages path (`/upfi-consolidated-catalog`); it must change on every move, along with the Google OAuth authorized origins and `catalog-backend`.
- Sign-in was set up with ADRIAN's personal Google project and sheet; the institution should own these long-term.

## 8. Accounts, links and where things live

- Repo: https://github.com/mrlessegers/upfi-consolidated-catalog. Live: https://mrlessegers.github.io/upfi-consolidated-catalog/
- Official org (target): https://github.com/upfifilmarchives/
- Source catalogs: `upfifilmarchives/UMaticDatabase`, `AVcollection`, `archivalcollections`; FIAF references: `FIAF/film-related-materials`, the FIAF Moving Image Cataloguing Manual (PDF in the project folder).
- Google Sheet "UPFI Consolidated Catalog User Access" (Catalogers and Requests tabs) holds the allow-list and requests.
- Other documents: FIAF alignment report (Claude Doc), vocabulary overview artifact https://claude.ai/artifact/LU8Zwk2aKgAPQgAaTbL8iq, Vercel plan https://claude.ai/artifact/3Hd6yKg6FbceLpWb3jnG17.
- Project memory notes: `catalog-site.md`, `access-classification.md`, `marc-export.md`.
