-- What a goal needs (src/lib/features/goals/gear.ts): glass, a cutter, solder. Each is
-- {name, cents, got}, with cents null when there's no price yet. Housemates never see it
-- (home_goals() doesn't return it). let_goal_go() leaves it be on purpose: when a savings pot is
-- kept, the list of what it was for stays with it.
alter table public.goals
	add column gear jsonb not null default '[]'
		check (jsonb_typeof(gear) = 'array' and pg_column_size(gear) < 8000);
