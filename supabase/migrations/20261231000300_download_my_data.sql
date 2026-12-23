-- Download my data, in one trip.
--
-- The file used to ask for each table on its own, and the API hands back 1,000 rows at most, so a
-- home with more than that got a file that stopped short without saying so. This gives back every
-- row the signed-in person can see, table by table. It runs as them (security invoker), so
-- row-level security decides what's theirs exactly as it does everywhere else.
--
-- A table that can't be read is named in `unread` rather than quietly left empty: the file says so.
-- What works as a key is taken out of the file afterwards (features/account/export.ts).

create function public.download_my_data(table_names text[])
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
	name text;
	part jsonb;
	found_rows jsonb := '{}';
	unread jsonb := '[]';
begin
	if auth.uid() is null then
		raise exception 'Sign in to download your data' using errcode = '42501';
	end if;
	foreach name in array table_names loop
		begin
			execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from public.%I t', name)
				into part;
			found_rows := found_rows || jsonb_build_object(name, part);
		exception when insufficient_privilege or undefined_table then
			unread := unread || to_jsonb(name);
		end;
	end loop;
	return jsonb_build_object('tables', found_rows, 'unread', unread);
end;
$$;

revoke all on function public.download_my_data(text[]) from public, anon;
grant execute on function public.download_my_data(text[]) to authenticated;
