-- Goals for the year (src/lib/features/goals): one goal a person a year, a small step they do a
-- few times a week towards it, the days they did it, and a look back each month.
--
-- A goal is private. Only its owner can read any of these rows. Someone who turns on "Share with
-- home" shows their housemates its name, its step and this week's count, through home_goals(),
-- never the why, the notes or the days. (A policy can't hide columns; a function can.)
--
-- Everything hangs off the profile, so it all goes when an account is deleted. No other table
-- keeps a copy.

create table public.goals (
	id uuid primary key default gen_random_uuid(),
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	year smallint not null check (year between 2026 and 2100),
	title text not null check (char_length(title) between 1 and 120),
	why text not null default '' check (char_length(why) <= 300),
	-- The small thing that gets them there, and how many times a week.
	step text not null check (char_length(step) between 1 and 120),
	times smallint not null check (times between 1 and 7),
	-- Earlier paces, oldest first: [{"before": "2027-03-01", "times": 3}] means 3 a week for weeks
	-- starting before then. Making a goal easier in March mustn't rewrite February.
	earlier_times jsonb not null default '[]'
		check (jsonb_typeof(earlier_times) = 'array' and pg_column_size(earlier_times) < 8000),
	-- What counts by itself, besides a tap: workouts logged, or dinners cooked.
	counts text not null default 'taps' check (counts in ('taps', 'workouts', 'dinners')),
	-- Usual days, as JavaScript counts them: 0 Sunday to 6 Saturday. Empty for any day.
	weekdays smallint[] not null default '{}'
		check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(weekdays) <= 7),
	remind_at time,
	-- The day the last reminder went out. Set in the statement that hands it over.
	reminded_on date,
	-- One stop ahead at a time, not a plan for the whole year.
	milestone text not null default '' check (char_length(milestone) <= 160),
	milestone_by date,
	starts_on date not null,
	-- Mondays of weeks taken off (away, unwell): they don't count either way.
	weeks_off date[] not null default '{}' check (cardinality(weeks_off) <= 53),
	shared boolean not null default false,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	unique (profile_id, year),
	unique (id, profile_id),
	check (extract(year from starts_on) = year)
);

create index goals_remind_idx on public.goals (year) where remind_at is not null;

create trigger goals_touch_updated_at
	before update on public.goals
	for each row execute function public.touch_updated_at();

-- The days someone ticked it off themselves. The pair of columns pointing at the goal means a
-- row can only ever hang off its own person's goal.
create table public.goal_days (
	goal_id uuid not null,
	profile_id uuid not null default auth.uid(),
	done_on date not null,
	created_at timestamptz not null default now(),
	primary key (goal_id, done_on),
	foreign key (goal_id, profile_id) references public.goals (id, profile_id) on delete cascade
);

-- The look back at each month: what they decided, and a note to themselves.
create table public.goal_check_ins (
	goal_id uuid not null,
	profile_id uuid not null default auth.uid(),
	-- The first of the month looked back on.
	month date not null check (extract(day from month) = 1),
	answer text not null check (answer in ('keep', 'easier', 'more')),
	note text not null default '' check (char_length(note) <= 500),
	created_at timestamptz not null default now(),
	primary key (goal_id, month),
	foreign key (goal_id, profile_id) references public.goals (id, profile_id) on delete cascade
);

alter table public.goals enable row level security;
alter table public.goal_days enable row level security;
alter table public.goal_check_ins enable row level security;

create policy "People see their own goals" on public.goals
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People set their own goals" on public.goals
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People change their own goals" on public.goals
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People let go of their own goals" on public.goals
	for delete to authenticated using (profile_id = (select auth.uid()));

create policy "People see their own goal days" on public.goal_days
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People tick their own goal days" on public.goal_days
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People untick their own goal days" on public.goal_days
	for delete to authenticated using (profile_id = (select auth.uid()));

create policy "People see their own look backs" on public.goal_check_ins
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People write their own look backs" on public.goal_check_ins
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People change their own look backs" on public.goal_check_ins
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People remove their own look backs" on public.goal_check_ins
	for delete to authenticated using (profile_id = (select auth.uid()));

