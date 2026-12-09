import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const core = require("../cellsnip-core.js");

test("amounts become numbers, including accounting negatives", () => {
  assert.deepEqual(core.parseNumbers("$1,234.56"), [1234.56]);
  assert.deepEqual(core.parseNumbers("(1,234.50)"), [-1234.5]);
  assert.deepEqual(core.parseNumbers("100.00 and 50.25"), [100, 50.25]);
  assert.equal(core.coerce("$1,234.56"), 1234.56);
  assert.equal(core.coerce("(99.00)"), -99);
  assert.equal(core.coerce("Rent 500"), "Rent 500");
});

test("a table keeps the header as text and links each cell", () => {
  const items = [
    { str: "Description", x: 72, y: 700, w: 70, h: 11 },
    { str: "Amount", x: 280, y: 700, w: 48, h: 11 },
    { str: "Note", x: 420, y: 700, w: 30, h: 11 },
    { str: "Office", x: 72, y: 670, w: 40, h: 11 },
    { str: "rent", x: 116, y: 670, w: 28, h: 11 },
    { str: "$1,234.56", x: 280, y: 670, w: 62, h: 11 },
    { str: "Paid", x: 420, y: 670, w: 30, h: 11 },
    { str: "Fee", x: 72, y: 640, w: 24, h: 11 },
    { str: "(25.50)", x: 280, y: 640, w: 46, h: 11 },
    { str: "Accrual", x: 420, y: 640, w: 48, h: 11 }
  ];
  const det = core.detectTable(items);
  assert.equal(det.header, true);
  assert.equal(det.columns.length, 3);
  assert.deepEqual(core.tableValues(det)[0], ["Description", "Amount", "Note"]);
  assert.equal(det.rows[1].cells[0].text, "Office rent");
  assert.equal(det.rows[1].cells[1].value, 1234.56);
  assert.equal(det.rows[1].cells[1].currency, true);
  assert.equal(det.rows[2].cells[1].value, -25.5);
  assert.ok(det.rows[1].cells[0].rect[2] > det.rows[1].cells[0].rect[0]);
  assert.ok(det.rows[1].cells[1].rect[0] > det.rows[1].cells[0].rect[2]);

  const merged = core.mergeTableColumns(det, 1);
  assert.equal(merged.columns.length, 2);
  assert.match(merged.rows[1].cells[1].text, /\$1,234\.56/);
  assert.match(merged.rows[1].cells[1].text, /Paid/);
  assert.equal(typeof merged.rows[1].cells[1].value, "string");

  const split = core.splitTableColumn(det, 0);
  assert.ok(split);
  assert.equal(split.columns.length, 4);
  assert.equal(split.rows[1].cells[0].text, "Office");
  assert.equal(split.rows[1].cells[1].text, "rent");
  assert.equal(core.splitTableColumn(det, 1), null);
});

test("a boxed region becomes rows and columns", () => {
  const items = [
    { str: "Rent", x: 10, y: 100, w: 40, h: 10 },
    { str: "500.00", x: 220, y: 101, w: 50, h: 10 },
    { str: "Fees", x: 10, y: 78, w: 40, h: 10 },
    { str: "25.50", x: 220, y: 78, w: 40, h: 10 }
  ];
  const table = core.itemsToTable(items);
  assert.equal(table.length, 2);
  assert.equal(table[0][0], "Rent");
  assert.equal(table[0][1], 500);
  assert.equal(table[1][0], "Fees");
  assert.equal(table[1][1], 25.5);

  const onlyAmount = core.filterItemsInRect(items, [180, 90, 300, 120]);
  assert.deepEqual(onlyAmount.map(item => item.str), ["500.00"]);
});

test("Name Box addresses match the snip key", () => {
  assert.equal(core.normalizeCellKey("Sheet1", "$Z$100"), "Sheet1!Z100");
  assert.equal(core.normalizeCellKey("Sheet1", "Sheet1!$Z$100"), "Sheet1!Z100");
  assert.equal(core.normalizeCellKey("", "'My Sheet'!$B$2:$B$2"), "My Sheet!B2");
  assert.equal(core.cellKeyFromIndexes("Sheet1", 25, 99), "Sheet1!Z100");

  const registry = new Map();
  registry.set("Sheet1!Z100", { sheet: "Sheet1", addr: "Z100", doc: "invoice.pdf", page: 1 });
  const hit = core.lookupSnip(registry, "Sheet1", 25, 99, "Sheet1!$Z$100");
  assert.equal(hit.doc, "invoice.pdf");
  assert.equal(core.lookupSnip(registry, "Sheet1", 25, 100, "$Z$101"), null);
});

test("a failed read still names the last cell or the newest snip", () => {
  assert.equal(core.selectionReadTimeoutMs, 1000);
  const z105 = core.cellFromAddress("Sheet1!$Z$105");
  assert.equal(z105.addr, "Z105");
  assert.equal(z105.col, 25);
  assert.equal(z105.row, 104);
  const xml = '<Worksheet ss:Name="Sheet1"><Row ss:Index="101"><Cell ss:Index="26"></Cell></Row></Worksheet>';
  assert.equal(core.cellFromSelectedData(xml).addr, "Z101");
  assert.equal(core.cellFromSelectedData('<c r="Z105"/>', "Sheet1").addr, "Z105");
  const snip = { sheet: "Sheet1", addr: "Z100", doc: "invoice.pdf", page: 2, key: "Sheet1!Z100" };
  const viaLast = core.gotoFallback({ sheet: "Sheet1", addr: "Z100", rec: snip }, null);
  assert.equal(viaLast.path, "last-cell");
  assert.equal(viaLast.rec.page, 2);
  const viaSnip = core.gotoFallback({ sheet: "Sheet1", addr: "Z105" }, snip);
  assert.equal(viaSnip.path, "latest-snip");
  assert.equal(viaSnip.addr, "Z100");
  const line = core.formatSelectionDebug({ raw: "Sheet1!$Z$105", key: "Sheet1!Z105", path: "address-only", registrySize: 1 });
  assert.match(line, /path address-only/);
});

test("selection poll backs off and hides a short Office error", () => {
  assert.equal(core.nextPollDelay(false), 700);
  assert.equal(core.nextPollDelay(true), 1500);
  assert.equal(core.officeErrorIsVisible(4999), false);
  assert.equal(core.officeErrorIsVisible(5000), true);
  assert.equal(core.sourceStatusLine("Sheet1", "Z100", 2), "Source for Sheet1!Z100: page 2");
});

test("Go to source stays available once a snip exists", () => {
  assert.deepEqual(core.selectionControls(0, false), { gotoEnabled: false, deleteEnabled: false });
  assert.equal(core.selectionControls(1, false).gotoEnabled, true);
  assert.equal(core.selectionControls(0, true).gotoEnabled, true);
  const line = core.formatSelectionDebug({
    raw: "Sheet1!$Z$100",
    key: "Sheet1!Z100",
    matchedKey: "Sheet1!Z100",
    registrySize: 1
  });
  assert.match(line, /Sheet1!\$Z\$100/);
  assert.match(line, /match Sheet1!Z100/);
});

test("a key matches the whole token, not a longer code", () => {
  assert.equal(core.rowHasKey("01-100 Earthwork 2,500.00", "01-100"), true);
  assert.equal(core.rowHasKey("01-1000 Earthwork 2,500.00", "01-100"), false);
  assert.equal(core.rowHasKey("01 100 Earthwork", "01-100"), true);
});
