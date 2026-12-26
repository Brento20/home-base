-- Calendar sync, step 5 of the calendar plan: a default alert.
--
-- The owner of the home base calendar can pick an alert for the plans home base adds to it, so
-- their Calendar app reminds them. Null is none, as before. Only events added from then on
-- get it: ones already in the calendar keep whatever alerts they have.

alter table public.calendar_sources
	-- Minutes before a plan starts. All-day plans alert at 9 am: that day, or the day before
	-- for 1440 (src/lib/features/calendar/alerts.ts).
	add column alert_minutes integer
		constraint calendar_sources_alert_minutes_check
		check (alert_minutes in (0, 5, 10, 15, 30, 60, 120, 1440));
