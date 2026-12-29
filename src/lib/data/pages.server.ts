import type { Cookies } from '@sveltejs/kit';
import { getGroup } from '#lib/features/expenses/expenses.server.js';
import { groupPeople } from '#lib/features/expenses/group-people.js';
import { getHousehold } from '#lib/features/household/household.server.js';
import type { Profile } from '#lib/types.js';
import type { PageName } from './domains.js';
import { _read as list } from '../../routes/(app)/lists/[id]/+page.server.js';
import { _read as listsPast } from '../../routes/(app)/lists/past/+page.server.js';
import { _read as listsDinners } from '../../routes/(app)/lists/dinners/+page.server.js';
import { _read as task } from '../../routes/(app)/lists/tasks/[id]/+page.server.js';
import { _read as taskEdit } from '../../routes/(app)/lists/tasks/[id]/edit/+page.server.js';
import { _read as taskNew } from '../../routes/(app)/lists/tasks/new/+page.server.js';
import { _read as tasksPast } from '../../routes/(app)/lists/tasks/past/+page.server.js';
import { _read as dinner } from '../../routes/(app)/dinner/+page.server.js';
import { _read as recipe } from '../../routes/(app)/dinner/[id]/+page.server.js';
import { _read as recipeEdit } from '../../routes/(app)/dinner/[id]/edit/+page.server.js';
import { _read as cook } from '../../routes/(app)/dinner/cook/[taskId]/+page.server.js';
import { _read as post } from '../../routes/(app)/feed/[id]/+page.server.js';
import { _read as postNew } from '../../routes/(app)/feed/new/+page.server.js';
import { _read as note } from '../../routes/(app)/home/notes/[id]/+page.server.js';
import { _read as noteView } from '../../routes/(app)/home/notes/[id]/view/+page.server.js';
import { _read as homeSettings } from '../../routes/(app)/home/settings/+page.server.js';
import { _read as sitter } from '../../routes/(app)/home/sitter/+page.server.js';
import { _read as groupLayout } from '../../routes/(app)/money/[groupId]/+layout.server.js';
import { _read as group } from '../../routes/(app)/money/[groupId]/+page.server.js';
import { _read as expense } from '../../routes/(app)/money/[groupId]/expenses/[expenseId]/+page.server.js';
import { _read as expenseNew } from '../../routes/(app)/money/[groupId]/expenses/new/+page.server.js';
import { _read as bill } from '../../routes/(app)/money/[groupId]/recurring/[billId]/+page.server.js';
import { _read as reports } from '../../routes/(app)/money/[groupId]/reports/+page.server.js';
import { _read as settle } from '../../routes/(app)/money/[groupId]/settle/+page.server.js';
import { _read as settlement } from '../../routes/(app)/money/[groupId]/settlements/[settlementId]/+page.server.js';
import { _read as work } from '../../routes/(app)/money/work/+page.server.js';
import { _read as notificationsPage } from '../../routes/(app)/notifications/+page.server.js';
import { _read as person } from '../../routes/(app)/people/[id]/+page.server.js';
import { _read as plan } from '../../routes/(app)/plans/[id]/+page.server.js';
import { _read as planEdit } from '../../routes/(app)/plans/[id]/edit/+page.server.js';
import { _read as planImport } from '../../routes/(app)/plans/import/+page.server.js';
import { _read as planNew } from '../../routes/(app)/plans/new/+page.server.js';
import { _read as letterbox } from '../../routes/(app)/games/letterbox/+page.server.js';
import { _read as letterboxStats } from '../../routes/(app)/games/letterbox/stats/+page.server.js';
import { _read as binChickenChallenge } from '../../routes/(app)/games/bin-chicken/[postcard]/+page.server.js';
import { _read as binChicken } from '../../routes/(app)/games/bin-chicken/+page.server.js';
import { _read as mahjong } from '../../routes/(app)/games/baoyu/+page.server.js';
import { _read as mahjongCabinet } from '../../routes/(app)/games/baoyu/cabinet/+page.server.js';
import { _read as mahjongTreasure } from '../../routes/(app)/games/baoyu/cabinet/[id]/+page.server.js';
import { _read as goal } from '../../routes/(app)/goal/+page.server.js';
import { _read as goalNew } from '../../routes/(app)/goal/new/+page.server.js';
import { _read as goalEdit } from '../../routes/(app)/goal/edit/+page.server.js';
import { _read as goalMeasure } from '../../routes/(app)/goal/measure/+page.server.js';
import { _read as goalUpdate } from '../../routes/(app)/goal/update/+page.server.js';
import { _read as goalGear } from '../../routes/(app)/goal/gear/+page.server.js';
import { _read as goalPot } from '../../routes/(app)/goal/pot/[id]/+page.server.js';
import { _read as points } from '../../routes/(app)/points/+page.server.js';
import { _read as postcard } from '../../routes/(app)/postcards/[id]/+page.server.js';
import { _read as postcardNew } from '../../routes/(app)/postcards/new/+page.server.js';
import { _read as profile } from '../../routes/(app)/profile/+page.server.js';
import { _read as profileOther } from '../../routes/(app)/profile/[id]/+page.server.js';
import { _read as profileDetails } from '../../routes/(app)/profile/details/+page.server.js';
import { _read as profileEdit } from '../../routes/(app)/profile/edit/+page.server.js';
import { _read as profileManage } from '../../routes/(app)/profile/manage/+page.server.js';

