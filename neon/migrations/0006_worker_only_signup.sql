-- Sign-up can no longer choose a role: every new profile is a worker.
-- Before this, anyone could register as a manager (also by calling ensure_profile directly on the Data API).
-- Existing profiles keep their role. To make someone a manager, run as the database owner (Neon SQL Editor):
--   update public.profiles set role = 'manager' where lower(email) = lower('person@example.com');
-- Apply after 0002. It needs none of 0003-0005.

begin;

-- Same signature as before so the deployed app keeps working; p_role is ignored.
-- "create or replace" keeps the function's permissions.
create or replace function public.ensure_profile(p_full_name text default '', p_role text default 'worker', p_language text default 'he')
returns public.profiles
language plpgsql security definer set search_path = public as $$
declare
  v_user neon_auth."user";
  v_row  profiles;
begin
  if public.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_row from profiles where id = public.uid();
  if v_row.id is not null then return v_row; end if;
  select * into v_user from neon_auth."user" where id = public.uid();
  if v_user.id is null then raise exception 'not_authenticated'; end if;
  insert into profiles (id, email, full_name, role, language)
  values (
    v_user.id, v_user.email, coalesce(nullif(trim(p_full_name), ''), v_user.name, ''),
    'worker',
    case when p_language in ('he', 'ar', 'th') then p_language else 'he' end
  )
  returning * into v_row;
  return v_row;
end;
$$;

commit;
