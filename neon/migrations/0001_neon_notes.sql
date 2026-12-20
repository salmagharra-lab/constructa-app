-- Neon (not Supabase) database. Per-user notes used by the Realtime + Postgres wiring.
create table if not exists neon_notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null,
  body       text not null,
  created_at timestamptz not null default now()
);
create index if not exists neon_notes_user_idx on neon_notes (user_id, created_at desc);
