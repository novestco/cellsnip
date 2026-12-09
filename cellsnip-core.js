/* CellSnip pure text/geometry helpers.
   Loaded as a classic script by taskpane.html (globals) and required by node tests. */
"use strict";

function numberPattern() {
  return /\(?-?\$?\s?\d{1,3}(?:,\d{3})*(?:\.\d+)?\)?|\(?-?\$?\s?\d+(?:\.\d+)?\)?/g;
}

function parseNumbers(text) {
  const out = [];
  const matches = String(text == null ? "" : text).match(numberPattern()) || [];
  for (const m of matches) {
    let t = m.trim();
    if (!/\d/.test(t)) continue;
    const neg = /^\(.*\)$/.test(t) || t.includes("-");
    t = t.replace(/[($,)\s-]/g, "");
    const v = parseFloat(t);
    if (!isNaN(v)) out.push(neg ? -v : v);
  }
  return out;
}

/* If the snip is exactly one number, write it as a number. */
function coerce(text) {
  const t = String(text == null ? "" : text).replace(/\n/g, " ").trim();
  const nums = t.match(numberPattern()) || [];
  if (nums.length === 1 && nums[0].replace(/\s/g, "") === t.replace(/\s/g, "")) {
    const v = parseNumbers(t);
    if (v.length === 1) return v[0];
  }
  return t;
}

function median(values) {
  if (!values.length) return 0;
  const s = values.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

/* Group items into visual rows by y proximity, top to bottom, each row left to right. */
function groupRows(items) {
  const rows = [];
  const medH = median(items.map(i => i.h)) || 6;
  const tol = Math.max(6.5, medH * 0.85);
  for (const it of items) {
    const row = rows.find(r => Math.abs(r.y - it.y) <= tol);
    if (row) {
      row.items.push(it);
      row.y = (row.y + it.y) / 2;
    } else {
      rows.push({ y: it.y, items: [it] });
    }
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => r.items.slice().sort((a, b) => a.x - b.x));
}

function itemsToText(items) {
  if (!items.length) return "";
  return groupRows(items).map(r => r.map(i => i.str).join(" ").replace(/\s+/g, " ").trim()).join("\n");
}

/* Merge OCR/text word boxes that sit close together on the same row into a phrase. */
function mergeAdjacentWords(items) {
  if (!items.length) return items;
  const rows = groupRows(items);
  const merged = [];
  for (const row of rows) {
    let cur = null;
    for (const it of row) {
      if (cur) {
        const gap = it.x - (cur.x + cur.w);
        const gapLimit = Math.max(cur.h, it.h) * 0.6;
        if (gap <= gapLimit && (cur.str.length + it.str.length) < 60) {
          cur.str += " " + it.str;
          cur.w = (it.x + it.w) - cur.x;
          cur.h = Math.max(cur.h, it.h);
          continue;
        }
      }
      if (cur) merged.push(cur);
      cur = { str: it.str, x: it.x, y: it.y, w: it.w, h: it.h };
    }
    if (cur) merged.push(cur);
  }
  return merged;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function blankTableCell() {
  return { text: "", value: "", items: [], rect: null, currency: false, x: null, x2: null };
}

function itemsToCell(items) {
  const list = (items || []).filter(it => it && String(it.str || "").trim());
  if (!list.length) return blankTableCell();
  const sorted = list.slice().sort((a, b) => a.x - b.x || b.y - a.y);
  const x = Math.min.apply(null, sorted.map(it => it.x));
  const x2 = Math.max.apply(null, sorted.map(it => it.x + (it.w || 0)));
  const y = Math.min.apply(null, sorted.map(it => it.y));
  const y2 = Math.max.apply(null, sorted.map(it => it.y + (it.h || 0)));
  return {
    text: sorted.map(it => String(it.str).trim()).join(" ").replace(/\s+/g, " ").trim(),
    value: "",
    items: sorted.map(it => ({ str: String(it.str).trim(), x: it.x, y: it.y, w: it.w || 0, h: it.h || 0 })),
    rect: [round2(x), round2(y), round2(x2), round2(y2)],
    currency: false,
    x: x,
    x2: x2
  };
}

/* Gaps inside a line are either word spaces or column gutters. */
function columnGapThreshold(rows) {
  const gaps = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let i = 1; i < row.length; i++) {
      const gap = row[i].x - (row[i - 1].x + (row[i - 1].w || 0));
      if (gap > -1) gaps.push(gap);
    }
  }
  if (!gaps.length) return Infinity;
  const sorted = gaps.slice().sort((a, b) => a - b);
  let bestIdx = 0;
  let bestJump = 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    const jump = sorted[i + 1] - sorted[i];
    if (jump > bestJump) {
      bestJump = jump;
      bestIdx = i;
    }
  }
  if (sorted.length >= 2 && bestJump >= 8 && sorted[bestIdx + 1] >= Math.max(10, sorted[bestIdx] * 1.8)) {
    return (sorted[bestIdx] + sorted[bestIdx + 1]) / 2;
  }
  const med = sorted[Math.floor(sorted.length / 2)];
  if (med >= 16) return Math.max(8, med * 0.55);
  return Infinity;
}

