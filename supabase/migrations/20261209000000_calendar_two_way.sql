-- Calendar sync, step 4 of the calendar plan: both ways.
--
-- A home picks one of its people's iCloud calendars as "the home base calendar": every plan
-- made in home base goes there, so it's in everyone's Calendar app (whoever owns it shares it
-- in Calendar). Events brought in from calendars become editable here too: a change or a
-- delete made in home base goes back to the calendar it came from. Repeating events are still
-- changed in Calendar.
--
-- What has to go to iCloud waits in calendar_outbox, put there by a trigger whenever a person
-- (not the sync job) changes a plan. The Worker sends it straight after the save and the
-- scheduled job retries anything left, so a phone offline or iCloud down loses nothing.

-- Calendars ------------------------------------------------------------------------------------

alter table public.calendar_sources
	-- The account can change its events (not a calendar shared with it read-only). Null until
	-- the list is next read from iCloud (calendars connected before this).
	add column writable boolean,
	-- Where the home's plans go. Brought in, shared with the home, and one per home.
	add column home_base boolean not null default false,
	add constraint calendar_sources_home_base_check check (not home_base or (chosen and not private));

create unique index calendar_sources_one_home_base
	on public.calendar_sources (household_id)
	where home_base;

-- Who in the home sees the home base calendar's name: the policy already lets them see chosen
-- shared calendars, which it always is.

-- The outbox -----------------------------------------------------------------------------------

create table public.calendar_outbox (
	id uuid primary key default gen_random_uuid(),
	household_id uuid not null references public.households (id) on delete cascade,
	-- The calendar it goes to.
	source_id uuid not null references public.calendar_sources (id) on delete cascade,
	-- 'put' writes the plan (new or changed); 'delete' removes the event at `href`.
	action text not null check (action in ('put', 'delete')),
	plan_id uuid references public.plans (id) on delete cascade,
	href text,
	-- The event's version when the plan was deleted, so iCloud refuses if it changed since.
	etag text,
	-- When the person made the change: newer than a change made in Calendar meanwhile wins.
	changed_at timestamptz not null default now(),
	attempts integer not null default 0,
	check ((action = 'put' and plan_id is not null) or (action = 'delete' and href is not null))
);

-- One waiting write per plan: a second edit before it's gone just makes it newer.
create unique index calendar_outbox_one_put on public.calendar_outbox (plan_id) where action = 'put';
create index calendar_outbox_household_idx on public.calendar_outbox (household_id, changed_at);

-- Only the sync job reads or writes it (no policies).
alter table public.calendar_outbox enable row level security;

-- Plans ----------------------------------------------------------------------------------------

-- Events from calendars can be changed and deleted here now, except repeating ones (a series is
-- changed in Calendar until home base has repeats). Who sees what is unchanged.
drop policy "Members can update household plans" on public.plans;
create policy "Members can update household plans"
	on public.plans for update
	to authenticated
	using (
		public.is_household_member(household_id)
		and (calendar_id is null or calendar_occurrence = '')
	)
	with check (public.is_household_member(household_id));

drop policy "Members can remove household plans" on public.plans;
create policy "Members can remove household plans"
	on public.plans for delete
	to authenticated
	using (
		public.is_household_member(household_id)
		and (calendar_id is null or calendar_occurrence = '')
	);

-- Which calendar a plan is linked to, and who it's private to, are sync's to set: whatever a
-- person sends, those stay as they were.
create function public.keep_calendar_links()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if (select auth.uid()) is not null
		and coalesce(current_setting('calendar.releasing', true), '') <> 'on'
	then
		new.calendar_id := old.calendar_id;
		new.calendar_href := old.calendar_href;
		new.calendar_occurrence := old.calendar_occurrence;
		new.private_to := old.private_to;
		new.source_uid := old.source_uid;
	end if;
	return new;
end;
$$;

create trigger keep_calendar_links
	before update on public.plans
	for each row execute function public.keep_calendar_links();

