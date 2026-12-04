-- Small copies of photos (src/lib/photo-sizes.ts): each photo can have a copy beside it, named
-- like it with `.small.jpg` in place of its extension, for the places it shows small. Avatars,
-- recipe and note photos are allowed by their folder, so their small copies already are.
-- Postcard photos are allowed by the postcard's own path, so this lets the receiving home see
-- (and remove) the small copy too, and keeps the copies out of the 40-a-day upload count.

create or replace function public.can_see_postcard_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select split_part(object_name, '/', 1) = (select auth.uid())::text
		or exists (
			select 1
			from public.postcards p
			where p.photo_path is not null
				and (
					p.photo_path = object_name
					or regexp_replace(p.photo_path, '\.[^./]+$', '') || '.small.jpg' = object_name
				)
				and public.is_household_member(p.to_household)
		);
$$;

drop policy "People upload postcard photos into their own folder" on storage.objects;

create policy "People upload postcard photos into their own folder"
	on storage.objects for insert
	to authenticated
	with check (
		bucket_id = 'postcard-photos'
		and split_part(name, '/', 1) = (select auth.uid())::text
		and (
			select count(*)
			from storage.objects mine
			where mine.bucket_id = 'postcard-photos'
				and split_part(mine.name, '/', 1) = (select auth.uid())::text
				and mine.name not like '%.small.jpg'
				and mine.created_at > now() - interval '1 day'
		) < 40
	);
