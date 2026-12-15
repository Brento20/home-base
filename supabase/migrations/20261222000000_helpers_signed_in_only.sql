-- The yes/no helpers that row-level security and storage policies use are for signed-in people.
-- Nobody signed out reads those tables, so they don't need them; two of them take a profile id
-- and would answer "is this person in that home?" for ids someone already had. Signed-in use,
-- and the policies that call them, are unchanged.

revoke execute on function
	public.is_household_member(uuid),
	public.shares_household_with(uuid),
	public.can_use_list(uuid),
	public.can_see_task(uuid),
	public.is_profile_in_household(uuid, uuid),
	public.is_household_owner(uuid),
	public.is_expense_group_member(uuid, uuid),
	public.can_see_feed_post(uuid),
	public.can_use_feed_photo(text),
	public.can_see_avatar(text),
	public.can_use_expense(uuid)
from public, anon;

grant execute on function
	public.is_household_member(uuid),
	public.shares_household_with(uuid),
	public.can_use_list(uuid),
	public.can_see_task(uuid),
	public.is_profile_in_household(uuid, uuid),
	public.is_household_owner(uuid),
	public.is_expense_group_member(uuid, uuid),
	public.can_see_feed_post(uuid),
	public.can_use_feed_photo(text),
	public.can_see_avatar(text),
	public.can_use_expense(uuid)
to authenticated;
