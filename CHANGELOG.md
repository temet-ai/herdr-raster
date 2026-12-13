# Changelog

What changed in each Raster release, for people who use it. Every release has a
section here before it is tagged; the release workflow publishes that section as the
release's notes and refuses a tag without one. Commit-level detail is in the
comparison link at the end of each release's notes.

Sections use these headings, leaving out any with nothing in them: **New**,
**Changed**, **Fixed**, **Security**, **Upgrading** (anything to do by hand).

## Unreleased

### New

- **The rainbow edge moves once a minute, and you can tune it.** It used to slide every
  frame, which keeps the whole window redrawing. Now it moves a step once a minute by
  default, and holds still while Herdr isn't in front. The command palette's Rainbow
  commands switch it on and off, choose smooth or stepped, and make it faster or slower.

- **Agents that never titled themselves can show their session's name.** A Claude
  Code session started by a script often keeps the title "Claude Code". Point the
  new `statusDir` setting at a folder of its status-line JSON and Raster shows the
  session's `session_name` instead.

### Changed

- **Tasks take one line.** Raster removes the matching folder and state from
  Codex titles. Hover for the full title and path. Narrow sidebars show `!` when
  an agent needs you.
- **A shared tab can use its issue as the heading.** An author and reviewer can
  sit together under `issue-380` without a separate “Tab 1” line. Click the label
  to rename the tab. Clearing a custom name restores the automatic label.
- **Branches fit beside their headings.** A matching worktree name takes the
  branch colour when there is work to push or pull. Empty machines keep the
  **+** in their header and lose the second new-space button.
- **Raster does much less in the background.** Git is asked twice per place instead of
  four times, at most six places at once, and only when a branch or ref changed, not on
  every `git status` an agent runs. The machine list is read when Herdr's machines change
  rather than every 15 seconds. Only the status files that changed are read. Working rows
  breathe, spinners turn and agents' clocks tick only while Herdr is in front. Repos no
  longer shown give back their folder watch.
- **Rows no longer read a "NEEDS YOU" from `fleet.live`.** The mod that shared it is
  gone; the "Needs you" pill, from Herdr's own agent states, is unchanged.

### Fixed

- **Tabs in different worktrees get their own headings.** Raster used the
  first terminal's checkout for a whole space. Each worktree now folds separately
  and the agent keys follow the displayed order.
- **Agents launched by command or alias don't stick on the command name.** When a
  terminal's title was still the running command or launcher (such as `ag` or `agy`
  for Antigravity), Raster showed that instead of the session's `session_name` or
  program name.
- **A sub-agent with its own pane shows once.** It had a row under its parent and
  another of its own. It now sits only under its parent (unless pinned), with its own
  status, done included, and clicking it goes to its pane.
- **Herdr's agent keys follow the sidebar.** `agent.next`, `agent.prev` and
  `agent.select` (Alt+Shift+1…9 here) went through agents in Herdr's space order, not
  card by card as drawn. They now follow the cards top to bottom, skipping folded
  machines and spaces.
- **Alt+↑/↓ keeps the row it moves to in view.** With machine cards, moving to a
  space on a card below the fold left it off screen; that card now scrolls in.
- **Titles keep a leading bracket or emoji.** "[web] login" lost its "[web]", and a
  title that is a path behind a status glyph counted as a name. Raster now cleans
  titles the way Herdr's own sidebar does.
- **A space whose name starts with an emoji shows the whole emoji on its tile.** Flags,
  skin tones and joined emoji were cut to their first code point.
- **A worktree sits under its project even when the main checkout has no space.** A
  space in a worktree was titled after the worktree's folder ("ISSUE-19") whenever no
  space was open in the repo's main checkout on that machine. It now goes under a
  heading with the repo's name and logo, like worktrees whose main checkout is open.
- **A slow answer from another machine no longer drops a space's repo grouping.** Its
  logo and worktree grouping stay until git answers, instead of vanishing and coming back.
- **A damaged saved value no longer takes the sidebar down.** It starts from defaults.
- **Machine cards no longer get stuck mid-drag.** A press on a card's header became a
  drag at once, and a release outside the sidebar never ended it, so the card stayed
  faded with a drop line following the pointer, and the shown machine's card filled
  with its rainbow. A drag now starts only once the pointer moves, carries on if the
  pointer leaves the sidebar and comes back, ends on a release anywhere in the window or
  a click elsewhere, and a dragged card is drawn without its rainbow.
- **Alt+↑/↓ follows the machine cards as drawn.** With more than one machine, the
  keys walked spaces in Herdr's own order, so after reordering the cards they jumped
  between machines and skipped some. They now go card by card, top to bottom.
- **A worktree's agents sit under its heading.** They were indented as far as the
  main checkout's agents, so they looked like part of the project above. They now
  step in as far as the worktree's heading does.
- **A worktree's branch isn't repeated beside its name.** A folder named
  `wright-fixes-2026-11-20` on branch `wright/fixes-2026-11-20` counted as a different name,
  so the branch showed next to it. Names that differ only in `/`, `-` or case now
  count as the same.
- **A project heading takes one line when it has no branch to show.** Its fold
  chevron sat on a second line under the rule by itself; it now ends the rule's line.
- **A project heading names the repo its terminals are in now.** A space named after
  the folder it started in (as scripts that open spaces name them) kept that name
  after its terminals moved to another repo, so the heading said one project while
  its logo showed another. Such a name now follows the space's live folder, like an
  unnamed space's; a name you chose stays.

## 0.2.0 (2026-11-17)

### New

- **Agents in one tab are grouped.** When two or more agents share a tab, a bracket
  in the project's colour joins them under the tab's name. It breathes while any of
  them is working and rests when they're all idle.
- **Rename a tab from the sidebar.** Click the tab's name over its agents to edit it
  in place. Enter or clicking away keeps it, Escape drops it, and an empty name gives
  the tab its number back. It is Herdr's own rename, so the name shows wherever Herdr
  shows tabs.

### Fixed

- **Agents in a shared tab show what they're doing.** A named tab used to label
  every agent in it, so two agents in "tab 3" both read "tab 3". Now each shows its
  own title (Claude Code names itself after its task), and an agent with no title
  yet shows its program. A named tab still labels an agent that is alone in it.

### Upgrading

- Copy the new `mods/raster/` over the old one (see the README's Install); your
  project logos in `mods/raster/projects/` are kept.

## 0.1.0 (2026-11-16)

### New

- **First release.** One sidebar list with a card per machine, projects as headings
  with their logos and git state, and each project's agents and terminals under it,
  with their state and how long they've been in it. Alt+↑/↓ walk the list; machine
  cards reorder by drag; projects and machines fold.
