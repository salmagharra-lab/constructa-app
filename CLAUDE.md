# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

CONSTRUCTA is an MVP for construction sites: geofenced attendance (check-in/out), daily tasks by
building / floor / unit / room, training videos, and closing a task with a mandatory photo (no
manager approval). Managers get a live dashboard (who is on site, hours, progress per area, photo
gallery) and can correct attendance. Requirements and scope: `docs/PRD.md`.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, next-intl, Neon (Postgres + RLS through
the Data API, Neon Auth, Object Storage). UI languages: Hebrew, Arabic (RTL) and Thai (LTR).

## Commands

The repo has two apps, each with its own `package.json`:

```bash
cd frontend       # Next.js app (UI + Server Actions)
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build    # also type-checks
npx tsc --noEmit

cd backend        # Express JSON API
npm install
npm run dev      # http://localhost:4000 (reads backend/.env)
```

Run `npm run lint` and `npm run build` in `frontend/` before every commit. Unit tests: `npm test`.

## Environment

- Copy `frontend/.env.example` to `frontend/.env.local` and fill in `NEON_AUTH_BASE_URL`,
  `NEON_DATA_API_URL` and the `AWS_*` storage values. Without the first two the app shows a setup screen.
- **Never commit `.env.local` or any key.** Neon values are server-only: never give them a
  `NEXT_PUBLIC_` prefix. The app doesn't use `DATABASE_URL`: that role bypasses RLS.
- Backend: copy `backend/.env.example` to `backend/.env` (`NEON_DATA_API_URL`, `PORT`). It calls the
  Data API with the caller's own token, so RLS still applies. The frontend reaches it through the
  server-only `BACKEND_URL` (`frontend/lib/backend.ts`); when it is unset or fails, the manager
  home page hides the totals.
- Neon project "אתר בנייה": branch `production` for the live site, branch `dev` for the dev site and
  local work. Each branch has its own addresses, users, data and storage credentials.
- Roles: every sign-up is a `worker` (`neon/migrations/0006`). To make a manager, run in the Neon SQL Editor:
  `update public.profiles set role = 'manager' where lower(email) = lower('person@example.com');`
  API routes and actions check the role with `apiSession` (`lib/apiAuth.ts`); pages with `requireRole`.
- Email confirmation and password reset use 6-digit codes that Neon Auth emails (`lib/neon/auth.ts`,
  `app/forgot-password`). Neon Auth settings per branch: `require_email_verification`, verification method `otp`,
  send on sign-up on, send on sign-in off (the app sends that code), `revoke_sessions_on_password_reset` on.
  Turn them on only after this code is deployed there: older code can't ask for the code.
- The public address of each site must be a trusted domain in Neon Auth, on the matching Neon branch.
- Hosting: Railway project with two environments, `production` (branch `main`) and `dev` (branch
  `dev`), each with two services: `frontend` (root `/frontend`) and `backend` (root `/backend`).
- The database schema is in `neon/migrations/`. After a schema change, refresh the Data API schema cache.
- AI (optional): `AI_ENABLED=true` + `ANTHROPIC_API_KEY` (server-only), and
  `neon/migrations/0003`-`0005` (usage limit, saved explanations, assignment with approval). Without
  0005 the planning fields and suggestions are hidden. The model has no tools and no database access;
  an assignment changes only through `decide_suggestion` after the manager approves. Tests mock it.
- Optional owner auto-login: `OWNER_AUTO_LOGIN_EMAIL`, `OWNER_AUTO_LOGIN_PASSWORD` and
  `OWNER_DEVICE_KEY` (server-only). It works only in a browser that opened `/owner-device?key=...` once
  (`app/owner-device/route.ts` sets the cookie, `middleware.ts` signs in). Don't base it on the Host or
  `x-forwarded-for` headers: the dev server passes client-supplied values through.

## Structure

```
frontend/                       Next.js app (paths below are inside it, except backend/ and neon/)
backend/src/server.js           Express API: /health, /api/overview (managers only)
app/worker/                     worker mobile screens (check-in, today's tasks, task + photo)
app/manager/                    manager screens; projects/[id]/{tasks,tasks/new,workers,attendance,setup,reports}
app/manager/actions.ts          manager Server Actions (all writes from manager forms)
app/worker/actions.ts           check-in / check-out
app/actions.ts                  shared actions (sign in, sign up, email code, password reset, language, sign out)
app/api/tasks/[id]/photo        POST closes a task with its photo; GET shows the photo
app/api/projects/[id]/version   fingerprint the live dashboard polls every 5 seconds
components/                     UI components (worker/, manager/); manager pages sit inside manager/ManagerShell.tsx
lib/board.ts, lib/boardData.ts  task board columns, filters and data (also the Excel export)
lib/neon/                       auth (cookies + token renewal), Data API client, photos, env
lib/time.ts                     site-timezone helpers (APP_TIMEZONE, default Asia/Jerusalem)
lib/locations.ts                location tree helpers
lib/backend.ts                  server-only client for the backend (BACKEND_URL)
messages/{he,ar,th}.json        translations
neon/migrations/                schema, RLS policies, RPCs
middleware.ts                   token renewal + redirect to /login
lib/ai/                         server-only AI: switch, client, usage limit order, report summary
lib/progress.ts, lib/report.ts  delay detection and daily report numbers (no AI)
app/manager/report-actions.ts   "Generate daily report" Server Action
app/worker/assist-actions.ts    "Explain in my language" (worker assistant)
app/manager/assign-actions.ts   assignment suggestions, approval, trades and absences
lib/assign.ts                   who may take a task and who has the lightest load (no AI)
```

