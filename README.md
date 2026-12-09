# CellSnip

CellSnip is a free, Excel-native alternative to DataSnipper for small CPA firms and accountants. Open a PDF beside the workbook, drag a box, and the value lands in the cell you already selected. Every snip keeps a link back to the page and the highlighted region, so you can tick and tie a number without leaving Excel.

The snip-to-cell add-in is open source under the [Apache License 2.0](LICENSE). CellSnip Pro is the paid firm tier. It is not for sale yet. The task pane shows those features locked, with a license-key box a billing service can fill in later.

## Free and Pro

| | Free (this repo) | CellSnip Pro, planned at $30 / user / month |
|---|---|---|
| Open any PDF, including a drag-and-drop | Yes | Yes |
| Text, sum, and table snips into the selected cell | Yes | Yes |
| Tie a cell to the source without overwriting it | Yes | Yes |
| Go to source (page and highlight) | Yes | Yes |
| Local OCR for scanned pages (runs in the browser) | Yes | Yes |
| Search the PDF and export a snip backup sheet | Yes | Yes |
| AI / server-side extraction | | Yes |
| Form and table templates, table match, form extraction | | Yes |
| Auto match and batch tie-out | | Yes |
| Rollforward into the next period | | Yes |
| Review dashboard and sign-off on a document | | Yes |
| Team sharing | | Yes |

Free work stays on your machine: the PDF, the snip, and the OCR. Pro is the work that needs a service or a firm workflow. Those buttons sit under **More tools** with a lock. Clicking one opens an upgrade panel. There is no checkout and no license server in this repository, so a key will not turn Pro on until that service exists.

`cellsnip-license.js` is the only gate. `CellSnipLicense.validator` is the function to replace with a call to the license server. The default validator never returns an active Pro plan. Core snips do not call it.

## Use the free add-in

1. Sideload `manifest.xml` (steps below) and open **CellSnip** on the Home tab.
2. Click **+ PDF**, or drop a PDF on the pane. For a scan, turn on **OCR for scans** before you drag.
3. Select the destination cell in Excel.
4. Choose **Text**, **Sum**, or **Table**, then drag a box.
   - **Text** writes the text. A single amount such as `$1,234.56` or `(1,234.50)` is stored as a number.
   - **Sum** adds every number in the box.
   - **Table** is free. Drag a box around the table, check the preview, and merge or split a column if the gaps are wrong. Insert writes the grid at the selected cell. The header row stays text. Amounts such as `$1,234.56` and `(25.50)` become numbers. Every cell keeps its own source box, so Go to source highlights that cell rather than the whole table.
5. **Tie ✓** marks the cell as agreed to that source and leaves the amount in place.
6. Select a snipped cell and click **Go to source**.
7. **Export backup** writes a sheet listing every snip.

Snip records live on a hidden `_CellSnip` sheet, so they travel with the workbook. PDF bytes are cached in the browser. Someone else who opens the file still needs the PDF to use **Go to source**.

## Hosted URL

- Site: <https://novestco.github.io/cellsnip/>
- Task pane: <https://novestco.github.io/cellsnip/taskpane.html?v=8>
- Manifest: <https://novestco.github.io/cellsnip/manifest.xml>
- Privacy: <https://novestco.github.io/cellsnip/privacy.html>
- Terms: <https://novestco.github.io/cellsnip/terms.html>
- Support: <https://novestco.github.io/cellsnip/support.html>

`manifest.xml` already points at those URLs. `manifest-github.xml` is a copy, so older links keep working.

GitHub Pages for this repository publishes the `main` branch. Merging to `main` updates the site. `.github/workflows/pages.yml` runs the tests on every pull request. On `main`, that workflow deploys with GitHub Actions only after a repo admin switches the Pages source:

1. **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions**.
3. Re-run the **CI** workflow.

Until that switch, the branch publish of `main` is what Excel loads. The workflow says so and does not fail.

## Sideload into Excel

Download `manifest.xml`. Excel will not fetch it from the `github.io` link for you.

**Excel on the web**

1. Open a workbook at [https://excel.office.com](https://excel.office.com).
2. **Home → Add-ins → More Add-ins → My Add-ins → Upload My Add-in**, and choose `manifest.xml`.
3. **Home → Open CellSnip**.

**Excel for Windows**

1. Put `manifest.xml` in a folder such as `C:\AddIns` and share that folder with your own account. Note the UNC path, for example `\\YOURPC\AddIns`.
2. **File → Options → Trust Center → Trust Center Settings → Trusted Add-in Catalogs**.
3. Paste the UNC path, check **Show in Menu**, and restart Excel.
4. **Home → Add-ins → More Add-ins → Shared Folder → CellSnip**.

**Excel for Mac**

1. Copy `manifest.xml` to `/Users/<you>/Library/Containers/com.microsoft.Excel/Data/Documents/wef` (create `wef` if needed).
2. Restart Excel. The add-in is under **Home → Add-ins**.

The task pane has to be served over HTTPS.

### Local preview

```bash
npm install
npx --yes http-server . -p 3000
```

Excel still requires HTTPS. For a localhost manifest, install `office-addin-dev-certs` and point the manifest at `https://localhost:3000` before you sideload. The copy in git stays on the GitHub Pages URLs.

## Tests

```bash
npm install
npm test
```

The tests cover number parsing, the license gate, and a browser run that opens a PDF, snips a value, a sum, and a table, jumps back to the highlight, reads a scanned page with local OCR, and checks that a Pro button opens the upgrade panel. They do not drive real Excel. Sideloading still needs a person with Excel.

## Files

| File | Role |
|---|---|
| `taskpane.html` | The task pane |
| `cellsnip-core.js` | Snip math shared with the tests (free) |
| `cellsnip-license.js` | Pro feature gate and the validator plug-in |
| `dialog.html` | File picker when Excel blocks the in-pane chooser |
| `manifest.xml` | Sideload this |
| `LICENSE` | Apache License 2.0 |

## Limits

- Table columns are inferred from gaps in the text. The preview can merge or split a column before insert. Scanned tables depend on OCR and are less reliable than text PDFs.
- OCR quality depends on the scan. The language data is downloaded on first use.
- Cell comments need Excel 2019 or Microsoft 365. The snip still works without them.
- The Pro lock is a client-side gate so the product has a place to plug in billing. It is not copy protection. Charging for AI and team features has to happen on a server.
