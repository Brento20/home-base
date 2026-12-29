---
paths:
  - 'src/lib/features/{lists,tasks}/**'
  - 'src/routes/*app*/lists/**'
---

# Lists, Shopping, tasks and repeats

## Lists

- Lists and Tasks follow Reminders. Lists: the Shopping card on top, then My lists as one inset grouped panel (a colour circle per list, picked from its id; what's left on the right; New list is the panel's last row) and Past lists as its own row. A list's ticked items gather at the foot under "N ticked · Clear" (`clearTicked`). Tasks are grouped by due date (Overdue in red, Today, Tomorrow, Next 7 days, Later, No date; Today and Tomorrow rows leave the date off), with an Everyone | Mine switch (`?who=mine`: yours and nobody's). Rows have no chevrons; hairlines start at the text. A task's details are a label-left, value-right grouped panel.
- Lists | Tasks is a switch between two views of one screen, like Plans' List | Calendar: the heading and switch live in `routes/(app)/lists/+layout.svelte` (shown only on those two pages), so they stay put and the pill slides while just the content below changes. `TAB_VIEWS` in `src/lib/ui/tabs.ts` lists such views: moving between them skips the page slide and reveal, and swiping on either moves between tabs. Add a tab's future views there.
- Every home has one pinned Shopping list (`lists.pinned`, one per home by a unique index): it never finishes into Past lists (the completion trigger skips it), can't be deleted (RLS and `deleteList`), and can be renamed. `ensureShoppingList` makes it when a home has none. `ShoppingCard.svelte` is its widget on Today and Lists: a preview of what's to get and a quick-add field that posts to `/lists/[id]?/add` with `navigate: false`, keeps the keyboard up and says "Added …" in the count line. Adding something already on a list unticked doesn't duplicate it (`addListItem` returns false; the action says so).

## Tasks

- Checklist rows only tick from the circle (its button covers the row's height). On a task row the rest of the row opens the task's read-only details page (`/lists/tasks/[id]`, shaped like a plan's: Edit top right goes to `/edit`, Tick it off or Put it back, delete at the foot); a dinner opens its cook view; on a list item, tapping the name renames it in place (Return or leaving the field saves, Escape puts it back).
- Ticking something off that leaves the screen returns `{ ticked: { id, title } }` from the action, and the page shows `UndoToast` ("Ticked off: … · Undo") just above the tab bar.
  - Both use question labels, and optional extras sit behind `+` chips: hidden checkboxes whose labels are the chips, with CSS showing the field. They work before scripts load and can't be closed once opened.
  - The task form shows what needs doing, who's on it (`AssigneeChoice`) and when (`DueChoice`); `+ Repeat` (`RepeatChoice`), `+ Reminder` and `+ Note` sit behind chips. Task notes use the existing `tasks.notes` column.
  - New task (`/lists/tasks/new`, with `?title=` from the quick bar and `?date=` from an empty calendar day) mirrors New plan: a heading from `HEADINGS.newTask` and the AI helper (`?/describe` → `readTask`). Edit task uses the same form.
  - The quick bar on Tasks only adds a title (anyone, no date) and links to the full form. The `+` in the Lists header on Tasks opens New task.
- Reminders (`tasks.remind_at`, 20261231000700_task_reminders.sql): a time on the due day in the home's zone, to the assignee or, with none, everyone at home. The 5-minute schedule posts `/task-reminders` (`reminders.server.ts`, which sends goal reminders too), and `claim_due_reminders()` marks, notifies and hands over the phones in one statement, so overlapping runs can't send twice. Sent at most once: a push that fails isn't retried, but the notification is in the centre. Over an hour late it's dropped. Changing the day or time re-arms it (trigger), other edits don't. Quiet hours and the Jobs setting apply. Chores only, not dinners or workouts.
- Repeats are stored as text: the presets (none, weekly, fortnightly, monthly) or `every-N-unit` (days, weeks, months, years; N 1 to 99), read with `repeatFromForm`. The database's `next_occurrence` and `nextDueDate` in repeat.ts must agree; `repeat.test.ts` checks the same dates.
