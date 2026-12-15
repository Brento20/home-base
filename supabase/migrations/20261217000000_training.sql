-- Training with Hevy (src/lib/features/training): a profile, a program in blocks, and a copy of
-- each person's logged workouts, so home base can show history and plan progressive overload.
-- All of it is the person's own: only they can read or change their rows. (Workouts they build
-- as tasks stay visible to the home, like any task; their training plan and history do not.)

-- What the person trains for: set once, changed any time.
create table public.training_profiles (
	profile_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
	goal text not null check (goal in ('muscle', 'strength', 'fitness', 'health')),
	-- Training days, as JavaScript counts them: 0 Sunday … 6 Saturday.
	weekdays smallint[] not null
		check (cardinality(weekdays) between 1 and 6 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
	minutes smallint not null check (minutes between 20 and 120),
	kit text not null check (kit in ('gym', 'dumbbells', 'home', 'bodyweight')),
	experience text not null check (experience in ('new', 'returning', 'regular', 'experienced')),
	avoid text not null default '' check (char_length(avoid) <= 200),
	updated_at timestamptz not null default now()
);

-- A block: 3–8 weeks of the same sessions, each a routine in a Hevy folder of its own. The plan
-- holds the sessions (with today's targets, which move as the person progresses) and each lift's
-- progress (stalls, best). One active block a person at a time; a draft waits for "Start".
create table public.training_blocks (
	id uuid primary key default gen_random_uuid(),
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	title text not null check (char_length(title) between 1 and 80),
	status text not null default 'draft' check (status in ('draft', 'active', 'done')),
	starts_on date,
	weeks smallint not null check (weeks between 3 and 8),
	plan jsonb not null check (jsonb_typeof(plan) = 'object' and pg_column_size(plan) < 200000),
	hevy_folder_id bigint,
	-- A lighter week, until this day (sets halved, weights eased); the plan's targets stay put.
	deload_until date,
	-- The latest check-in: a line and what it suggests.
	note jsonb check (note is null or (jsonb_typeof(note) = 'object' and pg_column_size(note) < 4000)),
	created_at timestamptz not null default now(),
	updated_at timestamptz not null default now()
);

create unique index training_blocks_one_active
	on public.training_blocks (profile_id) where status = 'active';
create index training_blocks_by_person on public.training_blocks (profile_id, created_at desc);

create trigger training_blocks_touch_updated_at
	before update on public.training_blocks
	for each row execute function public.touch_updated_at();

create trigger training_profiles_touch_updated_at
	before update on public.training_profiles
	for each row execute function public.touch_updated_at();

-- Logged workouts, copied from Hevy (the last 90 days, then every change): the sets as logged,
-- and what home base made of them (review: each lift up, held or eased, and any personal best).
create table public.hevy_workouts (
	id text not null check (char_length(id) <= 64),
	profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
	routine_id text check (char_length(routine_id) <= 64),
	title text not null default '' check (char_length(title) <= 120),
	started_at timestamptz not null,
	ended_at timestamptz,
	exercises jsonb not null default '[]'
		check (jsonb_typeof(exercises) = 'array' and pg_column_size(exercises) < 60000),
	review jsonb check (review is null or pg_column_size(review) < 20000),
	updated_at timestamptz not null default now(),
	primary key (profile_id, id)
);

create index hevy_workouts_by_person on public.hevy_workouts (profile_id, started_at desc);

-- Where the change feed was read up to.
alter table public.hevy_links add column synced_at timestamptz;

alter table public.training_profiles enable row level security;
alter table public.training_blocks enable row level security;
alter table public.hevy_workouts enable row level security;

create policy "People see their own training profile" on public.training_profiles
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People set their own training profile" on public.training_profiles
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People change their own training profile" on public.training_profiles
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People clear their own training profile" on public.training_profiles
	for delete to authenticated using (profile_id = (select auth.uid()));

create policy "People see their own blocks" on public.training_blocks
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People plan their own blocks" on public.training_blocks
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People change their own blocks" on public.training_blocks
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People delete their own blocks" on public.training_blocks
	for delete to authenticated using (profile_id = (select auth.uid()));

create policy "People see their own workouts" on public.hevy_workouts
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People copy in their own workouts" on public.hevy_workouts
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People update their own workouts" on public.hevy_workouts
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People remove their own workouts" on public.hevy_workouts
	for delete to authenticated using (profile_id = (select auth.uid()));
