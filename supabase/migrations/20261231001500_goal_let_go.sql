-- Letting a goal go (src/lib/features/goals): everything about it leaves, except money in its
-- savings pot, which stays as a pot in Money. The row is kept for the pot alone, with the rest of
-- the goal wiped from it, so nothing can remind, count or be shared again.
alter table public.goals add column let_go_at timestamptz;

-- One goal a person a year, not counting pots left from one let go, so they can set another.
alter table public.goals drop constraint goals_profile_id_year_key;
create unique index goals_one_a_year_idx on public.goals (profile_id, year)
	where let_go_at is null;

-- In one go, so a goal can't be half gone. Runs as the person, so the policies on each table
-- hold: only their own goal, days, look backs and notifications. True when a pot was kept.
create function public.let_goal_go(target uuid)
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
		shared = false,
		reached_on = null,
		kept_cents = null,
		treat = ''
	where g.id = target and g.profile_id = auth.uid();
	return true;
end;
$$;

revoke all on function public.let_goal_go(uuid) from public, anon, authenticated;
grant execute on function public.let_goal_go(uuid) to authenticated;
