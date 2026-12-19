-- A plan's place, looked up online when it's added (name, address, phone, website, menu, opening
-- hours and where they came from), a ticket kept with the plan, and the reply-by task an invite
-- asked for. Places looked up are kept a month for the home, so the same place twice is free.

-- The place: a small JSON object the app writes and reads (features/plans/place.ts).
alter table public.plans
	add column place jsonb check (
		place is null or (jsonb_typeof(place) = 'object' and octet_length(place::text) <= 4000)
	),
	-- A ticket's screenshot, kept privately in the plan-photos bucket.
	add column ticket_path text check (
		ticket_path is null
		or (
			ticket_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
			and split_part(ticket_path, '/', 1) = household_id::text
		)
	);

alter table public.plan_surprises
	add column place jsonb check (
		place is null or (jsonb_typeof(place) = 'object' and octet_length(place::text) <= 4000)
	),
	add column ticket_path text check (
		ticket_path is null or ticket_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
	);

-- "Reply to Sam by Friday": the task an invite asked for, shown on its plan.
alter table public.tasks
	add column plan_id uuid references public.plans (id) on delete set null;

create index tasks_plan_idx on public.tasks (plan_id) where plan_id is not null;

-- A surprise's reveal brings its place and ticket over too.
create or replace function public.reveal_plan(target uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	found_plan public.plans%rowtype;
	secret public.plan_surprises%rowtype;
	caller uuid := auth.uid();
begin
	select * into found_plan from public.plans where id = target for update;
	if found_plan.id is null or found_plan.surprise_by is null then
		return false;
	end if;
	if found_plan.revealed_at is not null then
		return true;
	end if;
	if caller is not null and not (
		found_plan.surprise_by = caller
		or (
			public.is_household_member(found_plan.household_id)
			and found_plan.reveal_at is not null
			and found_plan.reveal_at <= now()
		)
	) then
		return false;
	end if;

	select * into secret from public.plan_surprises where plan_id = target;
	perform set_config('hb.surprise_ok', 'on', true);
	update public.plans set
		title = coalesce(secret.title, title),
		location = coalesce(secret.location, location),
		notes = coalesce(secret.notes, notes),
		vibe = secret.vibe,
		link_url = secret.link_url,
		link_title = secret.link_title,
		photo_path = coalesce(secret.photo_path, photo_path),
		place = secret.place,
		ticket_path = coalesce(secret.ticket_path, ticket_path),
		revealed_at = now(),
		unwrapped_by = array[found_plan.surprise_by]
	where id = target;
	delete from public.plan_surprises where plan_id = target;
	perform set_config('hb.surprise_ok', 'off', true);
	return true;
end;
$$;

-- A ticket is seen by the same people as the plan's photo.
create or replace function public.can_see_plan_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.plans p
		where (
				(p.photo_path is not null
					and split_part(p.photo_path, '.', 1) = split_part(object_name, '.', 1))
				or (p.ticket_path is not null
					and split_part(p.ticket_path, '.', 1) = split_part(object_name, '.', 1))
			)
			and public.can_see_plan(p.id)
	);
$$;

create index plans_ticket_idx on public.plans (split_part(ticket_path, '.', 1))
	where ticket_path is not null;

-- Places looked up, kept a month for the home (the app reads only fresher ones).
create table public.place_lookups (
	household_id uuid not null references public.households (id) on delete cascade,
	query_key text not null check (char_length(query_key) between 1 and 200),
	place jsonb check (
		place is null or (jsonb_typeof(place) = 'object' and octet_length(place::text) <= 4000)
	),
	looked_up_at timestamptz not null default now(),
	primary key (household_id, query_key)
);

alter table public.place_lookups enable row level security;

create policy "Members read their home's place lookups"
	on public.place_lookups for select
	to authenticated
	using (public.is_household_member(household_id));

create policy "Members keep place lookups"
	on public.place_lookups for insert
	to authenticated
	with check (public.is_household_member(household_id));

create policy "Members refresh place lookups"
	on public.place_lookups for update
	to authenticated
	using (public.is_household_member(household_id))
	with check (public.is_household_member(household_id));
