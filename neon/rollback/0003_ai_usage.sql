-- Undoes neon/migrations/0003_ai_usage.sql. Run last, after the 0005 and 0004 rollbacks.
-- NOT a migration: run it by hand, only to reverse 0003, then refresh the Data API schema cache.
-- DELETES: the AI usage history.

begin;

do $$
begin
  if to_regclass('public.task_translations') is not null then
    raise exception 'run the 0004 rollback first';
  end if;
end;
$$;

drop function public.claim_ai_request(uuid, text);
drop table public.ai_usage;

commit;
