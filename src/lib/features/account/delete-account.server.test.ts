import { beforeEach, expect, test, vi } from 'vitest';

/** The order of things matters: nothing is touched until the password's right, and the account
 *  isn't deleted while any of its files are left. */
const world = vi.hoisted(() => ({
	log: [] as string[],
	signedInAs: 'me',
	authError: null as { code?: string; status?: number } | null,
	files: [] as { bucket: string; path: string }[],
	stuck: false,
	deleteError: null as { message: string } | null
}));

vi.mock('$app/env/private', () => ({ SUPABASE_URL: 'http://x', SUPABASE_PUBLISHABLE_KEY: 'k' }));
vi.mock('#lib/features/expenses/expenses.server.js', () => ({ listGroups: vi.fn() }));
vi.mock('#lib/features/household/household.server.js', () => ({ getHousehold: vi.fn() }));
vi.mock('@supabase/supabase-js', () => ({
	createClient: () => ({
		auth: {
			signInWithPassword: async () => ({
				data: { user: world.authError ? null : { id: world.signedInAs } },
				error: world.authError
			}),
			signOut: async () => {}
		}
	})
}));
vi.mock('#lib/server/admin.server.js', () => ({
	adminReady: () => true,
	adminClient: () => ({
		rpc: async (_: string, { person }: { person: string }) => {
			world.log.push(`list ${person}`);
			return { data: world.files, error: null };
		},
		storage: {
			from: (bucket: string) => ({
				remove: async (paths: string[]) => {
					world.log.push(`remove ${bucket} ${paths.join()}`);
					if (!world.stuck) world.files = world.files.filter((file) => file.bucket !== bucket);
					return { error: null };
				}
			})
		},
		auth: {
			admin: {
				deleteUser: async (id: string) => {
					world.log.push(`delete ${id}`);
					return { error: world.deleteError };
				}
			}
		}
	})
}));

const { deleteAccount } = await import('./delete-account.server.js');

const signOut = vi.fn(async () => ({}));
const locals = () =>
	({
		supabase: { auth: { signOut } },
		user: { id: 'me', email: 'me@example.com' }
	}) as unknown as App.Locals;

beforeEach(() => {
	Object.assign(world, {
		log: [],
		signedInAs: 'me',
		authError: null,
		files: [
			{ bucket: 'avatars', path: 'me/a.jpg' },
			{ bucket: 'feed-photos', path: 'home/b.jpg' }
		],
		stuck: false,
		deleteError: null
	});
	signOut.mockClear();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

test('files go first, then the sign-in, then this phone is signed out', async () => {
	const session = locals();
	expect(await deleteAccount(session, 'right')).toEqual({ message: null });
	expect(world.log).toEqual([
		'list me',
		'remove avatars me/a.jpg',
		'remove feed-photos home/b.jpg',
		'list me',
		'delete me'
	]);
	expect(signOut).toHaveBeenCalledOnce();
	expect(session.user).toBeNull();
});

test('a wrong or missing password, or someone else’s, changes nothing', async () => {
	expect((await deleteAccount(locals(), '')).message).toBeTruthy();
	world.signedInAs = 'someone-else';
	expect((await deleteAccount(locals(), 'x')).message).toBeTruthy();
	world.authError = { code: 'invalid_credentials', status: 400 };
	expect((await deleteAccount(locals(), 'x')).message).toBe('That’s not your password.');
	world.authError = { code: 'over_request_rate_limit', status: 429 };
	expect((await deleteAccount(locals(), 'x')).message).toContain('Too many tries');
	expect(world.log).toEqual([]);
});

test('files that won’t go stop it, and so does the database saying no', async () => {
	world.stuck = true;
	expect((await deleteAccount(locals(), 'right')).message).toContain('wasn’t deleted');
	expect(world.log).not.toContain('delete me');

	Object.assign(world, { files: [], stuck: false, deleteError: { message: 'no' } });
	const session = locals();
	expect((await deleteAccount(session, 'right')).message).toContain('wasn’t deleted');
	expect(session.user).not.toBeNull();
	expect(signOut).not.toHaveBeenCalled();
});
