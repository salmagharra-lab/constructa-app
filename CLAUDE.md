# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

CONSTRUCTA is an MVP for construction sites: geofenced attendance (check-in/out), daily tasks by
building / floor / unit / room, training videos, and closing a task with a mandatory photo (no
manager approval). Managers get a live dashboard (who is on site, hours, progress per area, photo
gallery) and can correct attendance.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, next-intl, Supabase (Postgres + RLS,
Auth, Storage, Realtime). UI languages: Hebrew, Arabic (RTL) and Thai (LTR).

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

Run `npm run lint` and `npm run build` in `frontend/` before every commit. There is no test suite yet.

## Environment

- Copy `frontend/.env.example` to `frontend/.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Without them the app shows a setup screen.
- **Never commit `.env.local` or any key.** Never put the Supabase `service_role` key in the code;
  the app only uses the anon key and relies on RLS.
- Backend: copy `backend/.env.example` to `backend/.env` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `PORT`).
  It calls Supabase with the anon key and the caller's own access token, so RLS still applies.
  The frontend reaches it through the server-only `BACKEND_URL` (`frontend/lib/backend.ts`); when
  it is unset or the backend fails, the shop page reads Supabase directly.
- Hosting: Railway project with two environments, `production` (branch `main`) and `dev` (branch
  `dev`), each with two services: `frontend` (root `/frontend`) and `backend` (root `/backend`).
- The database schema is in `supabase/migrations/` (run `0001_init.sql`, then `0002_grants_and_shop.sql`,
  in the Supabase SQL editor). 0002 adds table grants (new Supabase projects don't grant them by default)
  and read-only shop tables copied from Neon, shown to managers at `/manager/shop`.
- Optional owner auto-login: `OWNER_AUTO_LOGIN_EMAIL`, `OWNER_AUTO_LOGIN_PASSWORD` and
  `OWNER_DEVICE_KEY` (server-only). It works only in a browser that opened `/owner-device?key=...` once
  (`app/owner-device/route.ts` sets the cookie, `middleware.ts` signs in). Don't base it on the Host or
  `x-forwarded-for` headers: the dev server passes client-supplied values through.

## Structure

```
frontend/                       Next.js app (paths below are inside it, except backend/ and supabase/)
backend/src/server.js           Express API: /health, /api/shop/summary (managers only)
app/worker/                     worker mobile screens (check-in, today's tasks, task + photo)
app/manager/                    manager screens; projects/[id]/{setup,tasks,attendance}
app/manager/actions.ts          manager Server Actions (all writes from manager forms)
app/actions.ts                  shared actions (language, sign out)
components/                     UI components (worker/, manager/)
lib/supabase/                   browser + server clients, env
lib/time.ts                     site-timezone helpers (APP_TIMEZONE, default Asia/Jerusalem)
lib/locations.ts                location tree helpers
lib/backend.ts                  server-only client for the backend (BACKEND_URL)
messages/{he,ar,th}.json        translations
supabase/migrations/            schema, RLS policies, RPCs, storage bucket
middleware.ts                   session refresh + redirect to /login
```

## Conventions

- **Security lives in the database.** Every table has RLS. Rules that must not be bypassed
  (radius check, photo required, attendance edits by managers only) are enforced in SQL RPCs
  (`check_in`, `check_out`, `complete_task`, `add_member_by_email`), not only in the UI.
  Schema changes go in a **new** migration file (`0002_...sql`); don't edit `0001_init.sql`
  once it has been applied.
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
- Server Components fetch data with `lib/supabase/server.ts`; client components use
  `lib/supabase/client.ts`. Next 15: `params` and `searchParams` are Promises.

## Git workflow

- Shared repository: https://github.com/salmagharra-lab/constructa-app (remote `origin`).
  The user's GitHub account is `diakamal`.
- Branches: `main` (main / stable) and `dev` (development). Work on `dev` or a feature branch from it;
  merge into `main` only when lint and build pass.
- Before every push or Pull Request, verify the target is the shared repository: `git remote -v`
  must show `origin` → `https://github.com/salmagharra-lab/constructa-app.git`, and `gh` commands
  must target `--repo salmagharra-lab/constructa-app`. If it doesn't match, stop and ask the user.
- Open every Pull Request from `dev` to `main` in the shared repository, unless the user asks
  for something else.
- Never merge a Pull Request (or merge into `main`) without the user's explicit approval.
- Don't push, force-push, or change repository settings or remotes without asking the user first.
- Keep commits focused; don't refactor or delete existing code that isn't part of the task.

## Out of scope for the MVP

Chat / auto-translation, notifications, a video CMS (videos are plain links), full offline sync.
