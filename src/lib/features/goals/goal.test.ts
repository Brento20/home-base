import { describe, expect, it } from 'vitest';
import { parseGoalForm } from './form.js';
import {
	feelsHeavy,
	eyesOf,
	goalYearFor,
	inviteYear,
	isDayFor,
	mainGoal,
	milestoneDate,
	progress,
	review,
	reviewMonth,
	startFor,
	tally,
	thisWeek,
	timesAfter,
	timesIn,
	weeksOf,
	withNewTimes,
	type Goal
} from './goal.js';
import { IDEAS } from './ideas.js';
import { canTick, countLine, daysLine, howOften, weekLine, yearLine } from './words.js';

const goal = (extra: Partial<Goal> = {}): Goal => ({
	id: 'g',
	year: 2027,
	title: 'Swim a kilometre',
	why: '',
	step: 'Swim ten laps',
	moreSteps: [],
	times: 2,
	per: 'week',
	earlierTimes: [],
	counts: 'taps',
	weekdays: [],
	remindAt: null,
	milestone: '',
	milestoneBy: null,
	startsOn: '2027-01-01',
	paintedOn: '2026-12-29',
	weeksOff: [],
	shared: false,
	reachedOn: null,
	potCents: null,
	keptCents: null,
	treat: '',
	parts: [],
	gear: [],
	skipped: [],
	easedOn: null,
	letGo: false,
	savings: [],
	days: [],
	ticked: [],
	checkIns: [],
	measure: null,
	marks: [],
	...extra
});

describe('counted by the month or year', () => {
	const books = (extra: Partial<Goal> = {}) =>
		goal({ per: 'year', times: 24, days: ['2027-01-09', '2027-02-10', '2027-03-02'], ...extra });
	const mum = (extra: Partial<Goal> = {}) =>
		goal({ per: 'month', times: 1, days: ['2027-01-09'], ...extra });

	it('counts over its own span, and never says how far there is to go', () => {
		expect(progress(books(), '2027-03-10')).toMatchObject({ done: 3, times: 24, met: false });
		expect(countLine(3, 24, 'year')).toBe('3 of 24 this year');
		expect(weekLine(books(), '2027-03-10')).toBe('3 so far. The next one’s whenever suits.');
		expect(progress(mum(), '2027-01-20').met).toBe(true);
		expect(progress(mum(), '2027-02-01').met).toBe(false);
		expect(weekLine(mum(), '2027-02-01')).toBe('One this month, whenever suits.');
		expect(howOften(24, 'year')).toBe('24 times in the year');
		expect(howOften(1, 'month')).toBe('once a month');
	});

	it('asks on Sundays, or the days they picked, until it is met', () => {
		expect(isDayFor(books(), '2027-03-14')).toBe(true);
		expect(isDayFor(books(), '2027-03-10')).toBe(false);
		expect(isDayFor(books({ weekdays: [3] }), '2027-03-10')).toBe(true);
		expect(isDayFor(mum(), '2027-01-17')).toBe(false);
		expect(isDayFor(mum({ weeksOff: ['2027-02-08'] }), '2027-02-14')).toBe(false);
	});

	it('takes no notice of quiet weeks, and can be ticked for last week', () => {
		expect(feelsHeavy(books({ days: [] }), '2027-03-10')).toBe(false);
		expect(canTick(books(), '2027-03-01', '2027-03-10')).toBe(true);
		expect(canTick(books(), '2027-02-28', '2027-03-10')).toBe(false);
		expect(canTick(goal(), '2027-03-01', '2027-03-10')).toBe(false);
	});

	it('looks back on what was done, and only suggests easier when it is well behind', () => {
		expect(review(books(), '2027-02-01', '2027-03-01')).toMatchObject({
			done: 1,
			suggests: 'keep'
		});
		expect(review(books({ days: [] }), '2027-06-01', '2027-07-01').suggests).toBe('easier');
		expect(review(mum(), '2027-02-01', '2027-03-01')).toMatchObject({
			done: 0,
			suggests: 'easier'
		});
		expect(timesAfter(24, 'easier', 'year')).toBe(18);
		expect(timesAfter(1, 'easier', 'year')).toBe(1);
	});

	it('keeps an old pace for months gone, and starts over when counted another way', () => {
		expect(withNewTimes(mum(), 2, '2027-03-10')).toEqual({
			per: 'month',
			times: 2,
			earlierTimes: [{ before: '2027-03-01', times: 1 }]
		});
		expect(withNewTimes(mum(), 10, '2027-03-10', 'year')).toEqual({
			per: 'year',
			times: 10,
			earlierTimes: []
		});
	});
});

