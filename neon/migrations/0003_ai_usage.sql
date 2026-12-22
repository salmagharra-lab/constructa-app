-- CONSTRUCTA — usage limit for AI features (run after 0002_app_schema.sql).
-- NOT applied yet. Apply to the Neon `dev` branch first, then refresh the Data API schema cache.
-- It only adds objects; nothing that exists is changed.
-- Until it is applied, the app refuses to call the AI model (it fails closed).

create table public.ai_usage (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  project_id  uuid not null references public.projects (id) on delete cascade,
  feature     text not null check (feature in ('daily_report')),
  created_at  timestamptz not null default now()
);
create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at);
create index ai_usage_created_idx on public.ai_usage (created_at);

alter table public.ai_usage enable row level security;

create policy ai_usage_select on public.ai_usage for select to authenticated
  using (user_id = public.uid());

-- Rows are written only by claim_ai_request: users can't add, change or delete them.
revoke all on public.ai_usage from public, authenticated;
grant select on public.ai_usage to authenticated;

-- Reserve one AI request. The limits live here so that a caller can't raise them.
-- 20 per user and 200 for the whole site, in any 24 hours.
create or replace function public.claim_ai_request(p_project uuid, p_feature text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.uid() is null then raise exception 'not_authenticated'; end if;
  if not is_manager() or not is_project_owner(p_project) then raise exception 'not_owner'; end if;

  -- One claim at a time, so parallel requests can't all pass the count.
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

revoke execute on function public.claim_ai_request(uuid, text) from public;
grant execute on function public.claim_ai_request(uuid, text) to authenticated;
