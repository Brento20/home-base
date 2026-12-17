-- Three more expense categories: Entertainment, Night out and Repayment, for expenses and
-- recurring bills alike. The keys match src/lib/features/expenses/categories.ts.

do $$
declare
	found record;
begin
	-- The original checks were unnamed, so find them by what they check.
	for found in
		select conrelid::regclass as tbl, conname
		from pg_constraint
		where contype = 'c'
			and conrelid in ('public.expenses'::regclass, 'public.recurring_expenses'::regclass)
			and pg_get_constraintdef(oid) like '%category%'
	loop
		execute format('alter table %s drop constraint %I', found.tbl, found.conname);
	end loop;
end $$;

alter table public.expenses add constraint expenses_category_check check (
	category in (
		'rent', 'groceries', 'utilities', 'internet', 'eating_out', 'events', 'transport',
		'household', 'entertainment', 'night_out', 'repayment', 'other'
	)
);

alter table public.recurring_expenses add constraint recurring_expenses_category_check check (
	category in (
		'rent', 'groceries', 'utilities', 'internet', 'eating_out', 'events', 'transport',
		'household', 'entertainment', 'night_out', 'repayment', 'other'
	)
);
