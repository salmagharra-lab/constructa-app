-- Undoes neon/migrations/0007_ai_refund.sql. Run before the 0004 and 0003 rollbacks.
-- NOT a migration: run it by hand, only to reverse 0007, then refresh the Data API schema cache.
-- DELETES: which requests were given back; they count towards the daily limit again.

begin;

drop function public.release_ai_request(uuid);
drop function public.claim_ai_request(uuid, text);

-- The function exactly as 0004 created it.
create function public.claim_ai_request(p_project uuid, p_feature text)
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

revoke execute on function public.claim_ai_request(uuid, text) from public;
grant execute on function public.claim_ai_request(uuid, text) to authenticated;

alter table public.ai_usage drop column refunded_at;

commit;
