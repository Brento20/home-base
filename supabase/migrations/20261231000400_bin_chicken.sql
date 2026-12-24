-- Bin Chicken's scores (src/lib/features/binchicken).
--
-- Three thirty-second goes a day for each person, the best one counting, and whoever's in front
-- at home picks where tomorrow's picnic is. The day turns over at 2am in Sydney, like
-- Letterbox's word (puzzleDay in features/letterbox/game.ts), so everyone's picnic changes at once.
--
--   bin_chicken_status()     today: where it is, your goes, how everyone at home is going, stamps
--   bin_chicken_start(...)   uses up one of the three, as it begins
--   bin_chicken_finish(...)  what got to the bin
--   bin_chicken_pick(...)    where tomorrow is, if you're in front
--
-- The game runs on the phone, so a score is what the phone says it was. What can be checked is:
-- no more than three goes, each of them started here and taking as long as it says, and nothing
-- worth more than there's time to steal. Phones read their own rows and write none.
--
-- Which place it is when nobody's picked is worked out by the app from the date (picnic.ts), so
-- the place comes in from the server and only its shape is checked here: a new place needs no
-- migration.

create table public.bin_chicken_goes (
	id uuid primary key default gen_random_uuid(),
	profile_id uuid not null references public.profiles (id) on delete cascade,
	household_id uuid references public.households (id) on delete set null,
	game_date date not null,
	place text not null check (place ~ '^[a-z]{2,20}$'),
	go_number smallint not null check (go_number between 1 and 3),
	started_at timestamptz not null default now(),
	-- All null until it's over. A phone that died mid-go leaves them that way, and that go is spent.
	finished_at timestamptz,
	seconds smallint check (seconds between 0 and 30),
	dollars integer check (dollars between 0 and 900),
	best_dollars integer check (best_dollars between 0 and 900),
	best_kinds text[] check (cardinality(best_kinds) <= 60 and octet_length(array_to_string(best_kinds, ',')) <= 900),
	left_over smallint check (left_over between 0 and 60),
	unique (profile_id, game_date, go_number)
);
create index bin_chicken_goes_home_day on public.bin_chicken_goes (household_id, game_date);

-- Where a home's picnic is on a day, when somebody won the right to say.
create table public.bin_chicken_picks (
	household_id uuid not null references public.households (id) on delete cascade,
	game_date date not null,
	place text not null check (place ~ '^[a-z]{2,20}$'),
	picked_by uuid references public.profiles (id) on delete set null,
	picked_at timestamptz not null default now(),
	primary key (household_id, game_date)
);

alter table public.bin_chicken_goes enable row level security;
alter table public.bin_chicken_picks enable row level security;
revoke all on public.bin_chicken_goes, public.bin_chicken_picks from anon, authenticated;
grant select on public.bin_chicken_goes, public.bin_chicken_picks to authenticated;

create policy "You see your own Bin Chicken goes"
	on public.bin_chicken_goes for select
	to authenticated
	using (profile_id = (select auth.uid()));

create policy "Your home sees where its picnics are"
	on public.bin_chicken_picks for select
	to authenticated
	using (public.is_household_member(household_id));

-- Which day's picnic it is: Sydney's date, counting from 2am. Two hours are taken off the moment
-- itself, not the clock, exactly as puzzleDay does, so the two agree when the clocks change.
create function public.bin_chicken_day()
returns date
language sql
stable
set search_path = ''
as $$
	select ((public.mahjong_now() - interval '2 hours') at time zone 'Australia/Sydney')::date;
$$;

-- How everyone in a home has gone on a day, the one in front first. First to a score keeps it.
create function public.bin_chicken_standings(home uuid, day date)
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
	where g.household_id = home and g.game_date = day
	group by g.profile_id
	order by 2 desc, 4 nulls last, 1;
$$;

-- Who's in front, if anyone has anything in the bin.
create function public.bin_chicken_leader(home uuid, day date)
returns uuid
language sql
stable
set search_path = ''
as $$
	select s.profile_id from public.bin_chicken_standings(home, day) with ordinality s
	where s.best > 0
	order by s.ordinality limit 1;
$$;

