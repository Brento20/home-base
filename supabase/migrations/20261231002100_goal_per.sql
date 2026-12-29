-- A goal can be counted by the month or the year as well as the week (src/lib/features/goals): "Visit
-- Mum every month", "Read 24 books". `times` is how many in each `per`. Every goal so far is weekly,
-- and the app as it was only ever writes weekly ones.
alter table public.goals
	add column per text not null default 'week' check (per in ('week', 'month', 'year'));
alter table public.goals drop constraint goals_times_check;
alter table public.goals add constraint goals_times_check
	check (times between 1 and case when per = 'year' then 366 else 7 end);

-- As before (20261231001900_goal_painted.sql), counting over the goal's own span.
create or replace function public.claim_goal_reminders()
returns table (
	notification_id uuid,
	recipient uuid,
	kind text,
	actor_name text,
	subject text,
	detail text,
	place text,
	amount_cents integer,
	currency text,
	starts_at timestamptz,
	url text,
	unread integer,
	endpoint text,
	p256dh text,
	auth text,
	time_zone text
)
language sql
security definer
set search_path = ''
as $$
	with here as (
		select g.id, z.zone, z.today, date_trunc('week', z.today)::date as week_start,
			date_trunc(g.per, z.today)::date as span_start
		from public.goals g
		cross join lateral (
			select p.zone, (now() at time zone p.zone)::date as today
			from (select public.goal_zone(g.profile_id) as zone) p
		) z
		where g.remind_at is not null
			and g.year = extract(year from z.today)
			and g.painted_on is not null
			and g.starts_on <= z.today
			and g.reminded_on is distinct from z.today
			and (z.today + g.remind_at) at time zone z.zone <= now()
			and (z.today + g.remind_at) at time zone z.zone > now() - interval '1 hour'
	),
	counted as (
		select here.*,
			(
				select count(*)::integer from public.goal_done_days(here.id) d
				where d.done_on between here.span_start and here.today
			) as done,
			exists (
				select 1 from public.goal_done_days(here.id) d where d.done_on = here.today
			) as done_today
		from here
	),
	wanted as (
		select counted.*,
			-- The same rule as reviewMonth in goal.ts: a fortnight of last month to look back on.
			extract(day from counted.today) = 1
				and extract(month from counted.today) > 1
				and g.starts_on <= counted.today - 14
				and not exists (
					select 1 from public.goal_check_ins c
					where c.goal_id = g.id
						and c.month = (counted.today - interval '1 month')::date
				) as look_back
		from counted join public.goals g on g.id = counted.id
	),
	due as (
		update public.goals g
		set reminded_on = w.today
		from wanted w
		where g.id = w.id
			and g.reminded_on is distinct from w.today
			and (
				w.look_back
				or (
					not w.done_today
					and w.done < g.times
					and not (w.week_start = any (g.weeks_off))
					and case
						when cardinality(g.weekdays) > 0
							then extract(dow from w.today)::smallint = any (g.weekdays)
						-- By the month or year, every day would be a lot: Sundays (isDayFor in goal.ts).
						when g.per <> 'week' then extract(dow from w.today) = 0
						else 7 - (w.today - w.week_start) <= g.times - w.done
					end
				)
			)
		returning g.id, g.profile_id, g.step, g.title, g.times, g.per, w.done, w.look_back
	),
	told as (
		insert into public.notifications (
			profile_id, kind, actor_name, actor_initials, subject_id, subject, detail, url, pushed_at
		)
		select
			due.profile_id, 'goal_reminder', 'home base', 'hb', due.id::text,
			case when due.look_back then due.title else due.step end,
			case when due.look_back then 'look_back' else due.done || ':' || due.times
				|| case when due.per = 'week' then '' else ':' || due.per end end,
			'/goal', now()
		from due
		returning *
	)
	select
		c.id, c.profile_id, c.kind, c.actor_name, c.subject, c.detail, c.place, c.amount_cents,
		c.currency, c.starts_at, c.url,
		-- The ones just written aren't in the table yet as far as this statement can see.
		(
			(
				select count(*) from public.notifications u
				where u.profile_id = c.profile_id and u.read_at is null
			)
			+ (select count(*) from told n where n.profile_id = c.profile_id)
		)::integer,
		s.endpoint, s.p256dh, s.auth, s.time_zone
	from told c
	join public.push_subscriptions s on s.profile_id = c.profile_id
	where public.notification_group(c.kind) = any (s.groups)
		and (
			s.quiet_from is null
			or not (
				case
					when s.quiet_from <= s.quiet_to then
						extract(hour from now() at time zone s.time_zone) >= s.quiet_from
						and extract(hour from now() at time zone s.time_zone) < s.quiet_to
					else
						extract(hour from now() at time zone s.time_zone) >= s.quiet_from
						or extract(hour from now() at time zone s.time_zone) < s.quiet_to
				end
			)
		);
$$;

-- And for Home, saying what the count is over. A new column means making it again.
drop function public.home_goals(uuid);

create function public.home_goals(target_household uuid)
returns table (
	profile_id uuid, year smallint, title text, step text, times smallint, done integer,
	reached boolean, per text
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
			where d.done_on between date_trunc(g.per, here.today)::date and here.today
		),
		g.reached_on is not null,
		g.per
	from public.household_members m
	join public.goals g on g.profile_id = m.profile_id
	cross join lateral (
		select (now() at time zone h.time_zone)::date as today
		from public.households h where h.id = m.household_id
	) here
	where m.household_id = target_household
		and public.is_household_member(target_household)
		and g.shared
		and g.painted_on is not null
		and g.year >= extract(year from here.today)
	order by g.profile_id, g.year;
$$;

revoke all on function public.home_goals(uuid) from public, anon, authenticated;
grant execute on function public.home_goals(uuid) to authenticated;
