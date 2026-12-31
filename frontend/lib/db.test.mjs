// Runs the migrations in an in-memory Postgres (PGlite) and checks who can do what.
// Nothing here connects to Neon. neon_auth and the "authenticated" role are stand-ins.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const migration = (name) => readFileSync(new URL(`../../neon/migrations/${name}`, import.meta.url), "utf8");

const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
const [M1, M2, W1] = [id(1), id(2), id(3)];
const [P1, P2] = [id(4), id(5)];

let db;

/** Run one statement as a signed-in user, the way the Data API does. */
async function as(user, sql, params = []) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: user })]);
  await db.exec("set role authenticated");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
const claim = (user, project) => as(user, "select claim_ai_request($1, 'daily_report')", [project]);

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create schema neon_auth;
    create table neon_auth."user" (id uuid primary key, email text, name text);
    create role authenticated;
  `);
  // 0002 has "$" where "$$" is needed in ensure_profile. It is left unchanged on disk;
  // it is repaired here only so that the rest of the schema can be tested.
  const schema = migration("0002_app_schema.sql").replace(/ as \$\r?\n/, " as $$$$\n").replace(/^\$;/m, "$$$$;");
  await db.exec(schema);
  for (const name of ["0003_ai_usage.sql", "0004_worker_assistant.sql", "0005_task_assignment.sql", "0006_worker_only_signup.sql", "0007_ai_refund.sql"]) await db.exec(migration(name));
  await db.exec(`
    insert into neon_auth."user" (id, email) values ('${M1}','m1@x.test'), ('${M2}','m2@x.test'), ('${W1}','w1@x.test');
    insert into profiles (id, email, role) values ('${M1}','m1@x.test','manager'), ('${M2}','m2@x.test','manager'), ('${W1}','w1@x.test','worker');
    insert into projects (id, owner_id, name, lat, lng) values ('${P1}','${M1}','one',32,34), ('${P2}','${M2}','two',32,34);
    insert into project_members (project_id, user_id) values ('${P1}','${W1}');
    insert into tasks (project_id, title) values ('${P1}','mine'), ('${P2}','other');
  `);
});

test("0002 as written does not run on a new database", async () => {
  const fresh = new PGlite({ extensions: { pgcrypto } });
  await fresh.exec(`create schema neon_auth; create table neon_auth."user" (id uuid primary key, email text, name text); create role authenticated;`);
  await assert.rejects(fresh.exec(migration("0002_app_schema.sql")), /syntax error/);
});

test("Row Level Security: the report's queries only see the manager's own project", async () => {
  for (const [user, project, titles] of [[M1, P1, ["mine"]], [M2, P1, []]]) {
    const res = await as(user, "select title from tasks where project_id = $1", [project]);
    assert.deepEqual(res.rows.map((r) => r.title), titles);
  }
});

test("only the project's owner can claim an AI request", async () => {
  await assert.rejects(claim(M2, P1), /not_owner/);
  await assert.rejects(claim(W1, P1), /not_owner/);
  await claim(M1, P1);
});

test("usage rows can't be written, deleted or read by others", async () => {
  await assert.rejects(as(M1, "insert into ai_usage (user_id, project_id, feature) values ($1, $2, 'daily_report')", [M1, P1]), /permission denied/);
  await assert.rejects(as(M1, "delete from ai_usage"), /permission denied/);
  await assert.rejects(as(M1, "update ai_usage set created_at = now() - interval '2 days'"), /permission denied/);
  assert.equal((await as(M2, "select * from ai_usage")).rows.length, 0);
});

test("each user gets 20 requests in 24 hours", async () => {
  await db.exec("delete from ai_usage");
  for (let i = 0; i < 20; i++) await claim(M1, P1);
  await assert.rejects(claim(M1, P1), /ai_limit_user/);
  await claim(M2, P2);
  await db.exec("update ai_usage set created_at = now() - interval '25 hours'");
  await claim(M1, P1);
});

test("the whole site gets 200 requests in 24 hours", async () => {
  await db.exec("delete from ai_usage");
  await db.exec(`insert into ai_usage (user_id, project_id, feature) select '${M2}', '${P2}', 'daily_report' from generate_series(1, 200)`);
  await assert.rejects(claim(M1, P1), /ai_limit_global/);
});

// --- Giving a request back (0007) --------------------------------------------

const claimId = async (user = M1, project = P1) => (await claim(user, project)).rows[0].claim_ai_request;
const release = async (user, request) => (await as(user, "select release_ai_request($1) as r", [request])).rows[0].r;

test("only your own recent request can be given back, and only once", async () => {
  await db.exec("delete from ai_usage");
  const request = await claimId();
  assert.equal(await release(M2, request), false);
  assert.equal(await release(W1, request), false);
  assert.equal(await release(M1, request), true);
  assert.equal(await release(M1, request), false);
  const old = await claimId();
  await db.exec("update ai_usage set created_at = now() - interval '6 minutes' where refunded_at is null");
  assert.equal(await release(M1, old), false);
});

test("at most 5 a day are given back, so a user gets at most 25 attempts", async () => {
  await db.exec("delete from ai_usage");
  let attempts = 0;
  let given = 0;
  for (;;) {
    let request;
    try {
      request = await claimId();
    } catch (e) {
      assert.match(e.message, /ai_limit_user/);
      break;
    }
    attempts++;
    if (await release(M1, request)) given++;
    assert.ok(attempts <= 25);
  }
  assert.equal(given, 5);
  assert.equal(attempts, 25);
});

test("given back requests still count towards the site limit", async () => {
  await db.exec("delete from ai_usage");
  await db.exec(`insert into ai_usage (user_id, project_id, feature, refunded_at) select '${M2}', '${P2}', 'daily_report', now() from generate_series(1, 200)`);
  await assert.rejects(claim(M1, P1), /ai_limit_global/);
});

test("no 6th refund among requests made within 24 hours of each other", async () => {
  await db.exec("delete from ai_usage");
  const request = await claimId();
  await db.exec("update ai_usage set created_at = now() - interval '4 minutes'");
  await db.exec(`insert into ai_usage (user_id, project_id, feature, created_at, refunded_at)
    select '${M1}', '${P1}', 'daily_report', now() - interval '24 hours 2 minutes', now() - interval '24 hours' from generate_series(1, 5)`);
  assert.equal(await release(M1, request), false);
});

test("a temporary table can't hide the usage rows from the limit", async () => {
  await db.exec("delete from ai_usage");
  for (let i = 0; i < 20; i++) await claim(M1, P1);
  await db.exec(`create temp table ai_usage (id uuid default gen_random_uuid(), user_id uuid, project_id uuid, feature text,
    created_at timestamptz default now(), refunded_at timestamptz); grant all on pg_temp.ai_usage to public;`);
  try {
    await assert.rejects(claim(M1, P1), /ai_limit_user/);
  } finally {
    await db.exec("drop table pg_temp.ai_usage");
  }
});

// --- Worker assistant (0004) -------------------------------------------------

const [W2, TEAM] = [id(6), id(7)];
const taskId = async (title) => (await db.query("select id from tasks where title = $1", [title])).rows[0].id;
const newTask = async (title) => {
  await db.query("insert into tasks (project_id, title) values ($1, $2)", [P1, title]);
  return taskId(title);
};

test("a project member may claim only the worker assistant", async () => {
  await db.exec("delete from ai_usage");
  await as(W1, "select claim_ai_request($1, 'task_assist')", [P1]);
  await assert.rejects(as(W1, "select claim_ai_request($1, 'task_assist')", [P2]), /not_member/);
  await assert.rejects(as(W1, "select claim_ai_request($1, 'assign_suggest')", [P1]), /not_owner/);
});

test("saved explanations are private and only for visible tasks", async () => {
  const save = (user, owner, task) =>
    as(user, "insert into task_translations (task_id, user_id, language, source_hash, content) values ($1, $2, 'th', 'h', '{}')", [task, owner]);
  await save(W1, W1, await taskId("mine"));
  await assert.rejects(save(W1, W1, await taskId("other")), /row-level security/);
  await assert.rejects(save(W1, M1, await taskId("mine")), /row-level security/);
  assert.equal((await as(M1, "select * from task_translations")).rows.length, 0);
});

// --- Assignment with approval (0005) ----------------------------------------

const suggest = async (manager, task, worker) =>
  (await as(
    manager,
    "insert into assignment_suggestions (project_id, task_id, suggested_user_id, created_by) values ($1, $2, $3, $4) returning id",
    [P1, task, worker, manager],
  )).rows[0].id;
const decide = async (user, suggestion, approve) =>
  (await as(user, "select decide_suggestion($1, $2) as r", [suggestion, approve])).rows[0].r;
const assignee = async (task) => (await db.query("select assignee_id from tasks where id = $1", [task])).rows[0].assignee_id;

test("a suggestion changes nothing until the project's manager approves it", async () => {
  const task = await newTask("to approve");
  const s = await suggest(M1, task, W1);
  assert.equal(await assignee(task), null);
  await assert.rejects(decide(W1, s, true), /not_owner/);
  await assert.rejects(decide(M2, s, true), /not_owner/);
  assert.equal(await assignee(task), null);
  assert.equal(await decide(M1, s, true), "approved");
  assert.equal(await assignee(task), W1);
  assert.equal(await decide(M1, s, false), "approved"); // decided once
});

test("rejecting leaves the task, and a changed situation makes the suggestion stale", async () => {
  const rejected = await newTask("to reject");
  assert.equal(await decide(M1, await suggest(M1, rejected, W1), false), "rejected");
  assert.equal(await assignee(rejected), null);

  const task = await newTask("goes stale");
  const s = await suggest(M1, task, W1);
  await db.query("insert into worker_unavailability (project_id, user_id, from_date, to_date) values ($1, $2, current_date - 2, current_date + 2)", [P1, W1]);
  assert.equal(await decide(M1, s, true), "stale");
  assert.equal(await assignee(task), null);
  await db.exec("delete from worker_unavailability");
});

test("suggestions can't be forged, edited or seen by others", async () => {
  const task = await newTask("forge");
  await assert.rejects(suggest(W1, task, W1), /row-level security/);
  await assert.rejects(suggest(M2, task, W1), /row-level security/);
  await assert.rejects(suggest(M1, task, M2), /row-level security/); // not a member
  await assert.rejects(suggest(M1, await taskId("other"), W1), /row-level security/);
  await suggest(M1, task, W1);
  await assert.rejects(as(M1, "update assignment_suggestions set status = 'approved'"), /permission denied/);
  await assert.rejects(as(M1, "delete from assignment_suggestions"), /permission denied/);
  assert.equal((await as(M2, "select * from assignment_suggestions")).rows.length, 0);
  assert.equal((await as(W1, "select * from assignment_suggestions")).rows.length, 0);
});

test("an assignee or team from outside the project is refused", async () => {
  await assert.rejects(as(M1, "insert into tasks (project_id, title, assignee_id) values ($1, 'x', $2)", [P1, M2]), /bad_assignee/);
  await db.query("insert into teams (id, project_id, name) values ($1, $2, 't')", [TEAM, P2]);
  await assert.rejects(as(M1, "insert into tasks (project_id, title, team_id) values ($1, 'x', $2)", [P1, TEAM]), /bad_team/);
});

// --- Regression: what the app already did, with every migration applied ------

test("check-in radius, check-out, completing a task and adding a worker still work", async () => {
  await db.query(`insert into neon_auth."user" (id, email) values ($1, 'w2@x.test')`, [W2]);
  await db.query("insert into profiles (id, email, role) values ($1, 'w2@x.test', 'worker')", [W2]);
  await as(M1, "select add_member_by_email($1, 'w2@x.test')", [P1]);
  await assert.rejects(as(W2, "select check_in($1, 33, 35)", [P1]), /outside_radius/);
  await as(W2, "select check_in($1, 32, 34)", [P1]);
  await as(W2, "select check_out()");

  const task = await newTask("finish me");
  await db.query("update tasks set assignee_id = $1 where id = $2", [W2, task]);
  await assert.rejects(as(W2, "select complete_task($1, '')", [task]), /photo_required/);
  await as(W2, "select complete_task($1, $2)", [task, `${P1}/p.jpg`]);
  assert.equal((await db.query("select status from tasks where id = $1", [task])).rows[0].status, "done");

  // After a worker is removed, their old rows stay usable for the manager.
  await as(M1, "delete from project_members where project_id = $1 and user_id = $2", [P1, W2]);
  await as(M1, "update tasks set title = 'renamed' where id = $1", [task]);
});

// --- Roles (0006) ------------------------------------------------------------

test("signing up can't choose the manager role, and nobody can change their own", async () => {
  const user = "00000000-0000-0000-0000-000000000008";
  await db.query(`insert into neon_auth."user" (id, email) values ($1, 'new@x.test')`, [user]);
  const made = await as(user, "select role from ensure_profile('New', 'manager', 'he')");
  assert.equal(made.rows[0].role, "worker");
  await assert.rejects(as(user, "update profiles set role = 'manager' where id = $1", [user]), /permission denied/);
  await assert.rejects(as(user, "insert into projects (owner_id, name, lat, lng) values ($1, 'x', 32, 34)", [user]), /row-level security/);
});

test("an existing manager keeps the role after signing in again", async () => {
  assert.equal((await as(M1, "select role from ensure_profile()")).rows[0].role, "manager");
});

test("the manager agent's reads show another manager nothing", async () => {
  await db.exec(`
    insert into attendance (project_id, user_id) values ('${P1}','${W1}');
    insert into worker_unavailability (project_id, user_id, from_date, to_date) values ('${P1}','${W1}','2027-01-01','2027-01-02');
  `);
  for (const table of ["projects", "tasks", "attendance", "project_members", "worker_unavailability", "assignment_suggestions"]) {
    const column = table === "projects" ? "id" : "project_id";
    assert.equal((await as(M2, `select * from ${table} where ${column} = $1`, [P1])).rows.length, 0, table);
  }
  assert.ok((await as(M1, "select * from attendance where project_id = $1", [P1])).rows.length > 0);
});
