// No real API calls: model answers are written by hand.
import assert from "node:assert/strict";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { askForAssignments, buildAssignRequest, mergeSuggestions } from "./ai/assign.ts";
import { explainTaskText } from "./ai/assistant.ts";
import { eligibleFor, suggestByRules } from "./assign.ts";

const today = "2026-12-20";
const worker = (userId, over = {}) => ({ userId, teamId: null, trade: null, openTasks: 0, openHours: 0, onSiteToday: false, absences: [], ...over });
const task = (id, over = {}) => ({ id, title: id, priority: 2, hours: null, trade: null, dueDate: today, teamId: null, ...over });

test("absent workers and other teams are not eligible", () => {
  const people = [
    worker("a", { teamId: "x" }),
    worker("b", { teamId: "x", absences: [{ from: "2026-12-19", to: "2026-12-21" }] }),
    worker("c"),
  ];
  assert.deepEqual(eligibleFor(task("t", { teamId: "x" }), people, today).map((c) => c.userId), ["a"]);
  // An overdue task is checked against today, a future one against its date.
  assert.deepEqual(eligibleFor(task("t", { dueDate: "2026-12-01" }), people, today).map((c) => c.userId), ["a", "c"]);
  assert.deepEqual(eligibleFor(task("t", { dueDate: "2026-12-30" }), people, today).map((c) => c.userId), ["a", "b", "c"]);
});

test("the trade narrows the choice, and a missing trade is said", () => {
  const people = [worker("a", { trade: "Painter", openHours: 8 }), worker("b")];
  const [match] = suggestByRules([task("t", { trade: "painter" })], people, today);
  assert.deepEqual([match.userId, match.facts.tradeMatch], ["a", true]);
  const [none] = suggestByRules([task("t", { trade: "plumber" })], people, today);
  assert.deepEqual([none.userId, none.facts.tradeMatch], ["b", false]);
});

test("load is balanced and high priority goes first", () => {
  const people = [worker("a"), worker("b", { openTasks: 1, openHours: 1 })];
  const out = suggestByRules([task("low", { priority: 1 }), task("high", { priority: 3, hours: 5 })], people, today);
  assert.deepEqual(out.map((s) => [s.taskId, s.userId]), [["high", "a"], ["low", "b"]]);
});

test("no eligible worker means no suggestion", () => {
  assert.deepEqual(suggestByRules([task("t")], [], today), []);
});

const people = [worker("id-a"), worker("id-b", { openHours: 3 }), worker("id-c", { absences: [{ from: today, to: today }] })];
const tasks = [task("t1"), task("t2")];
const rules = suggestByRules(tasks, people, today);
const nameOf = (id) => ({ "id-a": "Dana", "id-b": "Avi", "id-c": "Noa" })[id];

test("the model gets aliases, never ids or names", () => {
  const body = buildAssignRequest(rules, tasks, people, "ar", "claude-opus-5-6");
  assert.ok(!JSON.stringify(body.messages).includes("id-a"));
  assert.match(body.system, /Arabic/);
  assert.equal(body.tools, undefined);
});

test("an eligible pick is used, with the name in the reason", () => {
  const merged = mergeSuggestions(rules, { suggestions: [{ task: "T1", worker: "W2", reason: "W2 is free" }] }, people, nameOf);
  assert.deepEqual([merged[0].userId, merged[0].reason, merged[0].facts.openHours], ["id-b", "Avi is free", 3]);
  assert.equal(merged[1].userId, rules[1].userId);
  assert.equal(merged[1].reason, null);
});

test("an absent or invented worker or task from the model is ignored", () => {
  const bad = { suggestions: [{ task: "T1", worker: "W3", reason: "x" }, { task: "T2", worker: "W99", reason: "x" }, { task: "T9", worker: "W1", reason: "x" }] };
  assert.deepEqual(mergeSuggestions(rules, bad, people, nameOf).map((s) => [s.userId, s.reason]), rules.map((r) => [r.userId, null]));
});

function mockClient(answer, stopReason = "end_turn") {
  return new Anthropic({
    apiKey: "test-key",
    maxRetries: 0,
    fetch: async () =>
      Response.json({
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "claude-opus-5-6",
        content: [{ type: "text", text: JSON.stringify(answer) }],
        stop_reason: stopReason,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
  });
}

test("both agents read a structured answer and reject a refused one", async () => {
  const assign = { suggestions: [] };
  const request = buildAssignRequest(rules, tasks, people, "he", "claude-opus-5-6");
  assert.deepEqual(await askForAssignments(mockClient(assign), request), assign);
  await assert.rejects(askForAssignments(mockClient(assign, "refusal"), request));

  const text = { title: "a", instructions: "b", summary: "c" };
  const input = { title: "Paint", instructions: null, location: "" };
  assert.deepEqual(await explainTaskText(mockClient(text), input, "th", "claude-opus-5-6"), text);
  await assert.rejects(explainTaskText(mockClient(text, "max_tokens"), input, "th", "claude-opus-5-6"));
});
