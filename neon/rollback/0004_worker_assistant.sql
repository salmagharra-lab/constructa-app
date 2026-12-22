-- Undoes neon/migrations/0004_worker_assistant.sql. Run after the 0005 rollback, before 0003's.
-- NOT a migration: run it by hand, only to reverse 0004, then refresh the Data API schema cache.
-- DELETES: saved explanations, and the usage rows of the worker assistant and the suggestions
-- (the older constraint doesn't allow them), so those no longer count towards the daily limits.

begin;

drop table public.task_translations;

delete from public.ai_usage where feature <> 'daily_report';
alter table public.ai_usage drop constraint ai_usage_feature_check;
alter table public.ai_usage add constraint ai_usage_feature_check check (feature in ('daily_report'));

-- The function exactly as 0003 created it. Its permissions are kept by "create or replace".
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

commit;
