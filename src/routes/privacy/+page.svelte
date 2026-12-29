<script lang="ts">
	/**
	 * What home base keeps, where, who can see it, how long, and what you can do about it. Open to
	 * everyone (stage.ts), signed in or not. Keep it true: when the app starts keeping something new
	 * (a table, a bucket, a cookie, something on the phone, an outside service), say so here.
	 */
	import InfoPage from '#lib/ui/InfoPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const CONTACT = 'brenton.weaver@gmail.com';
	const UPDATED = '29 December 2026';

	const COOKIES = [
		['Sign-in (sb-…-auth-token)', 'Keeps you signed in. Set by Supabase.', 'Until you sign out'],
		[
			'hb-theme',
			'Your light or dark choice and palettes, so the page paints right away.',
			'1 year'
		],
		['hb-display', 'Your Calmer screens and Today settings.', '1 year'],
		['plans-view', 'Whether Plans opens as List or Calendar.', '1 year'],
		['hb-report-period', 'Week, fortnight or month on money reports.', '1 year'],
		[
			'hb-report-hide-…',
			'Categories you’ve left out of a group’s reports, one per group.',
			'1 year'
		],
		['hb_started', 'That you’ve finished or hidden Getting started.', '1 year'],
		['hb_goal_no', 'That you said “Not this year” to setting a goal.', '60 days'],
		['hb_bills', 'That repeating bills were checked today on this phone.', '2 days'],
		['hb_invite', 'Holds an invite link while you sign up.', '7 days'],
		['hb_friend', 'Holds a friend link until you can accept it.', '14 days']
	] as const;
</script>

<svelte:head>
	<title>Privacy · home base</title>
	<meta
		name="description"
		content="What home base keeps, where it lives, who can see it, how long it stays and how to get it or delete it."
	/>
</svelte:head>

<InfoPage
	title="Privacy"
	lead="Everything home base keeps, where it’s kept, who can see it, how long it stays, and how to download or delete it, in plain words. Updated {UPDATED}."
	stage={data.stage}