-- Where a goal's person lives, for what "today" is.
create function public.goal_zone(person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(
		(
			select h.time_zone
			from public.household_members m
			join public.households h on h.id = m.household_id
			where m.profile_id = person
			limit 1
		),
		'Australia/Sydney'
	);
$$;

-- Every day that counts towards a goal: ticked, or done elsewhere in the app. A workout sent to
-- Hevy is counted by what was logged there, so one done a day late isn't counted twice.
create function public.goal_done_days(target uuid)
returns table (done_on date)
language sql
stable
security definer
set search_path = ''
as $$
	with goal as (
		select g.*, public.goal_zone(g.profile_id) as zone from public.goals g where g.id = target
	),
	found as (
		select d.done_on from public.goal_days d where d.goal_id = target
		union
		select (w.started_at at time zone goal.zone)::date
		from goal join public.hevy_workouts w on w.profile_id = goal.profile_id
		where goal.counts = 'workouts'
		union
		select (t.completed_at at time zone goal.zone)::date
		from goal join public.tasks t on t.assignee_id = goal.profile_id
		where goal.counts = 'workouts'
			and t.workout is not null and t.hevy_routine_id is null and t.completed_at is not null
		union
		-- A dinner is the cook's, whoever marked it cooked, on the night it was for.
		select coalesce(t.due_on, (t.completed_at at time zone goal.zone)::date)
		from goal join public.tasks t
			on coalesce(t.assignee_id, t.completed_by) = goal.profile_id
		where goal.counts = 'dinners'
			and t.recipe is not null and t.completed_at is not null
	)
	select found.done_on
	from found, goal
	where found.done_on >= goal.starts_on
		and extract(year from found.done_on) = goal.year;
$$;

-- Your goals, newest year first, each with its days and look backs, in one trip.
create function public.my_goals()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(
		to_jsonb(g) || jsonb_build_object(
			'days', (
				select coalesce(jsonb_agg(d.done_on order by d.done_on), '[]')
				from public.goal_done_days(g.id) d
			),
			'ticked', (
				select coalesce(jsonb_agg(d.done_on order by d.done_on), '[]')
				from public.goal_days d where d.goal_id = g.id
			),
			'check_ins', (
				select coalesce(jsonb_agg(
					jsonb_build_object('month', c.month, 'answer', c.answer, 'note', c.note)
					order by c.month desc
				), '[]')
				from public.goal_check_ins c where c.goal_id = g.id
			)
		)
		order by g.year desc
	), '[]')
	from public.goals g
	where g.profile_id = auth.uid();
$$;

-- What the people in a home have chosen to share: this year's goal, or next year's once it's set.
create function public.home_goals(target_household uuid)
returns table (profile_id uuid, year smallint, title text, step text, times smallint, done integer)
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
		)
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

-- The new kind. notification_group already puts anything it doesn't name under 'jobs'.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
	kind in (
		'friend_request', 'friend_accepted',
		'postcard', 'postcard_reply', 'postcard_reaction', 'postcard_answer',
		'feed_post', 'feed_reply', 'feed_reaction',
		'plan_invite', 'plan_response', 'plan_calendar_stopped',
		'expense', 'settlement',
		'task_assigned', 'task_reminder',
		'goal_reminder'
	)
);

-- Goal reminders that have come due, handed over exactly as claim_due_reminders does (one
-- statement, at most once, never more than an hour late, quiet hours and the Jobs setting kept).
--
-- It only speaks up when it's useful: on a usual day not done yet, and not once the week's count
-- is reached. With no usual days, only when there are as many days left as goes left. Weeks off
-- are quiet. On the 1st it asks for the look back instead.
create function public.claim_goal_reminders()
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
		select g.id, z.zone, z.today, date_trunc('week', z.today)::date as week_start
		from public.goals g
		cross join lateral (
			select p.zone, (now() at time zone p.zone)::date as today
			from (select public.goal_zone(g.profile_id) as zone) p
		) z
		where g.remind_at is not null
			and g.year = extract(year from z.today)
			and g.starts_on <= z.today
			and g.reminded_on is distinct from z.today
			and (z.today + g.remind_at) at time zone z.zone <= now()
			and (z.today + g.remind_at) at time zone z.zone > now() - interval '1 hour'
	),
	counted as (
		select here.*,
			(
				select count(*)::integer from public.goal_done_days(here.id) d
				where d.done_on between here.week_start and here.today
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
						else 7 - (w.today - w.week_start) <= g.times - w.done
					end
				)
			)
		returning g.id, g.profile_id, g.step, g.title, g.times, w.done, w.look_back
	),
	told as (
		insert into public.notifications (
			profile_id, kind, actor_name, actor_initials, subject_id, subject, detail, url, pushed_at
		)
		select
			due.profile_id, 'goal_reminder', 'home base', 'hb', due.id::text,
			case when due.look_back then due.title else due.step end,
			case when due.look_back then 'look_back' else due.done || ':' || due.times end,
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

revoke all on function
	public.goal_zone(uuid),
	public.goal_done_days(uuid),
	public.my_goals(),
	public.home_goals(uuid),
	public.claim_goal_reminders()
from public, anon, authenticated;

grant execute on function public.my_goals() to authenticated;
grant execute on function public.home_goals(uuid) to authenticated;
-- Only the schedule's key: it reaches every home.
grant execute on function public.claim_goal_reminders() to service_role;
