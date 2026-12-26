-- Reminders at a set time ("bins tonight").
--
-- A task can carry a time. On the day it's due, at that time where the home is, whoever's on it
-- (or everyone at home, when it's anyone's) gets a notification. The Worker's 5-minute schedule
-- asks for the ones that have come due (src/routes/task-reminders) with the project's secret
-- key, because nobody is signed in then.
--
-- Named after the newest migration, not today's date, so it runs after the ones it builds on.

alter table public.tasks
	add column remind_at time,
	-- When this round's reminder went out. Set in the same statement that hands it over, which
	-- is what stops a second run sending it again.
	add column reminded_at timestamptz,
	-- A time needs a day.
	add constraint tasks_remind_needs_a_day check (remind_at is null or due_on is not null);

create index tasks_remind_idx on public.tasks (due_on)
	where remind_at is not null and reminded_at is null and completed_at is null;

-- A new day or time is a new reminder. Any other edit leaves a sent one sent.
create function public.rearm_task_reminder()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	new.reminded_at = null;
	return new;
end;
$$;

create trigger tasks_rearm_reminder
	before update on public.tasks
	for each row
	when (
		new.remind_at is distinct from old.remind_at
		or new.due_on is distinct from old.due_on
	)
	execute function public.rearm_task_reminder();

revoke all on function public.rearm_task_reminder() from public, anon, authenticated;

-- The next round of a repeating job keeps its reminder. The same as in
-- 20261123000000_home_time_zone_currency.sql, with remind_at carried over.
create or replace function public.complete_task(target_task uuid)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
	done public.tasks;
	zone text := coalesce(
		(
			select h.time_zone
			from public.tasks t
			join public.households h on h.id = t.household_id
			where t.id = target_task
		),
		'Australia/Sydney'
	);
	today date := (now() at time zone zone)::date;
	start date;
	anchor integer;
	next_due date;
	next_id uuid;
begin
	update public.tasks
	set completed_at = now()
	where id = target_task and completed_at is null
	returning * into done;

	if not found or done.repeat = 'none' then
		return null;
	end if;

	start := coalesce(done.due_on, today);
	anchor := coalesce(done.repeat_day, extract(day from start)::integer);

	next_due := public.next_occurrence(start, done.repeat, anchor);
	while next_due <= today loop
		next_due := public.next_occurrence(next_due, done.repeat, anchor);
	end loop;

	insert into public.tasks (
		household_id, title, notes, assignee_id, due_on, repeat, repeat_day, spawned_from, remind_at
	)
	values (
		done.household_id, done.title, done.notes, done.assignee_id, next_due, done.repeat,
		case when done.repeat = 'monthly' or done.repeat ~ '-(months|years)$' then anchor end,
		done.id, done.remind_at
	)
	returning id into next_id;

	return next_id;
end;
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
		'task_assigned', 'task_reminder'
	)
);

-- The reminders that have come due: marks them sent, writes each person's notification, and
-- hands back the phones to buzz, in claim_my_pushes' shape. It's all one statement, so two runs
-- at once can't both have a task: the second waits on the row, then finds it already reminded.
--
-- An hour late is the limit. After an outage, "bins tonight" at 3am is worse than nothing.
create function public.claim_due_reminders()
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
	with due as (
		update public.tasks t
		set reminded_at = now()
		from public.households h
		where h.id = t.household_id
			and t.remind_at is not null
			and t.reminded_at is null
			and t.completed_at is null
			-- Any zone's "today" is within these days, and the index can use them.
			and t.due_on between (now() at time zone 'UTC')::date - 2
				and (now() at time zone 'UTC')::date + 1
			and (t.due_on + t.remind_at) at time zone h.time_zone <= now()
			and (t.due_on + t.remind_at) at time zone h.time_zone > now() - interval '1 hour'
		returning t.id, t.household_id, t.title, t.assignee_id, t.due_on
	),
	told as (
		insert into public.notifications (
			profile_id, kind, actor_name, actor_initials, subject_id, subject, starts_at, url, pushed_at
		)
		select
			m.profile_id, 'task_reminder', 'home base', 'hb', due.id::text, due.title,
			due.due_on::timestamp at time zone 'UTC', '/lists/tasks/' || due.id::text, now()
		from due
		join public.household_members m on m.household_id = due.household_id
			and (due.assignee_id is null or m.profile_id = due.assignee_id)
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

-- Only the schedule's key: it reaches every home.
revoke all on function public.claim_due_reminders() from public, anon, authenticated;
grant execute on function public.claim_due_reminders() to service_role;
-- The schedule also forgets phones the push service says are gone.
grant execute on function public.drop_push_subscription(text) to service_role;
