-- Tell each home's phones the moment its data changes, so they stop asking on a timer.
--
-- A change to a home's tasks, lists, plans, money, feed, notes or recipes sends one small
-- message on that home's private Realtime channel, "household:<id>", saying which kinds of data
-- changed ({"domains": ["tasks", "scores"]}). Never the data itself: each phone that hears it
-- fetches what it shows, through the usual row-level security. Notifications and friend requests
-- go to the person's own channel, "profile:<id>". Only members of a home can listen on its
-- channel, and only you on yours (the policy on realtime.messages at the end).

create or replace function public.tell_changed(topic text, domains text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
	if topic is null then
		return;
	end if;
	perform realtime.send(jsonb_build_object('domains', to_jsonb(domains)), 'changed', topic, true);
exception when others then
	-- A message that can't be sent must never stop the change itself.
	null;
end;
$$;

revoke all on function public.tell_changed(text, text[]) from public, anon, authenticated;

-- One trigger function for every table: its arguments are the domains that changed, and the
-- row (old or new) says whose. Rows are read as JSON so one function suits every table.
create or replace function public.broadcast_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	changed jsonb := to_jsonb(coalesce(new, old));
	domains text[] := tg_argv;
	home uuid;
	other_home uuid;
begin
	case tg_table_name
		when 'list_items' then
			select household_id into home from public.lists where id = (changed ->> 'list_id')::uuid;
		when 'expenses', 'settlements', 'recurring_expenses', 'expense_shares' then
			select household_id into home from public.expense_groups
			where id = (changed ->> 'group_id')::uuid;
		when 'feed_replies', 'feed_reactions' then
			select household_id into home from public.feed_posts where id = (changed ->> 'post_id')::uuid;
		when 'plan_invites' then
			-- The invited home and the home whose plan it is.
			home := (changed ->> 'household_id')::uuid;
			select household_id into other_home from public.plans where id = (changed ->> 'plan_id')::uuid;
		when 'postcards' then
			home := (changed ->> 'to_household')::uuid;
		when 'notifications' then
			perform public.tell_changed('profile:' || (changed ->> 'profile_id'), domains);
			return null;
		when 'friend_requests' then
			perform public.tell_changed('profile:' || (changed ->> 'to_profile'), domains);
			perform public.tell_changed('profile:' || (changed ->> 'from_profile'), domains);
			return null;
		else
			home := (changed ->> 'household_id')::uuid;
	end case;
	perform public.tell_changed('household:' || home::text, domains);
	if other_home is not null and other_home is distinct from home then
		perform public.tell_changed('household:' || other_home::text, domains);
	end if;
	return null;
end;
$$;

revoke all on function public.broadcast_change() from public, anon, authenticated;

-- Which tables tell which domains (src/lib/data/domains.ts names them on the phone).
do $$
declare
	entry record;
begin
	for entry in
		select * from (values
			('tasks', array['tasks', 'scores']),
			('lists', array['lists']),
			('list_items', array['lists']),
			('plans', array['plans']),
			('plan_invites', array['plans']),
			('expense_groups', array['money']),
			('expenses', array['money']),
			('expense_shares', array['money']),
			('settlements', array['money']),
			('recurring_expenses', array['money']),
			('feed_posts', array['feed']),
			('feed_replies', array['feed']),
			('feed_reactions', array['feed']),
			('postcards', array['feed', 'people']),
			('home_notes', array['notes']),
			('home_note_photos', array['notes']),
			('recipes', array['recipes']),
			('recipe_ratings', array['recipes']),
			('notifications', array['notifications']),
			('friend_requests', array['people'])
		) as t(name, domains)
	loop
		execute format('drop trigger if exists broadcast_change on public.%I', entry.name);
		execute format(
			'create trigger broadcast_change after insert or update or delete on public.%I '
			'for each row execute function public.broadcast_change(%s)',
			entry.name,
			(select string_agg(quote_literal(d), ', ') from unnest(entry.domains) as d)
		);
	end loop;
end;
$$;

-- Listening: a home's channel for its members, your own channel for you. Broadcast only.
drop policy if exists "Members hear their home's changes" on realtime.messages;
create policy "Members hear their home's changes"
on realtime.messages
for select
to authenticated
using (
	realtime.messages.extension = 'broadcast'
	and (
		(
			split_part((select realtime.topic()), ':', 1) = 'household'
			and public.is_household_member(nullif(split_part((select realtime.topic()), ':', 2), '')::uuid)
		)
		or (select realtime.topic()) = 'profile:' || (select auth.uid())::text
	)
);
