-- Appearance can be Automatic: light or dark with the phone ("auto.tide.dune.ember"), the new
-- default (src/lib/ui/theme.ts).
alter table public.profiles drop constraint if exists profiles_theme_check;
alter table public.profiles
	add constraint profiles_theme_check
	check (theme ~ '^(auto|dark|light)\.[a-z]{1,20}\.[a-z]{1,20}\.[a-z]{1,20}$');
