-- Bin Chicken's stamps are postmarked with the day you first played there. The status as before
-- (20261231000500_bin_chicken_challenges.sql), with those days added as `stamped`.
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
			) x), '{}'),
		-- The day you first played there, by the clock: a challenge's picnic can be days older.
		'stamped', coalesce((select jsonb_object_agg(x.place, x.first_day) from (
				select g.place,
					min(((g.started_at - interval '2 hours') at time zone 'Australia/Sydney')::date) as first_day
				from public.bin_chicken_goes g
				where g.profile_id = player and g.finished_at is not null group by g.place
			) x), '{}')
	);
end;
$$;
