// Applies and reverses the migrations in an in-memory Postgres (PGlite). Nothing connects to Neon.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const read = (path) => readFileSync(new URL(`../../neon/${path}`, import.meta.url), "utf8");
const NAMES = ["0003_ai_usage.sql", "0004_worker_assistant.sql", "0005_task_assignment.sql", "0007_ai_refund.sql"];

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const [M1, W1, P1, T1] = [id(1), id(2), id(3), id(4)];

let db;
const apply = (name) => db.exec(read(`migrations/${name}`));
const rollback = (name) => db.exec(read(`rollback/${name}`));
const rows = async (sql) => (await db.query(sql)).rows;

/** Everything a migration could leave behind: structure, rules and permissions. */
const schema = () =>
  rows(`
    select 'relation' as kind, relname as name, concat_ws(' ', relkind, relrowsecurity, relacl::text) as info
      from pg_class where relnamespace = 'public'::regnamespace
    union all select 'column', table_name || '.' || column_name, concat_ws(' ', data_type, is_nullable, column_default)
      from information_schema.columns where table_schema = 'public'
    union all select 'function', oid::regprocedure::text, concat_ws(' ', prosrc, prosecdef, proconfig::text, proacl::text)
      from pg_proc where pronamespace = 'public'::regnamespace
    union all select 'policy', tablename || '.' || policyname, concat_ws(' ', cmd, roles::text, qual, with_check)
      from pg_policies where schemaname = 'public'
    union all select 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
      from pg_constraint where connamespace = 'public'::regnamespace
    union all select 'trigger', tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid)
      from pg_trigger where not tgisinternal
    order by 1, 2, 3`);

/** The rows that existed before the migrations, limited to the columns that existed then. */
const data = async () => ({
  profiles: await rows("select * from profiles order by id"),
  projects: await rows("select * from projects order by id"),
  members: await rows("select project_id, user_id, team_id, created_at from project_members order by user_id"),
  tasks: await rows("select id, project_id, title, status, assignee_id, team_id, due_date, created_at from tasks order by id"),
});

async function as(user, sql, params = []) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: user })]);
  await db.exec("set role authenticated");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}

let baseline, original;

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create schema neon_auth; create table neon_auth."user" (id uuid primary key, email text, name text); create role authenticated;`);
  // As in db.test.mjs: repair 0002's "$" in memory only.
  await db.exec(read("migrations/0002_app_schema.sql").replace(/ as \$\r?\n/, " as $$$$\n").replace(/^\$;/m, "$$$$;"));
  await db.exec(`
    insert into neon_auth."user" (id, email) values ('${M1}','m1@x.test'), ('${W1}','w1@x.test');
    insert into profiles (id, email, role) values ('${M1}','m1@x.test','manager'), ('${W1}','w1@x.test','worker');
    insert into projects (id, owner_id, name, lat, lng) values ('${P1}','${M1}','one',32,34);
    insert into project_members (project_id, user_id) values ('${P1}','${W1}');
    insert into tasks (id, project_id, title) values ('${T1}','${P1}','existing');
  `);
  baseline = await schema();
  original = await data();
});

/** Use every new feature, so the rollbacks run against real rows. */
async function useFeatures() {
  for (const feature of ["daily_report", "assign_suggest"]) await as(M1, "select claim_ai_request($1, $2)", [P1, feature]);
  await as(W1, "select claim_ai_request($1, 'task_assist')", [P1]);
  await as(W1, "insert into task_translations (task_id, user_id, language, source_hash, content) values ($1, $2, 'th', 'h', '{}')", [T1, W1]);
  await db.exec(`update tasks set priority = 3, estimated_hours = 4, trade = 'tiler'; update project_members set trade = 'tiler';
    insert into worker_unavailability (project_id, user_id, from_date, to_date) values ('${P1}','${W1}','2020-01-01','2020-01-02');`);
}

test("each rollback alone restores the schema from just before its migration", async () => {
  const before = [];
  for (const name of NAMES) {
    before.push(await schema());
    await apply(name);
  }
  for (const i of [...NAMES.keys()].reverse()) {
    await rollback(NAMES[i]);
    assert.deepEqual(await schema(), before[i], NAMES[i]);
  }
});

test("after use, rolling back all of them restores the schema and keeps the original rows", async () => {
  for (const name of NAMES) await apply(name);
  await useFeatures();
  for (const name of [...NAMES].reverse()) await rollback(name);
  assert.deepEqual(await schema(), baseline);
  assert.deepEqual(await data(), original);
});

test("the 0004 rollback keeps report usage and restores the manager-only limit function", async () => {
  await apply(NAMES[0]);
  await apply(NAMES[1]);
  await as(M1, "select claim_ai_request($1, 'daily_report')", [P1]);
  await as(W1, "select claim_ai_request($1, 'task_assist')", [P1]);
  await rollback(NAMES[1]);
  assert.deepEqual(await rows("select feature from ai_usage"), [{ feature: "daily_report" }]);
  await assert.rejects(as(W1, "select claim_ai_request($1, 'task_assist')", [P1]), /not_owner/);
  await rollback(NAMES[0]);
});

test("running the 0003 rollback too early changes nothing", async () => {
  await apply(NAMES[0]);
  await apply(NAMES[1]);
  const applied = await schema();
  await assert.rejects(rollback(NAMES[0]), /0004 rollback first/);
  await db.exec("rollback");
  assert.deepEqual(await schema(), applied);
  await rollback(NAMES[1]);
  await rollback(NAMES[0]);
});

test("an approved assignment stays after the rollback, and the migrations can be applied again", async () => {
  for (const name of NAMES) await apply(name);
  const { rows: [s] } = await as(M1, "insert into assignment_suggestions (project_id, task_id, suggested_user_id, created_by) values ($1, $2, $3, $4) returning id", [P1, T1, W1, M1]);
  await as(M1, "select decide_suggestion($1, true)", [s.id]);
  for (const name of [...NAMES].reverse()) await rollback(name);
  assert.deepEqual(await rows("select assignee_id from tasks"), [{ assignee_id: W1 }]);
  for (const name of NAMES) await apply(name);
  await useFeatures();
});
