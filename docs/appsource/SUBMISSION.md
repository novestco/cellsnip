# CellSnip Partner Center checklist

This is the owner's checklist for a free Excel add-in listing on Microsoft Marketplace (Partner Center). AppSource no longer takes payment for Office add-ins. The listing price is free. CellSnip Pro, when it exists, is billed by Novestco through Stripe and a license server, not by Microsoft.

Do these steps in order. Items marked **human** cannot be done from this repository.

## 1. Account (human)

1. Sign in to [Partner Center](https://partner.microsoft.com/dashboard).
2. Enroll as a commercial marketplace publisher if the Novestco account is not already enrolled. Use the company legal name and a verified domain.
3. Complete tax and payout only if you later sell something Microsoft bills. This Office add-in offer itself is free, so payout is not required to list it. You still need a publisher profile that can submit Office add-ins.

## 2. Offer

1. Marketplace offers → New offer → **Office add-in** (Excel). Do not create a paid SaaS offer for this package.
2. Offer setup:
   - Offer ID: something stable such as `cellsnip`.
   - Alias: CellSnip.
3. Product setup:
   - Package: upload `manifest.xml` from the repository root (the copy whose `Version` is `1.2.0.0` and whose URLs are `https://novestco.github.io/cellsnip/...`).
   - The add-in is hosted. There is no separate web app package.
   - **Additional purchases: select the checkbox** that the product requires a service or offers additional in-app purchases. CellSnip Pro is that service. It is not available for purchase yet. Say that in the reviewer notes (step 5).
4. Properties / legal and support. Use these exact URLs:

| Partner Center field | URL |
|---|---|
| Support URL (also the manifest `SupportUrl`) | https://novestco.github.io/cellsnip/support.html |
| Privacy policy | https://novestco.github.io/cellsnip/privacy.html |
| Terms / EULA, if you do not accept the Standard Contract | https://novestco.github.io/cellsnip/terms.html |

Privacy and terms are separate pages. A terms page is not a substitute for the privacy policy.

The support page must stay public, with no sign-in. **Human:** confirm `support@novestco.com` is a mailbox you read, then delete the TODO sentence on `support.html`, `privacy.html`, and `terms.html`.

## 3. Marketplace listing

Use `LISTING.md` for title, the 62-character short description, the long description, and keywords.

| Asset | File |
|---|---|
| Large logo | `docs/appsource/logo-300.png` (300×300) |
| Screenshots | the four PNG files in `docs/appsource/screenshots/1280x720/` |

Policy 100.3 requires screenshots to be 1280×720 PNG. A 1366×768 set is in `screenshots/1366x768/` only if the form still asks for it. Prefer the 1280×720 set.

Categories: product Excel. Category closest to Accounting and finance, otherwise Productivity. The form's labels change; pick the live option, do not invent one.

The long description already says some firm features need a CellSnip Pro subscription from Novestco and that Microsoft does not bill it. Leave that paragraph in. Certification rejects listings that hide an extra charge (policies 100.4 and 1100.1).

## 4. Manifest requirements already handled in git

Checked against the add-in-only manifest rules and certification policy 1120.1:

- `office.js` is `https://appsforoffice.microsoft.com/lib/1/hosted/office.js`.
- Schema is the production add-in-only manifest (`OfficeApp` 1.1), not a preview schema.
- `ProviderName` is Novestco.
- `SupportUrl` is the public support page.
- `SourceLocation` and every icon URL are `https://novestco.github.io/cellsnip/...`. No localhost.
- `IconUrl` is 32×32 (`icon-32.png`). `HighResolutionIconUrl` is 64×64 (`icon-64.png`). Ribbon images in `VersionOverrides` are 16, 32, and 80.
- `AppDomains` lists only the pages host plus the two CDNs the pane loads (cdnjs, jsDelivr).
- Version is `1.2.0.0`. Increment the four-part version on every later submission.
- The description states that some firm features require a separate CellSnip Pro subscription.

## 5. Reviewer notes (human)

Paste `TEST-NOTES.md` into the notes for certification, and attach or link `docs/appsource/sample-invoice.pdf`.

State explicitly:

- No test account and no license key.
- Pro is disclosed and locked. Not now dismisses the upgrade panel.
- Certify the free snip, OCR checkbox, and Go to source path.

## 6. Publish (human)

1. Confirm GitHub Pages is serving `privacy.html`, `terms.html`, `support.html`, `icon-32.png`, and `icon-64.png` before you click Publish. The manifest validator and the certification crawl both fetch those URLs. A 404 fails review.
2. Run `npx office-addin-manifest validate manifest.xml` once those URLs are live.
3. Submit. Microsoft certification is a human review. Budget for a rejection cycle on screenshots or the support mailbox.

## What only a human can do

- Partner Center enrollment, identity, and clicking Submit.
- Confirm or replace `support@novestco.com`.
- Decide whether to accept Microsoft's Standard Contract or keep `terms.html`.
- Replace the browser-rendered screenshots with captures from inside Excel if you want the host chrome in the listing.
- Build the Stripe product and the license server, then replace `CellSnipLicense.validator` in `cellsnip-license.js`. Until that ships, do not tell reviewers that a key unlocks Pro.
- Switch GitHub Pages to GitHub Actions if you want the workflow in this repo to publish the site. Today Pages still publishes the `main` branch directly, which is enough for the URLs above once this work is merged.
