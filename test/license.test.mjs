import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
const license = require("../cellsnip-license.js");

test("core snips are not gated, and the stub never turns Pro on", async () => {
  const original = license.validator;
  try {
    await license.clearKey();
    assert.equal(license.isProFeature("tableMatch"), true);
    assert.equal(license.isProFeature("text"), false);
    assert.equal(license.canUse("text"), true);
    assert.equal(license.canUse("aiExtract"), false);
    assert.equal(license.canUse("reviewSignoff"), false);

    const denied = await license.saveKey("cs_live_example");
    assert.equal(denied.pro, false);
    assert.equal(denied.plan, "free");
    assert.match(denied.message, /license server/i);
    assert.equal(license.canUse("extractForms"), false);
  } finally {
    license.validator = original;
    await license.clearKey();
  }
});

test("a future validator can grant Pro without changing the task pane", async () => {
  const original = license.validator;
  try {
    license.validator = async (key) => ({
      ok: key === "cs_test_pro",
      plan: key === "cs_test_pro" ? "pro" : "free",
      email: "accountant@example.com",
      expires: "2027-01-01"
    });
    const granted = await license.saveKey("cs_test_pro");
    assert.equal(granted.pro, true);
    assert.equal(granted.plan, "pro");
    assert.equal(license.canUse("dashboard"), true);
    assert.equal(license.canUse("text"), true);

    const wrongPlan = await license.saveKey("cs_test_other");
    assert.equal(wrongPlan.pro, false);
    assert.equal(license.canUse("rollforward"), false);
  } finally {
    license.validator = original;
    await license.clearKey();
  }
});
