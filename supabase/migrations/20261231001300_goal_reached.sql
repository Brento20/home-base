-- Getting there: the day someone painted their Daruma's second eye (src/lib/features/goals).
-- my_goals() hands over whole rows, so it carries this already. Reaching a goal also clears its
-- reminder time (in the app), which is what stops claim_goal_reminders().
alter table public.goals add column reached_on date;

-- Housemates see a shared goal's doll with one eye or two. A new column in what it returns means
-- making it again.
drop function public.home_goals(uuid);

create function public.home_goals(target_household uuid)
returns table (
	profile_id uuid, year smallint, title text, step text, times smallint, done integer,
	reached boolean
)
language sql
stable
security definer
set search_path = ''
as $$
	select distinct on (g.profile_id)
		g.profile_id, g.year, g.title, g.step, g.times,
		(
			select count(*)::integer from public.goal_done_days(g.id) d
			where d.done_on between here.week_start and here.today
		),
		g.reached_on is not null
	from public.household_members m
	join public.goals g on g.profile_id = m.profile_id
	cross join lateral (
		select (now() at time zone h.time_zone)::date as today,
			date_trunc('week', now() at time zone h.time_zone)::date as week_start
		from public.households h where h.id = m.household_id
	) here
	where m.household_id = target_household
		and public.is_household_member(target_household)
		and g.shared
		and g.year >= extract(year from here.today)
	order by g.profile_id, g.year;
$$;

revoke all on function public.home_goals(uuid) from public, anon, authenticated;
grant execute on function public.home_goals(uuid) to authenticated;
