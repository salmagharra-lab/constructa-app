// Run with: npm test. The hard hat icon lives in app/icon.svg; a file in public/ with the same
// name is served instead of it at /icon.svg (favicon and installed-app icon).
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

test("nothing in public/ shadows app/icon.svg", () => {
  assert.equal(existsSync(new URL("../app/icon.svg", import.meta.url)), true);
  assert.equal(existsSync(new URL("../public/icon.svg", import.meta.url)), false);
});