>
	<section>
		<h2>The short version</h2>
		<ul>
			<li>
				What you put in your home is seen by the people in your home and no one else. Money is seen
				by the people in that group. Your own spending and work marks are seen only by you.
			</li>
			<li>No ads, no analytics, no trackers. Nothing is sold or shared for marketing.</li>
			<li>
				Your data is stored with Supabase and the app runs on Cloudflare. The AI helpers send only
				what you hand them to Anthropic, and only when you use one.
			</li>
			<li>
				You can download everything you can see at any time, and delete your account yourself in the
				app.
			</li>
		</ul>
	</section>

	<section>
		<h2>Who runs it</h2>
		<p>
			home base is a small, private app for people who live together and their friends. It’s made
			and run by Brenton Weaver, an independent developer in Sydney, Australia. Questions, requests
			or worries go to <a href="mailto:{CONTACT}">{CONTACT}</a>.
		</p>
	</section>

	<section>
		<h2>What it keeps</h2>

		<h3>Your account</h3>
		<ul>
			<li>Your email address, used to sign in and for sign-in and password emails.</li>
			<li>
				Your password, stored scrambled (hashed) by Supabase, so no one can read it, not even
				Brenton.
			</li>
			<li>When your account was made and when you last signed in, kept by Supabase’s sign-in.</li>
		</ul>

		<h3>Your profile</h3>
		<ul>
			<li>The name, nickname, initials, pronouns, birthday, colour and photo you choose to add.</li>
			<li>
				Your public profile: a line about you and up to five answers (your neighbourhood, what
				you’re known for, what you’re happy to help with, a favourite local spot, and what to ask
				you about).
			</li>
			<li>Your friend code, made the first time you look at it.</li>
			<li>
				Your preferences: light or dark and the palettes for each part of the day, Calmer screens
				and Today settings, the settle-up nudge amount, the snow globe, the pool light and its
				settings, and calendar choices.
			</li>
		</ul>

		<h3>Your home</h3>
		<ul>
			<li>The home’s name, time zone and currency, who lives there, and who the owners are.</li>
			<li>
				The suburb for the weather, if an owner picks one: its name and where it is to about a
				kilometre, never a street or address.
			</li>
			<li>
				Tasks and jobs: what needs doing, who’s on it, when it’s due, how it repeats, when to remind
				you and when it did, notes, and who ticked it off when.
			</li>
			<li>Lists and what’s on them, who ticked what, and the pantry staples you keep.</li>
			<li>
				Plans: what, when, where, any notes, a link, a photo and who’s bringing what. If a place is
				looked up online, its address, spot on the map, phone, website, menu link and opening hours,
				kept for your home so the same place needn’t be looked up again.
			</li>
			<li>
				Dinners: the recipe, servings, who’s cooking and when, whether it was cooked, star ratings
				and your answers to “How was it?”.
			</li>
			<li>
				Recipes the home adds and their photos. A recipe imported from a link brings the dish’s
				photo from that page, kept privately for your home only.
			</li>
			<li>
				Notes, including secret notes and up to 12 named photos per note (like a QR code for each
				smart light).
			</li>
			<li>Home feed posts, their photos, replies and reactions.</li>
			<li>
				House-sitter links: the message, which notes they show, whether chores show, and dates.
			</li>
		</ul>

		<h3>Money</h3>
		<ul>
			<li>
				Groups and who’s in them; expenses (what for, amount, who paid, how it’s split, category and
				day); bills that repeat; and settle-ups.
			</li>
			<li>
				Receipts you scan or attach, as a photo or PDF. A scanned receipt is kept the moment it’s
				scanned so it can be attached when you save.
			</li>
		</ul>

		<h3>Just yours</h3>
		<ul>
			<li>Your own spending group (“Just you”), which only you can ever be in.</li>
			<li>Work marks: which expenses you paid that were for work, and what share.</li>
			<li>
				Your goal for the year, if you set one: the goal, why it matters to you, the small steps and
				how often, any parts you’ve broken it into, your usual days and reminder time, the days
				you’ve done it, days you’ve skipped in the last month, weeks off, your monthly look backs
				and notes, how you’ll celebrate, and the days you painted each eye. If you use them, a list
				of what you need with rough prices, a savings target with what you’ve put in or taken out,
				and what a usual night costs you. If you measure it, what you’re counting, each number or
				feeling, its day and any note. Let a goal go and all of it is deleted, except a savings pot
				with money in it: that stays in Money with its list, under the goal’s name, until you delete
				it.
			</li>
		</ul>

		<h3>Games</h3>
		<ul>
			<li>
				Letterbox: your guesses each day, how you went, and whether you used the hint or shared.
			</li>
			<li>
				Baoyu: each day’s game (the table while you’re playing, the round and your flips), and the
				tiles you’ve collected.
			</li>
			<li>
				Bin Chicken: your three goes each day (when, where the picnic was, what you got to the bin)
				and the places you’ve picked.
			</li>
		</ul>

		<h3>Friends, postcards and plan invites</h3>
		<ul>
			<li>Who your friends are and since when, and anyone you’ve blocked.</li>
			<li>Friend requests you’ve sent and received, until they’re answered.</li>
			<li>
				Postcards you send and receive, their photos, reactions and replies. A postcard keeps a copy
				of the sender’s name, initials, colour and home name as they were when it was sent. A game
				challenge also carries that day’s result: your Letterbox grid, or your Baoyu tile and flips.
			</li>
			<li>Which homes a plan was shared with, and each person’s answer.</li>
		</ul>

		<h3>Notifications and phones</h3>
		<ul>
			<li>
				Notifications about things that happened (who did it, what kind, which thing, and for money
				the amount), and whether you’ve read or seen them.
			</li>
			<li>
				For each phone where you turn on notifications: the delivery address and keys your phone’s
				browser gives (an address at Apple, Google or Mozilla), the kinds you want, and your quiet
				hours.
			</li>
		</ul>

		<h3>Safety records</h3>
		<ul>
			<li>
				Invite, friend and house-sitter links are kept only as a scrambled fingerprint, so a link
				can be checked without being stored.
			</li>
			<li>
				A day’s record of friend codes you’ve tried (up to 20 a day), so codes can’t be guessed.
				Friend requests are limited to 10 a day and postcard photos to 40 a day.
			</li>
			<li>
				AI helpers are limited to 10 uses a minute per person. Cloudflare counts these; the count
				isn’t kept with your data.
			</li>
		</ul>
	</section>

	<section>
		<h2>What it doesn’t collect</h2>
		<ul>
			<li>
				No location. The home’s time zone and weather suburb are set by its owner, never read from
				your phone.
			</li>
			<li>No contacts, no microphone, no browsing history.</li>
			<li>
				Your camera and photos only when you pick a photo. Photos are shrunk on your phone before
				they’re sent, which also drops the hidden details phones attach, such as where a photo was
				taken. PDF receipts are sent as they are.
			</li>
			<li>
				Motion, only for the seasonal snow globe and the pool light, if you turn one on. It’s used
				on your phone and never sent.
			</li>
			<li>
				No ads, analytics, trackers or outside scripts. Fonts are served by home base itself, not by
				Google or anyone else.
			</li>
		</ul>
	</section>

	<section>
		<h2>Who can see it</h2>
		<p>
			Everything in a home is visible to everyone in that home, and to no one else, with these
			exceptions. Money in a group (and its receipts) is seen by the people in that group. Your own
			spending, your work marks and your goals are seen only by you. If you turn on Share with home
			for a goal, the people you live with see the goal, its first step, how many times you’ve done
			it lately and whether you’ve got there, and never why, your notes, which days or any money or
			measurements. What a goal needs goes in Lists, where your home can see it, only if you add it
			there. Your notifications and your phones’ notification settings are yours alone.
		</p>
		<p>
			Notes marked secret are hidden behind dots on screen and locked (encrypted) before they reach
			the database, so they can’t be read from the database alone.
		</p>
		<p>
			Anyone signed in to home base can see your public profile: your name, colour, your home’s
			name, the line about you and the answers you’ve added. Not your photo or your pronouns: those
			are for you and the people you live with. Someone you’ve blocked, or who has blocked you, sees
			nothing, including on plan guest lists.
		</p>
		<p>
			Friends also see your photo, and nothing in your home. A postcard is seen by everyone in the
			home it’s sent to and by you; both sides can react and reply, and anyone there can take it
			down or block you.
		</p>
		<p>
			Your friends and the people you live with see that you’ve played Letterbox or Baoyu today, not
			how you went. That stays yours until you share it or send a challenge postcard. Bin Chicken is
			a contest, so the people you live with see your best score for the day and how many goes
			you’ve had. Friends don’t, unless one of you sends the other a challenge postcard: then you
			each see how the other went at that picnic.
		</p>
		<p>
			When your home is invited to a plan, everyone in both homes sees the plan, who’s on it and
			each person’s answer. Only the home that made the plan can change it.
		</p>
		<p>
			Events from Apple Calendar follow their own rules, set out under
			<a href="#apple-calendar">Apple Calendar</a>: events from a calendar marked Only me are seen
			by the person who brought it in and no one else.
		</p>
		<p>
			A house-sitter link shows whoever has it a single page with only what the person who made it
			picked: a message, chosen notes (secret ones too, if picked) and the chores. Never money, and
			not note photos. It stops working at midnight after its last day (in your home’s time zone),
			or sooner if someone in the home stops it.
		</p>
		<p>
			As the person running the service, Brenton can reach the database to keep it working and fix
			problems. He doesn’t look through homes, and won’t without your say-so or a legal requirement.
			He can’t read secret notes or passwords from the database.
		</p>
	</section>

	<section>
		<h2>AI helpers</h2>
		<p>
			The helpers are optional and use Claude, made by Anthropic. Each one only fills in an ordinary
			form for you to check and save; nothing is ever saved by the AI on its own. When you use one,
			only what it needs is sent, for that one job:
		</p>
		<ul>
			<li>
				<strong>Fill it in</strong> (new plan or task): the words you typed and today’s date. For a plan,
				also the screenshot you add, or for a link, the event’s page, which home base’s server fetches
				and passes on. For a task, also the first names of the people in your home, so it knows who you
				mean.
			</li>
			<li>
				<strong>Finding a place</strong> for a plan: the place’s name and suburb, and your home’s nearest
				big city, to search the web with. Never who’s going or anything else from the plan.
			</li>
			<li>
				<strong>Recipe import:</strong> the text you paste, the photo you take, or for a link, the page
				itself, which home base’s server fetches and passes on.
			</li>
			<li>
				<strong>Suggest a step</strong> (setting a goal): the goal as you typed it. Nothing else about
				you, and never your progress or your savings.
			</li>
			<li>
				<strong>Find what I’ll need</strong> (for a goal): the goal as you typed it, your home’s currency
				and its nearest big city, to search the web for prices with. Never your list, your savings or
				anything else about you.
			</li>
			<li><strong>Scan a receipt:</strong> the photo or PDF you pick.</li>
			<li>
				<strong>Build a workout:</strong> what you typed and picked (time, gear, goal, anything to avoid),
				the names and muscle groups of your Hevy exercises, and, if you leave Use my Hevy history on,
				the names, days and muscle groups of your last two weeks of workouts. Your weights stay out: starting
				weights are worked out by home base’s server, not by the AI.
			</li>
			<li>
				<strong>Training plan:</strong> your training answers, your Hevy exercise list and the muscle
				groups you trained in the last two weeks. If Use these when planning is on (Training › Body),
				also your height and your latest body measurements with how they’ve moved, told to the AI never
				to comment on them, and, if Apple Health is connected, two heart summaries (resting heart rate
				this week and how it’s moved, and your average heart rate in sessions), never the readings. When
				you plan again: the last plan’s sessions and what you asked to change. To change a session for
				today: that session’s exercises, the time you have and what’s sore. For the weekly check-in: counts
				only (week of the block, sessions done, lifts stalled, and how much resting heart rate is up,
				if it is). Weights and progress are worked out by home base’s server, never by the AI.
			</li>
			<li>
				<strong>The line about your day on Today:</strong> your chores, tonight’s dinner and who’s cooking,
				today’s plans, and who owes whom and roughly how much, by first name. It’s asked for when you
				open Today and something has changed since the last one, and kept on your phone. Turn it off with
				Daily summary in You &amp; friends › Preferences.
			</li>
			<li>
				<strong>Letterbox’s hint:</strong> the day’s word, to write a clue for it. Nothing about you.
			</li>
		</ul>
		<p>
			If you don’t use them, nothing is sent. Anthropic handles what it receives under <a
				href="https://www.anthropic.com/legal/privacy">its privacy policy</a
			>.
		</p>
	</section>

	<section id="apple-calendar">
		<h2>Apple Calendar</h2>
		<p>
			Connecting your calendars is optional, and only you can connect your Apple Account (You &amp;
			friends › Preferences › Calendars). Here is exactly what that involves.
		</p>
		<h3>What home base keeps</h3>
		<ul>
			<li>
				<strong>Your Apple Account email</strong> and an <strong>app-specific password</strong>,
				never your Apple Account password. The password is locked (AES-256-GCM) with a key kept on
				home base’s server, apart from the database, so it can’t be read from the database alone,
				not even by Brenton. It’s never sent to anyone’s phone, yours included, after you type it.
			</li>
			<li>
				<strong>The list of your calendars</strong>: each one’s name, colour, whether it comes into
				Plans, whether it’s Only me, whether home base can write to it, the default alert you picked
				for new plans, and whether it’s where dinners go.
			</li>
			<li>
				<strong>A copy of each event</strong> from the calendars you chose, for the last week and the
				next 90 days: its title, time, place, notes and link as a plan, plus the event exactly as Apple
				sent it (alerts and map pins included), so nothing is lost when a change is written back. Older
				events that came in stay as history. For a dinners calendar, a copy of each dinner event home
				base wrote.
			</li>
			<li>
				<strong>Changes waiting to go to iCloud</strong>, if iCloud didn’t answer straight away.
				They’re sent and removed within minutes. If a newer change in Calendar replaced one made in
				home base, the plan keeps a note of when that happened, shown on its page for a week.
			</li>
		</ul>
		<h3>Who can see it</h3>
		<ul>
			<li>
				<strong>Your email, password and calendar connection:</strong> only you.
			</li>
			<li>
				<strong>Events from calendars you bring in:</strong> everyone in your home, like any plan. Others
				in your home also see those calendars’ names and colours, and the name of the dinners calendar.
				They can change or delete those events, and home base makes the change in iCloud using your connection.
			</li>
			<li>
				<strong>Events from calendars you mark Only me:</strong> you, and nobody else, in your home or
				out of it. They can’t be shared with friends’ homes. When one changes, the other phones in your
				home are told only that plans changed, never which or what, so they can refresh.
			</li>
			<li>
				<strong>Friends’ homes:</strong> see an event only if someone invites their home to it, like any
				plan, and never an Only me one.
			</li>
			<li>
				<strong>The saved copies of events and the waiting changes:</strong> no one through the app. Only
				home base’s server reads them, to keep the calendars in step.
			</li>
		</ul>
		<h3>What home base does with it</h3>
		<ul>
			<li>
				Every five minutes, and after a plan is saved, home base’s server signs in to iCloud with
				your app-specific password, over an encrypted connection, and reads <strong
					>only the calendars you chose</strong
				>. It writes to them only to make a change someone in your home made in home base, or to add
				the home’s plans to the default calendar if you pick one of yours. Pick a dinners calendar
				and it adds each planned dinner there: the dish, who’s cooking and when. It writes to that
				calendar, but doesn’t read it into Plans unless you turn it on there too.
			</li>
			<li>
				It never adds invitees to an event, so iCloud never emails anyone. It never reads your other
				calendars, contacts or anything else in iCloud.
			</li>
			<li>
				This runs with nobody signed in, so the server uses a master key for the database. That key
				is kept as a secret on Cloudflare, never in the app or on any phone, and the code that uses
				it touches only calendars, their events, plans and planned dinners, one home at a time.
			</li>
			<li>
				Its records note only counts (how many events were read or sent), never what an event says.
			</li>
		</ul>
		<h3>Worth knowing</h3>
		<ul>
			<li>
				If you share an iCloud calendar with someone outside your home, they see changes made in
				home base too, as they would changes made on your phone.
			</li>
			<li>
				If you change your Apple Account password or revoke the app-specific password, sync pauses
				and home base tells you. Nothing is read or written until you enter a new one.
			</li>
		</ul>
		<h3>Stopping</h3>
		<ul>
			<li>
				Turn a calendar off and its events leave home base. Disconnect, or leave the home, and your
				password, calendar list and every event that came from them are deleted from home base. The
				home’s own plans stay, and none of your own events are deleted from your calendars.
			</li>
			<li>
				Stop using a dinners calendar and home base takes the coming dinners it added back out of
				it. Past ones stay, and if you disconnect instead, they all do.
			</li>
			<li>
				Revoke the app-specific password at account.apple.com any time and home base can’t reach
				your calendars at all.
			</li>
		</ul>
	</section>

	<section id="hevy">
		<h2>Hevy</h2>
		<p>
			Connecting Hevy is optional, and only you can connect yours (You &amp; friends › Preferences ›
			Hevy).
		</p>
		<ul>
			<li>
				<strong>What home base keeps:</strong> your Hevy API key, locked the same way as an Apple password
				(AES-256-GCM, with a key kept apart from the database) and never sent back to any phone; your
				Hevy username; and a copy of your Hevy exercise list (names, muscle groups and equipment), so
				workouts can be built from it.
			</li>
			<li>
				<strong>Training:</strong> if you set it up, your answers (goal, days, session length, gear, experience,
				anything to go easy on), your plan with its targets and each lift’s progress, and a copy of your
				logged Hevy workouts from the last 90 days on (exercises, sets, weights, reps, effort and times),
				with what home base made of each.
			</li>
			<li>
				<strong>Body measurements:</strong> kept in your Hevy, not in home base (weight, body fat and
				a few tape measurements, one entry a day). home base reads them when you open Training and adds
				today’s when you log them. It keeps only your height, if you give it, and whether to use them
				when planning.
			</li>
			<li>
				<strong>Who can see it:</strong> your key, username, exercise list, training answers, plan, workout
				history and body measurements, only you. Workouts you build, and your training sessions for the
				coming week, are tasks, so everyone in your home sees them like any chore: the name, the day and
				the exercises (with their target weights). Only you can change one or send it to Hevy.
			</li>
			<li>
				<strong>What it does with your Hevy:</strong> reads your exercises, workouts and body measurements
				(a workout logged from a routine ticks off its task), adds the measurements you log, adds a folder
				of routines when you start a plan, adds a routine when you send a workout, and changes those routines’
				targets as you progress (and for a lighter week). It never changes or deletes your logged workouts.
				Disconnect removes the key and the copy of your exercises; routines already sent stay in Hevy.
			</li>
		</ul>
	</section>

	<section>
		<h2>Apple Health</h2>
		<p>
			Optional, and only you can connect yours (You &amp; friends › Preferences › Apple Health).
			home base can’t read Apple Health itself; an iPhone Shortcut you build sends the readings.
		</p>
		<ul>
			<li>
				<strong>What home base keeps:</strong> heart rate, active energy and resting heart rate, each
				a time and a number, for six months; and a key for your Shortcut, kept only as a scrambled hash
				(the same way as invite links), with when it last sent anything.
			</li>
			<li>
				<strong>Who can see it:</strong> only you. It shows on your own workouts and on Training › Body.
				Nobody else in your home can read it.
			</li>
			<li>
				<strong>What the AI sees:</strong> two summaries when it plans your training, if Use these when
				planning is on, and nothing else.
			</li>
			<li>
				<strong>Stopping:</strong> Disconnect stops the key. Delete my health readings deletes every reading
				straight away.
			</li>
		</ul>
	</section>

	<section>
		<h2>Where it lives</h2>
		<ul>
			<li>
				<strong>Supabase</strong> stores the database and files (photos, receipts), handles sign-in
				and its emails, and carries live updates between phones (<a
					href="https://supabase.com/privacy">their privacy policy</a
				>).
			</li>
			<li>
				<strong>Cloudflare</strong> runs the app itself and may keep short-lived request logs, such
				as IP addresses, to keep it running and secure (<a
					href="https://www.cloudflare.com/privacypolicy/">their privacy policy</a
				>).
			</li>
			<li>
				<strong>Hevy</strong> receives your key with each request home base makes for you, and what
				you send it (<a href="https://www.hevyapp.com/privacy-policy/">their privacy policy</a>).
			</li>
			<li>
				<strong>Anthropic</strong> runs Claude for the AI helpers above (<a
					href="https://www.anthropic.com/legal/privacy">their privacy policy</a
				>).
			</li>
			<li>
				<strong>Apple, Google or Mozilla</strong> deliver phone notifications, depending on your phone
				and browser. Each notification is encrypted before it leaves home base, so the delivery service
				can’t read it; your phone unlocks it and shows it.
			</li>
			<li>
				<strong>Apple</strong> holds your calendars in iCloud; home base’s server talks to it only
				for the calendars you connect (<a href="https://www.apple.com/legal/privacy/"
					>their privacy policy</a
				>).
			</li>
			<li>
				<strong>Open-Meteo</strong> gives the weather on Today. home base’s server asks it for the
				suburb’s rounded position (or the city in the home’s time zone) and nothing else: no names,
				no accounts, and Open-Meteo sees a visit from Cloudflare, not from your phone (<a
					href="https://open-meteo.com/en/terms">their terms</a
				>).
			</li>
			<li>
				<strong>OpenStreetMap</strong> finds the spot on the map for a place you look up for a plan,
				so it has a pin in Apple Calendar. home base’s server sends it the venue’s address and
				nothing else, and OpenStreetMap sees a visit from Cloudflare, not from your phone (<a
					href="https://osmfoundation.org/wiki/Privacy_Policy">their privacy policy</a
				>).
			</li>
			<li>
				<strong>Recipe websites:</strong> when you import from a link, home base’s server visits that
				page (and its photo). The site sees a visit from Cloudflare, not from your phone.
			</li>
		</ul>
		<p>These services may store data outside Australia.</p>
	</section>

	<section>
		<h2>How it’s protected</h2>
		<ul>
			<li>
				Every connection is encrypted (HTTPS), and browsers are told never to use anything else.
			</li>
			<li>
				Every table in the database is locked to the home it belongs to (row-level security), so one
				home can’t read another’s data, even by mistake in the app.
			</li>
			<li>
				Photos and receipts are kept in private storage and only shown to signed-in people who are
				allowed to see them. Receipts open in a sealed-off view that can’t run anything.
			</li>
			<li>
				Secret notes and Apple app-specific passwords are encrypted (AES-256-GCM) with a key kept
				apart from the database. Losing that key would make them unreadable, even to Brenton.
			</li>
			<li>
				Calendar sync’s master database key lives only as a secret on Cloudflare. The address that
				starts a sync answers nothing without it.
			</li>
			<li>
				The app only runs its own code: a content security policy blocks scripts from anywhere else.
			</li>
		</ul>
	</section>

	<section>
		<h2>On your phone</h2>
		<p>
			Some things are kept on your phone, not on a server, to make the app quick and work offline.
			None of it is for tracking.
		</p>

		<h3>Cookies</h3>
		<div class="table">
			<table>
				<thead>
					<tr><th>Cookie</th><th>What it’s for</th><th>Kept for</th></tr>
				</thead>
				<tbody>
					{#each COOKIES as [name, purpose, kept] (name)}
						<tr><td><code>{name}</code></td><td>{purpose}</td><td>{kept}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>

		<h3>Other storage on your phone</h3>
		<ul>
			<li>
				<strong>A copy of what you’ve opened</strong> (tasks, lists, plans, money, the feed, notes and
				the pages you’ve visited), so the app opens straight away. Kept for up to a day, separately for
				each person, and removed when you sign out.
			</li>
			<li>
				<strong>The app’s files and pages for offline use,</strong> kept by the app’s service worker.
				Saved page data is kept for up to a day and forgotten whenever you save something, pull to refresh,
				sign out or get a new version.
			</li>
			<li>
				<strong>Small settings:</strong> a copy of your theme, today’s AI line about your day, the latest
				weather reading, when you tapped Not now on a settle-up nudge, your answer to the snow globe’s
				motion question, and whether the launch screen has played this session.
			</li>
			<li>
				<strong>The connection log:</strong> slow requests on this phone and where their time went. It
				stays on the phone and is only sent if you copy it and send it yourself.
			</li>
		</ul>
	</section>

	<section>
		<h2>How long it’s kept</h2>
		<ul>
			<li>
				What’s in your home stays until someone deletes it, or until the last person leaves the
				home, which deletes the home and everything in it.
			</li>
			<li>Notifications are deleted after 60 days.</li>
			<li>
				Friend requests stay until answered. Blocking someone, or becoming friends, clears requests
				between you.
			</li>
			<li>A scanned receipt that was never saved with an expense is removed after a day.</li>
			<li>
				Calendar connections, and the events that came through them, stay until you turn a calendar
				off, disconnect or leave the home. Changes waiting to go to iCloud are removed once sent.
			</li>
			<li>
				Invite links last a week and friend links two weeks, unless stopped sooner. House-sitter
				links end at midnight after their last day.
			</li>
			<li>
				Deleting a photo, receipt, note, recipe or post deletes its file too. Deleting an expense
				deletes its receipt.
			</li>
			<li>
				Delete your account and it’s gone straight away. Supabase’s own backups may hold copies for
				a limited time after that, under their policy.
			</li>
		</ul>
	</section>

	<section>
		<h2>Your data, your call</h2>
		<ul>
			<li>
				<strong>See and fix it:</strong> everything you’ve added can be changed or deleted in the app,
				from its own page.
			</li>
			<li>
				<strong>Download it:</strong> Home › Help &amp; privacy › Download my data gives you everything
				you can see, as a file (photos are listed by name rather than included). Secret notes come with
				their title only, and nothing that works as a key is in it: no phone push keys, house-sitter link
				codes or calendar addresses.
			</li>
			<li>
				<strong>Notifications:</strong> turn them off, pick which kinds, or set quiet hours, for each
				phone, in You &amp; friends › Preferences.
			</li>
			<li>
				<strong>Leave a home:</strong> Home settings › Leaving. If you’re the last one there, the home
				and everything in it is deleted.
			</li>
			<li>
				<strong>Friends:</strong> remove or block anyone from their page in You &amp; friends. Blocking
				takes their postcards off your home’s feed and stops new ones.
			</li>
			<li>
				<strong>Clear this phone:</strong> signing out removes the saved copy of your data and the offline
				pages from the phone.
			</li>
			<li>
				<strong>Delete your account:</strong> tap your face on Home, then Delete my account, and
				enter your password. Your profile, friends, posts, replies, postcards, photos of yours, own
				spending, goals, calendars, health, training and games are deleted straight away. Plans,
				lists, jobs, notes and recipes you added to a home others still use stay there without your
				name, and a surprise you were planning is shown to them. Shared expenses, their receipts and
				repayments stay under “Former housemate”, so nobody’s balance changes. If you’re the only
				one in your home, it goes too. Can’t sign in? Email <a href="mailto:{CONTACT}">{CONTACT}</a> from
				the address you signed up with.
			</li>
		</ul>
	</section>

	<section>
		<h2>Questions and complaints</h2>
		<p>
			Email <a href="mailto:{CONTACT}">{CONTACT}</a> about anything on this page, to ask what’s kept
			about you, or to have something corrected or removed. If you’re not happy with the answer, you
			can contact the Office of the Australian Information Commissioner at
			<a href="https://www.oaic.gov.au">oaic.gov.au</a>.
		</p>
	</section>

	<section>
		<h2>Changes</h2>
		<p>
			If this page changes in a way that matters, the app will say so before it takes effect. What
			changed in each version of the app is in the <a href="/release-notes">release notes</a>.
		</p>
	</section>
</InfoPage>
