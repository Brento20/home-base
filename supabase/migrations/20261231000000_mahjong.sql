-- Mahjong and The Jade Cabinet (src/lib/features/mahjong).
--
-- One three-round memory game per player per day. Finishing it earns one treasure, drawn at random
-- from the 42 tiles that player hasn't collected yet. A new game opens at 2am in the household's
-- time zone (households.time_zone). Everything that decides what you're owed runs here, on the
-- database's clock, in functions a phone can call but not get around:
--
--   mahjong_status()          what to show: today's game, its treasure, the next opening
--   mahjong_start()           create or return today's one game (two tabs get the same one)
--   mahjong_save(...)         keep the exact board, round and flips as you play
--   mahjong_complete(...)     finish, and draw the treasure (never redrawn once given)
--   mahjong_reveal(...)       the treasure has been turned over
--   mahjong_retire(...)       give up yesterday's unfinished board to play today's
--
-- Phones read their own rows; they never write the tables directly.

-- The 42 tiles, by The Jade Cabinet's ids (src/lib/features/mahjong/jade-cabinet.json).
create function public.mahjong_tile_ids()
returns text[]
language sql
immutable
set search_path = ''
as $$
	select array[
		'season-spring', 'season-summer', 'season-autumn', 'season-winter',
		'flower-plum-blossom', 'flower-orchid', 'flower-chrysanthemum', 'flower-bamboo',
		'wind-east', 'wind-south', 'wind-west', 'wind-north',
		'dragon-red', 'dragon-green', 'dragon-white',
		'characters-1', 'characters-2', 'characters-3', 'characters-4', 'characters-5', 'characters-6', 'characters-7', 'characters-8', 'characters-9',
		'circles-1', 'circles-2', 'circles-3', 'circles-4', 'circles-5', 'circles-6', 'circles-7', 'circles-8', 'circles-9',
		'bamboo-1', 'bamboo-2', 'bamboo-3', 'bamboo-4', 'bamboo-5', 'bamboo-6', 'bamboo-7', 'bamboo-8', 'bamboo-9'
	];
$$;

-- The database's clock. Tests run as postgres and may set mahjong.clock to travel in time;
-- requests from the app (session user authenticator) always get the real time.
create function public.mahjong_now()
returns timestamptz
language sql
stable
set search_path = ''
as $$
	select case
		when session_user = 'postgres' and coalesce(current_setting('mahjong.clock', true), '') <> ''
			then current_setting('mahjong.clock', true)::timestamptz
		else now()
	end;
$$;

