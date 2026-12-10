-- The weather where home is (src/lib/features/weather): the suburb someone picked in Home
-- settings, kept to two decimal places of a degree (about a kilometre), which is all a forecast
-- needs and no closer to the front door. All three or none: none means the weather follows the
-- city in the home's time zone.
--
-- Nothing new to guard: the row's existing rules already let only the home's people read it and
-- only its owners change it.

alter table public.households
	add column weather_place text
		check (char_length(weather_place) between 1 and 80),
	add column weather_latitude numeric(4, 2)
		check (weather_latitude between -90 and 90),
	add column weather_longitude numeric(5, 2)
		check (weather_longitude between -180 and 180),
	add constraint households_weather_whole check (
		(weather_place is null) = (weather_latitude is null)
		and (weather_place is null) = (weather_longitude is null)
	);
