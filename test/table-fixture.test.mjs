import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");
const core = require("../cellsnip-core.js");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the sample table PDF keeps the header and parses each amount", async () => {
  const data = new Uint8Array(fs.readFileSync(path.join(root, "test/fixtures/sample-table.pdf")));
  const doc = await pdfjs.getDocument({
    data,
    disableWorker: true,
    standardFontDataUrl: path.join(root, "node_modules/pdfjs-dist/standard_fonts/")
  }).promise;
  const page = await doc.getPage(1);
  const tc = await page.getTextContent();
  const items = (tc.items || []).filter(it => it.str && String(it.str).trim()).map(it => ({
    str: String(it.str).trim(),
    x: it.transform[4],
    y: it.transform[5],
    w: it.width || 0,
    h: it.height || Math.abs(it.transform[3]) || 10
  }));
  const det = core.detectTable(items);
  assert.equal(det.header, true);
  assert.equal(det.columns.length, 3);
  assert.deepEqual(core.tableValues(det)[0], ["Description", "Amount", "Note"]);
  assert.equal(det.rows[1].cells[0].text, "Office rent");
  assert.equal(det.rows[1].cells[1].value, 1234.56);
  assert.equal(det.rows[1].cells[1].currency, true);
  assert.equal(det.rows[2].cells[1].value, -25.5);
  assert.equal(det.rows[3].cells[1].value, 80);
  assert.equal(det.rows[3].cells[2].value, "March");
  const amount = det.rows[1].cells[1].rect;
  const label = det.rows[1].cells[0].rect;
  assert.ok(amount[0] > label[2], "the amount box sits to the right of its label");
  assert.ok(det.rows.every(row => row.cells.every(cell => cell.rect && cell.rect[2] > cell.rect[0])));
});
