-- Bin Chicken challenge postcards.
--
-- A challenge is a way in to the sender's picnic: the same day, the same place, the same food, and
-- three goes of your own at beating their best. Everyone in the home it was sent to can have a
-- try. Challenge goes earn stamps, but they're nothing to do with the day's three at home: they
-- don't count there, and there's no hurry (last week's picnic is still last week's picnic).
--
--   bin_chicken_stamp_postcard(card)  puts your best go today on a postcard you've just sent
--   bin_chicken_answer(card)          starts a go at the picnic on a postcard
--   bin_chicken_answers(cards)        how it went: yours, or on one you sent, your friend's

-- The postcard a go was an answer to. Not a foreign key: when the postcard's taken down the go
-- must neither go with it (a stamp was earned) nor turn into one of the day's own.
alter table public.bin_chicken_goes add column challenge uuid;
alter table public.bin_chicken_goes
	drop constraint bin_chicken_goes_profile_id_game_date_go_number_key;
create unique index bin_chicken_goes_day on public.bin_chicken_goes (profile_id, game_date, go_number)
	where challenge is null;
create unique index bin_chicken_goes_challenge on public.bin_chicken_goes (challenge, profile_id, go_number)
	where challenge is not null;

-- As before (20261231000400_bin_chicken.sql), leaving challenges out of the day.
create or replace function public.bin_chicken_standings(home uuid, day date)
returns table (profile_id uuid, best integer, goes integer, reached_at timestamptz)
language sql
stable
set search_path = ''
as $$
	select g.profile_id,
		coalesce(max(g.dollars), 0) as best,
		count(*)::integer as goes,
		(array_agg(g.finished_at order by g.dollars desc nulls last, g.finished_at))[1] as reached_at
	from public.bin_chicken_goes g
	join public.household_members m on m.household_id = home and m.profile_id = g.profile_id
	where g.household_id = home and g.game_date = day and g.challenge is null
	group by g.profile_id
	order by 2 desc, 4 nulls last, 1;
$$;

create or replace function public.bin_chicken_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	home uuid;
	today date := public.bin_chicken_day();
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select h.home into home from public.mahjong_home(player) h;
	return jsonb_build_object(
		'date', today,
		'home', home is not null,
		'picked', (select jsonb_build_object('place', p.place, 'by', p.picked_by)
			from public.bin_chicken_picks p where p.household_id = home and p.game_date = today),
		'tomorrow', (select jsonb_build_object('place', p.place, 'by', p.picked_by)
			from public.bin_chicken_picks p where p.household_id = home and p.game_date = today + 1),
		'goes', coalesce((select jsonb_agg(public.bin_chicken_go_json(g) order by g.go_number)
			from public.bin_chicken_goes g where g.profile_id = player and g.game_date = today and g.challenge is null), '[]'),
		'standings', coalesce((select jsonb_agg(
				jsonb_build_object('id', s.profile_id, 'best', s.best, 'goes', s.goes) order by s.ordinality)
			from public.bin_chicken_standings(home, today) with ordinality s), '[]'),
		-- The best score at each place. A stamp's worth that much.
		'stamps', coalesce((select jsonb_object_agg(x.place, x.best) from (
				select g.place, max(g.dollars) as best from public.bin_chicken_goes g
				where g.profile_id = player and g.finished_at is not null group by g.place
			) x), '{}')
	);
end;
$$;

