# Access requests: collecting them in a Google Sheet

The public **Request Access** form (`/request-access.html`) sends each request to a
Google Sheet through a small Google Apps Script web app. No server or paid service
is needed. Until it is set up, the form falls back to e-mail (`access-request-email`
in `_config.yml`), and if that is blank too it tells visitors that online requests
are not switched on yet.

## Set up (about 5 minutes)

1. Create a Google Sheet, e.g. **UPFI Access Requests**, using the archive's Google account.
2. In the sheet: **Extensions → Apps Script**. Replace the code with the script below. Set `NOTIFY` to the e-mail that should get a message for each request (or leave it blank).
3. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy, and authorise when asked.
4. Copy the **Web app URL** (ends in `/exec`).
5. In this repository, edit `_config.yml`:
   ```yaml
   access-request-endpoint: https://script.google.com/macros/s/XXXXXXXX/exec
   access-request-sheet: https://docs.google.com/spreadsheets/d/XXXXXXXX/edit   # shown to catalogers only
   ```
6. Commit. After GitHub Pages rebuilds, submit a test request and check the sheet.

```javascript
// UPFI Consolidated Catalog: access request receiver
const NOTIFY = "";            // e.g. "filmarchives@example.edu"; leave blank for no e-mail
const SHEET_NAME = "Requests";
const FIELDS = ["submitted", "reference", "request_type", "name", "email", "affiliation",
                "role", "github", "items", "preferred_dates", "purpose", "agree", "page"];

function doPost(e) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(FIELDS.concat(["status", "staff notes"]));
    sheet.setFrozenRows(1);
  }
  const p = e.parameter || {};
  // Prefix "=" "+" "-" "@" so spreadsheet formulas cannot be injected from the public form.
  const row = FIELDS.map(f => String(p[f] || "").replace(/^([=+\-@])/, "'$1").slice(0, 5000));
  sheet.appendRow(row.concat(["new", ""]));
  if (NOTIFY) {
    MailApp.sendEmail(NOTIFY, "UPFI access request " + (p.reference || "") + " (" + (p.request_type || "") + ")",
      FIELDS.map(f => f + ": " + (p[f] || "")).join("\n"));
  }
  return ContentService.createTextOutput("ok");
}
```

## Handling requests

- Change **status** in the sheet (new → in review → approved / declined → done) and reply by e-mail.
- **Cataloger account** requests include the person's GitHub username. To approve, add them in
  GitHub: repository **Settings → Collaborators → Add people** with the *Write* role.
  They then follow the sign-in steps on the Catalogers page.
- The form is public, so expect the occasional spam row; delete it.
