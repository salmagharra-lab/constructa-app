import assert from "node:assert/strict";
import { test } from "node:test";
import { daysBetween, findDelays } from "./progress.ts";
import { MAX_LISTED, buildReportFacts } from "./report.ts";

const task = (over = {}) => ({
  id: "t1",
  title: "Paint",
  status: "open",
  due_date: "2026-12-20",
  completed_at: null,
  assignee_id: null,
  team_id: null,
  location_id: null,
  ...over,
});
// 2026-12-20 in Asia/Jerusalem (UTC+2).
const day = { date: "2026-12-20", dayStartIso: "2026-12-19T22:00:00.000Z", dayEndIso: "2026-12-20T22:00:00.000Z" };
const now = Date.parse("2026-12-20T12:00:00Z");
const facts = (tasks, shifts = []) =>
  buildReportFacts({ ...day, projectName: "Site", tasks, delays: findDelays(tasks, day.date), shifts, now });

test("only open tasks past their due date are delays, longest first", () => {
  const delays = findDelays(
    [
      task({ id: "a", due_date: "2026-12-19" }),
      task({ id: "b", due_date: "2026-12-10" }),
      task({ id: "today" }),
      task({ id: "done", due_date: "2026-12-01", status: "done" }),
    ],
    "2026-12-20",
  );
  assert.deepEqual(delays.map((d) => [d.task.id, d.daysLate]), [["b", 10], ["a", 1]]);
  assert.equal(daysBetween("2026-03-26", "2026-03-28"), 2); // across a clock change
});

test("completed today follows the site's day, not UTC", () => {
  const done = (completed_at) => task({ status: "done", completed_at });
  const f = facts([done("2026-12-19T22:30:00Z"), done("2026-12-19T21:30:00Z"), done("2026-12-20T22:30:00Z")]);
  assert.equal(f.completedToday.count, 1);
  assert.deepEqual(f.progress, { done: 3, total: 3, percent: 100 });
});

test("pending counts today and overdue, not future tasks", () => {
  const f = facts([task(), task({ due_date: "2026-12-18" }), task({ due_date: "2026-12-25" })]);
  assert.equal(f.pending.count, 2);
  assert.equal(f.overdue.count, 1);
});

test("hours are clipped to the day and to now", () => {
  const f = facts([], [
    { user_id: "u1", check_in_at: "2026-12-19T20:00:00Z", check_out_at: "2026-12-20T00:00:00Z" }, // 2h today
    { user_id: "u1", check_in_at: "2026-12-20T06:00:00Z", check_out_at: null }, // 6h until now
  ]);
  assert.deepEqual(f.attendance, { workers: 1, onSite: 1, hours: 8 });
});

test("long lists are capped and no personal data is included", () => {
  const many = Array.from({ length: 40 }, (_, i) => task({ id: `${i}`, assignee_id: "secret-user-id", title: "x".repeat(500) }));
  const f = facts(many, [{ user_id: "secret-user-id", check_in_at: day.dayStartIso, check_out_at: null }]);
  assert.equal(f.pending.count, 40);
  assert.equal(f.pending.titles.length, MAX_LISTED);
  assert.equal(f.pending.titles[0].length, 200);
  assert.ok(!JSON.stringify(f).includes("secret-user-id"));
});
