-- CONSTRUCTA — give back an AI request when the service did not answer (run after 0004).
-- NOT applied yet. Apply to the Neon `dev` branch first, then refresh the Data API schema cache.
-- The app works before and after it: without it nothing is given back.
--
-- Any signed-in user can call these functions directly, so the refund is bounded here:
-- only the caller's own request, within 5 minutes, at most 5 in 24 hours. A user therefore
-- gets at most 25 attempts a day. The site limit keeps counting refunded requests (cost).
-- pg_temp is searched last, so a temporary table can't stand in for ai_usage.

begin;

alter table public.ai_usage add column refunded_at timestamptz;

-- The function now returns the request's id. A return type can't be replaced, so drop first.
drop function public.claim_ai_request(uuid, text);

create function public.claim_ai_request(p_project uuid, p_feature text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid;
begin
  if public.uid() is null then raise exception 'not_authenticated'; end if;
  if p_feature = 'task_assist' then
    if not is_project_member(p_project) then raise exception 'not_member'; end if;
  elsif not is_manager() or not is_project_owner(p_project) then
    raise exception 'not_owner';
  end if;

  perform pg_advisory_xact_lock(hashtext('constructa.ai_usage'));

  if (select count(*) from ai_usage
       where user_id = public.uid() and refunded_at is null and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'ai_limit_user';
  end if;
  if (select count(*) from ai_usage where created_at > now() - interval '24 hours') >= 200 then
    raise exception 'ai_limit_global';
  end if;

  insert into ai_usage (user_id, project_id, feature) values (public.uid(), p_project, p_feature)
    returning id into v_id;
  return v_id;
end;
$$;

-- True when the request was given back.
create function public.release_ai_request(p_id uuid)
returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if public.uid() is null then raise exception 'not_authenticated'; end if;

  -- The same lock as claiming, so parallel calls can't pass the refund count.
  perform pg_advisory_xact_lock(hashtext('constructa.ai_usage'));

  -- 5 minutes more than the day: a refund comes up to 5 minutes after its request.
  if (select count(*) from ai_usage
       where user_id = public.uid() and refunded_at is not null and created_at > now() - interval '24 hours 5 minutes') >= 5 then
    return false;
  end if;

  update ai_usage set refunded_at = now()
   where id = p_id and user_id = public.uid() and refunded_at is null
     and created_at > now() - interval '5 minutes';
  return found;
end;
$$;

revoke execute on function public.claim_ai_request(uuid, text) from public;
grant execute on function public.claim_ai_request(uuid, text) to authenticated;
revoke execute on function public.release_ai_request(uuid) from public;
grant execute on function public.release_ai_request(uuid) to authenticated;

commit;