-- A person's change to a plan, queued for its calendar: the one it came from, or the home base
-- calendar for a plan made here. The sync job's own changes (no signed-in person) never are.
create function public.queue_plan_for_calendar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	target uuid;
begin
	if (select auth.uid()) is null
		or coalesce(current_setting('calendar.releasing', true), '') = 'on'
	then
		return null;
	end if;

	if tg_op = 'DELETE' then
		delete from public.calendar_outbox where plan_id = old.id and action = 'put';
		-- Not when the calendar itself is going (disconnected, taken out, leaving the home):
		-- that removes its plans from home base, never its events from iCloud.
		if old.calendar_id is not null and old.calendar_occurrence = ''
			and exists (select 1 from public.calendar_sources where id = old.calendar_id and chosen)
		then
			insert into public.calendar_outbox (household_id, source_id, action, href, etag)
			select old.household_id, old.calendar_id, 'delete', old.calendar_href, f.etag
			from (select 1) as one
			left join public.calendar_files f
				on f.source_id = old.calendar_id and f.href = old.calendar_href;
		end if;
		return null;
	end if;

	if new.calendar_occurrence is distinct from null and new.calendar_occurrence <> '' then
		return null;
	end if;
	if tg_op = 'UPDATE'
		and (new.title, new.notes, new.location, new.starts_at, new.ends_at, new.all_day)
			is not distinct from (old.title, old.notes, old.location, old.starts_at, old.ends_at, old.all_day)
	then
		return null;
	end if;

	target := coalesce(
		new.calendar_id,
		(select id from public.calendar_sources where household_id = new.household_id and home_base)
	);
	if target is null then
		return null;
	end if;

	insert into public.calendar_outbox (household_id, source_id, action, plan_id)
	values (new.household_id, target, 'put', new.id)
	on conflict (plan_id) where action = 'put'
	do update set changed_at = now(), attempts = 0, source_id = excluded.source_id;
	return null;
end;
$$;

create trigger queue_plan_for_calendar
	after insert or update or delete on public.plans
	for each row execute function public.queue_plan_for_calendar();

-- When the home base calendar stops being it (another picked, taken out, disconnected, or its
-- owner leaves the home), the home's plans in it stay in home base as plans of their own, rather
-- than going with it. Repeating events from it (made in Calendar) do go.
create function public.release_home_base_plans()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if old.home_base and (tg_op = 'DELETE' or not new.home_base) then
		perform set_config('calendar.releasing', 'on', true);
		update public.plans
		set calendar_id = null, calendar_href = null, calendar_occurrence = null, private_to = null
		where calendar_id = old.id and calendar_occurrence = '';
		delete from public.plans where calendar_id = old.id;
		delete from public.calendar_files where source_id = old.id;
		delete from public.calendar_outbox where source_id = old.id;
		perform set_config('calendar.releasing', 'off', true);
		if tg_op = 'UPDATE' then
			-- Read afresh if it's still brought in, as an ordinary calendar now.
			new.ctag := null;
			new.window_from := null;
			new.synced_at := null;
		end if;
	end if;
	if tg_op = 'DELETE' then
		return old;
	end if;
	return new;
end;
$$;

create trigger release_home_base_plans
	before update or delete on public.calendar_sources
	for each row execute function public.release_home_base_plans();

-- Every plan the home has coming up, queued for its new home base calendar (the sync job's,
-- once a calendar is picked). Plans already waiting, or already in a calendar, are left be.
create function public.queue_home_plans(source uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
	with home as (
		select household_id from public.calendar_sources where id = source and home_base
	), queued as (
		insert into public.calendar_outbox (household_id, source_id, action, plan_id)
		select p.household_id, source, 'put', p.id
		from public.plans p
		join home on home.household_id = p.household_id
		where p.calendar_id is null
			and p.private_to is null
			and coalesce(p.ends_at, p.starts_at) >= now() - interval '1 day'
		on conflict (plan_id) where action = 'put' do nothing
		returning 1
	)
	select count(*)::integer from queued;
$$;

revoke all on function public.queue_home_plans(uuid) from public, anon, authenticated;

-- Telling the owner when sync stops --------------------------------------------------------------

-- "Calendar sync has stopped": iCloud stopped taking the password. One of the plan kinds, so it
-- follows the Plans notification setting.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
	kind in (
		'friend_request', 'friend_accepted',
		'postcard', 'postcard_reply', 'postcard_reaction',
		'feed_post', 'feed_reply', 'feed_reaction',
		'plan_invite', 'plan_response', 'plan_calendar_stopped',
		'expense', 'settlement',
		'task_assigned'
	)
);
