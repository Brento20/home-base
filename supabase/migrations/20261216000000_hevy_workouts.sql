-- Workouts, built in home base and sent to Hevy (src/lib/features/hevy).
--
-- hevy_links: each person's own Hevy connection. The API key works as a password to their Hevy
-- account, so it's sealed like an Apple password ("enc:v1:…", src/lib/server/sealed.ts, bound to
-- the person's id) and only its owner can read the row: not the rest of the home, not anyone else.
-- The row also keeps a copy of their Hevy exercise list (id, name, kind, muscle, equipment), so the
-- builder only ever picks exercises Hevy has, without reading the whole list from Hevy each time.
--
-- tasks.workout: a workout is a task, like a dinner: the workout as it was built (exercises, sets,
-- reps, weights, rest), kept with the task. hevy_routine_id is the routine it became in its
-- person's Hevy, so sending again updates that one rather than adding another.

create table public.hevy_links (
	profile_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
	sealed_key text not null check (sealed_key like 'enc:v1:%'),
	-- The Hevy username it belongs to, to show which account is connected.
	hevy_name text not null default '' check (char_length(hevy_name) <= 100),
	exercises jsonb not null default '[]'
		check (jsonb_typeof(exercises) = 'array' and pg_column_size(exercises) < 400000),
	exercises_at timestamptz,
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create trigger hevy_links_touch_updated_at
	before update on public.hevy_links
	for each row execute function public.touch_updated_at();

alter table public.hevy_links enable row level security;

create policy "People see their own Hevy connection"
	on public.hevy_links for select
	to authenticated
	using (profile_id = (select auth.uid()));

create policy "People connect their own Hevy"
	on public.hevy_links for insert
	to authenticated
	with check (profile_id = (select auth.uid()));

create policy "People update their own Hevy connection"
	on public.hevy_links for update
	to authenticated
	using (profile_id = (select auth.uid()))
	with check (profile_id = (select auth.uid()));

create policy "People disconnect their own Hevy"
	on public.hevy_links for delete
	to authenticated
	using (profile_id = (select auth.uid()));

alter table public.tasks
	add column workout jsonb
		check (workout is null or (jsonb_typeof(workout) = 'object' and pg_column_size(workout) < 30000)),
	add column hevy_routine_id text check (char_length(hevy_routine_id) <= 64),
	-- A task is a chore, a dinner or a workout: never a dinner and a workout at once.
	add constraint tasks_one_kind check (recipe is null or workout is null),
	add constraint tasks_routine_is_a_workout check (hevy_routine_id is null or workout is not null);
