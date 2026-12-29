<script lang="ts">
	/**
	 * What's in home base and what changed, version by version, plus how to put it on the Home
	 * Screen. Open to everyone (stage.ts), linked under Privacy on sign-up and in Home › Help &
	 * privacy. A new version goes at the top of the versions, newest first.
	 */
	import InfoPage from '#lib/ui/InfoPage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const CONTACT = 'brenton.weaver@gmail.com';
</script>

<svelte:head>
	<title>Release notes · home base</title>
	<meta
		name="description"
		content="What’s in home base, what changed in each version, and how to add it to your Home Screen."
	/>
</svelte:head>

<InfoPage
	title="Release notes"
	lead="What’s in home base, what changed in each version, and how to add it to your Home Screen."
	stage={data.stage}
>
	<section id="install">
		<h2>Add home base to your Home Screen</h2>
		<p>
			Added to the Home Screen, home base opens full screen like any other app, with its launch
			screen, offline pages and phone notifications. On iPhone, notifications only work from the
			Home Screen icon, not from a browser tab.
		</p>

		<h3>iPhone, Safari</h3>
		<ol>
			<li>Open Safari and go to home base.</li>
			<li>
				Tap <strong>•••</strong> to the right of the address bar, then <strong>Share</strong>. On
				iOS 18 and earlier, tap the Share button (the square with an arrow) in the toolbar.
			</li>
			<li>
				Scroll down and tap <strong>Add to Home Screen</strong>. If it isn’t there, tap
				<strong>Edit Actions</strong> at the foot of the list and add it.
			</li>
			<li>
				Leave <strong>Open as Web App</strong> switched on. Keep the name “home base”, then tap
				<strong>Add</strong>.
			</li>
			<li>Open home base from its new icon and sign in.</li>
		</ol>
		<p>
			With Open as Web App switched off, the icon is a plain bookmark that opens in a Safari tab,
			without notifications or the full-screen app.
		</p>

		<h3>iPhone, Chrome</h3>
		<ol>
			<li>Open Chrome and go to home base.</li>
			<li>
				Tap the <strong>Share</strong> button in the address bar (top right). With the address bar
				at the bottom, tap <strong>•••</strong> then <strong>Share</strong>.
			</li>
			<li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
			<li>Check the name and tap <strong>Add</strong>.</li>
			<li>Open home base from its new icon and sign in.</li>
		</ol>

		<h3>Android, Chrome</h3>
		<ol>
			<li>Open Chrome and go to home base.</li>
			<li>Tap <strong>⋮</strong> at the top right.</li>
			<li>
				Tap <strong>Add to Home screen</strong> (or <strong>Install app</strong>), then
				<strong>Install</strong>.
			</li>
		</ol>

		<h3>Good to know</h3>
		<ul>
			<li>
				The Home Screen app keeps its own sign-in, so you may need to sign in once more the first
				time you open it.
			</li>
			<li>
				Turn on notifications from the app itself, in You &amp; friends › Preferences. iPhone only
				asks from a tap inside the Home Screen app.
			</li>
			<li>
				When an update is ready, the app says so. Tap <strong>Refresh</strong> to switch to it.
			</li>
			<li>
				To remove it, touch and hold the icon and choose <strong>Remove App</strong> (iPhone) or
				<strong>Uninstall</strong> (Android).
			</li>
		</ul>
	</section>

	<section id="version-1-7">
		<h2>Version 1.7 · 30 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Goals, whenever you’ve got one.</strong> Each gets a Daruma, the good-luck doll from Japan:
				paint one eye to start your goal and the other when you get there. home base helps you find one
				small step, break it down, list what you’ll need and save up for it. It’s just for you unless
				you share it with home.
			</li>
			<li>
				<strong>A goal update each month.</strong> The first tile on Today asks how last month went. Keep
				going, ease off or step it up.
			</li>
			<li>
				<strong>Where to find it.</strong> At the top of Tasks and Plans, or tap your face on Home, then
				Your goal.
			</li>
		</ul>
	</section>

	<section id="version-1-6">
		<h2>Version 1.6 · 16 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Letterbox.</strong> A new five-letter word every day at 2am, the same for everyone. Six
				goes, a hint from the third if you’re stuck, and a little burst when you get it. It sits in Today’s
				row until you’ve played. Friends see you’ve played; your score stays yours until you share it,
				or send a friend a challenge postcard.
			</li>
			<li>
				<strong>Reminders at a set time.</strong> Give a task a time and your phone buzzes on the day
				it’s due: bins tonight, 6 pm. It goes to whoever’s on it, or everyone at home if it’s anyone’s.
			</li>
			<li>
				<strong>Screenshot to plan.</strong> On New plan, add a screenshot of a ticket, an invite or a
				booking (or paste one you’ve copied) and the day, time, place and booking details fill themselves
				in, ready to check.
			</li>
			<li>
				<strong>Delete your account yourself.</strong> Tap your face on Home, then Delete my account.
				It says what goes and what stays with your home, asks for your password, and happens straight
				away.
			</li>
			<li>
				Three more expense categories: Entertainment, Night out and Repayment, so less ends up in
				Other.
			</li>
			<li>Lamb and goat join the proteins in Plan dinner.</li>
			<li>
				<strong>A default alert for Apple Calendar.</strong> In You &amp; friends › Preferences › Calendars,
				pick when Calendar reminds you about plans added in home base. All-day plans alert at 9 am.
			</li>
			<li>
				<strong>Dinners in Apple Calendar.</strong> Pick a dinners calendar in You &amp; friends › Preferences
				› Calendars, and every dinner you plan shows there with who’s cooking.
			</li>
			<li>
				Look a place up for a plan and its event in Apple Calendar gets a map pin, when the address
				is found on the map.
			</li>
			<li>
				If a plan is changed here and in Apple Calendar, and Calendar’s change was newer, the plan
				now says that’s the one that was kept.
			</li>
			<li>
				<strong>Plans with more to them.</strong> Give a plan a photo, a link to the booking or tickets,
				and a vibe (date night, party, celebrate, chill or adventure) that colours its page and its card
				on Today. The vibe suggests itself from the name. Within a week of a plan, its page shows the
				weather for its time and place.
			</li>
			<li>
				<strong>Who’s bringing what.</strong> Parties and plans with friends get a list everyone can add
				to and say what they’ll bring, from their own phone.
			</li>
			<li>
				<strong>Surprises.</strong> Plan something for the people you live with and they see only “Surprise”,
				the time and your hint, here and in the calendar. When it’s time, they unwrap it.
			</li>
			<li>
				<strong>Places, found for you.</strong> Type where a plan is, or let an invite say, and it’s looked
				up online: the address, phone, menu and opening hours, for you to add with one tap. The plan then
				has Directions, Call and Menu buttons, the hours for that day, and on the day, when to leave to
				get there on time.
			</li>
			<li>
				<strong>Invites that do the rest.</strong> Read an invite, a ticket or an event’s link and everything
				else it says is offered too: a reminder to reply, the dress code, what you’re bringing, the ticket
				kept for the door, and its other days as plans of their own. A plan at the same time as another
				says so as you pick the time.
			</li>
			<li>
				<strong>Keen to try.</strong> See a recipe you’d like to make another night? Tap Keen to try on
				it. It waits on its own shelf in Plan dinner with your face on it, so you can see what you’re
				both keen on. Rating it once you’ve made it takes it off.
			</li>
			<li>
				Plan dinner’s list is easier to get through: your favourites and what you’re keen to try sit
				on shelves at the top, and the full list below is one line a recipe, A to Z. Search and
				filters work as before.
			</li>
		</ul>
		<h3>Changed</h3>
		<ul>
			<li>
				<strong>Your text size.</strong> home base now follows the text size you’ve set on your iPhone
				(Settings › Display &amp; Brightness › Text Size, and Larger Text). At the bigger sizes, words
				wrap rather than getting cut off. Small grey text is a little darker, so it’s easier to read.
			</li>
			<li>
				<strong>Light or dark, automatically.</strong> Appearance has a new Automatic setting, and it’s
				the default: home base goes light or dark with your iPhone. Light and Dark are still there if
				you’d rather pick.
			</li>
			<li>
				<strong>Home is about the house.</strong> Jobs, house info and notes, with what’s new in one row
				and a bell for every notification. Tap your face for your account: profile, friends, preferences,
				home settings, the house-sitter link, help and privacy, and your data.
			</li>
			<li>
				A + at the top right of every tab, in the same place, for adding whatever that tab is about.
			</li>
			<li>
				<strong>A tidier top to Today.</strong> The date and the + share the top, the day’s line reads
				as a neat two lines, and the week’s scores sit under it in words: “CJ 2, you 1”. The New task
				or plan field has gone; the + does that now, Task first.
			</li>
			<li>
				<strong>Small touches.</strong> Switches squash under your finger. A slow Save, a send to Hevy
				or a photo upload fills its button as it goes. The ⋯ menu on a post grows out of the ⋯, and giving
				a reaction makes it pop. In Display’s settings, picking an option slides the highlight across.
				Tapping into a search brings in Cancel, and an armed Delete shows the seconds you have left to
				tap again. A problem with a form slides gently into place, and new bests on a workout summary
				rise in one by one.
			</li>
			<li>
				Calmer screens: cards are quieter, and the one thing each screen is about catches the light.
				Colour is kept for what you can tap and what’s new.
			</li>
		</ul>
	</section>

	<section id="version-1-5">
		<h2>Version 1.5 · 16 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Training.</strong> Answer six quick questions and get a plan built around your goal, days
				and gear, from your own Hevy exercises. Start it and it’s waiting in Hevy as a folder of routines.
			</li>
			<li>
				After each session you log, every lift goes up, holds or eases back on its own, and the
				routine in Hevy follows. A weekly line says how it’s going, and suggests a lighter week when
				lifts stall.
			</li>
			<li>
				Your past workouts, with each lift’s sets and best, and today’s session in a tap. Short on
				time or something sore? Change today’s session without touching the plan.
			</li>
			<li>
				Each plan shows a body lit up where the work goes, with a short take on the week. Not
				feeling it? Plan it again and say what to change.
			</li>
			<li>
				<strong>Body.</strong> Log your weight, body fat and measurements (they’re kept in Hevy), see
				how they’ve moved, and let Claude take them into account when it plans. Only you see them.
			</li>
			<li>
				Your sessions sit in Today’s row and on the task list like any chore, and tick themselves
				off (point and all) once you log them in Hevy. Workouts you send to Hevy do the same.
				They’re on the Plans calendar too.
			</li>
			<li>
				Charts for your weekly volume, each main lift and your weight, drawn the same way as Money’s
				reports.
			</li>
			<li>
				<strong>Apple Health.</strong> An iPhone Shortcut brings your Apple Watch’s heart rate and energy
				into each workout, and resting heart rate onto Body. If it’s up, the check-in suggests a lighter
				week. Set it up in Preferences › Apple Health: make a key, copy the prompt, and paste it into
				the Shortcuts app.
			</li>
			<li>
				<strong>A new body map.</strong> Front and back split down the middle, each muscle its own etched
				glass panel, lit by how much it’s worked, with the sets either side. A small one shows what each
				session works.
			</li>
			<li>
				<strong>Workouts, then against now.</strong> Each workout sits next to the last time you did it:
				volume and time with last time’s under them, new bests on their own tiles, and sets by muscle
				with how each moved. Recent workouts show their new bests too.
			</li>
			<li>The Training tile on Today shows what’s on. Post update lives with the feed.</li>
		</ul>
	</section>

	<section id="version-1-4">
		<h2>Version 1.4 · 15 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Workouts with Hevy.</strong> Connect your Hevy in Preferences, then build a session from
				your own Hevy exercises: say what you’re after, pick the time, gear and goal, and it skips what
				you trained lately and starts from your last weights. Check it, change it, and it’s a task like
				any other. Send it to Hevy and it’s waiting in your routines.
			</li>
			<li>
				Type something like “leg day” in the box on Today and <em>Build workout</em> appears.
			</li>
		</ul>
	</section>

	<section id="version-1-3">
		<h2>Version 1.3 · 10 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Weather,</strong> quietly: the temperature sits beside the month on Today. Tap it for
				the day’s sky, high and low, and the chance of rain when there’s a real one. It’s for the city
				in your home’s time zone until an owner picks your suburb in Home settings.
			</li>
			<li>
				When the day calls for it, one line under the date says so: <em>Rain from 5pm</em>,
				<em>Storms now</em>, <em>Hot one, 37°</em>. On an ordinary day there’s nothing there.
			</li>
		</ul>
	</section>

	<section id="version-1-2">
		<h2>Version 1.2 · 7 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Apple Calendar,</strong> in You &amp; friends › Preferences › Calendars: connect
				your Apple Account with an app-specific password and choose which calendars come in. Their
				events show in Plans with the calendar’s colour. Mark a calendar <strong>Only me</strong> and
				nobody else in the home sees its events.
			</li>
			<li>
				<strong>Both ways:</strong> pick a home base calendar and every plan made in home base goes there,
				so it’s in everyone’s Calendar app. Change or delete an event in home base or in Calendar and
				the other follows within a few minutes. If both change at once, the newer change wins. One day
				of a repeating event can be changed or deleted here; the whole series is changed in Calendar.
			</li>
			<li>
				If iCloud stops accepting the password, home base tells you in What’s new, and anything
				changed meanwhile goes across once you put in a new one.
			</li>
		</ul>
		<p>
			The <a href="/privacy">privacy page</a> has a new section on what calendar sync reads and keeps.
		</p>
	</section>

	<section id="version-1-1">
		<h2>Version 1.1 · 4 December 2026</h2>
		<h3>New</h3>
		<ul>
			<li>
				<strong>Skinny dip,</strong> in You &amp; friends › Preferences under the snow globe: the bottom
				of a pool behind every page, with light moving through the water. Tap anywhere for a ripple, drag
				for a trail, tilt your phone to move the light, shake it to splash. Choose day, night, or the
				time of day, with golden hours from 7 to 9 and 5 to 7.
			</li>
		</ul>
		<h3>Fixed</h3>
		<ul>
			<li>Staying signed in on a weak signal: the app no longer signs you out after an hour.</li>
			<li>Today no longer looks empty for a few minutes right after you sign in.</li>
		</ul>
	</section>

	<section id="version-1">
		<h2>Version 1 · 30 November 2026</h2>
		<p>
			The first full version of home base: the shared jobs, plans, dinners, money and notes of a
			home, plus friends in other homes, in one app on your phone.
		</p>

		<h3>Today</h3>
		<ul>
			<li>
				The date, the home’s scores and a line about your day: your chores, tonight’s dinner and
				who’s cooking, today’s plans and who owes whom.
			</li>
			<li>
				What’s coming up in a row of cards, the Shopping list with quick add, and the newest posts
				from the home feed.
			</li>
			<li>
				The add bar: type once, then add it as a task or make it a plan with the words already
				filled in.
			</li>
			<li>A gentle nudge when you’re a set amount behind in a money group, if you want one.</li>
		</ul>

		<h3>Plans</h3>
		<ul>
			<li>
				List or Calendar, and Plans opens the way you left it. Dinners show on the calendar too.
			</li>
			<li>Describe a plan the way you’d text it and “Fill it in” sets the day, time and place.</li>
			<li>
				Invite a friend’s home to a plan. Everyone answers for themselves and sees who’s going.
			</li>
		</ul>

		<h3>Lists and Tasks</h3>
		<ul>
			<li>
				A Shopping list that’s always there, plus your own lists. Ticked items gather at the foot,
				ready to clear.
			</li>
			<li>
				Tasks grouped by when they’re due, with Everyone or Mine, repeats, notes, who’s on it, and
				Undo after ticking something off.
			</li>
			<li>
				Shop for dinners: the coming week’s recipes turned into one shopping list, with what you
				probably have set aside.
			</li>
		</ul>

		<h3>Dinner and recipes</h3>
		<ul>
			<li>66 recipes to start with, plus your own, scaled to however many are eating.</li>
			<li>
				Import a recipe from a link, pasted text or a photo of the page, photo of the dish included.
			</li>
			<li>
				Plan who’s cooking and when, cook from a step-by-step view, and rate it after. Five stars
				makes it a favourite.
			</li>
		</ul>

		<h3>Money</h3>
		<ul>
			<li>
				Shared groups with fair splits, balances and settling up, and bills that repeat by
				themselves.
			</li>
			<li>
				“Just you” for your own spending, receipts you can scan or attach, and work expenses marked
				for tax time with a download of the lot.
			</li>
			<li>
				Reports by week, fortnight or month, with a ring of categories you can tap and filter.
			</li>
		</ul>

		<h3>Home</h3>
		<ul>
			<li>
				This week’s jobs for everyone, the Wi-Fi card (share it as a QR code) and handy contacts,
				all read from your notes.
			</li>
			<li>Notes with photos, and secret notes that stay locked and hidden until you tap Show.</li>
			<li>House-sitter links that show a sitter only what you pick, and never money.</li>
			<li>The home feed: photo posts, replies and reactions.</li>
		</ul>

		<h3>Friends</h3>
		<ul>
			<li>Add friends by link, by friend code, or from their profile, and block anyone.</li>
			<li>Send postcards to a friend’s home feed: a photo, a message or both.</li>
			<li>A public profile with a few optional answers about you.</li>
		</ul>

		<h3>Notifications</h3>
		<ul>
			<li>What’s new at the top of Home, with a dot on the tab and a badge on the app icon.</li>
			<li>
				Phone notifications for friends, postcards, posts, plans, money and jobs. Pick the kinds and
				set quiet hours for each phone.
			</li>
		</ul>

		<h3>Make it yours</h3>
		<ul>
			<li>Light or dark, with a different palette for morning, day and evening.</li>
			<li>
				Calmer screens: less glow, steady placeholders, fewer cards on Today, or a plain list
				instead.
			</li>
			<li>A snow globe from 27 November to Christmas Day. Give your phone a shake.</li>
		</ul>

		<h3>Faster and steadier</h3>
		<ul>
			<li>
				The app keeps a copy of what you’ve seen on your phone, so screens open straight away and
				only ask for what’s changed. Opening the app went from hundreds of requests to a handful.
			</li>
			<li>
				The pages you’re likely to open next are fetched ahead while you look, so tapping into a
				list, a plan or a money group opens at once.
			</li>
			<li>Saving takes one trip, and the page you land on is already there.</li>
			<li>Changes made on another phone in your home show up without a refresh.</li>
			<li>
				When something does take a moment, you see the shape of the page coming, not a blank screen.
			</li>
			<li>It keeps working on a patchy connection, and the pages you’ve opened work offline.</li>
		</ul>

		<h3>Not yet</h3>
		<ul>
			<li>Repeating bills are added when someone opens the app on or after their day.</li>
			<li>House sitters don’t see note photos.</li>
			<li>Deleting your account is by email for now.</li>
		</ul>
	</section>

	<section>
		<h2>Tell us what you think</h2>
		<p>
			Something slow, broken or confusing, or an idea? Use Send feedback in Home › Help &amp;
			privacy, or email <a href="mailto:{CONTACT}">{CONTACT}</a>. How your data is handled is on the
			<a href="/privacy">privacy page</a>.
		</p>
	</section>
</InfoPage>