describe('which year', () => {
	it('is next year from December, starting on the first', () => {
		expect(goalYearFor('2026-12-29')).toBe(2027);
		expect(goalYearFor('2026-11-30')).toBe(2026);
		expect(startFor(2027, '2026-12-29')).toBe('2027-01-01');
		expect(startFor(2027, '2027-03-09')).toBe('2027-03-09');
	});

	it('shows this year’s goal over the one that’s coming', () => {
		const both = [goal({ year: 2028 }), goal()];
		expect(mainGoal(both, '2027-12-30')?.year).toBe(2027);
		expect(mainGoal(both, '2028-01-01')?.year).toBe(2028);
		expect(mainGoal([goal()], '2028-01-01')).toBeNull();
	});

	it('offers one only around New Year, once, and not to someone with one or who said no', () => {
		expect(inviteYear([], null, '2026-12-25')).toBeNull();
		expect(inviteYear([], null, '2026-12-26')).toBe(2027);
		expect(inviteYear([], null, '2027-01-04')).toBe(2027);
		expect(inviteYear([], null, '2027-01-05')).toBeNull();
		expect(inviteYear([], 2027, '2027-01-02')).toBeNull();
		expect(inviteYear([goal()], null, '2027-01-02')).toBeNull();
	});
});

describe('weeks', () => {
	// 1 January 2027 is a Friday.
	it('never marks the partial first week against anyone, but lets it be good', () => {
		expect(weeksOf(goal(), '2027-01-20')[0]).toMatchObject({ monday: '2026-12-28', state: 'part' });
		const keen = goal({ days: ['2027-01-01', '2027-01-02'] });
		expect(weeksOf(keen, '2027-01-20')[0].state).toBe('good');
	});

	it('tells good, some, none, off, now and ahead apart', () => {
		const weeks = weeksOf(
			goal({ days: ['2027-01-04', '2027-01-06', '2027-01-12'], weeksOff: ['2027-01-25'] }),
			'2027-02-03'
		);
		expect(weeks.slice(1, 7).map((week) => week.state)).toEqual([
			'good',
			'some',
			'none',
			'off',
			'now',
			'ahead'
		]);
		expect(tally(weeks)).toEqual({ good: 1, of: 3 });
	});

	it('keeps the old pace for weeks gone when it changes', () => {
		const before = goal({ times: 3 });
		const after = { ...before, ...withNewTimes(before, 2, '2027-02-03') };
		expect(timesIn(after, '2027-01-25')).toBe(3);
		expect(timesIn(after, '2027-02-01')).toBe(2);
		// Changed again the same week: the weeks before still have theirs.
		const again = { ...after, ...withNewTimes(after, 4, '2027-02-04') };
		expect(timesIn(again, '2027-01-25')).toBe(3);
		expect(timesIn(again, '2027-02-01')).toBe(4);
	});
});

