# Herdr Raster

Raster is a sidebar mod for the [Herdr](https://herdr.dev) desktop app. If you run
several coding agents at once, you can see each one under its project and worktree,
check how long it's been waiting and click its row to focus the pane.

![Herdr with Raster in the sidebar, using demo data: four machine cards (teapot, biscuit, gnome-garden and marmalade), each with its icon; projects such as MOON-CHEESE and SOCK-ORACLE as headings with their logos and branches; agents under them with a spinner, a "Needs you" pill or a done dot and the time in that state. On the right, the shown space's two agents: Claude Code counting craters, and Codex below it asking whether to accept the mice's treaty, which is the row tinted and marked "Needs you" in the sidebar](preview.png)

## How it differs from Herdr's sidebar

| | Herdr's sidebar | Raster |
| --- | --- | --- |
| Spaces and agents | Two lists, each scrolled on its own | One list: each agent and terminal sits under its project |
| Where you are | The shown space is highlighted | The current machine has a rainbow edge. The selected row has a stripe in its space's colour. |
| Moving between sessions | Alt+↑/↓ go to the previous or next agent in the Agents list, apart from the spaces | Alt+↑/↓ go one agent or terminal at a time, down the list as you see it, across projects and machines, skipping what you've folded; Herdr's next/previous-agent commands follow the same order |
| Machines | A group of spaces per machine | A card per machine, with an icon and colour for its OS, in the order you drag them into |
| One project, several spaces | One entry per space | One heading per checkout, or per folder outside git; a worktree sits under its checkout |
| A project at a glance | The space's letter | The repo's logo, its branch, and green or red when there's work to push or pull |

## What you can do with it

- **See which agent needs you.** Raster uses the state Herdr reports for each agent.
  An agent's icon keeps its own colours while it works. It turns green when the agent
  stops, and grey after an hour. A blocked agent also says “Needs you”, or `!` in a
  narrow sidebar. Each task takes one line. Hover for the full title, folder, tab and time in
  that state. Sub-agents sit under their parent. Plain terminals follow the agents.
- **See every machine as a card.** On one computer you see the list without cards.
  Add a machine through Herdr (`hc machine add --help`) and each gets its own card
  with an OS icon and a connection indicator. The current machine has a rainbow
  edge that moves once a minute. Search the command palette for `Rainbow` to
  change its speed or stop the motion.
- **Put the cards in your order.** Drag a machine's header onto another card: the top half
  puts it above, the bottom half below. The order is kept.
- **Find a worktree.** A project's logo and name sit above its worktrees. Tabs in
  different worktrees of the same repo get separate headings, even in one space.
  A tab whose terminal changes to another repo moves to that repo's heading, unless
  you named its space.
  Green means there's work to push, red means there's work to pull. Hover over a
  worktree for its path and full branch name.
- **Open a pane.** Click an agent or terminal to focus it. Click a sub-agent to
  peek at it. Right-click a space heading for Herdr's space menu. When a space
  spans several checkouts, right-click a single-tab heading for the tab menu.
- **Fold a group.** Click a machine's header or the arrow beside a checkout.
  A folded checkout shows its terminal count and most urgent state. The **+** on
  a machine's header starts a space there, even when the card is empty.
- **Rename a shared tab.** A bracket joins the agents in a tab. When an unnamed tab
  is the only one in a worktree, the worktree heading doubles as its label. An author
  and reviewer whose terminals both carry the same `issue` label, such as
  `project#380`, share one heading, `issue-380`. Click
  the label to rename the tab in Herdr. Enter saves, Escape cancels and clearing
  the name restores the automatic label. Raster leaves the tab's name alone until
  you edit it.
- **Walk the list with keys.** With the [key bindings installed](#install),
  Alt+↑ and Alt+↓ move one agent or terminal at a time, in the
  order the list shows, and wrap at the ends. Herdr's own next/previous-agent commands
  (`agent.next`, `agent.prev`) follow the same order.
- **Narrow it to a rail.** Drag the sidebar under 160px wide and each space becomes a
  numbered cell, with a `●` when something in it is done or needs you.

## Install

Start the [Herdr desktop app](https://herdr.dev) first. Raster 0.3.0 was checked on
Herdr 0.1.21. Read [what Raster runs on your machines](#what-it-runs-on-your-machines)
before installing.

Download [`raster-0.3.0.zip`](https://github.com/temet-ai/herdr-raster/releases/download/v0.3.0/raster-0.3.0.zip)
and unzip it, or clone the repo with `git clone https://github.com/temet-ai/herdr-raster.git`.
Run these commands from the extracted folder or the clone.

```sh
cp -r mods/raster ~/.config/herdr-app/mods/
cp layouts/main-raster.json ~/.config/herdr-app/layouts/
herdr-app check ~/.config/herdr-app/mods/raster
herdr-app do layout.switch '{"name":"main-raster"}'
```

To upgrade, copy the new `mods/raster` over the old one the same way. Your
project logos are kept. What changed in each release is in [CHANGELOG.md](CHANGELOG.md),
and how releases are made in [docs/RELEASING.md](https://github.com/temet-ai/herdr-raster/blob/main/docs/RELEASING.md).

`herdr-app check` should end with `check passed`. After the switch, the sidebar shows the
"Spaces" header and your spaces as project headings with their agents underneath.
`main-raster` is Herdr's own `main` layout with the spaces and agents lists replaced by
Raster; `ctrl-shift-l` switches back to any other layout.

For Alt+↑ and Alt+↓, add this entry inside the outer braces of
`~/.config/herdr-app/keys.json`, separated from other entries by a comma.
If `layout:main-raster` exists, put the two bindings inside it. Choose other
keys if you already use these in that layout.

```json
"layout:main-raster": { "alt-up": "raster.prev", "alt-down": "raster.next" }
```

## Use it in your own layout

Point your layout's spaces block at the mod:

```json
{ "id": "spaces", "type": "block", "size": { "weight": 1 }, "min": 90, "content": { "mod": "raster" } }
```

and give `keys.json` the same two keys in a section named after your layout,
`layout:<name>`.

## Layout settings

All settings go in the block's `props`.

`cloneRoots` sets where Raster looks for clones on this computer, which it uses to find the
logo of a project that runs on another machine. The default is `~/projects`, `~/code`,
`~/src`, `~/dev`, `~/Developer`, `~/git`, `~/repos`, `~/work` and `~/Documents/github.com`.
Relative paths are under your home folder:

```json
"props": { "cloneRoots": ["/srv/src", "code"] }
```

`kinds` sets a machine's icon instead of detecting it. Give the machine's name (`local` for
this computer) and a kind, or `{ "kind": …, "host": … }` to also change the name this
computer shows under:

```json
"props": { "kinds": { "local": { "kind": "omarchy", "host": "teapot" }, "biscuit": "pi", "build-box": "ubuntu" } }
```

The kinds are `omarchy pi mac wsl docker freebsd ubuntu debian fedora arch endeavouros
manjaro nixos alpine opensuse linuxmint gentoo rocky almalinux centos rhel kali linux`.
Anything else gets Herdr's plain server icon.

`statusDir` names agents whose title is only their program's or command's name ("Claude
Code", `agy`, `ag`). It is a folder holding status-line JSON as `<terminal>.json`, one
file per Herdr terminal on this computer: have your status-line command save its input
there under `$HC_TERMINAL_ID`. Raster shows the file's `session_name`:

```json
"props": { "statusDir": "/run/user/1000/herdr-pane" }
```

## Project logos

The first time a repo shows, Raster looks in it for `.herdr/icon.svg` or `.herdr/icon.png`,
then an `icon` or `logo` file in the repo's root, `assets/`, `docs/assets/`, `.github/` or
`docs/`, then a favicon in the usual web folders. It keeps a 64px copy in
`~/.config/herdr-app/mods/raster/projects/<repo>.png`. To choose a logo yourself, put your
own PNG at that path; it wins over any found one.

## What it needs

- `git` on every machine whose spaces it shows.
- ImageMagick (`magick`) on this computer, for project logos. Without it, headings keep the
  space's letter.

## What it runs on your machines

Herdr asks you to know this before adding a mod. Raster runs programs and reads files
outside its own folder:

- **Git on the space's machine** runs `rev-parse`, `symbolic-ref` and `rev-list` in the
  first terminal folder of each tab. Tabs in the same folder share a lookup. Raster
  reads the repo, branch and ahead/behind counts from Git's refs. It looks again
  when a command or an agent's turn ends in that space,
  when a local repo's `.git` changes, when a machine comes back, and otherwise once a minute
  while the window is in front.
- **One probe per machine**, once: `uname`, `/proc/device-tree/model` and `/etc/os-release`,
  to tell what kind of machine it is.
- **One `find` on this computer**, once per run: it lists git repos up to five folders deep
  under the clone folders above and reads each one's `origin` URL.
- **A logo search and `magick`**, once per repo, writing the PNG into
  `~/.config/herdr-app/mods/raster/projects/`.
- **Herdr's `hc machine`**: `ls` when Herdr's list of machines changes, and once a minute
  while the window is in front; `rm` and `add` only when you click
  **Connect** on a machine that was rebuilt.

Nothing reaches the internet. Commands on other machines go through Herdr's own connection
to them.

## Licence

MIT (`LICENSE`). Raster started as a copy of the Spaces mod that ships with Herdr (0.1.15);
that code keeps Herdr's Apache License 2.0 (`LICENSE-APACHE`). Machine icons are from
[Simple Icons](https://simpleicons.org) (CC0), except the Omarchy mark, which is Omarchy's
own, and the four-pane Windows icon, drawn for this repo. The brands belong to their owners.
