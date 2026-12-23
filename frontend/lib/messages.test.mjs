// The three languages have the same keys, and no existing text was replaced by a group of keys.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const load = (l) => JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"));
const keys = (o, prefix = "") =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v, `${prefix}${k}.`) : [prefix + k]));

test("he, ar and th have the same keys", () => {
  const he = keys(load("he")).sort();
  assert.deepEqual(keys(load("ar")).sort(), he);
  assert.deepEqual(keys(load("th")).sort(), he);
});

test("every key of the committed version still exists with the same kind of value", () => {
  for (const l of ["he", "ar", "th"]) {
    const before = JSON.parse(execFileSync("git", ["show", `HEAD:frontend/messages/${l}.json`], { encoding: "utf8" }));
    const now = new Set(keys(load(l)));
    assert.deepEqual(keys(before).filter((k) => !now.has(k)), [], l);
  }
});
