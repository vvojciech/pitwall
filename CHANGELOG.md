# Changelog

## 0.10.4 (2026-12-13)

- The daemon no longer stops answering while long sessions run. A usage report on a 400 MB
  transcript outlasted the panel's 60-second refresh, so each refresh started another parse of the
  same file; 11 threads held the Python lock and the panel showed "Pitwall is not running". Now
  one report runs at a time, and requests that arrive meanwhile share its result.
- A transcript is read one record at a time. A 146 MB transcript now peaks at 51 MB of memory;
  before, the whole file was held as Python objects.

## 0.10.3 (2026-12-12)

- The usage bar no longer disappears after one slow reply on a busy Mac. It keeps the last figures,
  and while it has none yet it asks again after 5 seconds, not after a minute.

## 0.10.2 (2026-12-09)

- The daemon uses much less CPU with many long sessions open. The timeline reads only the last
  4 MB of a transcript. The panel reads a growing transcript again at most every 5 minutes, so
  today's activity can lag by that much. Before, it parsed each live transcript in full, some of
  them over 200 MB, every minute and every 2 seconds.
- The panel no longer flashes "Pitwall is not running" on a busy Mac. It keeps the last state
  through 2 failed refreshes and does not stack a new refresh behind a slow one.
- A hung `lsof` no longer takes the panel down. `lsof` can hang in the kernel and ignore a kill.
  The port scan started a new one every 5 seconds, each one held a daemon thread, and the panel's
  requests queued behind them until it showed "Pitwall is not running". Now each `lsof` gets
  5 seconds, and while one hangs no other starts; the ports list stays empty.
- The daemon log no longer fills with a ConnectionResetError traceback each time a hook gives up.

## 0.10.1 (2026-12-07)

- The daemon restarts itself when iTerm2 restarts. Before, it lost its iTerm2 connection, kept
  running, and the panel showed "No agents yet" until a manual restart.

## 0.10.0 (2026-11-20)

- The activity page splits Claude's tokens by model family (Opus, Fable, Sonnet, Haiku) and shows
  Fable's share for the range and per day. On the panel, hover the limits to unfold today's split, same bars.
- Cache reads are left out of the split: they are most of a long session's tokens, so with them
  the model a session started on drowns out the rest. Subagents count in the split, as they count
  against the plan; the other totals stay main sessions only.
- Plan limits stay one figure: Claude Code doesn't report a limit per model.

## 0.9.2 (2026-11-06)

- Cards of agents started before iTerm2 restarted keep updating. iTerm2 gives every tab a new id
  when it restarts, and those agents still reported the old one.

## 0.9.1 (2026-10-23)

- Codex credits show next to the Codex limits when you have some.
- The activity page shows how many five-hour windows are left before the weekly reset.
- Reset times more than six days out show the date, not only the weekday.
- After a limit reset, the Claude bars show the new use. Before, a session that saw the old,
  higher use kept it on screen until the window ended.

## 0.9.0 (2026-10-20)

- A **Settings** button turns optional features off. Off hides the feature and stops its work:
  Ports off stops the port scan, Undo off stops the snapshot before each prompt.
- Choices live in `~/.pitwall/settings.json`. No file means everything is on, as before.

## 0.8.0 (2026-10-13)

- A Scheduled section above Ports lists the scheduled prompts of every agent, soonest first.
  Click a row to go to its agent.
- Stop takes two clicks in place: [] turns into a red Stop under the pointer. It resets after
  3 seconds.
- Tooltips show at once, not after the browser's delay. The card timer and the top bar counts
  have tooltips with clock times.
- The race form says why Start is disabled.
- Undo and Hand off work after the agent's worktree is removed. Before, they failed with
  "rev-parse --git-path index ... exit status 128".

## 0.7.4 (2026-10-12)

- Hand off, Review loop and race diffs work when your git config sets an external diff tool such
  as difft. Before, they failed with "git diff ... returned non-zero exit status 128", because the
  service could not find the tool on its PATH.

## 0.7.3 (2026-10-12)

- Hand off and Review loop only offer the agents installed on your Mac. Without Codex, both used
  to pick it by default and open a split running a command that doesn't exist.
- A card opens one of Timeline, Hand off and Review loop at a time. Opening one closes the others.

## 0.7.2 (2026-10-11)

- The Claude plan limits are now the newest values across all sessions. Before, the last session
  to draw its status line won, and an idle session sent the limits of its last reply: an old
  week figure and no 5-hour figure.
- Your own status line command gets the same newest limits, so an idle tab no longer shows an old
  week or 5-hour figure.

## 0.7.1 (2026-10-10)

- Background tasks and scheduled prompts show an icon for their kind instead of a word, so a
  narrow panel shows more of each prompt. Hover an icon for its name.
- The top bar shows the counts as icons: background tasks, scheduled prompts and the time to the
  next run. It fits on one line again at the usual panel width.

## 0.7.0 (2026-10-10)

- **Scheduled prompts** on each Claude Code card: `/loop` wake-ups, repeating jobs and one-shot
  reminders. Each row shows the prompt and a live countdown to its next run. Hover for the
  schedule in plain words, the reason Claude gave for a wake-up, and when Claude Code deletes a
  repeating job (after 7 days). The run before that limit shows as "last in ..." in amber.
