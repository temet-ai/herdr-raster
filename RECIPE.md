# Raster

Herdr's sidebar as one list of everything you run: a card per machine, the projects on it
as headings, and every agent and terminal under its project with its state and how long it
has been in it. The card of the machine you're looking at has a slowly moving rainbow edge.
Alt+↑/↓ walk the list one agent or terminal at a time.

![Raster](preview.png)

## What you see

The mod fills the `spaces` block of the sidebar (268px wide in `main-raster`) on the
`chrome` background. Top to bottom:

- **Header**, 31px, 16px in from the left and 10px from the right: "Spaces" in 11.5px
  `dim`, and a 26px **+** (new space, 14px icon) on the right.
- **The list**, 8px side padding, 14px at the bottom, a scrollbar always shown.
- **Machine cards**, once any machine other than this computer is known (with one computer
  the list has no cards). 8px apart. Each card: radius 10, 3px padding, a 1px border in the
  machine's colour (alpha `50`, `c0` when the shown space is on it, `border` when the
  machine is away), filled with its colour at `0a` (`foreground` at `05` when away).
  - **Machine header**, 32px, radius 7: a 24px tile (radius 7, the machine's colour at
    `24`) holding its 14px icon, the name (12.5px medium, `foreground`, `muted` when away),
    a **+** (new space on that machine, only when connected), a 6px dot (`ansi2` connected,
    `dim` away) and a chevron (11px, down open, right folded). This computer shows under its
    host name.
  - **Away machines** say why after the name: the state ("unreachable", "asleep"). A
    machine that needs a login shows "needs a login: run" in `blocked` 11px under the
    header, then `hc machine login <name>` in `muted` and a **Copy** button (`raised`,
    "Copied" once pressed). A machine whose name now answers with a different core shows
    "rebuilt ·" and **Connect** ("Connecting…" while it works, the error in `blocked` if
    it fails), and nothing else in its card.
  - **A machine with no spaces** uses the 12px **+** in the header. While loading
    it shows “Loading…”. The narrow rail keeps its own **+** below the machine icon.
  - **Machine kinds**, icon and colour: Omarchy (`accent`), Raspberry Pi `#d6336c`, macOS
    `#b4bcc6`, Windows (WSL) `#3b8eea`, container `#2496ed`, FreeBSD `#c0392b`, Ubuntu
    `#e95420`, Debian `#d70a53`, Fedora `#51a2da`, Arch Linux `#1793d1`, EndeavourOS
    `#7f7fff`, Manjaro `#35bf5c`, NixOS `#7eb6ff`, Alpine `#3a8fd6`, openSUSE `#73ba25`,
    Linux Mint `#87cf3e`, Gentoo `#9c8fd8`, Rocky Linux `#10b981`, AlmaLinux `#ff4649`,
    CentOS `#a14f8c`, Red Hat `#ee0000`, Kali `#557cf2`, any other Linux (Tux) `#e8b923`.
    Anything else is `muted`, with Herdr's `server` icon (another machine) or `monitor`
    icon (this computer). The header's tooltip says the kind, or the board model on a Pi.
  - **The shown space's card** has a rainbow edge in place of the border: 1.5px of a hue
    strip showing round an opaque inner card (radius 8.5, `chrome`, then the machine's
    colour at `0a`, 2.5px padding).
- **Project headings** are 24px tall with 5px above and 8px side padding. Use the
  repo logo or an 18px tile with the first letter or emoji, then the uppercase name
  in 12px semibold monospace. A 1px rule in the space's colour fills the gap before
  the branch and fold control. The active rule uses full colour, the others alpha `65`.
  - Draw `ansi6 ansi3 ansi4 ansi5 ansi2 ansi1` as `#22a99a #e3814f #5b8def #8b7cf6 #3fae6a #d9649a`.
    Give a new space the least used colour.
  - **Worktrees** start 16px further in with a 13px branch icon and an 11px name
    in its original case. The heading is 21px tall with 1px above. Worktrees share
    a project heading even when the main checkout has no space on this machine.
  - The branch sits on the same line in 10.5px monospace. Keep the start when
    shortening it. Hide `main` and `master` in sync, and skip branches that repeat
    the heading. Use `ansi2` for ahead, `ansi1` for behind, `dim` for in sync.
    When the branch repeats the heading or has too little room, put the Git colour
    on the name for ahead and behind. Shorten long worktree names in the middle.
