# Changelog

What changed in each Raster release, for people who use it. Every release has a
section here before it is tagged; the release workflow publishes that section as the
release's notes and refuses a tag without one. Commit-level detail is in the
comparison link at the end of each release's notes.

Sections use these headings, leaving out any with nothing in them: **New**,
**Changed**, **Fixed**, **Security**, **Upgrading** (anything to do by hand).

## Unreleased

### Changed

- **An agent's icon shows its status.** It keeps its own colours while the agent
  works, turns green when the agent stops and grey after an hour. This replaces
  the spinner, the ring and the done dot. “Needs you” is now plain text.
- **Raster uses less CPU while agents work.** The spinner and the pulsing tab
  bracket made Herdr redraw the whole window for every frame. Both are gone; the
  bracket stays solid while an agent in the tab works.

### Fixed

- **A tab that changes to another repo moves to that repo's heading.** It used
  to stay under the project its space began in, with the new folder in front of
  its name. It now joins the repo's heading, or gets one if the repo has none.
  Tabs in a space you named stay together under that name.
- **Spaces in the same folder share a heading when the folder isn't in git.**
  Raster only grouped spaces by repo, so a project without one got a new heading,
  in a new colour, for every space opened in it. A space you gave another name
  keeps its own heading.

## 0.3.0 (2026-12-13)

### New

- **Shared tabs can show the issue number.** When an author and reviewer
  share the only tab in a worktree, the worktree heading doubles as the
  unnamed tab's label. Both agents appear under `issue-380` without an extra
  “Tab 1” line. Raster can also use a matching `issue` label such as
  `project#380` from their terminals. Click the label to rename the tab or
  clear the name to restore the automatic label.
- **You can adjust the rainbow edge.** It moves one step a minute by default
  and pauses while Herdr is in the background. Search for `Rainbow` in the
  command palette to change the speed, switch to smooth motion or turn it off.
- **Agents without a title can show their session name.** Set `statusDir` to
  the folder where your status line saves JSON files. Raster reads
  `session_name` for local agents whose title is still their program name.

### Changed

- **Tasks take one line.** Raster trims the folder and state from a Codex title
  when the folder matches the terminal. Hover for the full title, path, tab
  and time in the current state. Narrow sidebars show `!` when an agent needs you.
- **Branch names share a line with the heading.** When the branch matches the
  worktree name, the name itself turns green for changes to push or red for
  changes to pull. The fold arrow stays on that line even without a branch.
- **Empty machines have one new-space button.** Use the **+** in the header.
- **Raster does less work in the background.** Tabs in the same folder share
  Git checks. Raster checks up to six folders at once and ignores index updates
  from `git status`. It releases unused folder watches and skips unchanged
  status files. Animations and clocks pause when Herdr is in the background.
- **Herdr supplies the “Needs you” state.** Raster no longer reads the
  `fleet.live` value from the retired fleet mod.

### Fixed

- **Each worktree folds separately.** Tabs in one space used to appear under
  the first terminal's checkout. Each worktree now has its own heading with
  its agents indented beneath it, even if the main checkout has no open space.
- **Keyboard navigation follows the visible rows.** Alt+↑/↓ follow the order
  of the machine cards and scroll the selected row into view. Herdr's
  `agent.next`, `agent.prev` and `agent.select` skip folded groups.
- **A sub-agent with its own pane appears once.** Unless pinned, it sits
  under its parent with its own status. Click it to see its pane.
- **A click on a machine header no longer starts a drag.** You can release
  the pointer outside the sidebar without leaving the card stuck mid-drag.
- **Project headings follow the current repo.** When terminals change
  folders, an automatic project name follows them. Names you chose stay.
  A slow response from a remote machine keeps the last known grouping and logo.
- **Agent titles keep leading brackets and emoji.** Launch commands and
  aliases such as `ag` and `agy` no longer hide the session or program name.
  Space icons also keep flags, skin tones and joined emoji intact.
- **A damaged saved setting no longer prevents the sidebar from opening.**
  Raster falls back to the default for that setting.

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
