-- Keen to try: a person marks a recipe they'd like to make some time. Everyone in the home can
-- see who's keen on what (Plan dinner's "Keen to try" shelf shows their faces); only you can mark
-- or unmark yourself. Rating the recipe (you've made it) takes your mark off, in the app.

create table public.recipe_interests (
	household_id uuid not null references public.households (id) on delete cascade,
	recipe_id text not null check (char_length(recipe_id) between 1 and 64),
	profile_id uuid not null references public.profiles (id) on delete cascade default auth.uid(),
	created_at timestamptz not null default now(),
	primary key (household_id, recipe_id, profile_id)
);

alter table public.recipe_interests enable row level security;

create policy "Members can see who's keen"
	on public.recipe_interests for select
	to authenticated
	using (public.is_household_member(household_id));

create policy "People can be keen as themselves"
	on public.recipe_interests for insert
	to authenticated
	with check (profile_id = (select auth.uid()) and public.is_household_member(household_id));

create policy "People can stop being keen"
	on public.recipe_interests for delete
	to authenticated
	using (profile_id = (select auth.uid()));

-- A home recipe's marks go with it, as its ratings do.
create function public.forget_recipe_interests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	delete from public.recipe_interests
	where household_id = old.household_id and recipe_id = old.id::text;
	return old;
end;
$$;

create trigger recipes_forget_interests
	after delete on public.recipes
	for each row execute function public.forget_recipe_interests();

-- The other phone hears about it, like a rating (src/lib/data/domains.ts: 'recipes').
create trigger broadcast_change
	after insert or update or delete on public.recipe_interests
	for each row execute function public.broadcast_change('recipes');

-- Only its trigger runs it.
revoke all on function public.forget_recipe_interests() from public, anon, authenticated;