describe('a day for it', () => {
	it('is a usual day, or any day while it’s still needed', () => {
		expect(isDayFor(goal(), '2026-12-31')).toBe(false);
		expect(isDayFor(goal(), '2027-01-05')).toBe(true);
		expect(isDayFor(goal({ weekdays: [1] }), '2027-01-05')).toBe(false);
		expect(isDayFor(goal({ days: ['2027-01-05'] }), '2027-01-05')).toBe(false);
		expect(isDayFor(goal({ weeksOff: ['2027-01-04'] }), '2027-01-05')).toBe(false);
	});

	it('can be ticked this week, up to today, from the day the goal starts', () => {
		expect(canTick(goal(), '2027-01-05', '2027-01-06')).toBe(true);
		expect(canTick(goal(), '2027-01-07', '2027-01-06')).toBe(false);
		expect(canTick(goal(), '2027-01-03', '2027-01-06')).toBe(false);
		expect(canTick(goal(), '2026-12-31', '2027-01-01')).toBe(false);
	});
});

describe('getting there', () => {
	it('asks nothing more, and holds no later week against anyone', () => {
		const there = goal({ days: ['2027-01-04', '2027-01-05'], reachedOn: '2027-01-13' });
		expect(isDayFor(there, '2027-01-20')).toBe(false);
		expect(reviewMonth(there, '2027-02-01')).toBeNull();
		expect(tally(weeksOf(there, '2027-06-01'))).toEqual({ good: 1, of: 1 });
		expect(eyesOf(there)).toBe(2);
		expect(eyesOf(goal())).toBe(1);
		expect(eyesOf(goal({ paintedOn: null }))).toBe(0);
	});
});

describe('looking back', () => {
	it('waits for a fortnight of the month, and asks once', () => {
		expect(reviewMonth(goal(), '2027-01-31')).toBeNull();
		expect(reviewMonth(goal(), '2027-02-01')).toBe('2027-01-01');
		expect(reviewMonth(goal({ startsOn: '2027-01-20' }), '2027-02-01')).toBeNull();
		const said = [{ month: '2027-01-01', answer: 'keep' as const, note: '' }];
		expect(reviewMonth(goal({ checkIns: said }), '2027-02-01')).toBeNull();
	});

	it('suggests easier after a thin month and never suggests more', () => {
		expect(review(goal(), '2027-01-01', '2027-02-10').suggests).toBe('easier');
		const days = weeksOf(goal(), '2027-02-10').flatMap((week) => [week.monday]);
		expect(review(goal({ times: 1, days }), '2027-01-01', '2027-02-10').suggests).toBe('keep');
		expect(timesAfter(1, 'easier')).toBe(1);
		expect(timesAfter(7, 'more')).toBe(7);
	});

	it('plans one stop ahead', () => {
		expect(milestoneDate('2027-01-01')).toBe('2027-03-31');
		expect(milestoneDate('2027-03-10')).toBe('2027-06-30');
		expect(milestoneDate('2027-12-10')).toBe('2027-12-31');
	});
});

describe('going easy', () => {
	const at = (skipped: string[], extra: Partial<Goal> = {}) =>
		feelsHeavy(goal({ skipped, ...extra }), '2027-01-14');
	const skips = ['2027-01-09', '2027-01-11', '2027-01-13'];
	const days = ['2027-01-05', '2027-01-06', '2027-01-08', '2027-01-12'];

	it('asks after a run of skips, unless it is getting done anyway', () => {
		expect(at(skips.slice(1), { days: ['2027-01-05'] })).toBe(false);
		expect(at(skips, { days: ['2027-01-05'] })).toBe(true);
		expect(at(skips, { days })).toBe(false);
	});

	it('asks after two quiet weeks, since nobody swamped stops to tap skip', () => {
		expect(feelsHeavy(goal(), '2027-01-12')).toBe(false);
		expect(feelsHeavy(goal(), '2027-01-19')).toBe(true);
		expect(feelsHeavy(goal({ weeksOff: ['2027-01-11'] }), '2027-01-19')).toBe(false);
	});

	it('counts marking where it’s at as keeping up with it', () => {
		const quiet = { days: [], ticked: [], startsOn: '2027-01-01' };
		const marks = [{ id: 'm', on: '2027-02-20', value: 3, note: '' }];
		expect(feelsHeavy(goal(quiet), '2027-02-24')).toBe(true);
		expect(feelsHeavy(goal({ ...quiet, marks }), '2027-02-24')).toBe(false);
	});

	it('asks once, then leaves it a month', () => {
		expect(at(skips, { easedOn: '2027-01-13' })).toBe(false);
		expect(feelsHeavy(goal({ easedOn: '2027-01-19' }), '2027-02-15')).toBe(false);
		expect(feelsHeavy(goal({ easedOn: '2027-01-19' }), '2027-02-16')).toBe(true);
	});

	it('never scores a week or a year that has gone badly', () => {
		expect(countLine(0, 3)).toBe('3 planned');
		expect(yearLine(goal({ days: ['2027-01-05'] }), { good: 1, of: 9 })).toBe('Done once');
		expect(isDayFor(goal({ skipped: ['2027-01-14'] }), '2027-01-14')).toBe(false);
	});
});

