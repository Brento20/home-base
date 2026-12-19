-- Plans get a vibe, a link, a photo, a bring list, and can be a surprise.
--
-- A surprise keeps its real details out of the plans row. The row everyone sees says only
-- "Surprise", with the time and the planner's hint in its notes, so everything that reads plans
-- (lists, Today, the week summary, notifications, the iCloud calendar, invited homes) shows that
-- and nothing more. The real title, place, notes, vibe, link and photo wait in plan_surprises,
-- which only the planner can read. Revealing copies them over (reveal_plan): the planner can do
-- it any time, anyone in the home once the reveal time has passed.

-- Plans --------------------------------------------------------------------------------------

alter table public.plans
	add column vibe text check (vibe in ('date', 'party', 'celebrate', 'chill', 'adventure')),
	add column link_url text check (
		link_url is null or (char_length(link_url) <= 500 and link_url ~ '^https?://')
	),
	add column link_title text check (link_title is null or char_length(link_title) <= 160),
	add column photo_path text check (
		photo_path is null
		or (
			photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
			and split_part(photo_path, '/', 1) = household_id::text
		)
	),
	-- Who planned the surprise (set only on a new plan, by its planner), when it reveals itself,
	-- when it was revealed, and who's unwrapped it since (the moment it's shown, once each).
	add column surprise_by uuid references public.profiles (id) on delete set null,
	add column reveal_at timestamptz,
	add column revealed_at timestamptz,
	add column unwrapped_by uuid[] not null default '{}';

-- A surprise not yet revealed.
create function public.is_hidden_surprise(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.plans
		where id = target and surprise_by is not null and revealed_at is null
	);
$$;

revoke all on function public.is_hidden_surprise(uuid) from public, anon;
grant execute on function public.is_hidden_surprise(uuid) to authenticated;

-- Until it's revealed, only its planner can change or delete a surprise, and only its planner
-- sets one up. The reveal and unwrap functions below say so with a flag for the transaction.
-- The sync job (no signed-in person) passes: it only moves an event's time or calendar.
create function public.guard_surprise()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
	caller uuid := auth.uid();
begin
	if caller is null or current_setting('hb.surprise_ok', true) = 'on' then
		return coalesce(new, old);
	end if;
	if tg_op = 'INSERT' then
		if new.surprise_by is not null and new.surprise_by <> caller then
			raise exception 'Only you can plan your own surprise.' using errcode = '42501';
		end if;
		new.revealed_at := null;
		new.unwrapped_by := '{}';
		return new;
	end if;
	if old.surprise_by is not null and old.revealed_at is null and old.surprise_by <> caller then
		raise exception 'That plan’s a surprise. Only its planner can change it.'
			using errcode = '42501';
	end if;
	if tg_op = 'DELETE' then
		return old;
	end if;
	-- Who planned it, whether it's been revealed and who's unwrapped it change only through the
	-- functions below.
	new.surprise_by := old.surprise_by;
	new.revealed_at := old.revealed_at;
	new.unwrapped_by := old.unwrapped_by;
	return new;
end;
$$;

create trigger plans_guard_surprise
	before insert or update or delete on public.plans
	for each row execute function public.guard_surprise();

-- The real details ---------------------------------------------------------------------------

create table public.plan_surprises (
	plan_id uuid primary key references public.plans (id) on delete cascade,
	title text not null check (char_length(title) between 1 and 160),
	location text not null default '' check (char_length(location) <= 200),
	notes text not null default '' check (char_length(notes) <= 2000),
	vibe text check (vibe in ('date', 'party', 'celebrate', 'chill', 'adventure')),
	link_url text check (link_url is null or (char_length(link_url) <= 500 and link_url ~ '^https?://')),
	link_title text check (link_title is null or char_length(link_title) <= 160),
	photo_path text check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$')
);

alter table public.plan_surprises enable row level security;

-- The planner's own: the plan has to be a surprise they're planning.
create function public.plans_my_surprise(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.plans
		where id = target and surprise_by = (select auth.uid()) and revealed_at is null
	);
$$;

revoke all on function public.plans_my_surprise(uuid) from public, anon;
grant execute on function public.plans_my_surprise(uuid) to authenticated;

create policy "Planners see their surprises"
	on public.plan_surprises for select
	to authenticated
	using (public.plans_my_surprise(plan_id));

create policy "Planners write their surprises"
	on public.plan_surprises for insert
	to authenticated
	with check (public.plans_my_surprise(plan_id));

create policy "Planners change their surprises"
	on public.plan_surprises for update
	to authenticated
	using (public.plans_my_surprise(plan_id))
	with check (public.plans_my_surprise(plan_id));

-- Revealing --------------------------------------------------------------------------------

-- The details go onto the plan for everyone. Its planner, any time; anyone who can see the plan
-- in its home, once the reveal time has passed. Returns whether it's revealed now.
create function public.reveal_plan(target uuid)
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
		revealed_at = now(),
		-- The planner never needs to unwrap their own surprise.
		unwrapped_by = array[found_plan.surprise_by]
	where id = target;
	delete from public.plan_surprises where plan_id = target;
	perform set_config('hb.surprise_ok', 'off', true);
	return true;
end;
$$;

revoke all on function public.reveal_plan(uuid) from public, anon;
grant execute on function public.reveal_plan(uuid) to authenticated;

-- Every surprise whose time has come: for the sync job, so the calendar catches up even when
-- nobody opens the app. Not for people (they reveal one plan at a time).
create function public.reveal_due_surprises()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	due uuid;
	revealed integer := 0;
begin
	for due in
		select id from public.plans
		where surprise_by is not null and revealed_at is null and reveal_at <= now()
	loop
		if public.reveal_plan(due) then
			revealed := revealed + 1;
		end if;
	end loop;
	return revealed;
