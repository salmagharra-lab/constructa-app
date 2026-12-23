import assert from "node:assert/strict";
import { test } from "node:test";
import { columnOf, csvCell, filterTasks, isLate, subtreeIds } from "./board.ts";

const today = "2026-12-23";
const task = (o) => ({ id: "t", title: "a", status: "open", due_date: today, location_id: null, assignee_id: null, team_id: null, ...o });
const locations = [
  { id: "b", parent_id: null },
  { id: "f", parent_id: "b" },
  { id: "u", parent_id: "f" },
  { id: "b2", parent_id: null },
];
const none = { q: "", places: [], trade: "", assign: "", date: "" };

test("columns: late and today together, future planned, done by status", () => {
  assert.equal(columnOf(task({ due_date: "2026-12-20" }), today), "today");
  assert.equal(columnOf(task({}), today), "today");
  assert.equal(columnOf(task({ due_date: "2026-12-24" }), today), "planned");
  assert.equal(columnOf(task({ status: "done", due_date: "2026-12-24" }), today), "done");
  assert.equal(isLate(task({ status: "done", due_date: "2026-12-20" }), today), false);
  assert.equal(isLate(task({ due_date: "2026-12-20" }), today), true);
});

test("a location filter includes everything inside it", () => {
  assert.deepEqual([...subtreeIds(locations, "b")].sort(), ["b", "f", "u"]);
  const tasks = [task({ id: "1", location_id: "u" }), task({ id: "2", location_id: "b2" }), task({ id: "3" })];
  const ids = (f) => filterTasks(tasks, { ...none, ...f }, locations, (t) => t.title).map((t) => t.id);
  assert.deepEqual(ids({}), ["1", "2", "3"]);
  assert.deepEqual(ids({ places: ["b", "", ""] }), ["1"]);
  assert.deepEqual(ids({ places: ["b2", "f", ""] }), []);
});

test("filters by person, team, trade, date and text", () => {
  const tasks = [task({ id: "1", assignee_id: "x", trade: "גבס" }), task({ id: "2", team_id: "y", title: "Pour" })];
  const ids = (f) => filterTasks(tasks, { ...none, ...f }, [], (t) => t.title).map((t) => t.id);
  assert.deepEqual(ids({ assign: "user:x" }), ["1"]);
  assert.deepEqual(ids({ assign: "team:y" }), ["2"]);
  assert.deepEqual(ids({ trade: "גבס" }), ["1"]);
  assert.deepEqual(ids({ q: "pour" }), ["2"]);
  assert.deepEqual(ids({ date: "2026-01-01" }), []);
});

test("csv cells are quoted and can't run as formulas", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell(null), "");
});
