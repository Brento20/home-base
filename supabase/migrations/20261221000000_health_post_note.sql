-- What the last post from the Apple Health Shortcut couldn't use, in plain words ("Couldn't
-- read the times…"), so Preferences › Apple Health can say how to fix the Shortcut.

alter table public.health_links add column last_post_note text check (char_length(last_post_note) <= 600);

drop function public.post_health_samples(text, jsonb);

create function public.post_health_samples(token text, samples jsonb, note text default null)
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

	update public.health_links
	set last_post_at = now(), last_post_note = left(note, 600)
	where profile_id = owner;
	delete from public.health_samples where profile_id = owner and at < now() - interval '180 days';
	return kept;
end;
$$;

revoke execute on function public.post_health_samples(text, jsonb, text) from public;
grant execute on function public.post_health_samples(text, jsonb, text) to anon, authenticated;
