import assert from "node:assert/strict";
import { test } from "node:test";
import { decideAccess } from "./access.ts";

const as = (role) => ({ data: { role }, error: null, status: 200 });

test("the allowed role passes, the other gets 403", () => {
  assert.deepEqual(decideAccess(as("manager"), ["manager"]), { ok: true, role: "manager" });
  assert.equal(decideAccess(as("worker"), ["manager"]).status, 403);
  assert.equal(decideAccess(as("manager"), ["worker"]).status, 403);
  assert.equal(decideAccess(as("worker"), ["manager", "worker"]).ok, true);
});

test("a signed-in user without a profile gets 403", () => {
  assert.equal(decideAccess({ data: null, error: null, status: 200 }, ["worker"]).status, 403);
});

test("a token the database refuses gets 401", () => {
  assert.equal(decideAccess({ data: null, error: { message: "JWT expired" } }, ["worker"]).status, 401);
  assert.equal(decideAccess({ data: null, error: { message: "nope" }, status: 401 }, ["worker"]).status, 401);
});

test("a database failure is 502, not a refusal", () => {
  assert.equal(decideAccess({ data: null, error: { message: "timeout" }, status: 500 }, ["worker"]).status, 502);
});
