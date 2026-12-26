-- Deleting your account, from inside the app.
--
-- The Worker checks the person's password, removes their files, then deletes the sign-in with the
-- project's secret key (src/lib/features/account/delete-account.server.ts). Everything in the
-- database happens here, in a trigger on that delete: all of it or none of it, and the same if an
-- account is ever deleted from the Supabase dashboard. No phone can call any of these functions.
--
-- What happens to what:
--   * Theirs alone goes: profile, friends, calendars, health, training, games, notifications,
--     their own spending.
--   * What they said goes: posts, replies, reactions and postcards.
--   * What runs the home stays, without their name: plans, lists, jobs, notes, recipes.
--   * Shared money stays under a stand-in "Former housemate", because taking it out would change
--     what everyone else owes. The stand-in has a new id, so nothing leads back to the person,
--     and a session still open on another phone has no profile to write to.
--   * The last person in a home takes the home with them, as when leaving.

-- A stand-in has no sign-in, so profiles can't hang off auth.users any more; the trigger at the
-- foot of this file deletes the profile instead.
alter table public.profiles drop constraint profiles_id_fkey;
alter table public.profiles add column is_former boolean not null default false;

-- People can edit their own profile row, but not turn it into a stand-in.
create function public.keep_former()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	new.is_former := old.is_former;
	return new;
end;
$$;

create trigger profiles_keep_former
	before update on public.profiles
	for each row execute function public.keep_former();

-- A stand-in is still in its money groups, but there's nobody to tell about new expenses.
create function public.skip_former_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if exists (select 1 from public.profiles where id = new.profile_id and is_former) then
		return null;
	end if;
	return new;
end;
$$;

create trigger notifications_skip_former
	before insert on public.notifications
	for each row execute function public.skip_former_notifications();

-- Who made a group can't be changed, but it has to be able to clear when that person is deleted:
-- this used to put their id straight back, pointing at nobody.
create or replace function public.keep_expense_group_kind()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	new.personal := old.personal;
	if new.created_by is not null
		or exists (select 1 from public.profiles where id = old.created_by)
	then
		new.created_by := old.created_by;
	end if;
	return new;
end;
$$;