-- 2am on a local calendar day, as an instant. On the night the clocks go forward there is no 2am,
-- and Postgres gives the first moment after the gap (3am daylight time). On the night they go back
-- 2am happens twice; this takes the first, so there's never a second reset.
create function public.mahjong_opening(zone text, local_day date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
	select case
		when ((c - interval '1 hour') at time zone zone) = (local_day + time '02:00') then c - interval '1 hour'
		else c
	end
	from (select (local_day + time '02:00') at time zone zone as c) as candidate;
$$;

-- The game a moment belongs to: before 2am it's still the previous day's game.
create function public.mahjong_game_date(zone text, moment timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
	select case
		when moment < public.mahjong_opening(zone, (moment at time zone zone)::date) then (moment at time zone zone)::date - 1
		else (moment at time zone zone)::date
	end;
$$;

-- When the next game opens: the next calendar day's 2am, never "plus 24 hours".
create function public.mahjong_next_opening(zone text, moment timestamptz)
returns timestamptz
language sql
stable
set search_path = ''
as $$
	select public.mahjong_opening(zone, public.mahjong_game_date(zone, moment) + 1);
$$;

create table public.mahjong_sessions (
	id uuid primary key default gen_random_uuid(),
	profile_id uuid not null references public.profiles (id) on delete cascade,
	household_id uuid references public.households (id) on delete set null,
	game_date date not null,
	status text not null default 'playing' check (status in ('playing', 'complete', 'retired')),
	round smallint not null default 1 check (round between 1 and 3),
	flips integer not null default 0 check (flips between 0 and 99999),
	-- The exact table as left: layout, matched pairs, the tile turned over. Shaped by the app.
	board jsonb check (board is null or (jsonb_typeof(board) = 'object' and octet_length(board::text) <= 12000)),
	started_at timestamptz not null default now(),
	updated_at timestamptz not null default now(),
	completed_at timestamptz,
	unique (profile_id, game_date)
);

create table public.mahjong_awards (
	session_id uuid primary key references public.mahjong_sessions (id) on delete cascade,
	profile_id uuid not null references public.profiles (id) on delete cascade,
	household_id uuid references public.households (id) on delete set null,
	game_date date not null,
	tile_id text not null check (tile_id = any (public.mahjong_tile_ids())),
	-- 'new' adds to the collection; once all 42 are in, each day features a 'familiar' one.
	kind text not null check (kind in ('new', 'familiar')),
	awarded_at timestamptz not null default now(),
	revealed_at timestamptz
);

-- A tile joins a collection once.
create unique index mahjong_awards_collected on public.mahjong_awards (profile_id, tile_id) where kind = 'new';
create index mahjong_awards_household_day on public.mahjong_awards (household_id, game_date);

alter table public.mahjong_sessions enable row level security;
alter table public.mahjong_awards enable row level security;
revoke all on public.mahjong_sessions, public.mahjong_awards from anon, authenticated;
grant select on public.mahjong_sessions, public.mahjong_awards to authenticated;

create policy "You see your own Mahjong games"
	on public.mahjong_sessions for select
	to authenticated
	using (profile_id = (select auth.uid()));

create policy "You see your own Jade Cabinet"
	on public.mahjong_awards for select
	to authenticated
	using (profile_id = (select auth.uid()));

-- Your home and its time zone (Sydney if you're not in one yet).
create function public.mahjong_home(player uuid, out home uuid, out zone text)
language sql
stable
set search_path = ''
as $$
	select
		(select m.household_id from public.household_members m where m.profile_id = player order by m.joined_at limit 1),
		coalesce(
			(select h.time_zone from public.household_members m join public.households h on h.id = m.household_id
				where m.profile_id = player order by m.joined_at limit 1),
			'Australia/Sydney'
		);
$$;

create function public.mahjong_session_json(s public.mahjong_sessions)
returns jsonb
language sql
stable
set search_path = ''
as $$
	select case when s.id is null then null else jsonb_build_object(
		'id', s.id, 'gameDate', s.game_date, 'status', s.status, 'round', s.round, 'flips', s.flips,
		'board', s.board, 'startedAt', s.started_at, 'completedAt', s.completed_at
	) end;
$$;

create function public.mahjong_award_json(a public.mahjong_awards)
returns jsonb
language sql
stable
set search_path = ''
as $$
	select case when a.session_id is null then null else jsonb_build_object(
		'sessionId', a.session_id, 'gameDate', a.game_date, 'tileId', a.tile_id, 'kind', a.kind,
		'awardedAt', a.awarded_at, 'revealedAt', a.revealed_at
	) end;
$$;

create function public.mahjong_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
	moment timestamptz := public.mahjong_now();
	today date;
	s public.mahjong_sessions;
	older public.mahjong_sessions;
	a public.mahjong_awards;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into h from public.mahjong_home(player);
	today := public.mahjong_game_date(h.zone, moment);
	select * into s from public.mahjong_sessions where profile_id = player and game_date = today;
	select * into a from public.mahjong_awards where session_id = s.id;
	-- yesterday's game, if it's still on the table: it can be finished under its own date
	select * into older from public.mahjong_sessions
		where profile_id = player and game_date = today - 1 and status = 'playing';
	return jsonb_build_object(
		'now', moment,
		'zone', h.zone,
		'gameDate', today,
		'nextOpening', public.mahjong_next_opening(h.zone, moment),
		'session', public.mahjong_session_json(s),
		'award', public.mahjong_award_json(a),
		'olderSession', public.mahjong_session_json(older),
		'collected', (select count(*) from public.mahjong_awards where profile_id = player and kind = 'new'),
		'unseen', coalesce((select jsonb_agg(public.mahjong_award_json(u) order by u.awarded_at)
			from public.mahjong_awards u where u.profile_id = player and u.revealed_at is null), '[]'::jsonb)
	);
end;
$$;

-- Create today's game, or return it if it exists: two tabs, two devices or a double tap all land
-- on the same one. Only an intentional Play calls this.
create function public.mahjong_start()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
	today date;
	s public.mahjong_sessions;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into h from public.mahjong_home(player);
	today := public.mahjong_game_date(h.zone, public.mahjong_now());
	insert into public.mahjong_sessions (profile_id, household_id, game_date)
		values (player, h.home, today)
		on conflict (profile_id, game_date) do nothing;
	select * into s from public.mahjong_sessions where profile_id = player and game_date = today;
	return public.mahjong_session_json(s);
end;
$$;

-- Keep the table as it is: today's game, or yesterday's if it's still being played.
create function public.mahjong_save(game uuid, at_round integer, flip_count integer, table_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
	today date;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into h from public.mahjong_home(player);
	today := public.mahjong_game_date(h.zone, public.mahjong_now());
	update public.mahjong_sessions
		set round = at_round, flips = flip_count, board = table_state, updated_at = now()
		where id = game and profile_id = player and status = 'playing'
			and game_date >= today - 1
			and flip_count >= flips;   -- a late, out-of-order save never winds the count back
	if not found then
		raise exception 'That game can''t be saved' using errcode = 'P0002';
	end if;
end;
$$;

-- Finish a game and draw its treasure, all in one transaction.
--   1. Games are serialised per household and game date, and the player's collection is locked,
--      so two people finishing at once can't both take the same tile.
--   2. The pool is what this player hasn't collected; once they have all 42, any tile but the
--      last one featured.
--   3. Tiles already drawn by others in the household for this game date are left out, unless
--      that would leave nothing (your own progress comes first).
--   4. One is drawn at random, saved, then returned. A game that already has a treasure returns
--      it unchanged: a lost response and a retry never redraw.
create function public.mahjong_complete(game uuid, flip_count integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
	today date;
	s public.mahjong_sessions;
	a public.mahjong_awards;
	pool text[];
	narrowed text[];
	award_kind text := 'new';
	pick text;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into s from public.mahjong_sessions where id = game and profile_id = player for update;
	if not found then raise exception 'That game isn''t yours' using errcode = 'P0002'; end if;

	select * into a from public.mahjong_awards where session_id = s.id;
	if found then
		return public.mahjong_award_json(a) || jsonb_build_object('flips', s.flips,
			'collected', (select count(*) from public.mahjong_awards where profile_id = player and kind = 'new'));
	end if;

	if s.status <> 'playing' then raise exception 'That game is over' using errcode = 'P0002'; end if;
	select * into h from public.mahjong_home(player);
	today := public.mahjong_game_date(h.zone, public.mahjong_now());
	if s.game_date < today - 1 then raise exception 'That game is too old to finish' using errcode = 'P0002'; end if;
	-- three rounds of six pairs can't take fewer than 36 flips
	if flip_count < 36 then raise exception 'That game isn''t finished' using errcode = '22023'; end if;

	perform pg_advisory_xact_lock(hashtextextended('mahjong-day:' || coalesce(s.household_id::text, player::text) || ':' || s.game_date, 0));
	perform pg_advisory_xact_lock(hashtextextended('mahjong-player:' || player, 0));

	select array_agg(t order by t) into pool
		from unnest(public.mahjong_tile_ids()) as t
		where t not in (select x.tile_id from public.mahjong_awards x where x.profile_id = player and x.kind = 'new');
	if pool is null then
		award_kind := 'familiar';
		select array_agg(t order by t) into pool
			from unnest(public.mahjong_tile_ids()) as t
			where t is distinct from (select x.tile_id from public.mahjong_awards x
				where x.profile_id = player and x.kind = 'familiar' order by x.awarded_at desc limit 1);
	end if;

	if s.household_id is not null then
		select array_agg(t order by t) into narrowed
			from unnest(pool) as t
			where t not in (select x.tile_id from public.mahjong_awards x
				where x.household_id = s.household_id and x.game_date = s.game_date and x.profile_id <> player);
		if narrowed is not null then pool := narrowed; end if;
	end if;

	pick := pool[1 + floor(random() * cardinality(pool))::integer];

	update public.mahjong_sessions
		set status = 'complete', flips = greatest(flips, flip_count), completed_at = now(), updated_at = now(), board = null
		where id = s.id
		returning * into s;
	insert into public.mahjong_awards (session_id, profile_id, household_id, game_date, tile_id, kind)
		values (s.id, player, s.household_id, s.game_date, pick, award_kind)
		returning * into a;

	return public.mahjong_award_json(a) || jsonb_build_object('flips', s.flips,
		'collected', (select count(*) from public.mahjong_awards where profile_id = player and kind = 'new'));
end;
$$;

create function public.mahjong_reveal(game uuid)
returns void
language sql
security definer
set search_path = ''
as $$
	update public.mahjong_awards
		set revealed_at = coalesce(revealed_at, now())
		where session_id = game and profile_id = auth.uid();
$$;

-- Give up an unfinished game from an earlier day, to play today's. Today's game can't be retired.
create function public.mahjong_retire(game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into h from public.mahjong_home(player);
	update public.mahjong_sessions
		set status = 'retired', updated_at = now()
		where id = game and profile_id = player and status = 'playing'
			and game_date < public.mahjong_game_date(h.zone, public.mahjong_now());
end;
$$;

revoke all on function public.mahjong_status(), public.mahjong_start(), public.mahjong_save(uuid, integer, integer, jsonb),
	public.mahjong_complete(uuid, integer), public.mahjong_reveal(uuid), public.mahjong_retire(uuid) from public, anon;
grant execute on function public.mahjong_status(), public.mahjong_start(), public.mahjong_save(uuid, integer, integer, jsonb),
	public.mahjong_complete(uuid, integer), public.mahjong_reveal(uuid), public.mahjong_retire(uuid) to authenticated;
-- The helpers are only for the functions above.
revoke all on function public.mahjong_home(uuid), public.mahjong_session_json(public.mahjong_sessions),
	public.mahjong_award_json(public.mahjong_awards) from public, anon, authenticated;
