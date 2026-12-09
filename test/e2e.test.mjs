import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function contentType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".xml")) return "application/xml";
  if (filePath.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function startServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
    const filePath = path.join(root, rel);
    if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": contentType(filePath) });
    res.end(fs.readFileSync(filePath));
  });
  return new Promise(resolve => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function launchOptions() {
  const chrome = process.env.CHROME_PATH
    || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined);
  return {
    headless: true,
    executablePath: chrome,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  };
}

async function openPane(base) {
  const browser = await chromium.launch(launchOptions());
  const page = await browser.newPage({ viewport: { width: 420, height: 800 } });
  const errors = [];
  page.on("pageerror", err => errors.push(String(err)));
  await page.route("**/office.js", route => {
    route.fulfill({
      status: 200,
      contentType: "text/javascript",
      body: fs.readFileSync(path.join(root, "test/excel-mock.js"), "utf8")
    });
  });
  await page.goto(base + "/taskpane.html?debug=1", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const status = document.getElementById("status");
    return status && status.textContent.startsWith("Ready");
  }, null, { timeout: 30000 });
  return { browser, page, errors };
}

async function digitalPdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([612, 792]);
  const draw = (text, x, y, size = 12) => page.drawText(text, { x, y, size, font });
  draw("Invoice total", 72, 700);
  draw("$1,234.56", 220, 700);
  draw("100.00", 72, 560);
  draw("50.25", 180, 560);
  draw("Rent", 72, 420);
  draw("500.00", 280, 420);
  draw("Fees", 72, 390);
  draw("25.50", 280, 390);
  const second = pdf.addPage([612, 792]);
  second.drawText("Second page", { x: 72, y: 700, size: 14, font });
  return Buffer.from(await pdf.save());
}

function sheetWrites(writes) {
  return writes.filter(write => write.sheet === "Sheet1");
}

