-- Uploads were failing everywhere ("The database schema is invalid or incompatible"): the
-- postcard upload rule counted your day's postcard photos by reading storage.objects inside a
-- rule on storage.objects. Postgres calls that infinite recursion, and because every upload is
-- checked against every insert rule, it stopped plan, feed, recipe and note photos too.
--
-- The count moves into a function, which runs as its own query: same limit (40 a day, small
-- copies not counted), no rule reading its own table.

create function public.postcard_uploads_today()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
	select count(*)
	from storage.objects
	where bucket_id = 'postcard-photos'
		and split_part(name, '/', 1) = (select auth.uid())::text
		and name not like '%.small.jpg'
		and created_at > now() - interval '1 day';
$$;

revoke all on function public.postcard_uploads_today() from public, anon;
grant execute on function public.postcard_uploads_today() to authenticated;

drop policy "People upload postcard photos into their own folder" on storage.objects;

create policy "People upload postcard photos into their own folder"
	on storage.objects for insert
	to authenticated
	with check (
		bucket_id = 'postcard-photos'
		and split_part(name, '/', 1) = (select auth.uid())::text
		and public.postcard_uploads_today() < 40
	);
