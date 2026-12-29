-- More than one small step (src/lib/features/goals): `step` is the first, these are the others, and
-- doing any one of them counts for the day. home_goals() still returns only the first, so the
-- others stay between a person and their goal even when it's shared.
alter table public.goals
	add column more_steps text[] not null default '{}'
		check (cardinality(more_steps) <= 4 and char_length(array_to_string(more_steps, '')) <= 480);

-- As before (20261231001700_goal_parts.sql), clearing these too.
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
		more_steps = '{}',
		shared = false,
		reached_on = null,
		kept_cents = null,
		treat = ''
	where g.id = target and g.profile_id = auth.uid();
	return true;
end;
$$;