function packRow(row, threshold) {
  const cells = [];
  let bucket = [];
  let edge = null;
  for (let i = 0; i < row.length; i++) {
    const it = row[i];
    if (bucket.length && edge != null && (it.x - edge) > threshold) {
      cells.push(itemsToCell(bucket));
      bucket = [];
    }
    bucket.push(it);
    edge = it.x + (it.w || 0);
  }
  if (bucket.length) cells.push(itemsToCell(bucket));
  return cells;
}

function discoverColumns(packedRows) {
  const cols = [];
  for (let r = 0; r < packedRows.length; r++) {
    const cells = packedRows[r];
    for (let c = 0; c < cells.length; c++) {
      const cell = cells[c];
      if (!cell.text) continue;
      let best = -1;
      let bestScore = 0;
      for (let i = 0; i < cols.length; i++) {
        const overlap = Math.min(cols[i].x2, cell.x2) - Math.max(cols[i].x, cell.x);
        if (overlap > bestScore) {
          bestScore = overlap;
          best = i;
        }
      }
      if (best === -1) {
        const cx = (cell.x + cell.x2) / 2;
        for (let i = 0; i < cols.length; i++) {
          const cc = (cols[i].x + cols[i].x2) / 2;
          const slack = Math.max(14, (cols[i].x2 - cols[i].x) * 0.35);
          if (Math.abs(cx - cc) <= slack) {
            best = i;
            break;
          }
        }
      }
      if (best === -1) cols.push({ x: cell.x, x2: cell.x2 });
      else {
        cols[best].x = Math.min(cols[best].x, cell.x);
        cols[best].x2 = Math.max(cols[best].x2, cell.x2);
      }
    }
  }
  cols.sort((a, b) => a.x - b.x);
  return cols;
}

function placeCells(cells, columns) {
  if (!columns.length) return [itemsToCell(cells.reduce((all, cell) => all.concat(cell.items), []))];
  const line = columns.map(() => blankTableCell());
  for (let n = 0; n < cells.length; n++) {
    const cell = cells[n];
    if (!cell.text) continue;
    let ci = 0;
    let best = -Infinity;
    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      const overlap = Math.min(col.x2, cell.x2) - Math.max(col.x, cell.x);
      const score = overlap > 0 ? overlap : -Math.abs(((col.x + col.x2) / 2) - ((cell.x + cell.x2) / 2));
      if (score > best) {
        best = score;
        ci = i;
      }
    }
    if (line[ci].text) line[ci] = itemsToCell(line[ci].items.concat(cell.items));
    else line[ci] = cell;
  }
  return line;
}

function looksLikeHeader(cells) {
  const filled = cells.filter(cell => cell && String(cell.text || "").trim());
  if (!filled.length) return false;
  let textish = 0;
  for (let i = 0; i < filled.length; i++) {
    if (typeof coerce(filled[i].text) !== "number") textish++;
  }
  return textish > filled.length / 2;
}

