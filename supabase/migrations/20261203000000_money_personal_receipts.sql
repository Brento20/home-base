-- Money, three additions:
--
-- 1. Personal spending: a group of one, private to the person who made it. Everything a group
--    has (add, scan, categories, repeats, reports) works the same; the policies that already keep
--    a group to its members keep this one to its owner. Nobody else can ever be added.
-- 2. Receipts kept with their expense, in a private bucket, readable by the group's members.
-- 3. Work marks: "this was for work", private to the person who paid, with how much of it was
--    for work, so a financial year's receipts and totals can be downloaded at tax time.

-- 1. Personal spending -------------------------------------------------------------------------

alter table public.expense_groups add column personal boolean not null default false;

-- One each, per home.
create unique index expense_groups_one_personal
	on public.expense_groups (household_id, created_by)
	where personal;

-- A group can't be turned personal (hiding it as "only you") or shared once it is.
create function public.keep_expense_group_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	new.personal := old.personal;
	new.created_by := old.created_by;
	return new;
end;
$$;

create trigger expense_groups_keep_kind
	before update on public.expense_groups
	for each row execute function public.keep_expense_group_kind();

-- The only member of a personal group is the person it belongs to.
create function public.check_personal_group_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if exists (
		select 1 from public.expense_groups g
		where g.id = new.group_id
			and g.personal
			and g.created_by is distinct from new.profile_id
	) then
		raise exception 'Your own spending is just for you.';
	end if;
	return new;
end;
$$;

create trigger expense_group_members_personal
	before insert or update on public.expense_group_members
	for each row execute function public.check_personal_group_member();

-- Your personal group in a home, made the first time it's asked for.
create function public.my_personal_expense_group(target_household uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
	caller uuid := (select auth.uid());
	found uuid;
begin
	if caller is null or not public.is_household_member(target_household) then
		raise exception 'You can only track spending in your own home.';
	end if;

	select id into found from public.expense_groups
	where household_id = target_household and created_by = caller and personal;

	if found is null then
		insert into public.expense_groups (household_id, name, created_by, personal)
		values (target_household, 'My spending', caller, true)
		on conflict (household_id, created_by) where personal do nothing
		returning id into found;
		-- Made at the same moment by another tab: use that one.
		if found is null then
			select id into found from public.expense_groups
			where household_id = target_household and created_by = caller and personal;
		end if;
	end if;

	insert into public.expense_group_members (group_id, profile_id)
	values (found, caller)
	on conflict do nothing;

	return found;
end;
$$;

revoke execute on function public.my_personal_expense_group(uuid) from public, anon;
grant execute on function public.my_personal_expense_group(uuid) to authenticated;

-- 2. Receipts ----------------------------------------------------------------------------------

-- <group id>/<file>.jpg|png|webp|pdf. A scanned receipt waits under <group id>/pending/ until
-- its expense is saved, then moves beside the others (expenses.server.ts).
alter table public.expenses add column receipt_path text unique check (
	receipt_path is null
	or (
		split_part(receipt_path, '/', 1) = group_id::text
		and receipt_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'
	)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
	'receipts',
	'receipts',
	false,
	5242880,
	array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- The first folder is a group the caller is in.
create function public.can_use_receipt(object_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
	folder text := split_part(object_name, '/', 1);
begin
	if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
		return false;
	end if;
	return public.is_expense_group_member(folder::uuid);
end;
$$;

revoke execute on function public.can_use_receipt(text) from public, anon;
grant execute on function public.can_use_receipt(text) to authenticated;

create policy "Members can see their groups' receipts"
	on storage.objects for select
	to authenticated
	using (bucket_id = 'receipts' and public.can_use_receipt(name));

create policy "Members can add receipts to their groups"
	on storage.objects for insert
	to authenticated
	with check (bucket_id = 'receipts' and public.can_use_receipt(name));

-- Moving a pending receipt into place is an update.
create policy "Members can move their groups' receipts"
	on storage.objects for update
	to authenticated
	using (bucket_id = 'receipts' and public.can_use_receipt(name))
	with check (bucket_id = 'receipts' and public.can_use_receipt(name));

create policy "Members can remove their groups' receipts"
	on storage.objects for delete
	to authenticated
	using (bucket_id = 'receipts' and public.can_use_receipt(name));

-- 3. Work marks --------------------------------------------------------------------------------

create table public.expense_work_marks (
	expense_id uuid not null references public.expenses (id) on delete cascade,
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	-- How much of it was for work: 100, or less for something like the internet.
	work_percent smallint not null default 100 check (work_percent between 1 and 100),
	marked_at timestamptz not null default now(),
	primary key (expense_id, profile_id)
);

create index expense_work_marks_profile_idx on public.expense_work_marks (profile_id);

alter table public.expense_work_marks enable row level security;

-- Only ever your own marks; only on what you paid, in a group you're in.
create function public.can_mark_for_work(target_expense uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
	select exists (
		select 1 from public.expenses e
		where e.id = target_expense
			and e.paid_by = (select auth.uid())
			and public.is_expense_group_member(e.group_id)
	);
$$;

revoke execute on function public.can_mark_for_work(uuid) from public, anon;
grant execute on function public.can_mark_for_work(uuid) to authenticated;

create policy "You can see your own work marks"
	on public.expense_work_marks for select
	to authenticated
	using (profile_id = (select auth.uid()));

create policy "You can mark what you paid as work"
	on public.expense_work_marks for insert
	to authenticated
	with check (profile_id = (select auth.uid()) and public.can_mark_for_work(expense_id));

create policy "You can change your own work marks"
	on public.expense_work_marks for update
	to authenticated
	using (profile_id = (select auth.uid()))
	with check (profile_id = (select auth.uid()) and public.can_mark_for_work(expense_id));

create policy "You can remove your own work marks"
	on public.expense_work_marks for delete
	to authenticated
	using (profile_id = (select auth.uid()));
