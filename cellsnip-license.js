/* CellSnip license gate.
   Core snips (open a PDF, text/sum/table, tie-out, local OCR, go to source)
   do not use this module. Pro entry points must call canUse() first.

   The default validator never grants Pro. A future license server — the one
   Stripe webhooks will update — replaces CellSnipLicense.validator. That
   function should POST the key and trust only the server's answer:

     async function validateWithServer(key) {
       const res = await fetch("https://license.example.com/v1/licenses/validate", {
         method: "POST",
         headers: { "content-type": "application/json" },
         body: JSON.stringify({ key: key })
       });
       return res.json(); // { ok, plan: "pro"|"free", email, expires, message }
     }
     CellSnipLicense.validator = validateWithServer;

   Do not decide Pro entitlement in the task pane. Anyone can edit this file
   locally; AI calls and team sign-off have to be enforced on the server.
*/
"use strict";

var CELLSNIP_PRO_FEATURES = {
  aiExtract: "AI extraction",
  formTemplate: "Form templates",
  tableTemplate: "Table templates",
  tableMatch: "Table match",
  extractForms: "Form extraction",
  autoMatch: "Auto match",
  batchTieout: "Batch tie-out",
  rollforward: "Rollforward",
  dashboard: "Review dashboard",
  reviewSignoff: "Review sign-off"
};

var CELLSNIP_UPGRADE_URL = "https://novestco.github.io/cellsnip/#pro";

var licenseMemoryKey = "";
var licenseState = {
  key: "",
  plan: "free",
  pro: false,
  email: "",
  expires: null,
  message: ""
};

function loadStoredLicenseKey() {
  if (licenseMemoryKey) return licenseMemoryKey;
  try {
    return localStorage.getItem("cellsnip.licenseKey") || "";
  } catch (e) {
    return "";
  }
}

function storeLicenseKey(key) {
  licenseMemoryKey = key;
  try {
    if (key) localStorage.setItem("cellsnip.licenseKey", key);
    else localStorage.removeItem("cellsnip.licenseKey");
  } catch (e) { /* private mode and the node tests have no localStorage */ }
}

/* Never returns ok:true. Swap this function for the license server. */
function defaultLicenseValidator(key) {
  var trimmed = String(key || "").trim();
  if (!trimmed) {
    return Promise.resolve({ ok: false, plan: "free", message: "Enter a license key." });
  }
  return Promise.resolve({
    ok: false,
    plan: "free",
    message: "No license server is connected yet, so CellSnip Pro stays off."
  });
}

var CellSnipLicense = {
  UPGRADE_URL: CELLSNIP_UPGRADE_URL,
  PRO_FEATURES: CELLSNIP_PRO_FEATURES,
  validator: defaultLicenseValidator,

  getState: function () {
    return {
      key: licenseState.key,
      plan: licenseState.plan,
      pro: licenseState.pro,
      email: licenseState.email,
      expires: licenseState.expires,
      message: licenseState.message
    };
  },

  isPro: function () {
    return licenseState.pro === true;
  },

  isProFeature: function (featureId) {
    return Object.prototype.hasOwnProperty.call(CELLSNIP_PRO_FEATURES, featureId);
  },

  /* Features that are not in the Pro catalog are core and always allowed. */
  canUse: function (featureId) {
    if (!this.isProFeature(featureId)) return true;
    return this.isPro();
  },

  refresh: function () {
    var self = this;
    var key = loadStoredLicenseKey();
    licenseState.key = key;
    if (!key) {
      licenseState.plan = "free";
      licenseState.pro = false;
      licenseState.email = "";
      licenseState.expires = null;
      licenseState.message = "";
      return Promise.resolve(self.getState());
    }
    return Promise.resolve(self.validator(key)).then(function (result) {
      var granted = !!(result && result.ok === true && result.plan === "pro");
      licenseState.pro = granted;
      licenseState.plan = granted ? "pro" : "free";
      licenseState.email = (result && result.email) || "";
      licenseState.expires = (result && result.expires) || null;
      licenseState.message = (result && result.message) || (granted ? "" : "CellSnip Pro is not active.");
      return self.getState();
    });
  },

  saveKey: function (key) {
    storeLicenseKey(String(key || "").trim());
    return this.refresh();
  },

  clearKey: function () {
    storeLicenseKey("");
    licenseState = { key: "", plan: "free", pro: false, email: "", expires: null, message: "" };
    return Promise.resolve(this.getState());
  }
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = CellSnipLicense;
}
