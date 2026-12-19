-- Plan photos: who put a file there is `owner_id` (text), as Supabase Storage records it now;
-- `owner` is deprecated and may be left empty. The rules that let the uploader see and remove
-- their own file (before it's on a plan) read owner_id, like the feed's.

drop policy "People see plan photos they're shown" on storage.objects;
drop policy "Members remove plan photos in their home" on storage.objects;

create policy "People see plan photos they're shown"
	on storage.objects for select
	to authenticated
	using (
		bucket_id = 'plan-photos'
		and (owner_id = (select auth.uid())::text or public.can_see_plan_photo(name))
	);

create policy "Members remove plan photos in their home"
	on storage.objects for delete
	to authenticated
	using (
		bucket_id = 'plan-photos'
		and public.can_use_plan_photo_folder(name)
		and (owner_id = (select auth.uid())::text or public.can_see_plan_photo(name))
	);
