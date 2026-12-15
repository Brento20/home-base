-- Heart rate and energy from Apple Health, sent by an iPhone Shortcut. The Shortcut has no
-- session, so it brings a key of its own: made here, shown once, kept only as a hash (like
-- invite links). Everything is the person's own: nobody else in the home can read it.

create table public.health_links (
	profile_id uuid primary key references public.profiles (id) on delete cascade,
	token_hash text not null unique,
	created_at timestamptz not null default now(),
	last_post_at timestamptz
);

create table public.health_samples (
	profile_id uuid not null references public.profiles (id) on delete cascade,
	kind text not null check (kind in ('heart_rate', 'active_energy', 'resting_heart_rate')),
	at timestamptz not null,
	-- Beats a minute, or kilocalories (energy is converted from kJ before it gets here).
	value real not null check (value >= 0 and value < 5000),
	primary key (profile_id, kind, at)
);

create index health_samples_time_idx on public.health_samples (profile_id, at);

alter table public.health_links enable row level security;
alter table public.health_samples enable row level security;

create policy "People see their own health key" on public.health_links
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People remove their own health key" on public.health_links
	for delete to authenticated using (profile_id = (select auth.uid()));
create policy "People see their own health samples" on public.health_samples
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People delete their own health samples" on public.health_samples
	for delete to authenticated using (profile_id = (select auth.uid()));

-- A new key for your Shortcut (replacing any old one): returned once, never stored as typed.
create function public.create_health_key()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
	caller uuid := public.assert_has_profile();
	token text := rtrim(translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'), '=');
begin
	insert into public.health_links (profile_id, token_hash)
	values (caller, public.invite_token_hash(token))
	on conflict (profile_id) do update
		set token_hash = excluded.token_hash, created_at = now(), last_post_at = null;
	return token;
end;
$$;

-- The Shortcut's door. Readings come checked and tidied by the server (src/routes/health);
-- this checks the key, keeps what fits, and lets go of anything over six months old.
create function public.post_health_samples(token text, samples jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	owner uuid;
	kept integer;
begin
	select profile_id into owner
	from public.health_links
	where token_hash = public.invite_token_hash(token);
	if owner is null then
		raise exception 'Unknown key' using errcode = '28000';
	end if;
	if jsonb_typeof(samples) <> 'array' or jsonb_array_length(samples) > 5000 then
		raise exception 'Too many readings' using errcode = '22023';
	end if;

	insert into public.health_samples (profile_id, kind, at, value)
	select owner, s ->> 'kind', (s ->> 'at')::timestamptz, (s ->> 'value')::real
	from jsonb_array_elements(samples) s
	where s ->> 'kind' in ('heart_rate', 'active_energy', 'resting_heart_rate')
		and (s ->> 'at')::timestamptz between now() - interval '60 days' and now() + interval '1 day'
		and (s ->> 'value')::real >= 0
		and (s ->> 'value')::real < 5000
	on conflict (profile_id, kind, at) do update set value = excluded.value;
	get diagnostics kept = row_count;

	update public.health_links set last_post_at = now() where profile_id = owner;
	delete from public.health_samples where profile_id = owner and at < now() - interval '180 days';
	return kept;
end;
$$;

revoke execute on function public.create_health_key(), public.post_health_samples(text, jsonb)
from public, anon;
grant execute on function public.create_health_key() to authenticated;
grant execute on function public.post_health_samples(text, jsonb) to anon, authenticated;
