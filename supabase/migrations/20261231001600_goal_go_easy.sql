-- Going easy (src/lib/features/goals): days someone said "Not today" to, so a run of them can be
-- met with an offer to make the goal smaller, have a break or let it go, and the day they last
-- answered that offer, so it isn't made again for a while. Only the last month of skips is kept,
-- and housemates never see them (home_goals() doesn't return them).
alter table public.goals
	add column skipped_on date[] not null default '{}' check (cardinality(skipped_on) <= 40),
	add column eased_on date;

-- As before (20261231001500_goal_let_go.sql), wiping these too.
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
		shared = false,
		reached_on = null,
		kept_cents = null,
		treat = ''
	where g.id = target and g.profile_id = auth.uid();
	return true;
end;
$$;
