-- What a goal can switch on in Money (src/lib/features/goals/helpers.ts): a savings pot, and a
-- "money kept" tally for goals about going out or drinking less. Both blank for most goals.
--
-- Private, like the rest of a goal, and more so: sharing a goal with home never shares any of
-- this. home_goals() doesn't return it, and only the owner can read these rows.

alter table public.goals
	-- What they're saving up to.
	add column pot_cents integer check (pot_cents between 100 and 100000000),
	-- What a usual night costs them, so each one skipped adds it to the tally. An estimate.
	add column kept_cents integer check (kept_cents between 100 and 1000000),
	-- How they'll celebrate, in their own words.
	add column treat text not null default '' check (char_length(treat) <= 120);

-- Money put in the pot, or taken out (below zero). home base isn't linked to a bank: it's what
-- the person says they've put away.
create table public.goal_savings (
	id uuid primary key default gen_random_uuid(),
	goal_id uuid not null,
	profile_id uuid not null default auth.uid(),
	cents integer not null check (cents <> 0 and cents between -100000000 and 100000000),
	saved_on date not null,
	created_at timestamptz not null default now(),
	foreign key (goal_id, profile_id) references public.goals (id, profile_id) on delete cascade
);

create index goal_savings_goal_idx on public.goal_savings (goal_id, created_at desc);

alter table public.goal_savings enable row level security;

create policy "People see their own savings" on public.goal_savings
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People add to their own savings" on public.goal_savings
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People remove their own savings" on public.goal_savings
	for delete to authenticated using (profile_id = (select auth.uid()));

-- As before (20261231001200_goals.sql), with the pot's entries, newest first.
create or replace function public.my_goals()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
	select coalesce(jsonb_agg(
		to_jsonb(g) || jsonb_build_object(
			'days', (
				select coalesce(jsonb_agg(d.done_on order by d.done_on), '[]')
				from public.goal_done_days(g.id) d
			),
			'ticked', (
				select coalesce(jsonb_agg(d.done_on order by d.done_on), '[]')
				from public.goal_days d where d.goal_id = g.id
			),
			'check_ins', (
				select coalesce(jsonb_agg(
					jsonb_build_object('month', c.month, 'answer', c.answer, 'note', c.note)
					order by c.month desc
				), '[]')
				from public.goal_check_ins c where c.goal_id = g.id
			),
			'savings', (
				select coalesce(jsonb_agg(
					jsonb_build_object('id', s.id, 'cents', s.cents, 'on', s.saved_on)
					order by s.created_at desc
				), '[]')
				from public.goal_savings s where s.goal_id = g.id
			)
		)
		order by g.year desc
	), '[]')
	from public.goals g
	where g.profile_id = auth.uid();
$$;