/**
 * Each page's loader, as /data runs it for a page's piece (domains.ts, PAGES). The loader is the
 * `_read` its route file exports, written as a server load always was, and run here with the
 * /data request's session: the same locals and cookies, the page's params and address. Its
 * `parent()` gives what the layouts above it would: you and your home, and in a money group the
 * group and its people.
 */
/** What `parent()` adds for a page inside a money group. */
export interface GroupContext {
	group: Awaited<ReturnType<typeof getGroup>>;
	people: Profile[];
}

const READERS = {
	list,
	listsPast,
	listsDinners,
	task,
	taskEdit,
	taskNew,
	tasksPast,
	dinner,
	recipe,
	recipeEdit,
	cook,
	post,
	postNew,
	note,
	noteView,
	homeSettings,
	sitter,
	groupLayout,
	group,
	expense,
	expenseNew,
	bill,
	reports,
	settle,
	settlement,
	work,
	notificationsPage,
	person,
	plan,
	planEdit,
	planImport,
	planNew,
	letterbox,
	letterboxStats,
	binChicken,
	binChickenChallenge,
	mahjong,
	mahjongCabinet,
	mahjongTreasure,
	goal,
	goalNew,
	goalEdit,
	goalGear,
	goalMeasure,
	goalUpdate,
	goalPot,
	points,
	postcard,
	postcardNew,
	profile,
	profileOther,
	profileDetails,
	profileEdit,
	profileManage
} satisfies Record<PageName, unknown>;

interface Session {
	locals: App.Locals;
	cookies: Cookies;
	url: URL;
}

export async function readPage(
	session: Session,
	name: PageName,
	params: Record<string, string>,
	address: URL
): Promise<unknown> {
	const parent = async () => {
		const { household, me } = await getHousehold(session.locals);
		if (!params.groupId) return { household, me };
		const group = await getGroup(session.locals, params.groupId);
		const people = groupPeople(group.memberIds, household.members);
		return { household, me, group, people };
	};
	const event = {
		locals: session.locals,
		cookies: session.cookies,
		params,
		url: address,
		route: { id: null },
		parent,
		depends: () => {},
		setHeaders: () => {},
		untrack: <T>(fn: () => T) => fn(),
		isDataRequest: true,
		isSubRequest: true,
		fetch,
		getClientAddress: () => '',
		platform: undefined,
		request: new Request(address)
	};
	const read = READERS[name] as unknown as (event: unknown) => Promise<unknown> | unknown;
	return read(event);
}