describe('words', () => {
	it('say where the week is without telling anyone off', () => {
		expect(weekLine(goal(), '2026-12-29')).toMatch(/^Starts /);
		expect(weekLine(goal(), '2027-01-04')).toBe('Two this week, whenever suits.');
		expect(weekLine(goal({ times: 1 }), '2027-01-10')).toBe('One this week, whenever suits.');
		expect(weekLine(goal(), '2027-01-10')).toBe(
			'Even one counts this week. If not, there’s next week.'
		);
		expect(weekLine(goal(), '2027-01-12')).toBe('New week, fresh start.');
		expect(thisWeek(goal({ days: ['2027-01-04', '2027-01-05'] }), '2027-01-05').state).toBe('good');
		expect(yearLine(goal({ days: ['2027-01-05'] }), { good: 0, of: 51 })).toBe('Done once');
		const there = goal({ days: ['2027-01-05', '2027-01-06'], reachedOn: '2027-01-13' });
		expect(yearLine(there, { good: 1, of: 22 })).toBe('Done 2 times on the way');
		expect(yearLine(goal(), { good: 3, of: 4 })).toBe('3 good weeks out of 4');
		expect(daysLine([0, 1, 3])).toBe('Mon, Wed and Sun');
	});
});

describe('the form', () => {
	const read = (fields: Record<string, string>) => {
		const form = new FormData();
		for (const [name, value] of Object.entries(fields)) form.set(name, value);
		return parseGoalForm(form);
	};

	it('needs a goal, a step and a pace, and is private unless shared', () => {
		expect(Object.keys(read({}).errors)).toEqual(['title', 'step', 'times']);
		const { input, valid } = read({ title: ' Swim ', step: 'Laps', times: '2', remindAt: '' });
		expect(valid).toBe(true);
		expect(input).toMatchObject({ title: 'Swim', counts: 'taps', shared: false, remindAt: null });
		expect(read({ title: 'a', step: 'b', times: '8' }).errors.times).toBeTruthy();
		expect(read({ title: 'a', step: 'b', times: '2', remindAt: '25:00' }).valid).toBe(false);
	});

	it('accepts every place to start as it comes', () => {
		for (const { title, step, times, counts } of IDEAS.filter((idea) => idea.title))
			expect(read({ title, step, times: String(times), counts }).valid).toBe(true);
	});
});

describe('a goal being got ready', () => {
	const blank = goal({ paintedOn: null });
	it('asks nothing until its first eye is painted', () => {
		expect(isDayFor(blank, '2027-02-02')).toBe(false);
		expect(feelsHeavy(blank, '2027-02-02')).toBe(false);
		expect(reviewMonth(blank, '2027-02-02')).toBeNull();
		expect(canTick(blank, '2027-02-02', '2027-02-02')).toBe(false);
		expect(weekLine(blank, '2027-02-02')).toBe('Paint the first eye to begin.');
	});
});
