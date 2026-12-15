# Access classification and roles

Every record has an **Access Classification** (field `classification`) and, for Internal records only, an **Institutional Use** tick (`institutional_use`).

| Level | Meaning (UP Diliman data classification) |
|---|---|
| Public | Freely accessible to anyone, inside or outside UP Diliman. |
| Internal | Low risk to data subjects and UP Diliman. |
| Confidential | Medium risk. |
| Sensitive Confidential | High risk. |

| Role | Sees |
|---|---|
| Admin | Everything |
| UPFI QA Team | Confidential, Internal, Public (never Sensitive Confidential: Admin only, decided 2026-12-15) |
| Catalogers | Internal and Public |
| Institutional users | Public, plus Internal records that carry Institutional Use = Yes. Never Confidential or Sensitive Confidential |
| Public (not signed in) | Public only |

**Status:** the classification and tags are in place, but the site and its data file are still public on GitHub Pages, so nothing is hidden yet. Enforcement is planned for the move to a private repository on Vercel: anonymous visitors get only Public records; other records are served by role after sign-in.