- **Agent rows** are 24px tall, indented 16px from the left plus the worktree
  indent. Reserve 14px for the icon. Use 9px gaps and 11.5px text. Truncate the
  task to one line, muted when idle and unfocused. Align time (10px monospace)
  and state at the right. Use a named tab's text for its sole agent, otherwise
  the live title, saved session name or program. Remove Codex's trailing folder
  and optional Working, Thinking, Ready or Waiting only when the folder matches
  that pane.
- **Shared tabs** use a 2px bracket in the space's colour. If one shared tab
  occupies a worktree, its automatic label doubles as the worktree heading.
  The bracket starts beside its first agent. A distinct user name gets its
  own 16px row in 9.5px monospace above the bracket. If every agent reports
  the same `issue` label (`project#380`), use `issue-380` for the automatic
  issue label and keep the individual folders in the tooltips. A tab with
  no name or issue outside a worktree uses “Tab n”.
  Click a label to edit. Enter or blur saves, Escape cancels, clearing the
  field restores the automatic label. Keep the bracket at 60% opacity or
  animate 50–100% every 2.6s when working in the foreground.
- **Sub-agent rows** under their agent, 24px, 11px: tree lines (1.5px `input`, a rounded
  elbow at each), the 13px program icon, the name in `muted` (`foreground` and a `raised`
  fill while peeked), and a status mark.
- **Terminal rows** (shells, editors, servers) after the agents, 24px, 11.5px: the program
  icon and its title in `muted` (`foreground` when focused). When it works outside the
  space's folder, the folder leads and the title follows in 11px `dim`.
- **The focused agent or terminal** gets a `selected` background and a 2×18px
  stripe in the space's colour. Extend the background 2.5px to the frame and
  round the last row's bottom corners at 8.5px.
- **While the list has the keyboard** show a 2px `accent` right edge.

Below 290px replace “Needs you” with a 14px-wide `!`. Below 240px use an 8px
worktree indent, 5px gaps on agent rows and leave the time, secondary folder
and branch text in the tooltips.

Narrower than 160px, the list becomes a rail: per machine its 13px icon (with a 6px dot,
`ansi2` or `dim`, for another machine), then one 32×26px cell per space with its number
(`foreground` on `selected` when shown, else `muted`) and, at the right, `●` when something
in it is done or needs you, else `·`, in that status's colour.

## How it behaves

- **Agent status:** the agent's icon is the mark. Working and blocked keep the icon's own
  colours; done and idle draw it as an `svg` in `ansi2`, or in `dim` once that state has
  lasted over an hour. An icon that isn't an SVG keeps its colours. Blocked adds "Needs
  you" (10.5px semibold `blocked`, no background), or `!` when narrow. A folded checkout
  shows its most urgent agent's icon at 12px before the count. A sub-agent's error shows
  as blocked. A kept sub-agent (one with a pane) keeps its own status and gets no row of
  its own unless pinned. Raster shares the panes quiet for over an hour as
  `shared("agents.old")`, for a tab bar or pane header that colours the same icon.
- **Time in state:** `<1m`, then minutes, hours, days (`14m`, `3h`, `2d`). The clock
  restarts when the state changes; done and idle count as one state. Kept across restarts.
- **Clicks** on a space heading select it. A heading for one of several
  checkouts in a space focuses its first listed pane. A terminal or agent row
  focuses its pane. A sub-agent opens its pane or a peek. Fold a machine from its
  header or a checkout with the arrow. Show the hidden terminal count and most
  urgent state on a folded checkout. Right-click a single-tab heading in a space
  with several checkouts for the tab menu. Other space headings open the space
  menu. The **+** on a machine starts a space there.
