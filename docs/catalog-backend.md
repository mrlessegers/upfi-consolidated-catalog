# Cataloger sign-in (Google + e-mail list) and access requests

Catalogers sign in on `/cataloger/` with **Google**. Only e-mail addresses on the
**Catalogers** tab of an admin Google Sheet can save records. Saving goes through a
small Google Apps Script web app (`apps-script/Code.gs`), which checks the sign-in and
the list, then commits the record to this repository with the archive's own GitHub
token. Catalogers need no GitHub account or token.

The same web app also receives the public **Request Access** form into a **Requests** tab.

One-time setup takes about 15 minutes. Use the archive's Google account throughout.

## 1. The admin Google Sheet and script

1. Create a Google Sheet named, for example, **UPFI Catalog Admin**.
2. **Extensions → Apps Script.** Delete the sample code and paste all of
   [`apps-script/Code.gs`](../apps-script/Code.gs). Save.
3. In the function menu at the top, pick **setup** and press **Run**. Authorise when asked.
   This creates the **Catalogers** tab (with your own address as Administrator) and the **Requests** tab.

## 2. A GitHub token for the script (only the script sees it)

1. On GitHub, signed in as the repository owner: **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token.**
2. Name: `UPFI catalog backend`. Expiration: up to 1 year (set a calendar reminder to renew).
3. Repository access: **Only select repositories → upfi-consolidated-catalog.**
4. Permissions → Repository permissions → **Contents: Read and write.** Generate and copy it.

## 3. A Google sign-in client ID

In <https://console.cloud.google.com/> create a project (e.g. `UPFI Catalog`), then open **Google Auth Platform**:

1. **Branding:** app name `UPFI Catalog`, your support e-mail, and
   - Application home page: `https://mrlessegers.github.io/upfi-consolidated-catalog/`
   - Privacy policy and Terms of service: `https://mrlessegers.github.io/upfi-consolidated-catalog/privacy.html`
   - Authorized domains: `mrlessegers.github.io`
   - Developer contact: your e-mail. **Save.**
2. **Audience:** User type **External**, then **Publish app** (no verification is needed: the site only asks
   for name and e-mail). Or stay in *Testing* and add each cataloger under **Test users** (up to 100).
3. **Clients → Create client → Web application.** Authorized JavaScript origins: `https://mrlessegers.github.io`.
   No redirect URIs. Create, and copy the **Client ID** (ends in `.apps.googleusercontent.com`).

## 4. Script properties and deploy

1. Back in Apps Script: **Project settings (gear) → Script properties → Add**:
   - `GITHUB_TOKEN` = the token from step 2
   - `GOOGLE_CLIENT_ID` = the client ID from step 3
   - `NOTIFY_EMAIL` = (optional) address that gets an e-mail for each access request
2. **Deploy → New deployment → Web app.** Execute as **Me**. Who has access **Anyone**. Deploy.
3. Copy the **Web app URL** (ends in `/exec`).

## 5. Tell the website

Edit `_config.yml` in this repository:

```yaml
catalog-backend: https://script.google.com/macros/s/XXXXXXXX/exec
google-client-id: 1234567890-xxxxxxxx.apps.googleusercontent.com
catalog-admin-sheet: https://docs.google.com/spreadsheets/d/XXXXXXXX/edit
access-request-sheet: https://docs.google.com/spreadsheets/d/XXXXXXXX/edit
```

Commit. After GitHub Pages rebuilds (1–3 minutes), open `/cataloger/` and sign in.

## Managing catalogers

Add a row to the **Catalogers** tab: `email`, `name`, `role` (*Cataloger* or *Administrator*), tick **active**.
Untick **active** or delete the row to remove someone. Changes apply within a minute. Each saved record's
history and commit message carry the cataloger's name and e-mail.

**Or use the website:** Administrators get an **Admin** button on the cataloger dashboard
(`/cataloger/admin.html`). There they can add catalogers, rename them, change role, deactivate or remove
them, and work through access requests (status, staff notes, filter and search). It reads and writes the
same Sheet tabs. An administrator cannot demote, deactivate or remove their own row.

## Editing records

Signed-in catalogers and administrators see **Edit record** on every item page (and an *Edit a record* box
on the dashboard). It opens the record's form filled in with the live data from GitHub. Saving commits only
the changed fields, adds "Record edited - name, e-mail" to the record history, and refuses to overwrite a
record someone else saved after it was opened. The record number and carrier cannot be changed. Deleting a
record is still done in the data file on GitHub.

## Notes

- After editing `Code.gs`, use **Deploy → Manage deployments → Edit → New version**; the URL stays the same.
- Requests in the **Requests** tab: change **status** (new → in review → approved / declined → done) and reply
  by e-mail. The form is public, so delete the occasional spam row.
- If the backend is not configured, the forms still work for drafting and **Download as CSV row**.
