-- Calendar sync, step 3 of the calendar plan: bring in events from people's iCloud calendars.
--
-- Each person connects their Apple Account with an app-specific password (sealed by the Worker
-- with NOTES_KEY, so the database alone can't sign in to anyone's iCloud) and picks which of
-- its calendars come in. A scheduled job in the Worker (src/lib/features/calendar) reads each
-- chosen calendar a window at a time and keeps its events as plans: read-only in home base for
-- now, and marked with the calendar they came from.
--
-- A calendar marked private shows only to the person who brought it in: its plans carry
-- `private_to`, and the plans policy hides them from everyone else.
--
-- The job runs with the project's secret key, so the event copies (calendar_files) have no
-- policies at all: only the job reads them.

-- Accounts --------------------------------------------------------------------------------------

create table public.calendar_accounts (
	id uuid primary key default gen_random_uuid(),
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	household_id uuid not null references public.households (id) on delete cascade,
	-- The Apple Account's email, as typed.
	apple_id text not null check (char_length(apple_id) between 3 and 320),
	-- "enc:v1:…", sealed with the account's id (src/lib/server/sealed.ts). Never the password itself.
	sealed_password text not null check (sealed_password like 'enc:v1:%'),
	-- Where iCloud said this account's calendars live.
	home_url text not null,
	-- 'ok', or 'signed_out' once iCloud stops taking the password (revoked, Apple Account
	-- password changed): sync stops until it's put in again.
	status text not null default 'ok' check (status in ('ok', 'signed_out')),
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	unique (profile_id, household_id, apple_id)
);

create trigger calendar_accounts_touch_updated_at
	before update on public.calendar_accounts
	for each row execute function public.touch_updated_at();

alter table public.calendar_accounts enable row level security;

create policy "People see their own calendar accounts"
	on public.calendar_accounts for select
	to authenticated
	using (profile_id = (select auth.uid()));

create policy "People connect calendar accounts in their own home"
	on public.calendar_accounts for insert
	to authenticated
	with check (profile_id = (select auth.uid()) and public.is_household_member(household_id));

create policy "People update their own calendar accounts"
	on public.calendar_accounts for update
	to authenticated
	using (profile_id = (select auth.uid()))
	with check (profile_id = (select auth.uid()) and public.is_household_member(household_id));

create policy "People disconnect their own calendar accounts"
	on public.calendar_accounts for delete
	to authenticated
	using (profile_id = (select auth.uid()));

-- Calendars -------------------------------------------------------------------------------------

-- Every calendar an account has, whether it comes in or not, so picking them needs no trip to
-- iCloud. Name and colour are shown on the plans that came from it.
create table public.calendar_sources (
	id uuid primary key default gen_random_uuid(),
	account_id uuid not null references public.calendar_accounts (id) on delete cascade,
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	household_id uuid not null references public.households (id) on delete cascade,
	url text not null,
	name text not null default '' check (char_length(name) <= 200),
	-- "#RRGGBB" from Apple, or null.
	colour text check (colour is null or colour ~ '^#[0-9A-Fa-f]{6}$'),
	-- Brought in to home base.
	chosen boolean not null default false,
	-- Only its owner sees its events.
	private boolean not null default false,
	-- iCloud's change tag when last read in full, and the day the window was then anchored on:
	-- both the same means nothing to fetch.
	ctag text,
	window_from date,
	synced_at timestamptz,
	-- What went wrong last time, in words for people, or null.
	problem text,
	created_at timestamptz not null default now(),
	unique (account_id, url)
);

create index calendar_sources_due_idx on public.calendar_sources (synced_at nulls first)
	where chosen;

alter table public.calendar_sources enable row level security;

-- Your own calendars, and the name and colour of the shared ones your home's plans came from.
create policy "People see their own calendars and their home's shared ones"
	on public.calendar_sources for select
	to authenticated
	using (
		profile_id = (select auth.uid())
		or (chosen and not private and public.is_household_member(household_id))
	);

create policy "People add calendars to their own accounts"
	on public.calendar_sources for insert
	to authenticated
	with check (
		profile_id = (select auth.uid())
		and exists (
			select 1 from public.calendar_accounts a
			where a.id = account_id and a.profile_id = (select auth.uid()) and a.household_id = calendar_sources.household_id
		)
	);

create policy "People choose their own calendars"
	on public.calendar_sources for update
	to authenticated
	using (profile_id = (select auth.uid()))
	with check (profile_id = (select auth.uid()));

create policy "People remove their own calendars"
	on public.calendar_sources for delete
	to authenticated
	using (profile_id = (select auth.uid()));

-- Each event's file as iCloud last sent it, for the sync job only (no policies).
create table public.calendar_files (
	source_id uuid not null references public.calendar_sources (id) on delete cascade,
	href text not null,
	etag text not null,
	uid text not null default '',
	ics text not null,
	-- When its last occurrence in the window ended: once that's before the window, the event is
	-- history and stays as it is.
	ends_at timestamptz,
	primary key (source_id, href)
);

alter table public.calendar_files enable row level security;

-- Plans from calendars ----------------------------------------------------------------------------

alter table public.plans
	add column calendar_id uuid references public.calendar_sources (id) on delete cascade,
	-- The event's address in its calendar.
	add column calendar_href text,
	-- Which occurrence of a repeating event ('' for one that doesn't repeat).
	add column calendar_occurrence text,
	-- Set on plans from a private calendar: only this person sees them.
	add column private_to uuid references public.profiles (id) on delete cascade,
	add constraint plans_calendar_fields check (
		(calendar_id is null and calendar_href is null and calendar_occurrence is null)
		or (calendar_id is not null and calendar_href is not null and calendar_occurrence is not null)
	);

-- Not partial, so sync can upsert on it; other plans leave these null, and nulls never clash.
create unique index plans_calendar_event_idx
	on public.plans (calendar_id, calendar_href, calendar_occurrence);

-- Private plans for their owner only; calendar plans are changed in Calendar, never here.
drop policy "Members can see household plans" on public.plans;
create policy "Members can see household plans"
	on public.plans for select
	to authenticated
	using (
		public.is_household_member(household_id)
		and (private_to is null or private_to = (select auth.uid()))
	);

drop policy "Members can add household plans" on public.plans;
create policy "Members can add household plans"
	on public.plans for insert
	to authenticated
	with check (
		public.is_household_member(household_id) and calendar_id is null and private_to is null
	);

drop policy "Members can update household plans" on public.plans;
create policy "Members can update household plans"
	on public.plans for update
	to authenticated
	using (public.is_household_member(household_id) and calendar_id is null)
	with check (
		public.is_household_member(household_id) and calendar_id is null and private_to is null
	);

drop policy "Members can remove household plans" on public.plans;
create policy "Members can remove household plans"
	on public.plans for delete
	to authenticated
	using (public.is_household_member(household_id) and calendar_id is null);

-- Leaving a home takes your calendars out of it.
create function public.forget_calendars_on_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	delete from public.calendar_accounts
	where profile_id = old.profile_id and household_id = old.household_id;
	return old;
end;
$$;

create trigger forget_calendars_on_leave
	after delete on public.household_members
	for each row execute function public.forget_calendars_on_leave();