test("core snip flow: open a PDF, snip value sum and table, jump back to the highlight", { timeout: 90000 }, async () => {
  const server = await startServer();
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const { browser, page, errors } = await openPane(base);
  try {
    const wired = await page.evaluate(() => ({
      file: typeof document.getElementById("fileInput").onchange === "function",
      prev: typeof document.getElementById("btnPrev").onclick === "function",
      next: typeof document.getElementById("btnNext").onclick === "function",
      goto: typeof document.getElementById("btnGoto").onclick === "function",
      backup: typeof document.getElementById("btnOverview").onclick === "function",
      moreClosed: document.getElementById("moreTools").open === false,
      primary: [...document.querySelectorAll("#modes .mode")].map(el => el.dataset.mode),
      tableMatchHidden: document.getElementById("moreTools").contains(document.getElementById("btnTableMatch"))
    }));
    await page.evaluate(() => { window.__excel.failReads = 2; });
    await page.evaluate(() => refreshSelectionUi({ jump: false }).catch(() => {}));
    assert.doesNotMatch(await page.locator("#status").innerText(), /internal error/i);
    await page.evaluate(() => {
      window.__excel.failReads = 0;
      window.__excel.selection.row = 99;
      window.__excel.selection.col = 25;
      window.__excel.selection.address = "Sheet1!$Z$100";
    });
    await page.evaluate(() => refreshSelectionUi({ jump: false }));
    assert.equal(await page.locator("#cellAddr").innerText(), "Sheet1!Z100");
    await page.evaluate(() => {
      window.__excel.failHeavy = true;
      window.__excel.selection.row = 104;
      window.__excel.selection.col = 25;
      window.__excel.selection.address = "Sheet1!$Z$105";
    });
    await page.evaluate(() => refreshSelectionUi({ jump: false }));
    assert.equal(await page.locator("#cellAddr").innerText(), "Sheet1!Z105");
    assert.match(await page.locator("#selectionDebug").innerText(), /path address-only/);
    await page.evaluate(() => {
      window.__excel.failHeavy = false;
      window.__excel.failReads = 30;
      window.__excel.selectedData = '<c r="Z101"/>';
    });
    await page.evaluate(() => refreshSelectionUi({ jump: false }));
    assert.equal(await page.locator("#cellAddr").innerText(), "Sheet1!Z101");
    assert.match(await page.locator("#selectionDebug").innerText(), /path getSelectedDataAsync/);
    await page.evaluate(() => {
      window.__excel.failReads = 0;
      window.__excel.selectedData = null;
      window.__excel.failHeavy = false;
      window.__excel.hangReads = false;
      window.__excel.selection.row = 0;
      window.__excel.selection.col = 0;
      window.__excel.selection.address = "";
    });

    assert.deepEqual(wired, {
      file: true,
      prev: true,
      next: true,
      goto: true,
      backup: true,
      moreClosed: true,
      primary: ["text", "sum", "table", "tieout"],
      tableMatchHidden: true
    });

    await page.evaluate(() => document.getElementById("btnTableMatch").click());
    await page.waitForFunction(() => document.getElementById("upgradeModal").style.display === "block");
    const upgradeText = await page.locator("#upgradeModal").innerText();
    assert.match(upgradeText, /CellSnip Pro/);
    assert.match(upgradeText, /\$30/);
    assert.match(upgradeText, /Table match/);
    await page.evaluate(() => {
      document.getElementById("licenseKeyInput").value = "cs_live_example";
    });
    await page.click("#btnActivateLicense");
    await page.waitForFunction(() => /license server/i.test(document.getElementById("upgradeStatus").textContent));
    await page.click("#btnCloseUpgrade");

    await page.locator("#fileInput").setInputFiles({
      name: "invoice.pdf",
      mimeType: "application/pdf",
      buffer: await digitalPdf()
    });
    await page.waitForFunction(() => document.getElementById("status").textContent.includes("Loaded invoice.pdf"), null, { timeout: 20000 });
    await page.waitForFunction(() => document.getElementById("pageBox").style.display === "block");

    const textValue = await page.evaluate(async () => {
      window.__excel.reset();
      const rect = await rectAround("1,234.56");
      await handleSnip(rect, false);
      const writes = sheetWrites();
      return writes.length ? writes[writes.length - 1].values : null;
      function sheetWrites() {
        return window.__excel.writes.filter(write => write.sheet === "Sheet1");
      }
      async function rectAround(fragment) {
        const S = window.CellSnipState;
        const tc = await S.pageObj.getTextContent();
        const item = tc.items.find(it => it.str && it.str.includes(fragment));
        if (!item) throw new Error("missing text " + fragment);
        const x = item.transform[4];
        const y = item.transform[5];
        const w = item.width || 40;
        const h = item.height || 12;
        const p1 = S.viewport.convertToViewportPoint(x, y + h);
        const p2 = S.viewport.convertToViewportPoint(x + w, y);
        return {
          x: Math.min(p1[0], p2[0]) - 2,
          y: Math.min(p1[1], p2[1]) - 2,
          w: Math.abs(p2[0] - p1[0]) + 4,
          h: Math.abs(p2[1] - p1[1]) + 4
        };
      }
    });
    assert.deepEqual(textValue, [[1234.56]]);

    await page.click('.mode[data-mode="sum"]');
    const sumValue = await page.evaluate(async () => {
      const S = window.CellSnipState;
      const tc = await S.pageObj.getTextContent();
      const hits = tc.items.filter(it => it.str === "100.00" || it.str === "50.25");
      const xs = hits.map(it => it.transform[4]);
      const ys = hits.map(it => it.transform[5]);
      const xe = hits.map(it => it.transform[4] + (it.width || 40));
      const ye = hits.map(it => it.transform[5] + (it.height || 12));
      const p1 = S.viewport.convertToViewportPoint(Math.min(...xs), Math.max(...ye));
      const p2 = S.viewport.convertToViewportPoint(Math.max(...xe), Math.min(...ys));
      await handleSnip({
        x: Math.min(p1[0], p2[0]) - 4,
        y: Math.min(p1[1], p2[1]) - 4,
        w: Math.abs(p2[0] - p1[0]) + 8,
        h: Math.abs(p2[1] - p1[1]) + 8
      }, false);
      const writes = window.__excel.writes.filter(write => write.sheet === "Sheet1");
      return writes[writes.length - 1].values;
    });
    assert.deepEqual(sumValue, [[150.25]]);

    await page.click('.mode[data-mode="table"]');
    await page.evaluate(async () => {
      const S = window.CellSnipState;
      const tc = await S.pageObj.getTextContent();
      const hits = tc.items.filter(it => ["Rent", "500.00", "Fees", "25.50"].includes(it.str));
      const xs = hits.map(it => it.transform[4]);
      const ys = hits.map(it => it.transform[5]);
      const xe = hits.map(it => it.transform[4] + (it.width || 40));
      const ye = hits.map(it => it.transform[5] + (it.height || 12));
      const p1 = S.viewport.convertToViewportPoint(Math.min(...xs) - 8, Math.max(...ye) + 4);
      const p2 = S.viewport.convertToViewportPoint(Math.max(...xe) + 8, Math.min(...ys) - 4);
      await handleSnip({
        x: Math.min(p1[0], p2[0]),
        y: Math.min(p1[1], p2[1]),
        w: Math.abs(p2[0] - p1[0]),
        h: Math.abs(p2[1] - p1[1])
      }, false);
    });
    await page.waitForSelector("#tablePreview", { state: "visible" });
    assert.match(await page.locator("#tablePreview").innerText(), /Rent/);
    assert.match(await page.locator("#tablePreview").innerText(), /Merge/);
    await page.click("#btnTableInsert");
    await page.waitForFunction(() => {
      return window.__excel.writes.some(write => write.sheet === "Sheet1" && JSON.stringify(write.values).includes("Rent"));
    });
    const tableValue = await page.evaluate(() => {
      const writes = window.__excel.writes.filter(write => write.sheet === "Sheet1" && JSON.stringify(write.values).includes("Rent"));
      const linked = [...window.CellSnipState.registry.values()].filter(rec => rec.mode === "table" && rec.rect);
      return { values: writes[writes.length - 1].values, links: linked.length, rects: linked.map(rec => rec.rect.join(",")) };
    });
    assert.ok(tableValue.links >= 4, "each table cell keeps its own source box");
    assert.equal(new Set(tableValue.rects).size, tableValue.rects.length);
    const flat = tableValue.values.flat().map(String);
    assert.ok(flat.includes("Rent") && flat.includes("Fees"), JSON.stringify(tableValue));
    assert.ok(flat.map(Number).includes(500) && flat.map(Number).includes(25.5), JSON.stringify(tableValue));

    await page.evaluate(() => {
      window.__excel.selection.row = 0;
      window.__excel.selection.col = 0;
      window.__excel.selection.rowCount = 1;
      window.__excel.selection.colCount = 1;
      window.__excel.selection.values = [[1234.56]];
      // Excel on the web's Name Box returns an absolute address.
      window.__excel.selection.address = "Sheet1!$A$1";
    });
    await page.waitForFunction(() => {
      const text = document.getElementById("selectionDebug").textContent;
      return text.includes("Sheet1!$A$1") && text.includes("match Sheet1!A1");
    }, null, { timeout: 4000 });
    assert.equal(await page.locator("#btnGoto").isDisabled(), false);
    await page.evaluate(() => {
      document.getElementById("status").textContent = "";
      document.querySelectorAll(".srcHighlight.pulse").forEach(el => el.classList.remove("pulse"));
    });
    await page.click("#btnGoto");
    await page.waitForFunction(() => document.getElementById("status").textContent === "Source for Sheet1!A1: page 1", null, { timeout: 4000 });
    await page.waitForFunction(() => document.querySelector(".srcHighlight.pulse"));
    assert.equal(await page.locator("#cellAddr").innerText(), "Sheet1!A1");
    await page.evaluate(() => {
      window.__excel.failReads = 30;
      window.__excel.selectedData = null;
      document.getElementById("status").textContent = "";
      document.querySelectorAll(".srcHighlight.pulse").forEach(el => el.classList.remove("pulse"));
    });
    await page.click("#btnGoto");
    await page.waitForFunction(() => /^Source for Sheet1!.+: page \d+$/.test(document.getElementById("status").textContent), null, { timeout: 4000 });
    const fallbackStatus = await page.locator("#status").innerText();
    assert.doesNotMatch(fallbackStatus, /internal error|timeout/i);
    assert.match(await page.locator("#selectionDebug").innerText(), /path (last-cell|latest-snip)/);
    await page.waitForFunction(() => document.querySelector(".srcHighlight.pulse"));
    await page.evaluate(() => { window.__excel.failReads = 0; });

    await page.click("#btnNext");
    await page.waitForFunction(() => document.getElementById("pageNum").value === "2");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test("a scanned page with no text layer is read by OCR", { timeout: 180000 }, async () => {
  const server = await startServer();
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  const { browser, page } = await openPane(base);
  try {
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 1100;
      canvas.height = 1400;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#000000";
      ctx.font = "bold 84px sans-serif";
      ctx.fillText("Amount Due 4321.00", 80, 280);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const pdf = await PDFDocument.create();
    const image = await pdf.embedPng(Buffer.from(png, "base64"));
    const pdfPage = pdf.addPage([612, 792]);
    pdfPage.drawImage(image, { x: 0, y: 0, width: 612, height: 792 });
    const bytes = Buffer.from(await pdf.save());

    await page.locator("#fileInput").setInputFiles({
      name: "scan.pdf",
      mimeType: "application/pdf",
      buffer: bytes
    });
    await page.waitForFunction(() => document.getElementById("status").textContent.includes("Loaded scan.pdf"), null, { timeout: 20000 });
    await page.check("#chkOCR");

    const ocr = await page.evaluate(async () => {
      const doc = window.CellSnipState.docs.get("scan.pdf");
      const pageObj = await doc.pdf.getPage(1);
      const cached = await getCachedPageItems(doc, pageObj, 1);
      return {
        isOcr: cached.isOcr,
        text: cached.items.map(item => item.str).join(" ")
      };
    });
    assert.equal(ocr.isOcr, true);
    assert.match(ocr.text, /4321/);

    const snipped = await page.evaluate(async () => {
      window.__excel.reset();
      const S = window.CellSnipState;
      const doc = S.docs.get("scan.pdf");
      const cached = await getCachedPageItems(doc, S.pageObj, 1);
      const item = cached.items.find(it => /4321/.test(it.str));
      if (!item) throw new Error(cached.items.map(it => it.str).join(" | "));
      const p1 = S.viewport.convertToViewportPoint(item.x, item.y + item.h);
      const p2 = S.viewport.convertToViewportPoint(item.x + item.w, item.y);
      await handleSnip({
        x: Math.min(p1[0], p2[0]) - 6,
        y: Math.min(p1[1], p2[1]) - 6,
        w: Math.abs(p2[0] - p1[0]) + 12,
        h: Math.abs(p2[1] - p1[1]) + 12
      }, false);
      const writes = window.__excel.writes.filter(write => write.sheet === "Sheet1");
      return { value: writes.length ? writes[writes.length - 1].values : null, status: document.getElementById("status").textContent };
    });
    const written = snipped.value && snipped.value[0] && snipped.value[0][0];
    assert.ok(String(written).includes("4321"), JSON.stringify(snipped));
  } finally {
    await browser.close();
    server.close();
  }
});