create or replace function public.bin_chicken_start(for_date date, at_place text, in_turn text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	home uuid;
	today date := public.bin_chicken_day();
	picked text;
	had integer;
	g public.bin_chicken_goes;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	if for_date <> today then raise exception 'There’s a new picnic' using errcode = 'P0002'; end if;
	select h.home into home from public.mahjong_home(player) h;
	select p.place into picked from public.bin_chicken_picks p
		where p.household_id = home and p.game_date = today;
	if at_place is distinct from coalesce(picked, in_turn) then
		raise exception 'The picnic’s somewhere else' using errcode = 'P0002';
	end if;

	perform pg_advisory_xact_lock(hashtextextended('bin-chicken:' || player, 0));
	select count(*) into had from public.bin_chicken_goes 
		where profile_id = player and game_date = today and challenge is null;
	if had >= 3 then raise exception 'That’s your three for today' using errcode = 'P0002'; end if;
	insert into public.bin_chicken_goes (profile_id, household_id, game_date, place, go_number, started_at)
		values (player, home, today, at_place, had + 1, public.mahjong_now())
		returning * into g;
	return public.bin_chicken_go_json(g);
end;
$$;

create or replace function public.bin_chicken_finish(
	go uuid, played integer, in_the_bin integer, best_trip integer, trip_kinds text[], still_on integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	today date := public.bin_chicken_day();
	moment timestamptz := public.mahjong_now();
	g public.bin_chicken_goes;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into g from public.bin_chicken_goes where id = go and profile_id = player for update;
	if not found then raise exception 'That go isn’t yours' using errcode = 'P0002'; end if;
	if g.finished_at is not null then return public.bin_chicken_status(); end if;
	-- By when it was started: a challenge's picnic can be any day's.
	if ((g.started_at - interval '2 hours') at time zone 'Australia/Sydney')::date < today - 1 then raise exception 'That go was too long ago' using errcode = 'P0002'; end if;

	if played is null or played not between 0 and 30
		or in_the_bin is null or in_the_bin < 0
		-- Two seconds' grace for the start's own trip here.
		or moment < g.started_at + make_interval(secs => played - 2)
		-- The same line the app draws (mostIn, picnic.ts): several times what a good go manages.
		or in_the_bin > 150 + 25 * played
		or (in_the_bin > 0) <> (coalesce(best_trip, 0) > 0)
		or coalesce(best_trip, 0) > in_the_bin
	then
		raise exception 'Nobody’s that quick' using errcode = '22023';
	end if;

	-- One finish at a time in a home, so the pick below goes by everyone's scores.
	perform pg_advisory_xact_lock(hashtextextended('bin-chicken-home:' || coalesce(g.household_id, player), 0));
	update public.bin_chicken_goes set
		finished_at = moment, seconds = played, dollars = in_the_bin,
		best_dollars = best_trip, best_kinds = trip_kinds, left_over = still_on
		where id = go;

	-- Beaten: whoever picked tomorrow's place no longer gets to.
	if g.game_date = today and g.household_id is not null and g.challenge is null then
		delete from public.bin_chicken_picks p
			where p.household_id = g.household_id and p.game_date = today + 1
				and p.picked_by is distinct from public.bin_chicken_leader(g.household_id, today);
	end if;
	return public.bin_chicken_status();
end;
$$;

-- The postcard ----------------------------------------------------------------------------------

alter table public.postcards
	add column binchicken jsonb check (
		binchicken is null
		or (jsonb_typeof(binchicken) = 'object' and octet_length(binchicken::text) <= 1200)
	);

create function public.guard_postcard_binchicken()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
	if current_user in ('anon', 'authenticated') and (
		(tg_op = 'INSERT' and new.binchicken is not null)
		or (tg_op = 'UPDATE' and new.binchicken is distinct from old.binchicken)
	) then
		raise exception 'Only the game can put a picnic on a postcard.' using errcode = '42501';
	end if;
	return new;
end;
$$;

create trigger postcards_guard_binchicken
	before insert or update on public.postcards
	for each row execute function public.guard_postcard_binchicken();

-- Your best go today, once you've had all three: a postcard can't be sent and then beaten.
create function public.bin_chicken_stamp_postcard(card uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	stamp jsonb;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	if (select count(*) from public.bin_chicken_goes g where g.profile_id = player
		and g.game_date = public.bin_chicken_day() and g.challenge is null) < 3
	then
		raise exception 'Have your three goes first' using errcode = 'P0002';
	end if;
	select jsonb_build_object('date', g.game_date, 'place', g.place, 'dollars', g.dollars,
			'best', jsonb_build_object('dollars', g.best_dollars, 'kinds', to_jsonb(g.best_kinds)))
		into stamp
		from public.bin_chicken_goes g
		where g.profile_id = player and g.game_date = public.bin_chicken_day()
			and g.challenge is null and g.dollars > 0
		order by g.dollars desc, g.finished_at limit 1;
	if stamp is null then
		raise exception 'Get something in the bin first' using errcode = 'P0002';
	end if;
	update public.postcards set binchicken = stamp
		where id = card and from_profile = player
			and binchicken is null and baoyu is null and letterbox is null
			and created_at > now() - interval '10 minutes';
	if not found then raise exception 'That postcard can’t take a picnic' using errcode = 'P0002'; end if;
	return stamp;
end;
$$;

-- Starts a go at the picnic on a postcard sent to your home. It's finished like any other
-- (bin_chicken_finish).
create function public.bin_chicken_answer(card uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	post record;
	had integer;
	g public.bin_chicken_goes;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select p.binchicken, p.to_household into post from public.postcards p
		where p.id = card and p.binchicken is not null
			and p.from_profile is distinct from player
			and exists (select 1 from public.household_members m
				where m.household_id = p.to_household and m.profile_id = player);
	if not found then raise exception 'That picnic’s been packed up' using errcode = 'P0002'; end if;

	perform pg_advisory_xact_lock(hashtextextended('bin-chicken:' || player, 0));
	select count(*) into had from public.bin_chicken_goes where profile_id = player and challenge = card;
	if had >= 3 then raise exception 'That’s your three goes at this one' using errcode = 'P0002'; end if;
	insert into public.bin_chicken_goes
			(profile_id, household_id, game_date, place, go_number, started_at, challenge)
		values (player, post.to_household, (post.binchicken ->> 'date')::date, post.binchicken ->> 'place',
			had + 1, public.mahjong_now(), card)
		returning * into g;
	return public.bin_chicken_go_json(g);
end;
$$;

-- How challenges went. On one sent to your home, your own goes; on one you sent, those of the
-- friend you sent it to (not whoever they live with).
create function public.bin_chicken_answers(cards uuid[])
returns table (card uuid, best integer, goes integer)
language sql
stable
security definer
set search_path = ''
as $$
	select p.id, coalesce(max(g.dollars), 0), count(*)::integer
	from public.postcards p
	join public.bin_chicken_goes g on g.challenge = p.id
	where p.id = any (cards[1:200])
		and p.binchicken is not null
		and case when p.from_profile = auth.uid() then g.profile_id = p.to_profile
			else g.profile_id = auth.uid() end
	group by p.id;
$$;

-- Tells whoever sent it how their friend went, once the friend's had all three: "180:210" is theirs
-- then the sender's (features/notifications/describe.ts words it).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
	kind in (
		'friend_request', 'friend_accepted',
		'postcard', 'postcard_reply', 'postcard_reaction', 'postcard_answer',
		'feed_post', 'feed_reply', 'feed_reaction',
		'plan_invite', 'plan_response', 'plan_calendar_stopped',
		'expense', 'settlement',
		'task_assigned'
	)
);

create function public.notify_bin_chicken_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	post public.postcards;
	best integer;
begin
	select * into post from public.postcards where id = new.challenge and to_profile = new.profile_id;
	if post.id is null then return new; end if;
	select max(g.dollars) into best from public.bin_chicken_goes g
		where g.challenge = new.challenge and g.profile_id = new.profile_id;
	perform public.notify(
		post.from_profile, 'postcard_answer', new.profile_id, post.id::text,
		'/postcards/' || post.id::text, '', best || ':' || (post.binchicken ->> 'dollars')
	);
	return new;
end;
$$;

create trigger bin_chicken_goes_notify
	after update of finished_at on public.bin_chicken_goes
	for each row
	when (new.challenge is not null and new.go_number = 3
		and old.finished_at is null and new.finished_at is not null)
	execute function public.notify_bin_chicken_answer();

revoke all on function public.bin_chicken_stamp_postcard(uuid), public.bin_chicken_answer(uuid),
	public.bin_chicken_answers(uuid[]) from public, anon;
grant execute on function public.bin_chicken_stamp_postcard(uuid), public.bin_chicken_answer(uuid),
	public.bin_chicken_answers(uuid[]) to authenticated;
-- These are for their triggers only.
revoke all on function public.guard_postcard_binchicken(), public.notify_bin_chicken_answer()
	from public, anon, authenticated;
