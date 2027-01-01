// The triage rules, and the badge in the rendered queue for what they mark (he/ar/th).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createTranslator } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { buildExceptions } from "./exceptions.ts";
import { triageExceptions } from "./triage.ts";

const base = {
  radiusM: 100,
  overdueTasks: 0,
  now: new Date("2026-12-20T15:00:00Z").getTime(),
  dayStartIso: "2026-12-19T22:00:00Z",
};
const shift = (id, over = {}) => ({
  id,
  worker: "Dana",
  checkInAt: "2026-12-20T05:00:00Z",
  checkOutAt: null,
  checkInDistanceM: 10,
  editedAt: null,
  ...over,
});
const marks = (input) =>
  Object.fromEntries(triageExceptions(buildExceptions({ ...base, ...input })).map((i) => [i.id, i.source]));

test("a forgotten check-out goes to triage", () => {
  assert.deepEqual(marks({ shifts: [shift("a", { checkInAt: "2026-12-20T01:00:00Z" })] }), {
    "a:long": "triage_agent",
  });
});

test("one flag on a shift, or overdue tasks, stay rule flags", () => {
  const shifts = [
    shift("a", { checkInDistanceM: 90 }),
    shift("b", { editedAt: "2026-12-20T10:00:00Z" }), // same worker name, another shift
    shift("c", { checkInAt: "2026-12-20T00:00:00Z", checkOutAt: "2026-12-20T13:00:00Z" }),
  ];
  assert.deepEqual(marks({ shifts, overdueTasks: 5 }), {
    "a:edge": "rule",
    "b:edited": "rule",
    "c:long": "rule",
    "tasks:overdue": "rule",
  });
});

test("two flags on the same shift both go to triage", () => {
  assert.deepEqual(marks({ shifts: [shift("a", { checkInDistanceM: 90, editedAt: "2026-12-20T10:00:00Z" })] }), {
    "a:edited": "triage_agent",
    "a:edge": "triage_agent",
  });
});

/** Runs the real ExceptionsQueue.tsx, with its Next.js imports replaced, in one language. */
async function renderQueue(locale, items) {
  const messages = JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), "utf8"));
  const { outputText } = ts.transpileModule(
    readFileSync(new URL("../components/manager/ExceptionsQueue.tsx", import.meta.url), "utf8"),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } },
  );
  const require = createRequire(import.meta.url);
  const stubs = {
    "next/link": { default: ({ children, ...props }) => createElement("a", props, children) },
    "next-intl/server": {
      getTranslations: async (namespace) => createTranslator({ locale, messages, namespace }),
    },
    "@/components/Icon": { default: () => null },
  };
  const exports = {};
  new Function("require", "exports", outputText)((name) => stubs[name] ?? require(name), exports);
  return {
    html: renderToStaticMarkup(await exports.default({ items, projectId: "p1" })),
    badge: messages.manager.triageFlag,
  };
}

for (const locale of ["he", "ar", "th"]) {
  test(`the ${locale} queue shows the badge only on triaged items`, async () => {
    const items = triageExceptions(
      buildExceptions({
        ...base,
        shifts: [shift("a", { checkInAt: "2026-12-20T01:00:00Z" }), shift("b", { checkInDistanceM: 90 })],
      }),
    );
    const { html, badge } = await renderQueue(locale, items);
    assert.equal(html.split(badge).length - 1, 1);
    assert.match(html, /<span aria-hidden="true">🤖 <\/span>/);
    assert.equal((await renderQueue(locale, [items[1]])).html.includes(badge), false);
  });
}
