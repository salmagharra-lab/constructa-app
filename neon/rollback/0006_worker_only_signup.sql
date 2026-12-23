-- Undoes neon/migrations/0006_worker_only_signup.sql.
-- NOT a migration: run it by hand, only to reverse 0006.
-- WARNING: this lets anyone who signs up choose the manager role again.

begin;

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
    case when p_role = 'manager' then 'manager'::user_role else 'worker'::user_role end,
    case when p_language in ('he', 'ar', 'th') then p_language else 'he' end
  )
  returning * into v_row;
  return v_row;
end;
$$;

commit;
