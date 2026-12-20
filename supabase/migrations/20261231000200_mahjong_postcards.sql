-- Baoyu challenge postcards.
--
-- A challenge carries the sender's day as it was: the game day, today's tile (only once it's been
-- turned over) and the flips it took. Only the database writes it, from the sender's own game, so
-- no phone can make one up: mahjong_stamp_postcard runs as its owner, and the guard below refuses
-- the column to anyone signed in or not.

alter table public.postcards
	add column baoyu jsonb check (
		baoyu is null or (jsonb_typeof(baoyu) = 'object' and octet_length(baoyu::text) <= 300)
	);

create function public.guard_postcard_baoyu()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
	if current_user in ('anon', 'authenticated') and (
		(tg_op = 'INSERT' and new.baoyu is not null)
		or (tg_op = 'UPDATE' and new.baoyu is distinct from old.baoyu)
	) then
		raise exception 'Only the game can put a Baoyu tile on a postcard.'
			using errcode = '42501';
	end if;
	return new;
end;
$$;

create trigger postcards_guard_baoyu
	before insert or update on public.postcards
	for each row execute function public.guard_postcard_baoyu();

-- Puts today's turned-over tile on a postcard you've just sent. Today's means your home's game
-- day; a tile still face down, or no game finished, puts nothing on and says so.
create function public.mahjong_stamp_postcard(card uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	player uuid := auth.uid();
	h record;
	stamp jsonb;
begin
	if player is null then raise exception 'Sign in to play' using errcode = '42501'; end if;
	select * into h from public.mahjong_home(player);
	select jsonb_build_object(
			'gameDate', a.game_date, 'tileId', a.tile_id, 'kind', a.kind, 'flips', s.flips
		)
		into stamp
		from public.mahjong_awards a
		join public.mahjong_sessions s on s.id = a.session_id
		where a.profile_id = player
			and a.game_date = public.mahjong_game_date(h.zone, public.mahjong_now())
			and a.revealed_at is not null;
	if stamp is null then
		raise exception 'Turn over today’s tile first' using errcode = 'P0002';
	end if;
	update public.postcards set baoyu = stamp
		where id = card and from_profile = player and baoyu is null and letterbox is null
			and created_at > now() - interval '10 minutes';
	if not found then raise exception 'That postcard can’t take a tile' using errcode = 'P0002'; end if;
	return stamp;
end;
$$;

revoke all on function public.mahjong_stamp_postcard(uuid) from public, anon;
grant execute on function public.mahjong_stamp_postcard(uuid) to authenticated;

-- The guard is for the trigger only.
revoke all on function public.guard_postcard_baoyu() from public, anon, authenticated;
