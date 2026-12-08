import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const acorn = require("acorn");

function inlineScript() {
  const html = fs.readFileSync(new URL("../taskpane.html", import.meta.url), "utf8");
  const match = html.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/i);
  assert.ok(match, "task pane has an inline script");
  return match[1];
}

function walk(node, visit) {
  visit(node);
  for (const key of Object.keys(node)) {
    const value = node[key];
    if (!value || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      for (const child of value) if (child && child.type) walk(child, visit);
    } else if (value.type) {
      walk(value, visit);
    }
  }
}

test("task pane script parses and wires the core buttons outside table match", () => {
  const src = inlineScript();
  const ast = acorn.parse(src, { ecmaVersion: 2022, sourceType: "script" });
  let wire = null;
  let tableMatch = null;
  let openFile = null;
  walk(ast, node => {
    if (node.type !== "FunctionDeclaration" || !node.id) return;
    if (node.id.name === "wire") wire = node;
    if (node.id.name === "executeTableMatch") tableMatch = node;
    if (node.id.name === "openFileDialog") openFile = node;
  });
  assert.ok(wire && tableMatch && openFile);
  assert.ok(openFile.start > wire.start && openFile.end < wire.end);
  assert.ok(openFile.start > tableMatch.end, "file dialog is stuck inside table match");

  const fileHandler = src.indexOf('fileInput").onchange');
  const prevHandler = src.indexOf('btnPrev").onclick');
  const gotoHandler = src.indexOf('btnGoto").onclick');
  for (const at of [fileHandler, prevHandler, gotoHandler]) {
    assert.ok(at > wire.start && at < wire.end);
    assert.ok(at > tableMatch.end);
  }

  let keysIf = null;
  walk(ast, node => {
    if (node.type !== "IfStatement") return;
    const text = src.slice(node.start, node.end);
    if (text.includes("keysToFind.length === 0")) keysIf = node;
  });
  assert.ok(keysIf);
  assert.ok(keysIf.end - keysIf.start < 200, "empty-selection check must return instead of owning the matcher");
});

test("manifest points at the GitHub Pages task pane and local files exist", () => {
  const root = new URL("../", import.meta.url);
  const manifest = fs.readFileSync(new URL("manifest.xml", root), "utf8");
  const pages = "https://novestco.github.io/cellsnip/";
  assert.match(manifest, new RegExp(pages.replace(/[.]/g, "\\.") + "taskpane\\.html"));
  assert.match(manifest, /icon-32\.png/);
  assert.match(manifest, /icon-80\.png/);
  assert.match(manifest, /icon-16\.png/);
  for (const name of ["taskpane.html", "cellsnip-core.js", "cellsnip-license.js", "dialog.html", "index.html", "LICENSE", "icon-16.png", "icon-32.png", "icon-80.png", ".nojekyll"]) {
    assert.ok(fs.existsSync(new URL(name, root)), name);
  }
  const icon = fs.readFileSync(new URL("icon-32.png", root));
  assert.equal(icon.readUInt32BE(16), 32);
  assert.equal(icon.readUInt32BE(20), 32);
});
