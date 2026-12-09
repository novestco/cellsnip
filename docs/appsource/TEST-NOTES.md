# Notes for Microsoft reviewers

No account, password, or license key is required. CellSnip Pro stays locked. Dismiss the upgrade panel with Not now. The free path below is the product to certify.

Sample file in this repository: `docs/appsource/sample-invoice.pdf` (Northwind Supplies, invoice 1042, amount due $1,234.56).

## Steps

1. Install CellSnip for Excel from the submitted package.
2. Open Excel on the web or Excel for Windows or Mac. Create a blank workbook.
3. On the Home tab, choose CellSnip. The task pane loads from `https://novestco.github.io/cellsnip/taskpane.html`.
4. Choose + PDF and open `sample-invoice.pdf`. The invoice appears in the pane. The status line says it loaded.
5. Click an empty cell, for example A1. Leave the mode on Text.
6. Drag a box around `$1,234.56` on the invoice. The cell becomes the number 1234.56, with a currency format. The status line names that cell.
7. Click another cell, then click the snipped cell again, or type the cell in the Name Box. Go to source becomes available. Choose it. The pane scrolls to the amount and highlights it.
8. Optional: switch to Sum, drag a box around both 1,000.00 and 234.56, and confirm the cell is their total. Switch to Table, drag a box around the description and amount lines. A preview shows the grid. Merge or Split adjusts a column. Insert writes the block, and Go to source on any of those cells highlights that cell's box.
9. Optional: turn on OCR for scans. This sample is a digital PDF, so OCR is not required to read it. The first OCR run downloads English language data from the public jsDelivr CDN. It does not upload the PDF.
10. Open More tools. AI extract, Dashboard, Rollforward, Table match, Extract forms, Auto match, and Batch tie show a lock. Choose one. An upgrade panel states that Pro is a Novestco subscription planned at $30 per user each month and that Microsoft does not bill it. Choose Not now. The free snipping controls still work.

## Expected result

The reviewer can snip a value and return to the source without signing in and without paying. Locked controls do not run.
