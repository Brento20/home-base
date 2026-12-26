-- Calendar sync, step 5 of the calendar plan: the dinners calendar.
--
-- A home can pick one iCloud calendar for its dinners: every dinner planned in home base is an
-- event there ("Dinner: Chicken laksa (Chris cooking)"), so tonight's cook is in everyone's
-- Calendar app. One way only: dinners are moved, handed over and skipped in home base, and what's
-- changed in Calendar never comes back. It's off until somebody picks a calendar.
--
-- Changes wait in calendar_outbox with the plans', put there by triggers, and the same job
-- sends them.

-- Calendars ------------------------------------------------------------------------------------

alter table public.calendar_sources
	-- Where the home's dinners go. One per home. It needn't be brought in to Plans, and it can be
	-- the home base calendar too. Never an Only me one: the home's dinners aren't private.
	add column dinners boolean not null default false,
	add constraint calendar_sources_dinners_check check (not dinners or not private);

create unique index calendar_sources_one_dinners
	on public.calendar_sources (household_id)
	where dinners;

-- Everyone in the home can see which calendar it is, and whose, even if it isn't brought in.
drop policy "People see their own calendars and their home's shared ones" on public.calendar_sources;
create policy "People see their own calendars and their home's shared ones"
	on public.calendar_sources for select
	to authenticated
	using (
		profile_id = (select auth.uid())
		or (((chosen and not private) or dinners) and public.is_household_member(household_id))
	);

-- The dinners in it ------------------------------------------------------------------------------

-- The event each dinner became, as home base last wrote it: for the sync job only (no policies).
-- Not tied to the task, so a skipped dinner's event can still be found and taken out.
create table public.calendar_dinners (
	source_id uuid not null references public.calendar_sources (id) on delete cascade,
	task_id uuid not null,
	href text not null,
	etag text not null default '',
	ics text not null,
	ends_at timestamptz not null,
	primary key (source_id, task_id)
);

create index calendar_dinners_task_idx on public.calendar_dinners (task_id);

alter table public.calendar_dinners enable row level security;

-- The outbox -----------------------------------------------------------------------------------

alter table public.calendar_outbox
	-- A dinner's change, rather than a plan's.
	add column task_id uuid references public.tasks (id) on delete cascade,
	add column kind text not null default 'plan'
		constraint calendar_outbox_kind_check check (kind in ('plan', 'dinner'));

alter table public.calendar_outbox drop constraint calendar_outbox_check;
alter table public.calendar_outbox add constraint calendar_outbox_check check (
	(action = 'put' and kind = 'plan' and plan_id is not null and task_id is null)
	or (action = 'put' and kind = 'dinner' and task_id is not null and plan_id is null)
	or (action = 'delete' and href is not null)
);

create unique index calendar_outbox_one_dinner_put
	on public.calendar_outbox (task_id)
	where action = 'put' and kind = 'dinner';

-- A dinner planned, changed or skipped, queued for the dinners calendar. Yesterday's and older
-- are history: they stay in Calendar as they were.
create function public.queue_dinner_for_calendar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if tg_op = 'DELETE' then
		if old.recipe_id is null then
			return null;
		end if;
		-- Not when the whole home is going: its calendars go with it, and iCloud is left alone.
		insert into public.calendar_outbox (household_id, source_id, kind, action, href, etag)
		select s.household_id, d.source_id, 'dinner', 'delete', d.href, nullif(d.etag, '')
		from public.calendar_dinners d
		join public.calendar_sources s on s.id = d.source_id and s.dinners
		join public.households h on h.id = s.household_id
		where d.task_id = old.id;
		return null;
	end if;

	if new.recipe_id is null or new.due_on is null or new.due_on < current_date - 1 then
		return null;
	end if;
	if tg_op = 'UPDATE'
		and (new.due_on, new.due_time, new.assignee_id, new.recipe ->> 'title')
			is not distinct from (old.due_on, old.due_time, old.assignee_id, old.recipe ->> 'title')
	then
		return null;
	end if;

	insert into public.calendar_outbox (household_id, source_id, kind, action, task_id)
	select new.household_id, s.id, 'dinner', 'put', new.id
	from public.calendar_sources s
	join public.households h on h.id = s.household_id
	where s.household_id = new.household_id and s.dinners
	on conflict (task_id) where action = 'put' and kind = 'dinner'
	do update set changed_at = now(), attempts = 0, source_id = excluded.source_id;
	return null;
end;
$$;

create trigger queue_dinner_for_calendar
	after insert or update or delete on public.tasks
	for each row execute function public.queue_dinner_for_calendar();

-- Picking the calendar sends every dinner coming up. Letting it go takes out the ones still to
-- come, which home base put there itself; past ones stay. A disconnected calendar can't be
-- reached any more, so its events stay too.
create function public.switch_dinners_calendar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if old.dinners and not new.dinners then
		delete from public.calendar_outbox where source_id = new.id and kind = 'dinner';
		insert into public.calendar_outbox (household_id, source_id, kind, action, href, etag)
		select new.household_id, new.id, 'dinner', 'delete', d.href, nullif(d.etag, '')
		from public.calendar_dinners d
		where d.source_id = new.id and d.ends_at >= now();
	elsif new.dinners and not old.dinners then
		-- Picked again before the last ones were taken out: the ones still on needn't go.
		delete from public.calendar_outbox o
		using public.calendar_dinners d
		join public.tasks t on t.id = d.task_id
		where o.source_id = new.id and o.kind = 'dinner' and o.action = 'delete'
			and d.source_id = new.id and d.href = o.href;
		insert into public.calendar_outbox (household_id, source_id, kind, action, task_id)
		select t.household_id, new.id, 'dinner', 'put', t.id
		from public.tasks t
		where t.household_id = new.household_id
			and t.recipe_id is not null
			and t.completed_at is null
			and t.due_on >= current_date - 1
		on conflict (task_id) where action = 'put' and kind = 'dinner'
		do update set changed_at = now(), attempts = 0, source_id = excluded.source_id;
	end if;
	return null;
end;
$$;

create trigger switch_dinners_calendar
	after update of dinners on public.calendar_sources
	for each row execute function public.switch_dinners_calendar();

revoke all on function public.queue_dinner_for_calendar() from public, anon, authenticated;
revoke all on function public.switch_dinners_calendar() from public, anon, authenticated;