- The **×** on a row stops that job. Pitwall asks the agent to cancel it, and the row goes when
  the agent confirms.
- The top bar shows how many prompts are scheduled across all agents and when the next one runs.
  On a narrow panel the counts move to their own line.
- Fixed: panel messages (such as "Turn undone") were hidden behind the usage strip at the bottom.

## 0.6.0 (2026-10-10)

- Plan limit bars have two layers: the share of the limit used, and the share of the window that
  has passed, with a mark at its end. A used bar past the mark means the limit runs out before
  the window resets. Hover a bar for both numbers.
- An **Update** button shows in the top bar of the panel when a newer Pitwall is on GitHub. It runs
  `pitwall update`, and the panel comes back by itself. Pitwall checks with `git fetch` every 6
  hours; `launchctl setenv PITWALL_UPDATE_CHECK 0` turns the check off.
- Fixed: `pitwall update` ran the old installer after it pulled the new code. (#3)
- `pitwall install` no longer says it creates the venv when the venv is already there.
- Fixed: the panel and the activity page showed empty Codex rows on a Mac without Codex. They
  now show only the agents that are installed. (#2)
- Fixed: `pitwall install` printed a pip upgrade warning on the stock macOS Python. (#1)

## 0.5.1 (2026-10-10)

- Codex checked end to end: card, task, last action, context ring, Allow, Deny and timeline.
- Fixed: the timeline showed Codex commands as JavaScript (`tools.exec_command({cmd:...})`). It
  now shows `Bash <command>`, as the card does.
- Fixed: `pitwall install` and `pitwall update` could fail with "Bootstrap failed: 5" when the
  service was already running, and leave it stopped. Pitwall now waits for launchd.
- Fixed: Codex warned "clamping Interrupt hook timeout to 3s". Pitwall's Codex Interrupt hook now
  asks for 3 seconds. The change keeps the hook trusted.

## 0.5.0 (2026-10-10)

- Claude's questions (AskUserQuestion) show on the card with their options, not as a permission
  prompt. A single-choice question takes one click; other questions collect picks until **Send**.
  Pitwall types the answers only when the menu is on screen and nobody answered part of it.
- Fixed: a card could show `<task-notification>` as its task, from state that an older version saved.

## 0.4.1 (2026-10-10)

- All tab signal colours are dark: dark amber for waiting, dark green for finished, dark red for
  failed.
- Fixed: after a restart, a tab could keep a bright colour from an older version, because Pitwall
  took its own leftover colour for the user's. Pitwall now recognises its own colours and badges,
  old and new, and clears leftovers when it starts.

## 0.4.0 (2026-10-10)

- A context ring on each agent card shows how full its context window is: neutral, then amber from
  80% and red from 90%. Hover for the percentage, window size and tokens. The status line wrapper
  now also keeps one status file per Claude session; files older than three days are removed.

## 0.3.0 (2026-10-10)

- Removed: dev server tabs. Pitwall no longer takes a dev server away from the session; Claude
  runs it as it chooses, normally as a background task, which the card lists. The
  `PITWALL_DEV_TABS` setting is gone.
- Changed: the "finished" tab colour is a very dark green, so it does not shout.

## 0.2.0 (2026-10-10)

- The code map shows the work, not the whole project: "This turn" (files read, edited, or changed
  since the last prompt, also through shell commands) and "Uncommitted" (everything that differs
  from the last commit). Chips count changed, visited and read files, and lines.
- One code map above Ports follows the agent in your active tab. The Map buttons on cards are gone.
- Cards list each Claude Code agent's background work (shells, sub-agents, monitors, scheduled
  wake-ups), and the header counts it.
- Fixed: pasted prompts (hand-offs, review messages, Send to Claude) did not update the card's task,
  the timeline or the prompt count. Claude Code wraps pasted text in tags, which Pitwall skipped.
- Changed: dev server logs go to `.pitwall/` inside the project (hidden from git), so Claude reads
  them without a permission prompt.
- Tested live with real Claude agents: Allow, Deny, dev server tabs, Send to Claude, Hand off and a
  review loop.

## 0.1.0 (2026-10-10)

The first release.

- Agent sidebar in the iTerm2 toolbelt for Claude Code and Codex: state, task, last action,
  timer, and a click that gives the agent's pane keyboard focus.
- Allow and Deny for permission prompts, sent only when the prompt is on screen.
- Tab colour and badge signals; the native iTerm2 tab status for Codex.
- Undo and Redo for an agent's turn, from git tree snapshots.
- Code map: folders by type, files read and edited this turn, the blast radius of an edit.
- Timeline, Hand off, review loops and agent races.
- Shared memory between Claude Code and Codex.
- Failed commands with "Send to Claude" and "Fix with"; busy port help.
- Dev server tabs and a ports list.
- Activity page and plan limit meters for Claude and Codex.
- `pitwall install`, `update`, `uninstall`, `doctor`, `activity`, and a one-line
  installer.