end;
$$;

revoke all on function public.reveal_due_surprises() from public, anon, authenticated;

-- The moment it's shown: someone in the home tapped Unwrap it (revealing it first if its time
-- has come). Once each.
create function public.unwrap_plan(target uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
	caller uuid := public.assert_has_profile();
begin
	if not public.is_household_member(public.plan_home(target)) then
		return false;
	end if;
	if not public.reveal_plan(target) then
		return false;
	end if;
	perform set_config('hb.surprise_ok', 'on', true);
	update public.plans
	set unwrapped_by = array_append(unwrapped_by, caller)
	where id = target and not (caller = any (unwrapped_by));
	perform set_config('hb.surprise_ok', 'off', true);
	return true;
end;
$$;

revoke all on function public.unwrap_plan(uuid) from public, anon;
grant execute on function public.unwrap_plan(uuid) to authenticated;

-- Who's bringing what ------------------------------------------------------------------------

create table public.plan_bring_items (
	id uuid primary key default gen_random_uuid(),
	plan_id uuid not null references public.plans (id) on delete cascade,
	-- The plan's home, for realtime: filled in from the plan.
	household_id uuid not null references public.households (id) on delete cascade,
	label text not null check (char_length(btrim(label)) between 1 and 80),
	claimed_by uuid references public.profiles (id) on delete set null,
	added_by uuid references public.profiles (id) on delete set null default auth.uid(),
	created_at timestamptz not null default now()
);

create index plan_bring_items_plan_idx on public.plan_bring_items (plan_id, created_at);

create function public.fill_bring_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	new.household_id := public.plan_home(new.plan_id);
	return new;
end;
$$;

revoke all on function public.fill_bring_item() from public, anon, authenticated;

create trigger plan_bring_items_fill
	before insert on public.plan_bring_items
	for each row execute function public.fill_bring_item();

alter table public.plan_bring_items enable row level security;

-- Everyone on the plan sees the list, invited homes too. Not while the plan's a surprise.
create policy "Everyone on a plan sees its bring list"
	on public.plan_bring_items for select
	to authenticated
	using (public.can_see_plan(plan_id) and not public.is_hidden_surprise(plan_id));

create policy "Everyone on a plan adds to its bring list"
	on public.plan_bring_items for insert
	to authenticated
	with check (
		public.can_see_plan(plan_id)
		and not public.is_hidden_surprise(plan_id)
		and added_by = (select auth.uid())
		and (claimed_by is null or claimed_by = (select auth.uid()))
	);

-- Whoever added a thing, or the plan's own home, can take it off.
create policy "Bring list things come off"
	on public.plan_bring_items for delete
	to authenticated
	using (
		public.can_see_plan(plan_id)
		and (added_by = (select auth.uid()) or public.is_household_member(household_id))
	);

-- Claiming is yours to do or undo, never someone else's: through this, not a plain update.
create function public.claim_bring_item(item uuid, claim boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	caller uuid := public.assert_has_profile();
	found_item public.plan_bring_items%rowtype;
begin
	select * into found_item from public.plan_bring_items where id = item;
	if found_item.id is null
		or not public.can_see_plan(found_item.plan_id)
		or public.is_hidden_surprise(found_item.plan_id) then
		raise exception 'That’s not on the list any more.';
	end if;
	if claim then
		if found_item.claimed_by is not null and found_item.claimed_by <> caller then
			raise exception 'Someone’s already bringing that.';
		end if;
		update public.plan_bring_items set claimed_by = caller where id = item;
	elsif found_item.claimed_by = caller then
		update public.plan_bring_items set claimed_by = null where id = item;
	end if;
end;
$$;

revoke all on function public.claim_bring_item(uuid, boolean) from public, anon;
grant execute on function public.claim_bring_item(uuid, boolean) to authenticated;

create trigger broadcast_change
	after insert or update or delete on public.plan_bring_items
	for each row execute function public.broadcast_change('plans');

-- Photos -------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plan-photos', 'plan-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- A plan photo (or its small copy) is seen by whoever can see a plan showing it, and by whoever
-- put it there (a surprise's photo waits with its planner until the reveal).
create function public.can_see_plan_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.plans p
		where p.photo_path is not null
			-- "<home>/<file>.jpg" and its small copy "<home>/<file>.small.jpg" share the part before the dot.
			and split_part(p.photo_path, '.', 1) = split_part(object_name, '.', 1)
			and public.can_see_plan(p.id)
	);
$$;

create index plans_photo_idx on public.plans (split_part(photo_path, '.', 1))
	where photo_path is not null;

-- The folder is a home the caller is in.
create function public.can_use_plan_photo_folder(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	folder text := split_part(object_name, '/', 1);
begin
	if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
		return false;
	end if;
	return public.is_household_member(folder::uuid);
end;
$$;

revoke all on function public.can_see_plan_photo(text) from public, anon;
revoke all on function public.can_use_plan_photo_folder(text) from public, anon;
grant execute on function public.can_see_plan_photo(text) to authenticated;
grant execute on function public.can_use_plan_photo_folder(text) to authenticated;

create policy "People see plan photos they're shown"
	on storage.objects for select
	to authenticated
	using (
		bucket_id = 'plan-photos'
		and (owner = (select auth.uid()) or public.can_see_plan_photo(name))
	);

create policy "Members add plan photos to their home"
	on storage.objects for insert
	to authenticated
	with check (bucket_id = 'plan-photos' and public.can_use_plan_photo_folder(name));

create policy "Members remove plan photos in their home"
	on storage.objects for delete
	to authenticated
	using (
		bucket_id = 'plan-photos'
		and public.can_use_plan_photo_folder(name)
		and (owner = (select auth.uid()) or public.can_see_plan_photo(name))
	);
