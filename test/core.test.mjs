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

test("a key matches the whole token, not a longer code", () => {
  assert.equal(core.rowHasKey("01-100 Earthwork 2,500.00", "01-100"), true);
  assert.equal(core.rowHasKey("01-1000 Earthwork 2,500.00", "01-100"), false);
  assert.equal(core.rowHasKey("01 100 Earthwork", "01-100"), true);
});
