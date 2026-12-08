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
