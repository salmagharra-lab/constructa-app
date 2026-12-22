// Run with: npm test  (Node's built-in test runner; exceptions.ts has no imports so Node runs it directly)
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildExceptions } from "./exceptions.ts";

const now = new Date("2026-12-20T15:00:00Z").getTime();
const dayStartIso = "2026-12-19T22:00:00Z";
const base = { radiusM: 100, overdueTasks: 0, now, dayStartIso };
const shift = (over = {}) => ({
  id: "s1",
  worker: "Dana",
  checkInAt: "2026-12-20T05:00:00Z",
  checkOutAt: null,
  checkInDistanceM: 10,
  editedAt: null,
  ...over,
});

test("a normal shift raises nothing", () => {
  assert.deepEqual(buildExceptions({ ...base, shifts: [shift()] }), []);
});

test("a shift still open after 12 hours is flagged as a forgotten check-out", () => {
  const [item] = buildExceptions({ ...base, shifts: [shift({ checkInAt: "2026-12-20T01:00:00Z" })] });
  assert.equal(item.code, "long_open_shift");
  assert.equal(item.kind, "hours");
  assert.equal(item.worker, "Dana");
  assert.equal(item.values.hours, 14);
});

test("a closed shift over 12 hours is a long shift", () => {
  const [item] = buildExceptions({
    ...base,
    shifts: [shift({ checkInAt: "2026-12-20T00:00:00Z", checkOutAt: "2026-12-20T13:00:00Z" })],
  });
  assert.equal(item.code, "long_shift");
});

test("a check-in at the edge of the radius is a geofence flag", () => {
  const items = buildExceptions({ ...base, shifts: [shift({ checkInDistanceM: 85 })] });
  assert.deepEqual(items.map((i) => [i.kind, i.code]), [["geofence", "edge_of_radius"]]);
  assert.deepEqual(items[0].values, { meters: 85, radius: 100 });
  assert.equal(buildExceptions({ ...base, shifts: [shift({ checkInDistanceM: 79 })] }).length, 0);
});

test("only shifts edited today are flagged", () => {
  assert.equal(buildExceptions({ ...base, shifts: [shift({ editedAt: "2026-12-20T10:00:00Z" })] })[0].code, "edited_shift");
  assert.equal(buildExceptions({ ...base, shifts: [shift({ editedAt: "2026-12-10T10:00:00Z" })] }).length, 0);
});

test("overdue open tasks are one non-blocking item with a count", () => {
  const [item] = buildExceptions({ ...base, shifts: [], overdueTasks: 3 });
  assert.deepEqual([item.kind, item.code, item.values.count], ["tasks", "overdue_tasks", 3]);
});

test("a project without a radius never raises geofence flags", () => {
  assert.equal(buildExceptions({ ...base, radiusM: 0, shifts: [shift({ checkInDistanceM: 500 })] }).length, 0);
});
