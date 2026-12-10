import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("the production font, install icons, offline page and organization badges ship with the source", () => {
  for (const asset of [
    "fonts/vazirmatn/Vazirmatn.woff2",
    "images/brand/jahan-bastan-logo.png",
    "images/organizations/iata.svg",
    "images/organizations/caa.png",
    "images/organizations/aira.jpg",
    "pwa/apple-touch-icon.png",
    "pwa/icon-192.png",
    "pwa/icon-512.png",
    "pwa/icon-maskable-512.png",
    "pwa/offline.html",
  ]) {
    assert.ok(readFileSync(new URL(`../public/${asset}`, import.meta.url)).length > 0, asset);
  }
});
