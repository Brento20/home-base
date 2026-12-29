-- Keeping track of a goal, for people who want the detail (src/lib/features/goals/measure.ts): one
-- number or feeling of their own, marked whenever they like. Never shared, even when the goal is:
-- home_goals() doesn't return any of it, and only the owner can read these rows.
alter table public.goals
	-- {"kind": "number", "what": "Km without stopping", "to": 5}, or null.
	add column measure jsonb
		check (jsonb_typeof(measure) = 'object' and pg_column_size(measure) < 1000);

create table public.goal_marks (
	id uuid primary key default gen_random_uuid(),
	goal_id uuid not null,
	profile_id uuid not null default auth.uid(),
	marked_on date not null,
	-- A feeling is 1 to 5.
	value numeric(9, 2) not null check (value between 0 and 1000000),
	note text not null default '' check (char_length(note) <= 200),
	created_at timestamptz not null default now(),
	-- One a day: marking it again replaces it.
	unique (goal_id, marked_on),
	foreign key (goal_id, profile_id) references public.goals (id, profile_id) on delete cascade
);

alter table public.goal_marks enable row level security;

create policy "People see their own marks" on public.goal_marks
	for select to authenticated using (profile_id = (select auth.uid()));
create policy "People add their own marks" on public.goal_marks
	for insert to authenticated with check (profile_id = (select auth.uid()));
create policy "People change their own marks" on public.goal_marks
	for update to authenticated
	using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));
create policy "People remove their own marks" on public.goal_marks
	for delete to authenticated using (profile_id = (select auth.uid()));

-- As before (20261231001400_goal_money.sql), with the marks, oldest first.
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
			),
			'marks', (
				select coalesce(jsonb_agg(
					jsonb_build_object('id', k.id, 'on', k.marked_on, 'value', k.value, 'note', k.note)
					order by k.marked_on
				), '[]')
				from public.goal_marks k where k.goal_id = g.id
			)
		)
		order by g.year desc
	), '[]')
	from public.goals g
	where g.profile_id = auth.uid();
$$;

-- As before (20261231002000_goal_more_steps.sql), clearing these too. The pace goes back to weekly.
create or replace function public.let_goal_go(target uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
	keep boolean;
begin
	select g.pot_cents is not null and coalesce(
		(select sum(s.cents) from public.goal_savings s where s.goal_id = g.id), 0
	) > 0
	into keep
	from public.goals g
	where g.id = target and g.profile_id = auth.uid() and g.let_go_at is null;

	if keep is null then
		return false;
	end if;

	-- Nudges already sent name the goal or its step.
	delete from public.notifications n
	where n.profile_id = auth.uid() and n.kind = 'goal_reminder' and n.subject_id = target::text;

	if not keep then
		delete from public.goals g where g.id = target and g.profile_id = auth.uid();
		return false;
	end if;

	delete from public.goal_days d where d.goal_id = target;
	delete from public.goal_check_ins c where c.goal_id = target;
	delete from public.goal_marks k where k.goal_id = target;
	update public.goals g set
		let_go_at = now(),
		why = '',
		step = 'Put some money away',
		times = 1,
		earlier_times = '[]',
		counts = 'taps',
		weekdays = '{}',
		remind_at = null,
		reminded_on = null,
		milestone = '',
		milestone_by = null,
		weeks_off = '{}',
		skipped_on = '{}',
		eased_on = null,
		parts = '[]',
		more_steps = '{}',
		measure = null,
		per = 'week',
		shared = false,
		reached_on = null,
		kept_cents = null,
		treat = ''
	where g.id = target and g.profile_id = auth.uid();
	return true;
end;
$$;
