-- Undoes neon/migrations/0005_task_assignment.sql. Run BEFORE the 0004 and 0003 rollbacks.
-- NOT a migration: run it by hand, only to reverse 0005, then refresh the Data API schema cache.
-- DELETES: task priority, estimated hours and trade, worker trades, absences and all suggestions.
-- KEEPS: every task and member. A task assigned by an approved suggestion stays assigned.

begin;

drop trigger tasks_check_assignment on public.tasks;
drop function public.check_task_assignment();
drop function public.decide_suggestion(uuid, boolean);
drop table public.assignment_suggestions;
drop table public.worker_unavailability;
alter table public.project_members drop column trade;
alter table public.tasks drop column priority, drop column estimated_hours, drop column trade;

commit;
