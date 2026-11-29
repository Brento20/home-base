-- Photos on a home note, each with its own name: the QR code on each smart light, the Wi-Fi
-- sticker on the router, the paint colours. A note keeps them in order. Files live in the private
-- note-photos bucket as <household id>/<file id>.jpg, so the first folder names the home, and
-- anyone in the home can see, add, rename or remove them (the same rule as the note itself).

create table public.home_note_photos (
	id uuid primary key default gen_random_uuid(),
	note_id uuid not null references public.home_notes (id) on delete cascade,
	household_id uuid not null references public.households (id) on delete cascade,
	name text not null default '' check (char_length(name) <= 60),
	photo_path text not null unique check (
		photo_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
		and split_part(photo_path, '/', 1) = household_id::text
	),
	position smallint not null default 0 check (position between 0 and 99),
	added_by uuid references public.profiles (id) on delete set null default auth.uid(),
	added_at timestamptz not null default now()
);

create index home_note_photos_note_idx on public.home_note_photos (note_id, position);
create index home_note_photos_household_idx on public.home_note_photos (household_id);

alter table public.home_note_photos enable row level security;

-- True when the note is in that home: a photo can't be hung on another home's note.
create function public.note_in_household(note uuid, household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (select 1 from public.home_notes where id = note and household_id = household);
$$;

revoke execute on function public.note_in_household(uuid, uuid) from public, anon;
grant execute on function public.note_in_household(uuid, uuid) to authenticated;

create policy "Members can see their notes' photos"
	on public.home_note_photos for select
	to authenticated
	using (public.is_household_member(household_id));

create policy "Members can add photos to their notes"
	on public.home_note_photos for insert
	to authenticated
	with check (
		public.is_household_member(household_id)
		and public.note_in_household(note_id, household_id)
	);

create policy "Members can rename and reorder their notes' photos"
	on public.home_note_photos for update
	to authenticated
	using (public.is_household_member(household_id))
	with check (
		public.is_household_member(household_id)
		and public.note_in_household(note_id, household_id)
	);

create policy "Members can remove their notes' photos"
	on public.home_note_photos for delete
	to authenticated
	using (public.is_household_member(household_id));

-- A photo added or changed counts as an edit to its note, so the note moves to the top.
create function public.touch_note_for_photo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	update public.home_notes set updated_at = now()
	where id = coalesce(new.note_id, old.note_id);
	return coalesce(new, old);
end;
$$;

revoke execute on function public.touch_note_for_photo() from public, anon, authenticated;

create trigger home_note_photos_touch_note
	after insert or update or delete on public.home_note_photos
	for each row execute function public.touch_note_for_photo();

-- The files ---------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-photos', 'note-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- can_use_recipe_photo (20261130000000_recipe_photos.sql) checks the one thing that matters for
-- any home's files: the first folder is a home the caller is in. Note photos use it too.
create policy "Members can see their home's note photos"
	on storage.objects for select
	to authenticated
	using (bucket_id = 'note-photos' and public.can_use_recipe_photo(name));

create policy "Members can add note photos to their home"
	on storage.objects for insert
	to authenticated
	with check (bucket_id = 'note-photos' and public.can_use_recipe_photo(name));

create policy "Members can remove their home's note photos"
	on storage.objects for delete
	to authenticated
	using (bucket_id = 'note-photos' and public.can_use_recipe_photo(name));
