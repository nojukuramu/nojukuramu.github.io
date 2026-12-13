/* Dustlight — small shared helpers.
   DL.store is the same get/set-with-JSON shape as RouteCast's RC.store,
   because js/pwa.js was lifted from there and reads its dismissal through
   it. Everything Dustlight keeps lives under one "dustlight:" prefix. */
"use strict";

var DL = DL || {};

DL.el = function (id) { return document.getElementById(id); };

DL.store = {
  get: function (key, fallback) {
    try {
      var raw = localStorage.getItem("dustlight:" + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) { return fallback; }
  },
  set: function (key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem("dustlight:" + key);
      else localStorage.setItem("dustlight:" + key, JSON.stringify(value));
    } catch (e) {}
  }
};

DL.toast = function (text) {
  var e = DL.el("toast");
  if (!e) return;
  e.textContent = text;
  e.classList.add("show");
  clearTimeout(DL.toast.t);
  DL.toast.t = setTimeout(function () { e.classList.remove("show"); }, 2400);
};