- **Hover** over an agent for the full title, folder, program, machine, tab,
  state and elapsed time. Terminal rows show the folder and program. A checkout
  heading shows the path and branch.
- **Drag:** a heading onto another on the same machine moves the space (half transparent
  while dragged, a 2px `accent` line where it lands). A machine's header onto another card
  puts the machine above it (top half) or below it (bottom half), with a 2px `accent` line
  5px outside the card. The machine order is kept; until one is dragged it is this
  computer, connected machines, then the rest, each by name. A drag carries on if the
  pointer leaves the sidebar and comes back; a release anywhere, or a press outside, ends it.
- **Keys:** `raster.next` / `raster.prev` move one stop down or up and wrap. Each agent and
  terminal under an open project is a stop; an empty or folded project is one stop; folded
  machines are skipped; the card a move lands on scrolls into view. Herdr's `agent.next`,
  `agent.prev` and `agent.select` follow the agents as drawn, card by card, folded machines
  and projects skipped (`setAgentOrder`, told only when the order changes).
  `pane.go` onto the sidebar gives the list the keyboard; ↑/↓ walk it there, and Enter, →
  or Esc go back to the focused pane.
- **What moves:** the rainbow strip, there and back, only while the window is in front: by
  default one step a minute (eight steps a sweep), or smoothly (a sweep every 16s, linear).
  The palette's Rainbow commands (`raster.rainbow`, `-motion`, `-faster`, `-slower`) switch
  and tune it, kept in `localStorage` `rainbow`. Nothing else
  moves: each frame of a native animation redraws the whole window.
- **Git** uses the first terminal with a folder on each tab. Group by machine,
  repo and checkout. A tab in another repo than its space joins that repo's
  heading, or gets one after its space's project; in a space with a chosen name it
  stays, its folder in front. Keep split panes together. Only real spaces participate
  in `space.move`. Read Git when a tab appears or changes folder, when an agent's turn
  ends in that repo, when a machine's layout is back, when a local repo's git folder
  changes, and otherwise once a minute while the window is in front (not for folded
  machines). A new space waits up to 1.5s for its git before it shows, so a worktree
  appears under its checkout instead of jumping there.

## Built from

- `mods/raster/`: `main.js`, `mod.json` (`"focusable": true`, version 0.3.0,
  `cloned_from` Herdr's `spaces` 0.1.15), `icons/`. The agent rows follow Herdr's shipped
  `agents` mod.
- `layouts/main-raster.json`: Herdr's `main` with its `spaces` and `agents` blocks replaced
  by one `spaces` block (`weight: 1`, `min: 90`) holding `{"mod": "raster"}`.
- `keys.json`: `"layout:main-raster": { "alt-up": "raster.prev", "alt-down": "raster.next" }`;
  here also `"alt-shift-1"` … `"alt-shift-9"` (and `"alt-!"` … `"alt-("`) to `agent.select:1` … `:9`.
- Layout props, all optional: `cloneRoots`, the folders searched for clones on this
  computer (default `projects code src dev Developer git repos work Documents/github.com`,
  relative to home); `kinds`, `{ "<machine>" | "local": "<kind>" | { kind, host } }`, sets
  a machine's kind (and this computer's shown name) instead of detecting it; `statusDir`,
  a folder of status-line JSON (`<terminal>.json`, local terminals only,
  watched), whose `session_name` labels an agent whose title is only its program's or
  command's name.
- Shipped mods: art from `workspace-chrome` (`plus`, `chevron-down`, `chevron-right`,
  `branch`, `server`, `monitor` SVGs); `menu` for the right-click popup
  (`openOverlay({mod: "menu", kind: "popup", width: 200, height: 260, props: {tab:
  "space", target: {id}}})`) or `{tab: "tab", target: {id, space}}` for a tab.
- `herdr` functions: `spaces machines panes agents terminals focused setAgentOrder run
  nextCommand openOverlay settings exec hc theme shared setShared watchFolder window layout
  appHome home props checking readTextFile notify`. Commands run: `space.select space.move space.new pane.focus pane.go
  terminal.peek app.settings tab.rename`. `hc machine ls --json` when `machines()` changes and
  once a minute while the window is in front; `hc machine rm` and
  `hc machine add` for **Connect**.