## Conventions

- **Security lives in the database.** Every table has RLS. Rules that must not be bypassed
  (radius check, photo required, attendance edits by managers only) are enforced in SQL RPCs
  (`check_in`, `check_out`, `complete_task`, `add_member_by_email`), not only in the UI.
  Schema changes go in a **new** migration file; don't edit one that has been applied.
- **Translations:** every user-facing string goes through next-intl. When adding a key, add it to
  all three files in `messages/` (he, ar, th) with the same structure.
- **RTL:** use logical Tailwind classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`,
  `text-start`), not `ml-`/`mr-`/`left-`/`right-`.
- **Dates:** "today" is computed in the site timezone via `lib/time.ts`, never with the server's
  local time.
- **Worker UI:** big touch targets (min 48px, primary actions use `btn-huge`), minimal text,
  icons and colors for status. Shared styles are Tailwind `@utility` classes in `app/globals.css`
  (`card`, `input`, `btn-primary`, ...).
- **Accessibility (required by Israeli law, IS 5568 / WCAG 2.0 AA):** every input has a `<label htmlFor>`
  or `aria-label`; images have meaningful `alt` (decorative icons `aria-hidden`); don't use
  `text-stone-400` or lighter for text (contrast); keep everything keyboard-operable; every page's
  `<main>` has `id="main" tabIndex={-1}` for the skip link; animations must respect
  `prefers-reduced-motion` and the `a11y-no-motion` class. When a feature changes what is or isn't
  accessible, update the statement (`a11y.page` in `messages/`) and `ACCESSIBILITY_STATEMENT_UPDATED`
  in `lib/accessibility.ts`.
- **The browser talks only to this app**, never to Neon directly (some networks block database hosts).
  Server Components, Server Actions and routes use `getUserDb()` from `lib/neon/server.ts`, which acts
  as the signed-in user. Next 15: `params` and `searchParams` are Promises.

## Feature workflow

Follow these steps in order for every new feature:

1. **New branch.** Create a new branch from an up-to-date `dev` (`feature/<name>`). Never build a feature directly
   on `dev` or `main`.
2. **Regression and end-to-end tests.** After building the feature:
   - Regression: `npm run lint`, `npm run build` and `npm test` in `frontend/`. Add a unit test for new logic.
   - End-to-end: run the app against the Neon `dev` branch (never `production`) and go through the affected flow in a
     browser, as manager and as worker. The main flow: create a task, check in, close the task with a photo, see
     it on the dashboard, check out. There is no automated browser suite yet, so write in the PR what was checked.
3. **Security review.** Run the built-in `/security-review` skill on the branch. Fix high and medium findings, or
   bring them to the user before going on.
4. **Pull Request.** Only after steps 1-3 passed, ask the user, then push and open a Pull Request into `dev`.
   List the test and security review results in it.

After the feature was checked on the dev site, it goes live with a Pull Request from `dev` to `main`.

## Git workflow

- Shared repository: https://github.com/salmagharra-lab/constructa-app (remote `origin`).
  The user's GitHub account is `diakamal`.
- Branches: `main` (main / stable) and `dev` (development). Work on a feature branch from
  `dev` (see Feature workflow); merge into `main` only when lint, build and tests pass.
- Before every push or Pull Request, verify the target is the shared repository: `git remote -v`
  must show `origin` → `https://github.com/salmagharra-lab/constructa-app.git`, and `gh` commands
  must target `--repo salmagharra-lab/constructa-app`. If it doesn't match, stop and ask the user.
- Open feature Pull Requests into `dev`, and release Pull Requests from `dev` to `main`, in the shared
  repository, unless the user asks for something else.
- Never merge a Pull Request (or merge into `main`) without the user's explicit approval.
- Don't push, force-push, or change repository settings or remotes without asking the user first.
- Keep commits focused; don't refactor or delete existing code that isn't part of the task.

## Out of scope for the MVP

Chat / auto-translation, notifications, a video CMS (videos are plain links), full offline sync.
