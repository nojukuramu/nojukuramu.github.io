/* ============================================================
   Bulong — the app's own scripts, loaded into Node

   validate.js and rules-test.js both run the real modules rather than
   copies of their logic, so each needs just enough browser for them to
   load: window, location, localStorage, FileReader. Node 22 brings fetch,
   Blob, atob and crypto itself. Each call is a separate phone — its own
   storage and so its own anonymous identity.
   ============================================================ */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var ROOT = path.join(__dirname, "..");
var MODULES = ["config.js", "util.js", "geo.js", "fire.js", "whispers.js"];

function phone(opts) {
  opts = opts || {};
  var mem = {};
  var localStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; }
  };
  function FileReader() {}
  FileReader.prototype.readAsDataURL = function (blob) {
    var self = this;
    blob.arrayBuffer().then(function (buf) {
      self.result = "data:" + (blob.type || "") + ";base64," + Buffer.from(buf).toString("base64");
      self.onload && self.onload();
    }, function (e) { self.error = e; self.onerror && self.onerror(); });
  };
  var window = {
    BL_EMULATOR: opts.emulator || null
  };
  var ctx = {
    window: window, self: window,
    location: { hostname: opts.hostname || "localhost" },
    localStorage: localStorage, FileReader: FileReader,
    fetch: fetch, Blob: Blob, atob: atob, btoa: btoa, crypto: crypto,
    console: console, Date: Date, Math: Math, Promise: Promise,
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    TextEncoder: TextEncoder, Uint8Array: Uint8Array
  };
  window.crypto = crypto;
  vm.createContext(ctx);
  MODULES.forEach(function (f) {
    var src = fs.readFileSync(path.join(ROOT, "static/js", f), "utf8");
    vm.runInContext(src, ctx, { filename: f });
  });
  // `var` at the top level of a script lands on the context, not on window.
  return { BL: vm.runInContext("BL", ctx), BL_CONFIG: vm.runInContext("BL_CONFIG", ctx), ctx: ctx, storage: mem };
}

module.exports = { phone: phone, ROOT: ROOT, MODULES: MODULES };
