-- Calendar sync, step 5 of the calendar plan: one day of a repeating event.
--
-- Until now a day of a repeating event could only be changed in Calendar. Now it can be changed
-- or deleted here like any other plan, and the change goes to that day alone: the rest of the
-- series stays as it is. The series itself (how often, every day's time) is still Calendar's.

alter table public.calendar_outbox
	-- Which day of a repeating event, as plans.calendar_occurrence has it; '' for one that
	-- doesn't repeat.
	add column occurrence text not null default '';

-- Who sees which plans is unchanged: only the rule against repeating events goes.
drop policy "Members can update household plans" on public.plans;
create policy "Members can update household plans"
	on public.plans for update
	to authenticated
	using (public.is_household_member(household_id))
	with check (public.is_household_member(household_id));

drop policy "Members can remove household plans" on public.plans;
create policy "Members can remove household plans"
	on public.plans for delete
	to authenticated
	using (public.is_household_member(household_id));

-- As in 20261209000000_calendar_two_way.sql, with days of repeating events queued too.
create or replace function public.queue_plan_for_calendar()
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
		if old.calendar_id is not null
			and exists (select 1 from public.calendar_sources where id = old.calendar_id and chosen)
		then
			insert into public.calendar_outbox (household_id, source_id, action, href, etag, occurrence)
			select old.household_id, old.calendar_id, 'delete', old.calendar_href, f.etag,
				coalesce(old.calendar_occurrence, '')
			from (select 1) as one
			left join public.calendar_files f
				on f.source_id = old.calendar_id and f.href = old.calendar_href;
		end if;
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

	insert into public.calendar_outbox (household_id, source_id, action, plan_id, occurrence)
	values (new.household_id, target, 'put', new.id, coalesce(new.calendar_occurrence, ''))
	on conflict (plan_id) where action = 'put'
	do update set changed_at = now(), attempts = 0, source_id = excluded.source_id,
		occurrence = excluded.occurrence;
	return null;
end;
$$;
