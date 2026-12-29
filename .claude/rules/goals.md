---
paths:
  - 'src/lib/features/goals/**'
  - 'src/routes/*app*/goal/**'
---

# Goals for the year

- Not announced yet: `GOALS_READY` in `goal.ts` is false while Brenton tries it on the live app from a quiet link at the foot of Preferences. Setting a goal turns on its Today card, reminders and sharing as normal. To launch: make it true, date the 1.7 release note, and point the journey at the You sheet.
- The goal is a Daruma (`Daruma.svelte`), Brenton's idea. Keep to the real custom: blank until it's set, the doll's left eye (our right) painted on setting it, the other on getting there (`reached_on`), a new doll each year, and it always gets back up, which is the feature's whole attitude to a missed week. Its reds are its own tokens and don't follow the theme. No pretend Japanese writing or accents.
- Getting there stops everything asking: Today's card, look backs and later weeks. It clears `remind_at`, since that's what the reminder function goes by, so Edit is hidden until the eye is taken back.
- Optional, one a person a year. The point is that it survives a bad week: a goal, one small step, a few times a week. December sets next year's (it starts on 1 January); any other month sets this year's from today.
- Private by default, because goals can be tender. Rows are readable only by their owner. "Share with home" shows housemates the goal, step and this week's count through `home_goals()`; never the why, notes or days. A policy can't hide columns, so don't open the tables up to housemates.
- The goal never goes into Today's AI line or any other AI prompt: a joke about someone's drinking or weight would be awful. The one AI helper (`builder.server.ts`) sees only what was typed into it, and is told never to set weight, calorie or body targets.
- No points and no streaks. Weeks are what count (`weeksOf`, `tally` in `goal.ts`), partly covered first and last weeks are never marked against anyone, and a week off is neutral. Changing the pace keeps the old one for weeks gone (`earlierTimes`).
- Copy never tells anyone off. A thin month suggests an easier pace; a good one doesn't suggest more, though it's offered.
- `counts`: workouts and dinners tick days by themselves (`goal_done_days` in the migration, `withSampleDays` in sample mode: change both). A day counted that way can't be unticked on the goal's page.
- The look back is for last month, once there's been a fortnight of it: `reviewMonth` and `claim_goal_reminders()` hold the same rule. Once answered it can't be answered again, or "easier" would drop the pace twice.
- Today: the card is with the games, near the front on a day for it, last otherwise. The offer to set one shows only from 26 December to 31 January, never beside Getting started, and "Not this year" is a cookie (`hb_goal_no`), not a row, so the table holds only people who chose to have a goal.
- Reminders go out with the task ones (`tasks/reminders.server.ts`), under the Jobs setting. With no usual days they only speak up when there are as many days left as goes left.
- The step is never put in a URL or a plan for them: plans are seen by everyone at home.
- Everything a goal switches on is private by default (Brenton's rule), and its money stays private even when the goal is shared: `home_goals()` must never return a pot, a tally or a treat. The push says "A nudge for your goal", never the goal or step, because phones light up on kitchen tables. New helpers (lists, plans) need an "Only me" version before a goal can use them.
- Money (`helpers.ts`, `GoalMoney.svelte`, the card on the Money tab): a savings pot is only what they say they've put away, never linked to a bank. Money kept is a usual night's cost times the days ticked, always worded as "about"; changing the cost restates the lot, on purpose.
- Drinking and going out less: count the nights that went their way, never drinks, slips or days since. `themeOf` works out which goals get the support line from their words, so no label about anyone's health is stored. That line (`Support.svelte`) is fixed wording, never the AI's; its numbers are Australian, checked December 2026.
- The builder only keeps a dollar figure the person typed (`amountsIn`), and the app does the weekly sums. If someone sounds in danger it returns 'care' and the page shows the support line instead of a goal.
- Setting one is two screens on purpose (Brenton: as simple as possible, less visual noise; it was seven): the goal, then a step and how often. Anything new goes behind a chip or on the change page, never on those two. No icons, cards or explaining lines there. The bad week question lives in the "Times a week, even a bad week" label.
- Joy goes in the doll, never in more things on the page (Brenton asked for joy straight after asking for less noise). It rolls in, rocks at a tick, jumps when the week comes good, a brush paints each eye, and the second eye throws gold. Tipping it eight times is a secret, so don't explain it anywhere in the app. Otherwise keep the gold for getting there, so it stays worth something.
- Letting a goal go takes everything it switched on (Brenton): reminders, ticks, look backs, its old nudges in the bell (they name the step), sharing, and Today's offer to set another. Only things of value on their own stay: money in a savings pot, and, when goals can make them, lists. `let_goal_go()` does it in one statement and wipes the row down to the pot, so a new kind of helper must be cleared there and in `letGoalGo`'s sample version. Plans aren't linked to a goal, so they stay.