create function public.bin_chicken_go_json(g public.bin_chicken_goes)
returns jsonb
language sql
immutable
set search_path = ''
as $$
	select jsonb_build_object(
		'id', g.id, 'date', g.game_date, 'place', g.place, 'number', g.go_number,
		'finished', g.finished_at is not null,
		'dollars', coalesce(g.dollars, 0),
		'best', case when g.best_dollars is null then null
			else jsonb_build_object('dollars', g.best_dollars, 'kinds', to_jsonb(g.best_kinds)) end,
		'left', coalesce(g.left_over, 0)
	);
$$;

create function public.bin_chicken_status()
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
			from public.bin_chicken_goes g where g.profile_id = player and g.game_date = today), '[]'),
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

-- Begins the next go. `for_date` and `at_place` are the picnic the phone has out: if it's gone
-- 2am, or that isn't the place that was picked, it hasn't got today's. `in_turn` is where it is
-- when nobody's picked, from the app's server.
create function public.bin_chicken_start(for_date date, at_place text, in_turn text)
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
	select count(*) into had from public.bin_chicken_goes where profile_id = player and game_date = today;
	if had >= 3 then raise exception 'That’s your three for today' using errcode = 'P0002'; end if;
	insert into public.bin_chicken_goes (profile_id, household_id, game_date, place, go_number, started_at)
		values (player, home, today, at_place, had + 1, public.mahjong_now())
		returning * into g;
	return public.bin_chicken_go_json(g);
end;
$$;

-- What got to the bin. Asking twice (a lost answer) changes nothing. A go can come in late, from a
-- phone that lost its connection, until the end of the next day.
create function public.bin_chicken_finish(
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
	if g.game_date < today - 1 then raise exception 'That go was too long ago' using errcode = 'P0002'; end if;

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
	if g.game_date = today and g.household_id is not null then
		delete from public.bin_chicken_picks p
			where p.household_id = g.household_id and p.game_date = today + 1
				and p.picked_by is distinct from public.bin_chicken_leader(g.household_id, today);
	end if;
	return public.bin_chicken_status();
end;
$$;

create function public.bin_chicken_pick(for_date date, at_place text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	home uuid;
	today date := public.bin_chicken_day();
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	if for_date <> today + 1 then raise exception 'There’s a new picnic' using errcode = 'P0002'; end if;
	if to_char(for_date, 'MM-DD') = '12-31' then
		raise exception 'Everyone’s at the harbour for New Year’s Eve' using errcode = 'P0002';
	end if;
	select h.home into home from public.mahjong_home(player) h;
	if home is null then raise exception 'Picking is for homes' using errcode = 'P0002'; end if;
	perform pg_advisory_xact_lock(hashtextextended('bin-chicken-home:' || home, 0));
	if public.bin_chicken_leader(home, today) is distinct from player then
		raise exception 'You’ve been beaten, so it’s not your pick any more' using errcode = 'P0002';
	end if;
	insert into public.bin_chicken_picks (household_id, game_date, place, picked_by, picked_at)
		values (home, for_date, at_place, player, public.mahjong_now())
		on conflict (household_id, game_date)
		do update set place = excluded.place, picked_by = excluded.picked_by, picked_at = excluded.picked_at;
	return public.bin_chicken_status();
end;
$$;

revoke all on function public.bin_chicken_status(), public.bin_chicken_start(date, text, text),
	public.bin_chicken_finish(uuid, integer, integer, integer, text[], integer),
	public.bin_chicken_pick(date, text) from public, anon;
grant execute on function public.bin_chicken_status(), public.bin_chicken_start(date, text, text),
	public.bin_chicken_finish(uuid, integer, integer, integer, text[], integer),
	public.bin_chicken_pick(date, text) to authenticated;
-- The helpers are only for the functions above.
revoke all on function public.bin_chicken_day(), public.bin_chicken_standings(uuid, date),
	public.bin_chicken_leader(uuid, date), public.bin_chicken_go_json(public.bin_chicken_goes)
	from public, anon, authenticated;

-- A go or a pick shows on everyone's phone at home straight away.
create trigger broadcast_change after insert or update or delete on public.bin_chicken_goes
	for each row execute function public.broadcast_change('binchicken');
create trigger broadcast_change after insert or update or delete on public.bin_chicken_picks
	for each row execute function public.broadcast_change('binchicken');