function decorateTable(det) {
  const header = !!det.header;
  const rows = det.rows.map((row, r) => ({
    cells: row.cells.map(cell => {
      const text = cell && cell.text ? cell.text : "";
      const keepText = header && r === 0;
      const value = text ? (keepText ? text : coerce(text)) : "";
      return {
        text: text,
        value: value,
        items: cell && cell.items ? cell.items : [],
        rect: cell && cell.rect ? cell.rect.slice() : null,
        currency: !keepText && typeof value === "number" && /\$|\(/.test(text),
        x: cell ? cell.x : null,
        x2: cell ? cell.x2 : null
      };
    })
  }));
  const width = rows.length ? rows[0].cells.length : 0;
  const columns = [];
  for (let c = 0; c < width; c++) {
    let x = Infinity;
    let x2 = -Infinity;
    for (let r = 0; r < rows.length; r++) {
      const rect = rows[r].cells[c].rect;
      if (!rect) continue;
      x = Math.min(x, rect[0]);
      x2 = Math.max(x2, rect[2]);
    }
    columns.push({ x: x === Infinity ? 0 : x, x2: x2 === -Infinity ? 0 : x2 });
  }
  return { header: header, columns: columns, rows: rows };
}

/* Rows from y, columns from the gaps between text boxes. The first row stays
   text when it is mostly labels; later rows parse currency and (negatives). */
function detectTable(items) {
  const source = (items || []).filter(it => it && String(it.str || "").trim()).map(it => ({
    str: String(it.str).trim(),
    x: Number(it.x) || 0,
    y: Number(it.y) || 0,
    w: Number(it.w) || 0,
    h: Number(it.h) || 8
  }));
  if (!source.length) return { header: false, columns: [], rows: [] };
  const grouped = groupRows(source);
  const threshold = columnGapThreshold(grouped);
  const packed = grouped.map(row => packRow(row, threshold));
  const columns = discoverColumns(packed);
  const rows = packed.map(cells => ({ cells: placeCells(cells, columns) }));
  const header = rows.length >= 2 && looksLikeHeader(rows[0].cells);
  return decorateTable({ header: header, rows: rows });
}

function tableValues(det) {
  if (!det || !det.rows || !det.rows.length) return [[]];
  return det.rows.map(row => row.cells.map(cell => {
    if (!cell || cell.value === undefined || cell.value === null) return "";
    return cell.value;
  }));
}

function itemsToTable(items) {
  return tableValues(detectTable(items));
}

function mergeTableColumns(det, index) {
  if (!det || !det.rows.length) return null;
  const width = det.rows[0].cells.length;
  if (index < 0 || index >= width - 1) return null;
  const rows = det.rows.map(row => {
    const cells = row.cells.slice();
    const merged = itemsToCell((cells[index].items || []).concat(cells[index + 1].items || []));
    cells.splice(index, 2, merged);
    return { cells: cells };
  });
  return decorateTable({ header: det.header, rows: rows });
}

function splitTableColumn(det, index) {
  if (!det || !det.rows.length) return null;
  const width = det.rows[0].cells.length;
  if (index < 0 || index >= width) return null;
  let best = null;
  for (let r = 0; r < det.rows.length; r++) {
    const items = (det.rows[r].cells[index].items || []).slice().sort((a, b) => a.x - b.x);
    for (let i = 1; i < items.length; i++) {
      const gap = items[i].x - (items[i - 1].x + (items[i - 1].w || 0));
      const at = items[i - 1].x + (items[i - 1].w || 0) + gap / 2;
      if (!best || gap > best.gap) best = { gap: gap, at: at };
    }
  }
  if (!best || best.gap < 1) return null;
  const rows = det.rows.map(row => {
    const cells = row.cells.slice();
    const items = cells[index].items || [];
    const left = [];
    const right = [];
    for (let i = 0; i < items.length; i++) {
      const mid = items[i].x + (items[i].w || 0) / 2;
      if (mid <= best.at) left.push(items[i]);
      else right.push(items[i]);
    }
    cells.splice(index, 1, itemsToCell(left), itemsToCell(right));
    return { cells: cells };
  });
  return decorateTable({ header: det.header, rows: rows });
}

function mapTextItems(tc) {
  return (tc.items || []).filter(it => it.str && it.str.trim()).map(it => ({
    str: it.str.trim(),
    x: it.transform[4],
    y: it.transform[5],
    w: it.width || 40,
    h: it.height || Math.abs(it.transform[3]) || 10
  }));
}

function filterItemsInRect(items, pdfRect) {
  const out = [];
  if (!pdfRect) return out;
  for (const it of items) {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    if (cx >= pdfRect[0] && cx <= pdfRect[2] && cy >= pdfRect[1] && cy <= pdfRect[3]) out.push(it);
  }
  out.sort((a, b) => (b.y - a.y) || (a.x - b.x));
  return out;
}

function normalizeAnchorText(s) {
  return String(s || "").toLowerCase().replace(/[\s\u00a0]+/g, " ").replace(/[:.;,]+$/g, "").trim();
}

function scoreAnchorItem(itemText, target) {
  const normStr = normalizeAnchorText(itemText);
  const normTarget = normalizeAnchorText(target);
  if (!normStr || !normTarget) return -1;
  if (normStr === normTarget) return 100;
  if (normStr.startsWith(normTarget)) return 90;
  if (normStr.includes(normTarget)) return 80;
  return -1;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* Value sitting on the same text run as its label, e.g. "Application No: 7". */
function valueFromAnchorItem(itemText, anchorText) {
  const src = String(itemText || "").replace(/[\s\u00a0]+/g, " ").trim();
  const anchor = String(anchorText || "").trim();
  if (!src || !anchor) return null;
  const re = new RegExp("^" + escapeRegExp(anchor) + "\\s*[:\\-]?\\s*(.+)$", "i");
  const m = src.match(re);
  if (!m) return null;
  const v = m[1].trim();
  if (!v || v.length > 48) return null;
  if (normalizeAnchorText(v) === normalizeAnchorText(anchor)) return null;
  return v;
}

function anchorPhrases(anchor) {
  if (!anchor) return [];
  return [anchor.text].concat(anchor.alternates || []).filter(Boolean);
}

function bestAnchorHit(items, anchor) {
  const phrases = anchorPhrases(anchor);
  let best = null;
  for (const it of items || []) {
    if (!it || !it.str) continue;
    for (const phrase of phrases) {
      const score = scoreAnchorItem(it.str, phrase);
      if (score < 80) continue;
      if (!best || score > best.score) {
        best = {
          item: it,
          score: score,
          phrase: phrase,
          inlineValue: score >= 90 ? valueFromAnchorItem(it.str, phrase) : null
        };
      }
    }
  }
  return best;
}

/* Label-on-the-left and label-above both store offsets from a basis point.
   "left" and "right" mean the value sits to the right of the label text. */
function rectFromAnchorHit(hit, anchor) {
  const item = hit.item;
  const basisX = anchor.side === "top" ? item.x : item.x + (item.w || 0);
  const basisY = item.y;
  const off = anchor.offset || [6, -8, 180, 16];
  return [basisX + off[0], basisY + off[1], basisX + off[2], basisY + off[3]];
}

function findAnchorForRect(items, rect) {
  const x1 = rect[0], y1 = rect[1], x2 = rect[2], y2 = rect[3];
  const boxH = Math.max(y2 - y1, 1);
  const boxW = Math.max(x2 - x1, 1);
  let bestLeft = null, bestLeftDist = Infinity;
  let bestTop = null, bestTopDist = Infinity;

  for (const it of items) {
    const iy1 = it.y, iy2 = it.y + it.h;
    const ix2 = it.x + it.w;
    const vOverlap = Math.min(iy2, y2) - Math.max(iy1, y1);
    if (ix2 <= x1 + 3 && vOverlap > -boxH * 0.5) {
      const dist = x1 - ix2;
      if (dist > -5 && dist < bestLeftDist) { bestLeftDist = dist; bestLeft = it; }
    }
    const hOverlap = Math.min(ix2, x2) - Math.max(it.x, x1);
    if (it.y >= y2 - 3 && hOverlap > -boxW * 0.3) {
      const dist = it.y - y2;
      if (dist > -5 && dist < bestTopDist) { bestTopDist = dist; bestTop = it; }
    }
  }

  if (bestLeft && bestLeftDist < 160) {
    return { text: bestLeft.str.trim(), side: "left", basisX: bestLeft.x + bestLeft.w, basisY: bestLeft.y };
  }
  if (bestTop && bestTopDist < 60) {
    return { text: bestTop.str.trim(), side: "top", basisX: bestTop.x, basisY: bestTop.y };
  }
  return null;
}

/* Cost-code / amount matching for G703 rows. Letters that OCR confuses with digits are folded. */
function normalizeMatchKey(str) {
  return String(str == null ? "" : str).toLowerCase()
    .replace(/o/g, "0")
    .replace(/[li|]/g, "1")
    .replace(/[\s\u00a0\u2013\u2014\-_.]+/g, "");
}

function rowHasKey(rowText, key) {
  const nKey = normalizeMatchKey(key);
  if (!nKey) return false;
  const tokens = String(rowText == null ? "" : rowText).split(/\s+/).map(normalizeMatchKey).filter(Boolean);
  if (tokens.indexOf(nKey) !== -1) return true;
  for (let i = 0; i < tokens.length - 1; i++) {
    if (tokens[i] + tokens[i + 1] === nKey) return true;
  }
  return false;
}

function normalizeCostCode(str) {
  return String(str || "").trim()
    .replace(/[oO]/g, "0")
    .replace(/[lI|]/g, "1")
    .replace(/\s/g, "")
    .replace(/[\u2013\u2014]/g, "-");
}

function isCostCode(str) {
  return /^\d{1,3}-\d{2,4}$/.test(normalizeCostCode(str));
}

function isAmountToken(str) {
  if (isCostCode(str)) return false;
  const t = String(str || "").trim();
  if (!/\d/.test(t)) return false;
  const cleaned = t.replace(/[$,.()\s%]/g, "").replace(/-/g, "");
  return /^\d+$/.test(cleaned);
}

function columnSpan(item, sorted) {
  const i = sorted.indexOf(item);
  const prev = i > 0 ? sorted[i - 1] : null;
  const next = i >= 0 && i < sorted.length - 1 ? sorted[i + 1] : null;
  const left = prev ? (prev.x + (prev.w || 0) + item.x) / 2 : item.x - 6;
  const right = next ? (item.x + (item.w || 0) + next.x) / 2 : item.x + Math.max(item.w || 0, 36) + 8;
  return [left, 0, Math.max(right, left + 8), 9999];
}

var G703_TARGETS = [
  {
    fieldName: "Work Completed This Period",
    strong: ["work completed this period", "completed this period", "this period"],
    weak: ["completed"],
    avoid: ["previous", "prior", "stored", "retainage", "balance", "percent", "%"]
  },
  {
    fieldName: "Materials Stored This Period",
    strong: ["materials presently stored", "presently stored", "materials stored"],
    weak: ["stored", "materials"],
    avoid: ["previous", "prior", "retainage", "balance", "percent"]
  },
  {
    fieldName: "Retainage Current Period",
    strong: ["retainage this period", "current retainage", "retainage current"],
    weak: ["retainage"],
    avoid: ["previous", "prior", "stored", "completed", "balance"]
  }
];

function scoreG703Header(text, target) {
  const t = String(text || "").toLowerCase();
  let strong = 0;
  for (let i = 0; i < target.strong.length; i++) {
    if (t.indexOf(target.strong[i]) !== -1) strong += 100 + target.strong[i].length;
  }
  if (strong) return strong;
  let weak = 0;
  for (let j = 0; j < target.weak.length; j++) {
    if (t.indexOf(target.weak[j]) !== -1) weak += target.weak[j].length;
  }
  if (!weak) return 0;
  for (let k = 0; k < target.avoid.length; k++) {
    if (t.indexOf(target.avoid[k]) !== -1) return 0;
  }
  return weak;
}

/* Build Row Key + amount-column rectangles from a page's text items.
   Throws if the page does not look like a G703 continuation sheet. */
function buildG703FieldsFromItems(rawItems) {
  const items = (rawItems || []).filter(it => it && String(it.str || "").trim()).map(it => ({
    str: String(it.str).trim(),
    x: it.x || 0,
    y: it.y || 0,
    w: it.w || 40,
    h: it.h || 10
  }));
  if (!items.length) throw new Error("No text on the page");

  const bundles = groupRows(items).map(rowItems => ({
    y: rowItems.reduce((sum, it) => sum + it.y, 0) / rowItems.length,
    items: rowItems
  }));

  let dataRow = null;
  let keyItem = null;
  for (let r = 0; r < bundles.length; r++) {
    const row = bundles[r];
    const code = row.items.find(it => isCostCode(it.str));
    if (!code) continue;
    const amounts = row.items.filter(it => isAmountToken(it.str));
    if (amounts.length >= 2) { dataRow = row; keyItem = code; break; }
    if (!dataRow) { dataRow = row; keyItem = code; }
  }
  if (!dataRow || !keyItem) {
    throw new Error("Could not find a cost-code row (for example 01-100). Draw a Table Template instead.");
  }

  const headerItems = items.filter(it => it.y > dataRow.y + 4 && dataRow.items.indexOf(it) === -1);
  const clusters = [];
  for (let i = 0; i < headerItems.length; i++) {
    const it = headerItems[i];
    let cluster = null;
    for (let c = 0; c < clusters.length; c++) {
      if (Math.abs(clusters[c].x - it.x) <= 30) { cluster = clusters[c]; break; }
    }
    if (cluster) {
      cluster.items.push(it);
      cluster.x = cluster.items.reduce((s, n) => s + n.x, 0) / cluster.items.length;
    } else {
      clusters.push({ x: it.x, items: [it] });
    }
  }
  const headers = clusters.map(c => {
    const sorted = c.items.slice().sort((a, b) => (b.y - a.y) || (a.x - b.x));
    return {
      x: Math.min.apply(null, c.items.map(n => n.x)),
      text: sorted.map(n => n.str).join(" ").replace(/\s+/g, " ").trim().toLowerCase()
    };
  });

  const sortedRow = dataRow.items.slice().sort((a, b) => a.x - b.x);
  const fields = [{
    fieldName: "Row Key",
    rect: columnSpan(keyItem, sortedRow)
  }];
  const used = {};

  for (let t = 0; t < G703_TARGETS.length; t++) {
    const target = G703_TARGETS[t];
    let best = -1;
    let bestScore = 0;
    for (let h = 0; h < headers.length; h++) {
      if (used[h]) continue;
      const score = scoreG703Header(headers[h].text, target);
      if (score > bestScore) { bestScore = score; best = h; }
    }
    if (best < 0) continue;
    let closest = null;
    let closestDist = Infinity;
    for (let n = 0; n < sortedRow.length; n++) {
      const it = sortedRow[n];
      if (!isAmountToken(it.str)) continue;
      const dist = Math.abs(it.x - headers[best].x);
      if (dist < closestDist) { closestDist = dist; closest = it; }
    }
    if (!closest || closestDist > 100) continue;
    used[best] = true;
    fields.push({ fieldName: target.fieldName, rect: columnSpan(closest, sortedRow) });
  }

  if (fields.length < 2) {
    throw new Error("Could not detect G703 amount columns. Draw a Table Template instead.");
  }
  return fields;
}

function columnLetter(index) {
  var name = "";
  var n = index;
  while (n >= 0) {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
}

function normalizeSheetName(sheet) {
  return String(sheet || "").trim().replace(/^'/, "").replace(/'$/, "").replace(/''/g, "'");
}

/* Row and column indexes are 0-based, matching Excel's rowIndex/columnIndex. */
function cellAddress(colIndex, rowIndex) {
  return columnLetter(colIndex) + (rowIndex + 1);
}

function cellKeyFromIndexes(sheet, colIndex, rowIndex) {
  return normalizeSheetName(sheet) + "!" + cellAddress(colIndex, rowIndex);
}

/* Name Box and Excel on the web often return $Z$100 or Sheet1!$Z$100.
   Stored snips use a relative address, Sheet1!Z100. */
function normalizeCellKey(sheet, address) {
  var local = String(address || "").trim();
  var name = sheet ? String(sheet) : "";
  if (local.indexOf("!") !== -1) {
    var parts = local.split("!");
    if (!name) name = parts.slice(0, -1).join("!");
    local = parts[parts.length - 1];
  }
  name = normalizeSheetName(name);
  local = local.split(":")[0].replace(/\$/g, "");
  return name + "!" + local;
}

/* Keep Go to source clickable once any snip exists. Excel on the web often
   never reports selection changes, and a disabled button cannot recover. */
function selectionControls(registrySize, matched) {
  var enabled = registrySize > 0 || !!matched;
  return { gotoEnabled: enabled, deleteEnabled: enabled };
}

function nextPollDelay(failed) {
  return failed ? 1500 : 700;
}

/* A live Excel.run in a full OneDrive often hangs. Go to source waits this long, then gives up on that call. */
var selectionReadTimeoutMs = 1000;

function columnIndexFromLetters(letters) {
  var n = 0;
  var s = String(letters || "").toUpperCase();
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

/* Turn "Sheet1!$Z$105" or "Z105" into sheet, addr, and 0-based indexes. */
function cellFromAddress(raw, sheetHint) {
  var text = String(raw == null ? "" : raw).trim();
  if (!text) return null;
  var key = normalizeCellKey(sheetHint || "", text);
  var bang = key.lastIndexOf("!");
  var sheet = bang > 0 ? key.slice(0, bang) : normalizeSheetName(sheetHint || "");
  var addr = (bang >= 0 ? key.slice(bang + 1) : key).toUpperCase();
  var match = addr.match(/^([A-Z]+)(\d+)$/);
  if (!match || !sheet) return null;
  var rowNum = parseInt(match[2], 10);
  if (!rowNum) return null;
  return {
    sheet: sheet,
    addr: match[1] + String(rowNum),
    col: columnIndexFromLetters(match[1]),
    row: rowNum - 1,
    raw: text
  };
}

/* getSelectedDataAsync may return an address string or an OOXML fragment that still names the cell. */
function cellFromSelectedData(value, sheetHint) {
  if (value == null) return null;
  if (typeof value === "object" && value.address) {
    return cellFromAddress(value.address, sheetHint || value.sheet || "");
  }
  var text = String(value);
  var direct = cellFromAddress(text, sheetHint);
  if (direct) return direct;
  var sheet = sheetHint || "";
  var named = text.match(/ss:Name="([^"]+)"/i) || text.match(/\bname="([^"]+)"/i);
  if (named) sheet = named[1];
  var ref = text.match(/\br="([A-Za-z]+\d+)"/);
  if (ref) return cellFromAddress(ref[1], sheet);
  var row = text.match(/<Row\b[^>]*\bss:Index="(\d+)"/i);
  var cell = text.match(/<Cell\b[^>]*\bss:Index="(\d+)"/i);
  if (row && cell) {
    var col = columnIndexFromLetters(columnLetter(parseInt(cell[1], 10) - 1));
    if (col >= 0) return cellFromAddress(columnLetter(col) + row[1], sheet);
  }
  return null;
}

/* When the live read fails: last cell that had a snip, otherwise the newest snip. */
function gotoFallback(lastCell, latestSnip) {
  if (lastCell && lastCell.rec && lastCell.sheet && lastCell.addr) {
    return {
      sheet: lastCell.sheet,
      addr: lastCell.addr,
      col: lastCell.col,
      row: lastCell.row,
      raw: lastCell.raw || (lastCell.sheet + "!" + lastCell.addr),
      rec: lastCell.rec,
      path: "last-cell"
    };
  }
  if (latestSnip && latestSnip.sheet && (latestSnip.addr || latestSnip.key)) {
    var addr = latestSnip.addr || String(latestSnip.key || "").split("!").pop();
    return {
      sheet: latestSnip.sheet,
      addr: addr,
      col: latestSnip.col,
      row: latestSnip.row,
      raw: latestSnip.sheet + "!" + addr,
      rec: latestSnip,
      path: "latest-snip"
    };
  }
  if (lastCell && lastCell.sheet && lastCell.addr) {
    return {
      sheet: lastCell.sheet,
      addr: lastCell.addr,
      col: lastCell.col,
      row: lastCell.row,
      raw: lastCell.raw || (lastCell.sheet + "!" + lastCell.addr),
      rec: lastCell.rec || null,
      path: "last-cell"
    };
  }
  return null;
}

function sourceStatusLine(sheet, addr, page) {
  return "Source for " + sheet + "!" + addr + ": page " + page;
}

function officeErrorIsVisible(elapsedMs) {
  return elapsedMs >= 5000;
}

function formatSelectionDebug(info) {
  info = info || {};
  var parts = [
    "Selection " + (info.raw || "—"),
    "key " + (info.key || "—"),
    info.matchedKey ? ("match " + info.matchedKey) : "no match",
    (info.registrySize || 0) + " snips"
  ];
  if (info.path) parts.push("path " + info.path);
  if (info.hooks) parts.push(String(info.hooks));
  if (info.error) parts.push("error " + info.error);
  return parts.join(" · ");
}

function lookupSnip(registry, sheet, colIndex, rowIndex, rawAddress) {
  var primary = cellKeyFromIndexes(sheet, colIndex, rowIndex);
  if (registry.has(primary)) return registry.get(primary);
  var alt = normalizeCellKey(sheet, rawAddress);
  if (alt && registry.has(alt)) return registry.get(alt);
  var records = registry.values();
  var rec = records.next();
  while (!rec.done) {
    var item = rec.value;
    var itemKey = normalizeCellKey(item.sheet, item.addr || item.key);
    if (itemKey === primary || (alt && itemKey === alt)) return item;
    rec = records.next();
  }
  return null;
}

var CellSnipCore = {
  parseNumbers: parseNumbers,
  coerce: coerce,
  groupRows: groupRows,
  itemsToText: itemsToText,
  itemsToTable: itemsToTable,
  detectTable: detectTable,
  tableValues: tableValues,
  mergeTableColumns: mergeTableColumns,
  splitTableColumn: splitTableColumn,
  mergeAdjacentWords: mergeAdjacentWords,
  mapTextItems: mapTextItems,
  filterItemsInRect: filterItemsInRect,
  normalizeAnchorText: normalizeAnchorText,
  scoreAnchorItem: scoreAnchorItem,
  valueFromAnchorItem: valueFromAnchorItem,
  bestAnchorHit: bestAnchorHit,
  rectFromAnchorHit: rectFromAnchorHit,
  findAnchorForRect: findAnchorForRect,
  normalizeMatchKey: normalizeMatchKey,
  rowHasKey: rowHasKey,
  isCostCode: isCostCode,
  isAmountToken: isAmountToken,
  buildG703FieldsFromItems: buildG703FieldsFromItems,
  columnLetter: columnLetter,
  cellAddress: cellAddress,
  cellKeyFromIndexes: cellKeyFromIndexes,
  normalizeCellKey: normalizeCellKey,
  lookupSnip: lookupSnip,
  selectionControls: selectionControls,
  formatSelectionDebug: formatSelectionDebug,
  nextPollDelay: nextPollDelay,
  sourceStatusLine: sourceStatusLine,
  officeErrorIsVisible: officeErrorIsVisible,
  selectionReadTimeoutMs: selectionReadTimeoutMs,
  columnIndexFromLetters: columnIndexFromLetters,
  cellFromAddress: cellFromAddress,
  cellFromSelectedData: cellFromSelectedData,
  gotoFallback: gotoFallback
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CellSnipCore;
}
