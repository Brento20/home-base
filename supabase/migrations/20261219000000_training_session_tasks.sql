-- A training block's sessions become workout tasks, one a session a week, so they sit in
-- Today's row and the task lists like any chore, and tick themselves off when the session is
-- logged in Hevy. `training_session` is "<block id>:<session key>": what ties the task back
-- to the plan (its page, and clearing what's left when the block ends).

alter table public.tasks
	add column training_session text check (char_length(training_session) <= 80);

create index tasks_training_session_idx on public.tasks (training_session)
	where training_session is not null and completed_at is null;

-- Logged in Hevy: the open workout task with that routine, found fast.
create index tasks_hevy_routine_idx on public.tasks (hevy_routine_id)
	where hevy_routine_id is not null and completed_at is null;
