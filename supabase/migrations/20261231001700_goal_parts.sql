-- A big goal in parts (src/lib/features/goals/parts.ts): research, save for materials, design,
-- make. Each is {title, step, doneOn}, in order, and the goal's weekly step follows the one
-- they're on. Housemates never see them (home_goals() doesn't return them).
alter table public.goals
	add column parts jsonb not null default '[]'
		check (jsonb_typeof(parts) = 'array' and pg_column_size(parts) < 8000);

-- As before (20261231001600_goal_go_easy.sql), wiping these too.
create or replace function public.let_goal_go(target uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
	keep boolean;
begin
	select g.pot_cents is not null and coalesce(
		(select sum(s.cents) from public.goal_savings s where s.goal_id = g.id), 0
	) > 0
	into keep
	from public.goals g
	where g.id = target and g.profile_id = auth.uid() and g.let_go_at is null;

	if keep is null then
		return false;
	end if;

	-- Nudges already sent name the goal or its step.
	delete from public.notifications n
	where n.profile_id = auth.uid() and n.kind = 'goal_reminder' and n.subject_id = target::text;

	if not keep then
		delete from public.goals g where g.id = target and g.profile_id = auth.uid();
		return false;
	end if;

	delete from public.goal_days d where d.goal_id = target;
	delete from public.goal_check_ins c where c.goal_id = target;
	update public.goals g set
		let_go_at = now(),
		why = '',
		step = 'Put some money away',
		times = 1,
		earlier_times = '[]',
		counts = 'taps',
		weekdays = '{}',
		remind_at = null,
		reminded_on = null,
		milestone = '',
		milestone_by = null,
		weeks_off = '{}',
		skipped_on = '{}',
		eased_on = null,
		parts = '[]',
		shared = false,
		reached_on = null,
		kept_cents = null,
		treat = ''
	where g.id = target and g.profile_id = auth.uid();
	return true;
end;
$$;