-- The home that goes with this person: the one they live in, if nobody else does.
create function public.home_only_theirs(person uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
	select m.household_id
	from public.household_members m
	where m.profile_id = person
		and not exists (
			select 1 from public.household_members other
			where other.household_id = m.household_id and other.profile_id <> person
		)
	limit 1;
$$;

-- Money groups nobody else could open: their own spending, and any with only stand-ins left.
create function public.groups_only_theirs(person uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
	select m.group_id
	from public.expense_group_members m
	where m.profile_id = person
		and not exists (
			select 1 from public.expense_group_members other
			join public.profiles p on p.id = other.profile_id
			where other.group_id = m.group_id and other.profile_id <> person and not p.is_former
		);
$$;

-- Every stored file that goes with this account. Asked for before the account is deleted, since
-- afterwards nothing says whose they were; the Storage API has to do the removing.
create function public.account_files(person uuid)
returns table (bucket text, path text)
language sql
stable
security definer
set search_path = ''
as $$
	with home as (
		select public.home_only_theirs(person) as id
	),
	money as (
		select public.groups_only_theirs(person) as id
		union
		select g.id from public.expense_groups g join home on home.id = g.household_id
	),
	private_plans as (
		select p.photo_path, p.ticket_path from public.plans p where p.private_to = person
	)
	select o.bucket_id::text, o.name::text
	from storage.objects o
	where (o.bucket_id in ('avatars', 'postcard-photos') and split_part(o.name, '/', 1) = person::text)
		or (o.bucket_id = 'feed-photos' and (
			o.owner_id = person::text
			or o.name in (select photo_path from public.feed_posts where author_id = person)
		))
		or (o.bucket_id = 'receipts'
			and split_part(o.name, '/', 1) in (select id::text from money))
		or (o.bucket_id = 'plan-photos' and (
			o.name in (select photo_path from private_plans)
			or o.name in (select ticket_path from private_plans)
		))
		or (o.bucket_id in ('feed-photos', 'recipe-photos', 'note-photos', 'plan-photos')
			and split_part(o.name, '/', 1) = (select id::text from home))
		or (o.bucket_id = 'postcard-photos' and exists (
			select 1 from public.postcards c join home on home.id = c.to_household
			where c.photo_path is not null
				and o.name in (
					c.photo_path,
					regexp_replace(c.photo_path, '\.[^./]+$', '') || '.small.jpg'
				)
		));
$$;

create function public.erase_person()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	person uuid := old.id;
	home uuid;
	was_owner boolean;
	stand_in uuid;
	shared uuid[];
	surprise uuid;
begin
	select household_id, role = 'owner' into home, was_owner
	from public.household_members where profile_id = person;
	-- Two people leaving the same home at once take turns, so the last one is seen to be last.
	if home is not null then
		perform 1 from public.households where id = home for update;
	end if;

	-- Money. Groups only they could open go; in the rest a stand-in takes their place.
	delete from public.expense_groups where id in (select public.groups_only_theirs(person));

	select array_agg(distinct named.group_id) into shared from (
		select group_id from public.expenses where paid_by = person
		union
		select e.group_id from public.expense_shares s join public.expenses e on e.id = s.expense_id
		where s.profile_id = person
		union
		select group_id from public.settlements where person in (paid_by, paid_to)
		union
		select group_id from public.recurring_expenses
		where paid_by = person
			or shares @> jsonb_build_array(jsonb_build_object('profile_id', person))
	) as named;

	if shared is not null then
		stand_in := gen_random_uuid();
		insert into public.profiles (id, display_name, initials, is_former)
		values (stand_in, 'Former housemate', 'F', true);
		insert into public.expense_group_members (group_id, profile_id, joined_at)
		select g.id, stand_in, coalesce(m.joined_at, now())
		from unnest(shared) as g (id)
		left join public.expense_group_members m
			on m.group_id = g.id and m.profile_id = person;

		update public.expenses set paid_by = stand_in where paid_by = person;
		update public.expense_shares set profile_id = stand_in where profile_id = person;
		update public.settlements set paid_by = stand_in where paid_by = person;
		update public.settlements set paid_to = stand_in where paid_to = person;
		-- Bills that repeat stop until someone in the group has looked at who pays now.
		update public.recurring_expenses r
		set paused = true,
			paid_by = case when r.paid_by = person then stand_in else r.paid_by end,
			shares = (
				select jsonb_agg(
					case when s ->> 'profile_id' = person::text
						then s || jsonb_build_object('profile_id', stand_in) else s end
					order by position
				)
				from jsonb_array_elements(r.shares) with ordinality as each_share (s, position)
			)
		where r.paid_by = person
			or r.shares @> jsonb_build_array(jsonb_build_object('profile_id', person));
	end if;

	-- What they said.
	delete from public.feed_replies where author_id = person;
	delete from public.feed_posts where author_id = person;
	delete from public.postcard_replies where author_id = person;
	delete from public.postcards where from_profile = person;
	-- "Sam sent a postcard", on someone else's phone.
	delete from public.notifications where actor_id = person;

	-- Their workouts sit among the home's jobs, but they're about them.
	delete from public.tasks
	where (workout is not null or training_session is not null)
		and coalesce(assignee_id, created_by) = person;

	-- Plans stay, so a surprise only they could read is opened up rather than lost.
	delete from public.plans where private_to = person;
	for surprise in
		select id from public.plans where surprise_by = person and revealed_at is null
	loop
		perform public.reveal_plan(surprise);
	end loop;
	perform set_config('hb.surprise_ok', 'on', true);
	update public.plans set unwrapped_by = array_remove(unwrapped_by, person)
	where person = any (unwrapped_by);
	perform set_config('hb.surprise_ok', 'off', true);
	update public.plan_invites set invited_by_name = 'Someone' where invited_by = person;

	-- Ways into the home that they handed out.
	update public.household_invites set revoked_at = now()
	where created_by = person and revoked_at is null;

	-- Leaving home, as leave_household does it.
	if home is not null then
		if public.home_only_theirs(person) is not null then
			delete from public.households where id = home;
		else
			delete from public.household_members where household_id = home and profile_id = person;
			if was_owner and not exists (
				select 1 from public.household_members where household_id = home and role = 'owner'
			) then
				update public.household_members set role = 'owner'
				where household_id = home and profile_id = (
					select profile_id from public.household_members
					where household_id = home order by joined_at limit 1
				);
			end if;
		end if;
	end if;

	-- Files that stay (a shared receipt, a note's photo) forget who put them there. Supabase
	-- also won't delete a sign-in that still owns files.
	update storage.objects set owner = null, owner_id = null
	where owner_id = person::text or owner = person;

	-- Everything else that's theirs goes with the profile, and who made what is cleared.
	delete from public.profiles where id = person;

	-- Stand-ins whose last group has gone.
	delete from public.profiles p
	where p.is_former
		and not exists (select 1 from public.expense_group_members m where m.profile_id = p.id);

	return old;
end;
$$;

create trigger on_auth_user_deleted
	before delete on auth.users
	for each row execute function public.erase_person();

revoke all on function
	public.keep_former(),
	public.skip_former_notifications(),
	public.keep_expense_group_kind(),
	public.home_only_theirs(uuid),
	public.groups_only_theirs(uuid),
	public.account_files(uuid),
	public.erase_person()
from public, anon, authenticated;

grant execute on function public.account_files(uuid) to service_role;
