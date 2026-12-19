-- Letterbox: one five-letter word a day, the same for everyone (src/lib/features/letterbox).
--
-- The day's word is the one secret here. It lives in letterbox_days, which no phone can read or
-- write: only the server, with the project's secret key, sets the day's word (the scheduled job,
-- just after 2am Sydney time) and checks guesses against it. Plays are written the same way, so
-- a score can't be made up; you can read your own.
--
-- Friends and the people you live with see that you've played; your grid and score only once
-- you share them (shared_at), which sending a challenge postcard does too.

create table public.letterbox_days (
	day date primary key,
	number integer not null unique check (number > 0),
	word text not null unique check (word ~ '^[a-z]{5}$'),
	-- A short clue for the hint, written when the day is set (null if AI is off).
	clue text check (clue is null or char_length(clue) between 1 and 120),
	created_at timestamptz not null default now()
);

alter table public.letterbox_days enable row level security;
revoke all on public.letterbox_days from anon, authenticated;

create table public.letterbox_plays (
	profile_id uuid not null references public.profiles (id) on delete cascade,
	day date not null references public.letterbox_days (day) on delete cascade,
	guesses text[] not null default '{}' check (cardinality(guesses) <= 6),
	marks text[] not null default '{}' check (cardinality(marks) = cardinality(guesses)),
	solved boolean not null default false,
	finished_at timestamptz,
	hint text check (hint in ('clue', 'letter')),
	revealed smallint check (revealed between 0 and 4),
	shared_at timestamptz,
	started_at timestamptz not null default now(),
	primary key (profile_id, day)
);

create index letterbox_plays_day_idx on public.letterbox_plays (day);

alter table public.letterbox_plays enable row level security;
revoke all on public.letterbox_plays from anon, authenticated;
grant select on public.letterbox_plays to authenticated;

create policy "You see your own Letterbox plays"
	on public.letterbox_plays for select
	to authenticated
	using (profile_id = (select auth.uid()));

-- A challenge postcard carries the sender's result as it was: number, marks, solved, hint.
-- Only the server sets it (from the sender's real play), never a phone.
alter table public.postcards
	add column letterbox jsonb check (
		letterbox is null or (jsonb_typeof(letterbox) = 'object' and octet_length(letterbox::text) <= 600)
	);

create function public.guard_postcard_letterbox()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
	if current_user in ('anon', 'authenticated') and (
		(tg_op = 'INSERT' and new.letterbox is not null)
		or (tg_op = 'UPDATE' and new.letterbox is distinct from old.letterbox)
	) then
		raise exception 'Only the server can put a Letterbox result on a postcard.'
			using errcode = '42501';
	end if;
	return new;
end;
$$;

create trigger postcards_guard_letterbox
	before insert or update on public.postcards
	for each row execute function public.guard_postcard_letterbox();
