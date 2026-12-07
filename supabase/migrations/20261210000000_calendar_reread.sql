-- Calendar sync: read every brought-in calendar again, once.
--
-- Sync now spots a plan the home added itself that is the same as an event coming in from a
-- calendar (src/lib/features/calendar/lookalike.ts) and lets the event take it over rather than
-- show twice. Events already brought in were saved before that, so this marks them all as not
-- yet read: the next few runs of the sync job read them again (a few each run) and fold any
-- doubles together. The files are kept, so a change waiting to go out still has them.
update public.calendar_files f
set etag = ''
from public.calendar_sources s
where s.id = f.source_id and s.chosen and not s.home_base;

update public.calendar_sources
set ctag = null, window_from = null
where chosen and not home_base;
