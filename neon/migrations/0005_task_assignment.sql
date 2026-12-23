-- CONSTRUCTA — assignment suggestions with manager approval (run after 0004).
-- NOT applied yet. Apply to the Neon `dev` branch first, then refresh the Data API schema cache.
-- Until it is applied, the app hides the planning fields and the suggestions.

alter table public.tasks
  add column priority        smallint not null default 2 check (priority between 1 and 3), -- 3 = high
  add column estimated_hours numeric(5,2) check (estimated_hours > 0 and estimated_hours <= 200),
  add column trade           text check (length(trade) <= 60);
alter table public.project_members
  add column trade text check (length(trade) <= 60);

create table public.worker_unavailability (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null,
  user_id     uuid not null,
  from_date   date not null,
  to_date     date not null check (to_date >= from_date),
  created_at  timestamptz not null default now(),
  foreign key (project_id, user_id) references public.project_members (project_id, user_id) on delete cascade
);

create table public.assignment_suggestions (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects (id) on delete cascade,
  task_id           uuid not null references public.tasks (id) on delete cascade,
  suggested_user_id uuid not null references public.profiles (id) on delete cascade,
  -- Who the task was assigned to when the suggestion was made.
  prev_assignee_id  uuid,
  prev_team_id      uuid,
  reason            text check (length(reason) <= 500),
  facts             jsonb not null default '{}',
  status            text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'stale')),
  created_by        uuid not null references public.profiles (id) on delete cascade,
  created_at        timestamptz not null default now(),
  decided_by        uuid references public.profiles (id) on delete set null,
  decided_at        timestamptz
);
create unique index suggestions_one_pending on public.assignment_suggestions (task_id) where status = 'pending';

alter table public.worker_unavailability  enable row level security;
alter table public.assignment_suggestions enable row level security;

create policy unavailability_select on public.worker_unavailability for select to authenticated
  using (user_id = public.uid() or is_project_owner(project_id));
create policy unavailability_write on public.worker_unavailability for all to authenticated
  using (is_project_owner(project_id)) with check (is_project_owner(project_id));

create policy suggestions_select on public.assignment_suggestions for select to authenticated
  using (is_project_owner(project_id));
-- A new suggestion is always pending. It changes nothing until decide_suggestion approves it.
create policy suggestions_insert on public.assignment_suggestions for insert to authenticated
  with check (
    is_project_owner(project_id)
    and status = 'pending' and created_by = public.uid() and decided_by is null and decided_at is null
    and exists (select 1 from public.tasks t
                 where t.id = task_id and t.project_id = assignment_suggestions.project_id and t.status = 'open')
    and exists (select 1 from public.project_members m
                 where m.project_id = assignment_suggestions.project_id and m.user_id = suggested_user_id)
  );

revoke all on public.worker_unavailability, public.assignment_suggestions from public, authenticated;
grant select, insert, delete on public.worker_unavailability to authenticated;
grant select, insert on public.assignment_suggestions to authenticated;

-- The only way a suggestion changes a task. Everything is checked again at approval time.
create or replace function public.decide_suggestion(p_id uuid, p_approve boolean)
returns text
language plpgsql security definer set search_path = public as $$
declare
  v_s      assignment_suggestions;
  v_task   tasks;
  v_day    date;
  v_result text;
begin
  select * into v_s from assignment_suggestions where id = p_id for update;
  if v_s.id is null or not is_manager() or not is_project_owner(v_s.project_id) then
    raise exception 'not_owner';
  end if;
  if v_s.status <> 'pending' then return v_s.status; end if;

  if not p_approve then
    v_result := 'rejected';
  else
    select * into v_task from tasks where id = v_s.task_id for update;
    v_day := greatest(v_task.due_date, (now() at time zone 'Asia/Jerusalem')::date);
    if v_task.status <> 'open'
       or v_task.project_id <> v_s.project_id
       or v_task.assignee_id is distinct from v_s.prev_assignee_id
       or v_task.team_id is distinct from v_s.prev_team_id
       or not exists (select 1 from project_members m
                       where m.project_id = v_s.project_id and m.user_id = v_s.suggested_user_id
                         and (v_s.prev_team_id is null or m.team_id = v_s.prev_team_id))
       or exists (select 1 from worker_unavailability u
                   where u.project_id = v_s.project_id and u.user_id = v_s.suggested_user_id
                     and v_day between u.from_date and u.to_date)
    then
      v_result := 'stale';
    else
      update tasks set assignee_id = v_s.suggested_user_id, team_id = null where id = v_task.id;
      v_result := 'approved';
    end if;
  end if;

  update assignment_suggestions set status = v_result, decided_by = public.uid(), decided_at = now()
   where id = p_id;
  return v_result;
end;
$$;
revoke execute on function public.decide_suggestion(uuid, boolean) from public;
grant execute on function public.decide_suggestion(uuid, boolean) to authenticated;

-- A newly set assignee or team must belong to the task's project. Only the value being changed is
-- checked, so closing a task or removing a team keeps working on older rows.
create or replace function public.check_task_assignment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from project_members where project_id = new.project_id and user_id = new.assignee_id)
  then raise exception 'bad_assignee'; end if;
  if new.team_id is not null
     and (tg_op = 'INSERT' or new.team_id is distinct from old.team_id)
     and not exists (select 1 from teams where id = new.team_id and project_id = new.project_id)
  then raise exception 'bad_team'; end if;
  return new;
end;
$$;
revoke execute on function public.check_task_assignment() from public;
create trigger tasks_check_assignment before insert or update of assignee_id, team_id, project_id on public.tasks
  for each row execute function public.check_task_assignment();
