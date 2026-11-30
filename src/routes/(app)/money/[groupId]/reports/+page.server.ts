import { CATEGORIES, isCategory, type CategoryKey } from '#lib/features/expenses/categories.js';
import { listReportExpenses } from '#lib/features/expenses/expenses.server.js';
import {
	biggestExpenses,
	buildReport,
	compareReports,
	describePeriod,
	historyStart,
	isPeriod,
	monthRange,
	paceOf,
	paidByTotals,
	parseRange,
	periodDates,
	periodHistory,
	periodOf,
	periodRange,
	previousName,
	previousRange,
	type DateRange,
	type Period,
	type ReportExpense
} from '#lib/features/expenses/report.js';
import { addDays, daysBetween, isValidDateISO, todayISO } from '#lib/time.js';
import type { Cookies } from '@sveltejs/kit';
import type { GroupContext } from '#lib/data/pages.server.js';
import type { PageServerLoad } from './$types';

/** The last way reports were stepped (week, fortnight, month), on this phone. */
const PERIOD_COOKIE = 'hb-report-period';
/** Categories left out of a group's reports, on this phone ("rent.utilities"). */
const hiddenCookie = (groupId: string) => `hb-report-hide-${groupId}`;
const YEAR = 60 * 60 * 24 * 365;
const remember = (cookies: Cookies, name: string, value: string) =>
	cookies.set(name, value, { path: '/', maxAge: YEAR, httpOnly: true, sameSite: 'lax' });

/**
 * Which categories to leave out. The picker sends ?hiding=1 with a ?show for each category left
 * on; a link can say ?hide=rent directly. Otherwise, what this phone last chose for the group.
 */
function hiddenCategories(url: URL, cookies: Cookies, groupId: string): Set<CategoryKey> {
	const params = url.searchParams;
	const picked = params.has('hiding') || params.has('hide');
	const shows = params.getAll('show');
	const keys = params.has('hiding')
		? CATEGORIES.map((c) => c.key).filter((key) => !shows.includes(key))
		: picked
			? params.getAll('hide')
			: (cookies.get(hiddenCookie(groupId)) ?? '').split('.').filter(Boolean);
	const hidden = new Set(keys.filter(isCategory));
	if (picked) remember(cookies, hiddenCookie(groupId), [...hidden].join('.'));
	return hidden;
}

const byNewest = (a: ReportExpense, b: ReportExpense) => b.spentOn.localeCompare(a.spentOn);

/**
 * ?from&to picks the range (the current month by default). ?mode=compare with ?aFrom&aTo&bFrom&bTo
 * compares two ranges (this month against last by default). ?category=groceries opens the
 * expenses behind one category.
 */
export const _read = (async ({ locals, parent, url, cookies }) => {
	const { group } = (await parent()) as Awaited<ReturnType<typeof parent>> & GroupContext;
	const params = url.searchParams;
	const today = todayISO();
	const hidden = hiddenCategories(url, cookies, group.id);
	// A category you've left out can't also be the one you're looking at.
	const asked = params.get('category') ?? '';
	const category = isCategory(asked) && !hidden.has(asked) ? asked : null;
	const shown = (expense: ReportExpense) => !hidden.has(expense.category);

	if (params.get('mode') === 'compare') {
		const b = parseRange(params.get('bFrom'), params.get('bTo')) ?? monthRange(today);
		const a = parseRange(params.get('aFrom'), params.get('aTo')) ?? previousRange(b);
		const expenses = (
			await listReportExpenses(
				locals,
				group.id,
				a.from < b.from ? a.from : b.from,
				a.to > b.to ? a.to : b.to
			)
		).filter(shown);
		const inRange = (range: DateRange) =>
			expenses
				.filter((e) => e.spentOn >= range.from && e.spentOn <= range.to)
				.filter((e) => e.category === category)
				.sort(byNewest);

		// The running totals side by side, following the picked category if there is one.
		const paceSource = category ? expenses.filter((e) => e.category === category) : expenses;
		return {
			mode: 'compare' as const,
			category,
			hidden: [...hidden],
			comparison: compareReports(buildReport(expenses, a), buildReport(expenses, b)),
			pace: { a: paceOf(paceSource, a, today), b: paceOf(paceSource, b, today) },
			drill: category ? { a: inRange(a), b: inRange(b) } : null
		};
	}

	// A week, fortnight or month (?period=week&at=<a day in it>), or any dates (?from&to).
	const custom = parseRange(params.get('from'), params.get('to'));
	let period: Period | null;
	let range: DateRange;
	if (custom) {
		range = custom;
		period = periodOf(custom);
	} else {
		const asked = params.get('period');
		if (isPeriod(asked)) remember(cookies, PERIOD_COOKIE, asked);
		const remembered = cookies.get(PERIOD_COOKIE);
		period = isPeriod(asked) ? asked : isPeriod(remembered) ? remembered : 'month';
		const at = params.get('at');
		range = periodRange(period, at && isValidDateISO(at) && at <= today ? at : today);
	}

	// One read covers this range, the one before (for "vs last week" and the pace line) and the
	// last six periods (for the bars).
	const before = previousRange(range);
	const start = period ? historyStart(period, range) : before.from;
	const all = (
		await listReportExpenses(locals, group.id, start < before.from ? start : before.from, range.to)
	).filter(shown);
	const expenses = all.filter((e) => e.spentOn >= range.from);
	const report = buildReport(expenses, range);
	const previous = buildReport(all, before);
	const picked = category ? expenses.filter((e) => e.category === category).sort(byNewest) : null;
	// A picked category is what the page is about: the summary, the bars, the charts and who paid
	// all follow it. Only the categories list keeps showing every category, with it picked out.
	const focus = category ? all.filter((e) => e.category === category) : all;
	const focusNow = picked ?? expenses;
	const summary = category ? buildReport(focusNow, range) : report;
	const summaryBefore = category ? buildReport(focus, before) : previous;
	const isCurrent = range.from <= today && today <= range.to;
	// While a period is still going, each category is measured against the same point in the
	// one before (day 3 of this week against days 1–3 of last), not all of it.
	const sameDay = addDays(before.from, daysBetween(range.from, today));
	const soFar = isCurrent
		? buildReport(all, { from: before.from, to: sameDay < before.to ? sameDay : before.to })
		: previous;

	return {
		mode: 'overview' as const,
		category,
		hidden: [...hidden],
		period,
		title: period ? describePeriod(period, range, today) : periodDates(range),
		dates: periodDates(range),
		beforeName: period ? previousName(period, range, today) : 'the days before',
		// "this time last week", "this time in October": the same point in the period before.
		soFarName:
			period === 'month'
				? `this time in ${previousName(period, range, today)}`
				: `this time ${period ? previousName(period, range, today) : 'before'}`,
		report,
		// The summary's figures: the picked category's when there is one.
		summary: { totalCents: summary.totalCents, count: summary.count },
		previous: { range: before, totalCents: summaryBefore.totalCents },
		// How each category moved against the period before, for the bars.
		changes: Object.fromEntries(
			compareReports(soFar, report).categories.map((change) => [change.key, change.changeCents])
		) as Record<string, number>,
		history: period ? periodHistory(focus, period, range) : [],
		trend: picked ? buildReport(picked, range).series : report.series,
		pace: { now: paceOf(focus, range, today), before: paceOf(focus, before) },
		paidBy: paidByTotals(focusNow, range),
		biggest: biggestExpenses(expenses, range),
		drill: picked,
		isCurrent,
		today
	};
}) satisfies PageServerLoad;
