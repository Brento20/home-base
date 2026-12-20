-- Baoyu: who's played today.
--
-- Everyone you live with and your friends see that you've finished your day's game, and when.
-- Nothing else: not your tile, your flips or your collection, which stay yours alone (the tables'
-- policies are unchanged). "Today" is each person's own game day, from their own home's time zone,
-- so a friend in Perth has played "today" by Perth's 2am, not Sydney's.

create function public.mahjong_players_today()
returns table (profile_id uuid, finished_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
	with me as (select (select auth.uid()) as id),
	people as (
		select other.profile_id as id
		from public.household_members mine
		join public.household_members other on other.household_id = mine.household_id
		where mine.profile_id = (select id from me) and other.profile_id <> (select id from me)
		union
		select case when f.profile_a = (select id from me) then f.profile_b else f.profile_a end
		from public.friendships f
		where (select id from me) in (f.profile_a, f.profile_b)
	)
	select s.profile_id, s.completed_at
	from people p
	cross join lateral public.mahjong_home(p.id) h
	join public.mahjong_sessions s
		on s.profile_id = p.id
		and s.game_date = public.mahjong_game_date(h.zone, public.mahjong_now())
		and s.completed_at is not null
	where (select id from me) is not null
	order by s.completed_at;
$$;

revoke all on function public.mahjong_players_today() from public, anon;
grant execute on function public.mahjong_players_today() to authenticated;
