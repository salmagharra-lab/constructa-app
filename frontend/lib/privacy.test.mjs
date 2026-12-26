// The location notice counts as accepted only per user, and only for its current version.
import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptLocationNotice, hasAcceptedLocationNotice } from "./privacy.ts";

function memoryStore() {
  const items = new Map();
  return { items, getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) };
}

test("not accepted until the worker accepts, and only for that worker", () => {
  const store = memoryStore();
  assert.equal(hasAcceptedLocationNotice("a", store), false);
  acceptLocationNotice("a", store);
  assert.equal(hasAcceptedLocationNotice("a", store), true);
  assert.equal(hasAcceptedLocationNotice("b", store), false);
});

test("an older version of the notice doesn't count", () => {
  const store = memoryStore();
  acceptLocationNotice("a", store);
  for (const key of store.items.keys()) store.items.set(key, "0");
  assert.equal(hasAcceptedLocationNotice("a", store), false);
});

test("blocked storage means not accepted, without throwing", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  const store = { getItem: blocked, setItem: blocked };
  acceptLocationNotice("a", store);
  assert.equal(hasAcceptedLocationNotice("a", store), false);
});
