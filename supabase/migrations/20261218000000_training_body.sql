-- Body measurements for training (src/lib/features/training/body.ts). The measurements themselves
-- live in the person's Hevy (Hevy's own body measurements), not here: home base reads and writes
-- them with the person's key. Kept here: their height, which Hevy doesn't hold, and whether
-- Claude may see their measurements when planning. Both owner-only, like the rest of the row.

alter table public.training_profiles
	add column height_cm smallint check (height_cm between 100 and 250),
	add column use_body boolean not null default true;