- Shared values: `space.colors` (read and written).
  `localStorage`: `machines.kinds`, `machines.order`, `machines.folded`,
  `machines.reconnecting`, `spaces.folded`, `changed`.
- Programs: `git rev-parse`, `symbolic-ref`, `rev-list` on the space's machine; one probe
  per machine (`uname -s -n -r`, `/proc/device-tree/model`, `/etc/os-release`'s `ID`,
  `/.dockerenv` or `/run/.containerenv`); one `find` on this computer for clones (depth 5,
  each one's `git remote get-url origin`); a `sh` loop over candidate logo paths, `mkdir`,
  `test` and `magick` (ImageMagick) to make a 64px PNG.
- Art: `icons/rainbow.png` (the hue strip, drawn 1200×1400), `icons/corner-{tl,tr,bl,br}.svg`
  (10px corner masks), machine icons (Simple Icons, CC0, apart from
  `omarchy.svg`, Omarchy's mark, and `windows.svg`, drawn here).

## Watch out

- **Layout props** come from `props()`; `init`'s first argument doesn't carry them.
- **The rainbow edge:** GPUI clips square, so the strip shows at the card's corners. Paint
  the four 10px corner masks in `chrome` over them. The strip is an `image` at `left: -600`,
  1200px wide, moved with `.loop("left", {from: -600, to: 0, period: 16000, easing:
  "linear"})`: native, no timer, and it stops when not drawn.
- **The focused row's tint** is an absolute layer behind the row's content, added before
  its children. A negative bottom margin instead collapses the card.
- **Machine kinds:** the probe's lines map to a kind in this order: `Darwin` is macOS, a
  model matching "raspberry pi" is a Pi, a kernel release containing "microsoft" is WSL, a
  container file is a container, `FreeBSD`, then the os-release `ID` (`raspbian` is a Pi,
  `opensuse-tumbleweed` and `opensuse-leap` are openSUSE), then any `Linux`. Results are
  kept in `localStorage` with the machine's core id, so a machine rebuilt under the same
  name is asked again.
- **Project logos** are looked for once per run per repo: `.herdr/icon.{svg,png}`,
  `icon`/`logo` in the root and `assets/`, `*logo*` in `docs/assets/`, `.github/` (also
  `*icon*.png`) and `docs/`, then `favicon` in the root, `static/`, `public/`,
  `frontend/static/`, `frontend/public/`, `web/public/`, and `app/icon.png`. They're kept
  in `mods/raster/projects/<repo>.png` under Herdr's home; a PNG put there by hand wins.
  SVGs are rasterised at density 384. A space on another machine uses the logo of the
  clone of the same repo on this computer, matched by folder name, then by `origin`'s repo
  name. A worktree uses its repo's logo, looked for in the main checkout.
- **The clone search** skips any path containing `/.claude/` and times out after 30s.
- **Space order** is written back to Herdr with `space.move` so the list, Herdr's own order
  and `agent.next` agree. A move can lose a sync race with another machine: wait 1s and for
  the moved machines' layouts to be ready before trying again.
- **Git reads** use refs only (`rev-parse`, `symbolic-ref`, `rev-list`), never `status`,
  so they don't scan the working tree. Only git's own "not a git repository" is remembered
  as no repo; any other failure is asked again.

## Done when

- `herdr-app check mods/raster` passes and `layout.switch {"name": "main-raster"}` shows
  the list with no `*.error` file.
- With another machine added, each machine is a card with its own icon and colour, and the
  shown space's card has the moving rainbow edge.
- A repo with a logo shows the logo on its heading; one without shows its letter.
- An agent's icon has its own colours as it works, with "Needs you" when it asks, and
  turns green when it finishes. Its time restarts at each change.
- Alt+↓ from the first row visits each agent and terminal in list order and wraps.
- Dragging a machine's header onto the bottom half of another card moves it below that
  card, and the order survives a restart.
- Narrowed under 160px, the sidebar shows numbered cells.
