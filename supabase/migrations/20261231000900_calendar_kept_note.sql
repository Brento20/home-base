-- Calendar sync, step 5 of the calendar plan: a quiet note on a plan whose edit lost.
--
-- When a plan is changed (or deleted) here and its event is changed in Calendar after that, the
-- newer change wins and Calendar's version is kept. Until now that happened without a word. The
-- sync job marks the plan, and its page says so for a week.

alter table public.plans
	-- What Calendar's version replaced: an edit made here, or a delete (so the plan came back).
	add column calendar_kept text
		constraint plans_calendar_kept_check check (calendar_kept in ('edit', 'delete')),
	add column calendar_kept_at timestamptz;

-- The note is the sync job's to set (no signed-in person). Somebody editing the plan again has
-- dealt with it, so it goes; any other change of theirs leaves it as it was.
create function public.settle_calendar_note()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if (select auth.uid()) is null then
		return new;
	end if;
	if (new.title, new.notes, new.location, new.starts_at, new.ends_at, new.all_day)
		is distinct from (old.title, old.notes, old.location, old.starts_at, old.ends_at, old.all_day)
	then
		new.calendar_kept := null;
		new.calendar_kept_at := null;
	else
		new.calendar_kept := old.calendar_kept;
		new.calendar_kept_at := old.calendar_kept_at;
	end if;
	return new;
end;
$$;

create trigger settle_calendar_note
	before update on public.plans
	for each row execute function public.settle_calendar_note();
