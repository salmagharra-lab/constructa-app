-- CONSTRUCTA — worker assistant (run after 0003_ai_usage.sql).
-- NOT applied yet. Apply to the Neon `dev` branch first, then refresh the Data API schema cache.
-- Until it is applied, the assistant refuses to call the AI model.

alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check
  check (feature in ('daily_report', 'task_assist', 'assign_suggest'));

-- Same limits as before (20 per user and 200 for the site in 24 hours). Project members may now
-- claim a request for the worker assistant; the other features stay for the project's manager.
create or replace function public.claim_ai_request(p_project uuid, p_feature text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.uid() is null then raise exception 'not_authenticated'; end if;
  if p_feature = 'task_assist' then
    if not is_project_member(p_project) then raise exception 'not_member'; end if;
  elsif not is_manager() or not is_project_owner(p_project) then
    raise exception 'not_owner';
  end if;

  perform pg_advisory_xact_lock(hashtext('constructa.ai_usage'));

  if (select count(*) from ai_usage
       where user_id = public.uid() and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'ai_limit_user';
  end if;
  if (select count(*) from ai_usage where created_at > now() - interval '24 hours') >= 200 then
    raise exception 'ai_limit_global';
  end if;

  insert into ai_usage (user_id, project_id, feature) values (public.uid(), p_project, p_feature);
end;
$$;

-- Saved explanations. Each user has their own rows, so nobody can change what another user reads.
create table public.task_translations (
  task_id      uuid not null references public.tasks (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  language     text not null check (language in ('he', 'ar', 'th')),
  source_hash  text not null,
  content      jsonb not null check (pg_column_size(content) <= 20000),
  created_at   timestamptz not null default now(),
  primary key (task_id, user_id, language)
);
alter table public.task_translations enable row level security;

-- The subquery on tasks runs under the caller's own policies: only tasks they can see.
create policy translations_own on public.task_translations for all to authenticated
  using (user_id = public.uid() and exists (select 1 from public.tasks t where t.id = task_id))
  with check (user_id = public.uid() and exists (select 1 from public.tasks t where t.id = task_id));

revoke all on public.task_translations from public, authenticated;
grant select, insert, update on public.task_translations to authenticated;
