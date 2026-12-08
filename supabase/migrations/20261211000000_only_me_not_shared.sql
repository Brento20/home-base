-- Events from an Only me calendar are never shared with friends' homes.
--
-- An Only me event (plans.private_to, from calendar sync) is seen by the person who brought it in
-- and no one else. Inviting a friend's home to one would show it to that home, so:
--   - inviting to one is refused,
--   - an invite that already exists (made before this, or before the calendar was made Only me)
--     shows the invited home nothing, and is deleted.

create or replace function public.invite_to_plan(target uuid, friend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	caller uuid := public.assert_has_profile();
	host uuid := public.plan_home(target);
	guest uuid;
begin
	if host is null or not public.is_household_member(host) then
		raise exception 'Only the home the plan belongs to can invite people.';
	end if;
	if exists (select 1 from public.plans where id = target and private_to is not null) then
		raise exception 'Events from an Only me calendar can’t be shared.';
	end if;
	if not public.is_friend(friend) or public.blocked_between(caller, friend) then
		raise exception 'You can only invite friends.';
	end if;
	select household_id into guest from public.household_members where profile_id = friend;
	if guest is null then
		raise exception 'They’re not in a home yet, so there’s nowhere to send it.';
	end if;
	if guest = host then
		raise exception 'They live here: the plan’s already on their Plans.';
	end if;
	if (select count(*) from public.plan_invites where plan_id = target) >= 10 then
		raise exception 'That’s ten homes invited already.';
	end if;

	insert into public.plan_invites (
		plan_id, household_id, invited_profile, invited_by, guest_home, host_home, invited_by_name
	)
	values (
		target,
		guest,
		friend,
		caller,
		coalesce(left((select name from public.households where id = guest), 30), ''),
		coalesce(left((select name from public.households where id = host), 30), ''),
		left(public.public_name(caller), 60)
	)
	on conflict do nothing;

	insert into public.plan_responses (plan_id, profile_id, response)
	values (target, caller, 'going')
	on conflict do nothing;
end;
$$;

-- An invited home sees a plan only while it isn't Only me.
create or replace function public.is_invited_to_plan(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1
		from public.plan_invites i
		join public.plans p on p.id = i.plan_id
		where i.plan_id = target
			and p.private_to is null
			and public.is_household_member(i.household_id)
	);
$$;

delete from public.plan_invites i
using public.plans p
where p.id = i.plan_id and p.private_to is not null;

-- Who can see a plan (its answers and guest list follow this): its home, except an Only me event,
-- which only its owner sees, or a home invited to it.
create or replace function public.can_see_plan(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select (
			public.is_household_member(public.plan_home(target))
			and not exists (
				select 1 from public.plans p
				where p.id = target and p.private_to is not null and p.private_to <> (select auth.uid())
			)
		)
		or public.is_invited_to_plan(target);
$$;

-- A calendar made Only me: friends' homes invited to its events come off (the sync job's, when
-- its owner flips the switch).
create function public.forget_invites_to_calendar(source uuid)
returns void
language sql
security definer
set search_path = ''
as $$
	delete from public.plan_invites i
	using public.plans p
	where p.id = i.plan_id and p.calendar_id = source;
$$;

revoke all on function public.forget_invites_to_calendar(uuid) from public, anon, authenticated;
