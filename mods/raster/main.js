// Raster: spaces with their agents in one sidebar list, a card per machine. Each space
// (its repo's logo or a colored tile, worktrees under their checkout) lists the agents
// working in it underneath, with their sub-agents, status and how long they've been in
// it. Click a space to switch, an agent to focus it; the chevron folds a space's agents.
// Right-click a space for its menu, drag to reorder; drag a machine's header to move
// its card. Cloned from Herdr's `spaces` mod (0.1.15); the agent rows come from `agents`.
// https://github.com/temet-ai/herdr-raster

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, machines, panes, agents, terminals, focused, setAgentOrder, run, nextCommand, openOverlay, settings, exec, hc, theme, shared, setShared, watchFolder, readTextFile, window, layout, appHome, home, props, notify, checking } from "herdr";

// Project icons: a repo's own logo in place of its letter. Kept as a 64px PNG in
// projects/<repo>.png here; put your own file there to choose one (it wins). Found in
// the repo the first time it shows: an icon or logo, else a favicon. A space on another
// machine uses the logo of the clone of the same repo (by name) on this one.
const MOD = "mods/raster";
const PROJECTS = `${MOD}/projects`;
const FIND_ICON = `cd "$1" 2>/dev/null || exit 1
for f in .herdr/icon.svg .herdr/icon.png icon.svg icon.png logo.svg logo.png \\
  assets/icon.svg assets/icon.png assets/logo.svg assets/logo.png docs/assets/*logo*.svg docs/assets/*logo*.png \\
  .github/*logo*.svg .github/*logo*.png .github/*icon*.png docs/*logo*.svg docs/*logo*.png \\
  favicon.svg favicon.png static/favicon.svg static/favicon.png public/favicon.svg public/favicon.png \\
  frontend/static/favicon.svg frontend/static/favicon.png frontend/public/favicon.svg frontend/public/favicon.png \\
  web/public/favicon.svg web/public/favicon.png app/icon.png; do
  [ -f "$f" ] && { printf '%s' "$f"; exit 0; }
done
exit 3`;
// Where local clones are looked for, for spaces on other machines: folders under home
// unless absolute. The layout can set its own with the prop `cloneRoots`.
const CLONE_ROOTS = ["projects", "code", "src", "dev", "Developer", "git", "repos", "work", "Documents/github.com"];
const safeName = (s) => s.replace(/[^\w.-]+/g, "_");

// What kind of computer a machine is, asked of it once (see detectKinds) and kept:
// its icon (icons/<icon>.svg) and color (a theme color name or #hex). Anything else
// gets Tux (Linux) or a plain server. Brand icons from Simple Icons (CC0).
const KINDS = {
  omarchy: { icon: "omarchy", color: "accent", label: "Omarchy" },
  pi: { icon: "raspberry-pi", color: "#d6336c", label: "Raspberry Pi" },
  mac: { icon: "apple", color: "#b4bcc6", label: "macOS" },
  wsl: { icon: "windows", color: "#3b8eea", label: "Windows (WSL)" },
  docker: { icon: "docker", color: "#2496ed", label: "Container" },
  freebsd: { icon: "freebsd", color: "#c0392b", label: "FreeBSD" },
  ubuntu: { icon: "ubuntu", color: "#e95420", label: "Ubuntu" },
  debian: { icon: "debian", color: "#d70a53", label: "Debian" },
  fedora: { icon: "fedora", color: "#51a2da", label: "Fedora" },
  arch: { icon: "archlinux", color: "#1793d1", label: "Arch Linux" },
  endeavouros: { icon: "endeavouros", color: "#7f7fff", label: "EndeavourOS" },
  manjaro: { icon: "manjaro", color: "#35bf5c", label: "Manjaro" },
  nixos: { icon: "nixos", color: "#7eb6ff", label: "NixOS" },
  alpine: { icon: "alpinelinux", color: "#3a8fd6", label: "Alpine" },
  opensuse: { icon: "opensuse", color: "#73ba25", label: "openSUSE" },
  linuxmint: { icon: "linuxmint", color: "#87cf3e", label: "Linux Mint" },
  gentoo: { icon: "gentoo", color: "#9c8fd8", label: "Gentoo" },
  rocky: { icon: "rockylinux", color: "#10b981", label: "Rocky Linux" },
  almalinux: { icon: "almalinux", color: "#ff4649", label: "AlmaLinux" },
  centos: { icon: "centos", color: "#a14f8c", label: "CentOS" },
  rhel: { icon: "redhat", color: "#ee0000", label: "Red Hat" },
  kali: { icon: "kalilinux", color: "#557cf2", label: "Kali" },
  linux: { icon: "linux", color: "#e8b923", label: "Linux" },
};
// os-release IDs that aren't a kind's own name.
const IDS = { "opensuse-tumbleweed": "opensuse", "opensuse-leap": "opensuse", raspbian: "pi" };
// One line each, always: system, host name, board model (Raspberry Pis), os-release ID,
// kernel release (WSL says "microsoft"), and whether it's a container.
const PROBE = 'uname -s; uname -n; cat /proc/device-tree/model 2>/dev/null | tr -d "\\000"; echo; if [ -r /etc/os-release ]; then (. /etc/os-release; echo "${ID:--}"); else echo -; fi; uname -r; [ -f /.dockerenv ] || [ -f /run/.containerenv ] && echo container || echo -';
function kindOf(out) {
  const [os = "", host = "", model = "", id = "-", release = "", box = "-"] = out.split("\n").map((s) => s.trim());
  const kind = os === "Darwin" ? "mac" : /raspberry pi/i.test(model) ? "pi" : /microsoft/i.test(release) ? "wsl"
    : box === "container" ? "docker" : os === "FreeBSD" ? "freebsd"
    : KINDS[IDS[id] ?? id] ? (IDS[id] ?? id) : os === "Linux" ? "linux" : "other";
  return { kind, host: host.replace(/\.local$/, ""), model, id: id === "-" ? null : id, os };
}
const machineMark = (m, info, size) => svg(info.icon ? `${MOD}/icons/${info.icon}.svg` : `mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(size).flex_none();

const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. Never done: its parent's done is the news. A kept sub-agent (one with a
// pane) is in agents() too, and keeps its own status, done included.
const kidStatus = (k, listed) => {
  if (listed.has(k.address)) return listed.get(k.address);
  const s = k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};
// Drops what an agent puts before its title: a status glyph or spinner and the separator
// after it ("✦  Working"), and Codex's "[ ! ] " mark. Stops at an opening bracket or
// quote ("[web] login" keeps it) and at an emoji, except known status marks (Herdr's own).
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();
// A title that is a path, tested with only its status glyph gone (clean() would strip
// the path's own leading ~ or /).
const isPath = (s) => /^[~/]|^[A-Za-z]:\\/.test((s ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
// A live terminal title worth showing over the program's name or a saved session name:
// ignores paths, user@host prompts, the program's own name/key, and bare command or
// launcher names (such as `agy` or `ag` for Antigravity).
function tellingTitle(raw, program, term) {
  const live = clean(raw);
  if (!live || live === (program?.name ?? "") || isPath(raw) || live.includes("@")) return null;
  const low = live.toLowerCase();
  if (low === program?.key) return null;
  const fg = term?.foreground;
  const cmd = fg?.name?.toLowerCase();
  const argv0 = fg?.argv?.[0] ? base(fg.argv[0]).toLowerCase() : "";
  if (low === cmd || low === argv0) return null;
  if (program?.key === "antigravity" && (low === "ag" || low === "agy")) return null;
  return live;
}

// Codex adds " | folder" and sometimes a state to the terminal title. Strip only
// a suffix we can verify against this pane. A pipe in the task itself is ordinary text.
function taskTitle(title, cwd, program, issue) {
  if (program?.key !== "codex" || !cwd || !title) return title;
  const dir = base(cwd);
  const task = title.replace(/ \| (Working|Thinking|Ready|Waiting)$/, "");
  const suffix = ` | ${dir}`;
  if (!dir || !task.endsWith(suffix)) return title;
  const text = task.slice(0, -suffix.length).trim() || title;
  if (!issue) return text;
  // A launcher may repeat the exact ticket already shown over this row.
  const project = issue.split("#")[0];
  const prefix = `${project}: Work on ${issue}: `;
  return text.startsWith(prefix) && text.length > prefix.length ? `${project}: ${text.slice(prefix.length)}` : text;
}

// A space's tile: the emoji its name starts with (flags and skin tones whole), else its
// first letter. Herdr's spaces mod's own.
const EMOJI = /^(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=\uFE0F)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))\uFE0F?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}\u200D])/u;
const avatar = (name) => EMOJI.exec(name)?.[0] ?? ([...name][0]?.toUpperCase() ?? "?");

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

// An agent's icon is its status: its own colors while it's busy or needs you, green when
// it isn't doing anything, grey once that has lasted over an hour. Nothing animates: each
// frame of a native animation redraws the whole window.
function agentIcon(p, size, t, status, old) {
  const quiet = status !== "working" && status !== "blocked";
  if (!quiet || !p?.icon?.endsWith(".svg")) return icon(p, size, t.foreground);
  return svg(p.icon).size(size).flex_none().text_color(old ? t.dim : t.ansi2);
}
const HOUR = 3600000;

// The one status in words: an agent that waits for you.
function needsYou(t, compact = false) {
  return div().flex_none().text_size(compact ? 12 : 10.5).font_semibold().text_color(t.blocked).child(compact ? "!" : "Needs you");
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const RAIL_CELL = 32;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const locationKey = (s, cwd) => JSON.stringify([s.machine ?? null, cwd]);
const where = (s, ps) => locationKey(s, place(s, ps));
// Keep splits together. The first terminal with a folder identifies the tab's
// checkout, even when the tab starts with a mod or focus moves to another split.
function tabFolders(ps) {
  const folders = new Map();
  for (const p of ps) if (p.terminal && p.cwd && !folders.has(p.tab)) folders.set(p.tab, p.cwd);
  return folders;
}
// A project's rows: its heading, then those sharing it and its worktrees.
function groupEnd(rows, i) {
  for (i++; i < rows.length && !rows[i].lead && (rows[i].head || rows[i].tree); ) i++;
  return i;
}
const issueName = (issue) => "issue-" + issue.split("#")[1];
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// Someone chose this space's name: one that is only the folder it began in is a place.
const chosenName = (w) => w.named && w.name !== base(w.folder ?? "");
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;
// The machine list (`hc machine ls`) is read again when Herdr's own list of machines
// changes; this is only the fallback, and only while the window is in front.
const MACHINES_FALLBACK = 60000;
// Git reads at once: a machine's core runs at most 16 commands at a time.
const AT_ONCE = 6;
// A repo's git folder changes on every `git status` (its index); only these can move a
// branch or its ahead/behind: HEAD (each worktree's too), refs and packed refs.
const REF_CHANGE = /\/(HEAD|packed-refs)$|\/refs\//;

// The shown machine's rainbow edge. Every frame of motion redraws the whole window,
// so it moves only while the window is in front: "step" moves it one step every
// `every` seconds (one redraw), "smooth" every frame, `seconds` a sweep. The palette's
// Rainbow commands switch and tune it (kept here); faster and slower tune the mode on.
const RAINBOW = { on: true, motion: "step", seconds: 16, every: 60 };
const RAINBOW_SECONDS = [4, 8, 16, 32, 64, 128, 256];
const RAINBOW_EVERY = [5, 15, 30, 60, 120, 300];
const STEPS = 8; // steps in one sweep
const SWEEP = 600; // how far the hue strip slides each way, px

// A saved value, or `fallback` when there is none or it can't be read.
const stored = (key, fallback, ok = () => true) => {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "null"); return v !== null && ok(v) ? v : fallback; } catch { return fallback; }
};
const isObject = (v) => typeof v === "object" && !Array.isArray(v);

// What a stored color name looks like on an avatar (the same in every mod
// that draws space avatars): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
// A space's color as drawn on its tile, its line and its selected agent.
const spaceFill = (w, t) => {
  const c = (shared("space.colors") ?? {})[w.id] ?? "ansi6";
  return c.startsWith("#") ? c : (MARK[c] ?? t[c]);
};
const mono = () => settings().font_family ?? "JetBrains Mono";
// The machine card's inner padding: a selected agent's tint reaches past it to the frame.
const CARD_PAD = 2.5;

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

export default class Spaces extends View {
  init(_props, cx) {
    // A layout block's props come through props(), not init's argument.
    const given = props() ?? {};
    this.cloneRoots = Array.isArray(given.cloneRoots) ? given.cloneRoots : CLONE_ROOTS;
    // Machines whose kind (and, for this computer, name) you set rather than detect:
    // { "<machine>" | "local": "<kind>" | { kind, host } }.
    this.setKinds = given.kinds ?? {};
    // A folder of Claude Code status-line JSON, one `<terminal>.json` per terminal here,
    // whose `session_name` names an agent whose title is only its program's name.
    this.statusDir = typeof given.statusDir === "string" && given.statusDir
      ? (given.statusDir.startsWith("/") ? given.statusDir : `${home()}/${given.statusDir}`) : null;
    this.sessionNames = {}; // terminal -> its session's name
    this.namesRead = new Set(); // terminals whose file was read at least once
    // The folder holds a file for every terminal that ever ran Claude Code: read only
    // the files a change names (a batch naming the folder itself means all of them).
    if (this.statusDir && !checking()) cx.spawn(async (cx) => {
      let changed = null; // null: every agent's file
      for (;;) {
        if (await this.readNames(changed)) cx.notify();
        const paths = await watchFolder(this.statusDir);
        changed = paths.includes(this.statusDir) ? null : new Set(paths.map(base));
      }
    });
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space or tab id -> its location key at the last look
    this.watching = new Map(); // local repos' git folders -> their pending watch
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.machines = [];
    // A damaged saved value falls back to none rather than taking the sidebar down.
    this.reconnecting = stored("machines.reconnecting", {}, isObject);
    for (const state of Object.values(this.reconnecting)) if (state) state.busy = false;
    this.folded = new Set(stored("machines.folded", [], Array.isArray));
    // Machine order, set by dragging a machine's card ("" is this computer); null: never set.
    this.machineOrder = stored("machines.order", null, Array.isArray);
    this.mPressed = undefined; // the machine being dragged (null is this computer)
    this.mOver = undefined;
    this.mFrom = null; // where the press on a machine's header was
    this.mDragging = false; // the press has moved far enough to be a drag
    this.projectIcons = {}; // repo name -> its icon's path here, null: none (or looking)
    this.kinds = stored("machines.kinds", {}, isObject);
    this.detecting = new Set();
    this.foldedSpaces = new Set(stored("spaces.folded", [], Array.isArray));
    // Each agent's last state and when it changed (ms), kept across restarts.
    this.changed = stored("changed", {}, isObject);
    this.bySpace = new Map();
    this.shellsBySpace = new Map();
    this.ps = [];
    this.rainbow = { ...RAINBOW, ...stored("rainbow", {}, isObject) };
    // Whether the window is in front: motion and fallbacks run only then (see checkNew).
    this.active = window()?.active !== false;
    this.ticks = 0;
    this.rows = [];
    this.collapsed = false;
    this.handle = cx.focus_handle();
    this.scroll = ScrollHandle.new();
    if (checking()) return;
    // The agents' clocks ("4m"), while someone may be looking.
    cx.timer.every(30000, (cx) => { if (this.active) cx.notify(); });
    this.refreshMachines(cx);
    cx.timer.every(MACHINES_FALLBACK, (cx) => { if (this.active) this.refreshMachines(cx); });
    // A stepped rainbow redraws when its step changes, only while it's drawn and the
    // window is in front: this looks at the clock, which costs no redraw.
    cx.timer.every(1000, (cx) => {
      const r = this.rainbow;
      if (this.active && this.rainbowShown && r.on && r.motion === "step" && this.rainbowStep() !== this.stepDrawn) cx.notify();
    });
    // Refresh only when the refs could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
    // raster.next / .prev (Alt Down / Up): one step down or up the list.
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        if (c === "next" || c === "prev") this.step(c === "next" ? 1 : -1);
        if (c === "focus") this.handle.focus();
        if (c.startsWith("rainbow")) this.tuneRainbow(c);
        cx.notify();
      }
    });
  }

  // The list as the keyboard walks it: each agent and terminal under an open space,
  // else the space itself, machine by machine in the order the cards are drawn.
  // Folded machines are skipped.
  stops() {
    const remote = this.rows.some((r) => r.w.machine) || this.machines.length;
    const rank = new Map((this.machineNames ?? []).map((m, i) => [m, i]));
    const at = (r) => rank.get(r.w.machine ?? null) ?? 1e6;
    const rows = remote ? [...this.rows].sort((a, b) => at(a) - at(b)) : this.rows;
    return rows.filter((r) => !remote || !this.folded.has(r.w.machine ?? null)).flatMap((r) => {
      const under = this.collapsed || this.foldedSpaces.has(r.key) ? [] : [...r.agents, ...r.shells].map((p) => p.pane);
      if (r.head && !this.collapsed) return under.map((pane) => ({ space: r.w.id, pane }));
      return (under.length ? under : [r.target ?? null]).map((pane) => ({ space: r.w.id, pane, active: r.w.active }));
    });
  }

  step(by) {
    const list = this.stops();
    if (!list.length) return;
    const f = focused();
    let i = list.findIndex((s) => s.pane && s.pane === f?.pane);
    if (i === -1) i = list.findIndex((s) => s.active);
    if (i === -1) i = list.findIndex((s) => s.space === f?.space);
    const next = list[(i + by + list.length) % list.length];
    if (next.pane) run("pane.focus", { pane: next.pane });
    else run("space.select", { id: next.space });
    // Wide, with machine cards, the list's children are the cards: bring that one in.
    const remote = this.rows.some((r) => r.w.machine) || this.machines.length;
    const card = this.machineNames?.indexOf(spaces().find((s) => s.id === next.space)?.machine ?? null) ?? -1;
    if (remote && !this.collapsed && card !== -1) this.scroll.scroll_to_item(card);
  }

  // The palette's Rainbow commands: on/off, smooth/stepped, faster/slower. Kept here.
  tuneRainbow(c) {
    const r = this.rainbow;
    if (c === "rainbow") r.on = !r.on;
    if (c === "rainbow-motion") { r.motion = r.motion === "step" ? "smooth" : "step"; r.on = true; }
    if (c === "rainbow-faster" || c === "rainbow-slower") {
      // Stepped: how often it steps; smooth: how long a sweep takes.
      const [key, list] = r.motion === "step" ? ["every", RAINBOW_EVERY] : ["seconds", RAINBOW_SECONDS];
      const at = list.indexOf(r[key]);
      const i = (at === -1 ? list.indexOf(RAINBOW[key]) : at) + (c === "rainbow-faster" ? -1 : 1);
      r[key] = list[Math.max(0, Math.min(list.length - 1, i))];
      r.on = true;
    }
    localStorage.setItem("rainbow", JSON.stringify(r));
    notify({ title: !r.on ? "Rainbow: still" : r.motion === "step" ? `Rainbow: a step every ${r.every} s` : `Rainbow: smooth, ${r.seconds} s a sweep`, timeout: 2500 });
  }

  // The stepped rainbow's step now: one every `every` seconds.
  rainbowStep() {
    return Math.floor(Date.now() / ((this.rainbow.every ?? RAINBOW.every) * 1000));
  }

  // Where the hue strip is: back and forth, a sweep each way per `seconds` (smooth) or
  // per STEPS steps (stepped).
  rainbowAt() {
    const r = this.rainbow;
    const phase = r.motion === "step" ? (this.rainbowStep() % (2 * STEPS)) / STEPS
      : (Date.now() % (2 * r.seconds * 1000)) / (r.seconds * 1000);
    return -SWEEP + SWEEP * (phase < 1 ? phase : 2 - phase);
  }

  checkNew(cx) {
    // The window coming to the front catches up at once (motion, clocks, the machine
    // list, git fallbacks); while it isn't, this looks once a second, not four times.
    const active = window()?.active !== false;
    if (active !== this.active) {
      this.active = active;
      if (active && Date.now() - (this.machinesAt ?? 0) > 15000) this.refreshMachines(cx);
      cx.notify();
    }
    if (!active && ++this.ticks % 4) return;
    // Herdr's own machine list changed (one went away or came back): read ours again.
    const seen = machines().map((m) => `${m.name}:${m.layout}`).join(",");
    if (this.machinesSeen !== undefined && seen !== this.machinesSeen) this.refreshMachines(cx);
    this.machinesSeen = seen;
    const now = Date.now();
    const sp = spaces();
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, panes());
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
    for (const g of Object.values(this.git)) if (g && !(g.name in this.projectIcons)) this.findIcon(g, cx);
  }

  // A repo's icon: the one kept here, else found in the repo (or this machine's clone
  // of it) and kept. Asked once per run; null: none.
  findIcon(g, cx) {
    this.projectIcons[g.name] = null;
    cx.spawn(async (cx) => {
      try {
        const rel = `${PROJECTS}/${safeName(g.name)}.png`, dest = `${appHome()}/${rel}`;
        const ok = async () => (await exec("test", ["-s", dest])).code === 0;
        if (!(await ok())) {
          const [on, common] = JSON.parse(g.repo);
          const root = !on ? common.replace(/\/\.git\/?$/, "") : (await this.localClones())[g.name];
          if (!root) return;
          const found = await exec("sh", ["-c", FIND_ICON, "sh", root]);
          if (found.code !== 0 || !found.stdout) return;
          const src = `${root}/${found.stdout}`;
          await exec("mkdir", ["-p", `${appHome()}/${PROJECTS}`]);
          await exec("magick", [...(src.endsWith(".svg") ? ["-background", "none", "-density", "384"] : []), src,
            "-resize", "64x64", "-background", "none", "-gravity", "center", "-extent", "64x64", dest]);
          if (!(await ok())) return;
        }
        this.projectIcons[g.name] = rel;
        cx.notify();
      } catch {}
    });
  }

  // Repos cloned on this computer, by folder name and by their origin's repo name
  // (temet-proxy is temet-ai/mike); folder names win, then the first found.
  localClones() {
    this.clones ??= (async () => {
      const roots = this.cloneRoots.map((r) => (r.startsWith("/") ? r : `${home()}/${r}`));
      // -H: a clone folder that is itself a symlink (~/projects -> /data/projects) is followed.
      const script = `find -H "$@" -maxdepth 5 -name .git -prune -print 2>/dev/null | grep -v '/\\.claude/' | while read -r g; do
  r=\${g%/.git}; o=$(git -C "$r" remote get-url origin 2>/dev/null); printf '%s\\t%s\\n' "$r" "$o"; done`;
      const r = await exec("sh", ["-c", script, "sh", ...roots], { timeout: 30000 });
      const byFolder = {}, byOrigin = {};
      for (const line of r.stdout.split("\n")) {
        const [root, origin = ""] = line.split("\t");
        const name = root?.split("/").pop();
        if (!name) continue;
        byFolder[name] ??= root;
        const remote = origin.replace(/\/+$/, "").replace(/\.git$/, "").split(/[/:]/).pop();
        if (remote) byOrigin[remote] ??= root;
      }
      return { ...byOrigin, ...byFolder };
    })();
    return this.clones;
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {}, folders = tabFolders(ps), spaceOf = {};
    for (const s of sp) {
      at[s.id] = where(s, ps);
      for (const tab of s.tabs ?? []) {
        spaceOf[tab.id] = s;
        const cwd = folders.get(tab.id);
        if (cwd) at[tab.id] = locationKey(s, cwd);
      }
    }
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    // A closed tab must not keep refreshing its worktree on every later ref change.
    for (const k of Object.values(this.at)) if (!keys.has(k)) {
      delete this.git[k];
      delete this.checked[k];
      this.pending.delete(k);
      this.unsure.delete(k);
    }
    this.at = at;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[p.tab] ?? at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    this.machinesAt = Date.now();
    cx.spawn(async cx => {
      let list = this.machines;
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) list = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      // A redraw is the whole window: only when the list says something new.
      const changed = JSON.stringify(list) !== JSON.stringify(this.machines);
      this.machines = list;
      this.detectKinds(cx);
      if (changed) cx.notify();
    });
  }

  // Asks each connected machine not yet known what it is, once; kept across restarts.
  // A machine replaced under the same name is asked again (its core id changes).
  detectKinds(cx) {
    const wanted = [{ key: "local", on: null, id: null }, ...this.machines.filter((m) => m.state === "connected").map((m) => ({ key: m.name, on: m.name, id: m.id }))];
    for (const { key, on, id } of wanted) {
      if ((this.kinds[key] && this.kinds[key].core === id) || this.detecting.has(key)) continue;
      this.detecting.add(key);
      cx.spawn(async (cx) => {
        try {
          const r = await exec("sh", ["-c", PROBE], { on, timeout: 10000 });
          if (r.code === 0) {
            this.kinds[key] = { ...kindOf(r.stdout), core: id };
            localStorage.setItem("machines.kinds", JSON.stringify(this.kinds));
            cx.notify();
          }
        } catch {}
        this.detecting.delete(key);
      });
    }
  }

  // How a machine shows: its name (this computer: its host name), icon, color, and
  // what it is (for the tooltip).
  machineInfo(m) {
    const set = this.setKinds[m ?? "local"];
    const found = set ? { ...this.kinds[m ?? "local"], ...(typeof set === "string" ? { kind: set } : set) } : this.kinds[m ?? "local"];
    const look = KINDS[found?.kind] ?? { icon: null, color: "muted", label: found?.id ?? found?.os ?? "Server" };
    return { ...look, name: m ?? found?.host ?? "This computer", about: found?.model || look.label };
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        // At most AT_ONCE places at a time, so a machine's core isn't asked for more
        // than it runs at once.
        await Promise.allSettled(Array.from({ length: Math.min(AT_ONCE, keys.length) }, async () => {
          while (keys.length) await this.check(keys.shift(), cx);
        }));
      }
      // Repos no longer shown give their watch back (Herdr has 64 for every mod).
      const used = new Set(Object.values(this.git).filter(Boolean).map((g) => JSON.parse(g.repo)).filter(([on]) => !on).map(([, repo]) => repo));
      for (const [repo, pending] of this.watching) if (!used.has(repo)) { this.watching.delete(repo); pending?.cancel(); }
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // Ref-only reads avoid scanning the worktree or waking its index watch. Two git
      // runs: where it is and its branch in one, ahead/behind in the other.
      const [where, counts] = await Promise.all([
        exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir", "--symbolic-full-name", "HEAD"], { cwd, on }),
        exec("git", ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"], { cwd, on }),
      ]);
      if (where.code !== 0 && /not a git repository/i.test(where.stderr)) { this.git[key] = null; return; }
      let lines = where.stdout.replace(/\n$/, "").split("\n");
      let branchRef = lines[2];
      // A repo with no commit yet has no HEAD to name, and a folder name may itself
      // hold a newline: ask the slower way, one thing per run.
      if (where.code !== 0 || lines.length !== 3) {
        const [r, common, branch] = await Promise.all([
          exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
          exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
          exec("git", ["symbolic-ref", "-q", "HEAD"], { cwd, on }),
        ]);
        if (r.code !== 0 || common.code !== 0) {
          // Only git's own "no" is remembered as no repo. Anything else (a machine
          // slow to answer) keeps what the row showed and is asked again.
          if (/not a git repository/i.test(r.code !== 0 ? r.stderr : common.stderr)) this.git[key] = null;
          else { this.unsure.add(key); this.git[key] ??= null; }
          return;
        }
        lines = [r.stdout.replace(/\n$/, ""), common.stdout.replace(/\n$/, "")];
        branchRef = branch.code === 0 ? branch.stdout.trim() : "HEAD";
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const [top, repo] = lines;
      const name = repo.endsWith("/.git") ? base(repo.slice(0, -5)) : base(repo).replace(/\.git$/, "");
      const [ahead, behind] = counts.code === 0 ? counts.stdout.trim().split(/\s+/).map(Number) : [0, 0];
      const info = { name, branch: branchRef.startsWith("refs/heads/") ? branchRef.slice(11) : "(detached)", ahead, behind, repo: JSON.stringify([on, repo]), top, linked: repo !== `${top}/.git` };
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    this.watching.set(repo, null);
    cx.spawn(async (cx) => {
      const mine = JSON.stringify([null, repo]);
      try {
        while (this.watching.has(repo)) {
          const pending = watchFolder(repo);
          this.watching.set(repo, pending);
          const paths = await pending;
          if (!this.watching.has(repo)) break;
          // Its index changes on every `git status` an agent runs; only HEAD and refs
          // can move what a row shows (a batch naming the folder itself: anything).
          if (paths.includes(repo) || paths.some((p) => REF_CHANGE.test(p.slice(repo.length)))) {
            this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === mine), cx);
          }
        }
      } catch { this.watching.delete(repo); }
    });
  }

  menu(w, tab) {
    if (tab) return openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: tab.id, space: w.id } } });
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = this.ps;
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => ({ w, i, g: this.git[where(w, ps)] ?? null }));
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    // Spaces with the same project share one heading: a repo's main checkout or, for a
    // folder that isn't in git, the folder and the name the heading would show.
    for (const r of list) if (!r.g?.linked) r.project = r.g?.repo ?? JSON.stringify([where(r.w, ps), r.w.name]);
    const out = [];
    const placed = new Set(); // projects whose spaces are listed (after the first of its spaces)
    for (const r of list) {
      if (nested(r) || (r.project && placed.has(r.project))) continue;
      // Worktrees whose main checkout has no space here go under a heading for their
      // repo (`lead`), all of that repo's together, rather than each standing alone
      // under its folder's name.
      if (r.g?.linked) {
        if (placed.has(r.g.repo)) continue;
        placed.add(r.g.repo);
        const kids = list.filter((k) => k.g?.linked && k.g.repo === r.g.repo);
        const on = kids.some((k) => k.w.active);
        kids.forEach((k, n) => out.push({ ...k, tree: true, lead: n === 0 ? { g: r.g, on } : null }));
        continue;
      }
      // Other spaces in the same project: their terminals go under this space's
      // heading (`head`), with no heading of their own.
      out.push({ ...r, tree: null });
      placed.add(r.project);
      list.filter((k) => k !== r && k.project === r.project).forEach((k) => out.push({ ...k, tree: null, head: r.w }));
      const kids = r.g ? list.filter((k) => nested(k) && k.g.repo === r.g.repo) : [];
      kids.forEach((k) => out.push({ ...k, tree: true }));
    }
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  // Machines in the order dragged into; any not placed yet go after, by name. Until
  // a machine is first dragged: this computer, connected machines, then the rest.
  sortMachines(names) {
    const saved = this.machineOrder;
    const rank = (m) => {
      if (saved) { const i = saved.indexOf(m ?? ""); return i === -1 ? 1e6 : i; }
      return m === null ? 0 : this.machines.find((k) => k.name === m)?.state === "connected" ? 1 : 2;
    };
    return [...names].sort((a, b) => rank(a) - rank(b) || String(a ?? "").localeCompare(String(b ?? "")));
  }

  moveMachine(names, src, dest, after) {
    const list = names.filter((m) => m !== src);
    const at = list.indexOf(dest) + (after ? 1 : 0);
    list.splice(at, 0, src);
    this.machineOrder = list.map((m) => m ?? "");
    localStorage.setItem("machines.order", JSON.stringify(this.machineOrder));
  }

  // Only use an issue when all the agents on the tab agree. A reviewer can
  // work in a shared folder, or stay on after the author closes their pane.
  issueOf(list) {
    const label = (a) => this.termByAddr.get(a.address)?.labels?.issue;
    const issue = list.length ? label(list[0]) : null;
    return typeof issue === "string" && /^[^#\s]+#\d+$/.test(issue) && list.every((a) => label(a) === issue) ? issue : null;
  }

  // Split the display after ordering the real spaces. Tabs in another worktree
  // have their own fold and keyboard stops. A split always stays with its tab.
  // A tab that moved to another repo goes under that repo, unless the space has a
  // chosen name: then it stays with its space, its folder in front.
  sections(rows, collapsed) {
    const folders = tabFolders(this.ps);
    const out = [], pending = [], moved = [];
    for (const r of rows) {
      // Finish all the spaces sharing the main checkout before its worktrees.
      if (!r.head) out.push(...pending.splice(0));
      const { w, g } = r;
      const agents = this.bySpace.get(w.id) ?? [], shells = this.shellsBySpace.get(w.id) ?? [];
      const first = { ...r, key: r.head?.id ?? w.id, agents: [], shells: [] };
      out.push(first);
      if (collapsed) {
        first.agents = agents;
        first.shells = shells;
        continue;
      }

      const groups = new Map(), extras = [];
      let active = first;
      for (const tab of w.tabs ?? []) {
        const list = agents.filter((a) => a.tab === tab.id);
        const terms = shells.filter((p) => p.tab === tab.id);
        if (!list.length && !terms.length) continue;
        const git = this.git[locationKey(w, folders.get(tab.id))];
        const away = Boolean(git) && git.repo !== g?.repo && !chosenName(w);
        const checkout = away || (git && git.repo === g?.repo) ? git : g;
        const issue = checkout?.linked && git === checkout ? this.issueOf(list) : null;
        const id = issue && base(checkout.top) !== issueName(issue) ? issue : checkout?.top;
        let section = groups.get(id);
        if (!section) {
          const primary = !away && checkout?.top === g?.top && !first.agents.length && !first.shells.length;
          section = primary ? first : {
            w: { ...w, named: false }, i: r.i, g: checkout, tree: !away,
            key: w.id + ":" + id, agents: [], shells: [],
          };
          section.issue = issue;
          section.tab = tab;
          groups.set(id, section);
          if (away) section.from = first;
          if (!primary) extras.push(section);
        } else {
          section.tab = null;
          if (section.issue !== issue) section.issue = null;
        }
        section.agents.push(...list);
        section.shells.push(...terms);
        if (tab.active) active = section;
      }
      if (extras.length) {
        for (const section of extras) (section.from ? moved : pending).push(section);
        for (const section of [first, ...extras]) {
          section.w = { ...section.w, active: w.active && section === active };
          section.target = (section.agents[0] ?? section.shells[0])?.pane;
        }
      }
    }
    out.push(...pending);
    for (const r of moved) this.rehome(r, out);
    out.forEach((r, i) => {
      if (r.lead) r.lead = { ...r.lead, on: out.slice(i, groupEnd(out, i)).some((x) => x.w.active) };
    });
    // The worktree already names a single shared, unnamed tab. Its heading
    // doubles as the editable tab label, with the bracket below it.
    for (const r of out) {
      r.name = this.title(r);
      if (r.tree && !r.head && r.agents.length > 1 && r.tab && (!r.tab.named || r.tab.name === r.name)) r.sharedTab = r.tab;
    }
    return out;
  }

  // Where a section that left its space's repo goes: under the heading its checkout
  // already has, else among its repo's worktrees, else a heading of its own after the
  // project its space is under (several from one space stay in tab order).
  rehome(r, out) {
    const { g, from } = r;
    const same = (x) => !x.head && x.g?.repo === g.repo;
    const host = out.find((x) => same(x) && x.g.top === g.top && (!g.linked || (x.issue ?? null) === (r.issue ?? null)));
    if (host) {
      host.tab = null; // its heading speaks for more than one tab now
      Object.assign(r, { head: host.w, key: host.key, tree: host.tree });
      let at = out.indexOf(host) + 1;
      while (out[at]?.key === host.key) at++;
      out.splice(at, 0, r);
      return;
    }
    const project = out.findIndex(same);
    r.tree = project !== -1 || g.linked;
    if (project === -1 && g.linked) r.lead = { g, on: false };
    out.splice(groupEnd(out, project === -1 ? out.indexOf(from.last ?? from) : project), 0, r);
    if (project === -1) from.last = r;
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed) {
    const rows = this.sections(this.ordered(), collapsed);
    this.rows = rows;
    this.collapsed = collapsed;
    // agent.next/.prev/.select (Alt+Shift+1…9) go in the order drawn: machine cards as
    // ordered, folded machines and spaces skipped. Told only when it changes.
    const rank = new Map(this.sortMachines([null, ...new Set(rows.map((r) => r.w.machine).filter(Boolean))]).map((m, i) => [m, i]));
    const at = (r) => rank.get(r.w.machine ?? null) ?? 1e6;
    const agentOrder = [...rows].sort((a, b) => at(a) - at(b))
      .filter((r) => !this.folded.has(r.w.machine ?? null) && !this.foldedSpaces.has(r.key))
      .flatMap((r) => r.agents.map((a) => a.address));
    const orderKey = agentOrder.join(",");
    if (orderKey !== this.agentOrderKey) { this.agentOrderKey = orderKey; setAgentOrder(agentOrder); }
    // `end`: the card's last space, whose last row fills to the card's bottom when selected.
    const draw = (r, end) => (collapsed ? [this.compact(r, t)]
      : r.head ? this.agentRows(r, t, end)
      : [...(r.lead ? [this.repoHeading(r.lead, r.w, t)] : []), this.row(r, t), ...this.agentRows(r, t, end)]);
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) return loading(null) && !rows.length ? [loadingRow(null)] : rows.flatMap((r) => draw(r, false));
    const machineNames = this.sortMachines([null, ...remote]);
    this.machineNames = machineNames;
    return machineNames.flatMap((m, mi) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const login = machine?.state === "needs_login" ? `hc machine login ${m}` : null;
      const folded = this.folded.has(m);
      const info = this.machineInfo(m);
      const tint = info.color.startsWith("#") ? info.color : (t[info.color] ?? t.muted);
      const label = info.name;
      const icon = machineMark(m, info, 13).text_color(connected ? tint : t.dim);
      const tile = h_flex().size(24).flex_none().rounded(7).items_center().justify_center()
        .bg((connected ? tint : t.dim) + "24").child(machineMark(m, info, 14).text_color(connected ? tint : t.dim));
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(t.chrome).bg(connected ? t.ansi2 : t.dim);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(collapsed ? 26 : 32).flex_none().px(collapsed ? 0 : 6).gap(collapsed ? 7 : 9).items_center().text_size(11).text_color(t.dim)
        .when(!collapsed, el => el.rounded(7).tooltip(info.about))
        .when(collapsed, el => el.mt(4).w(RAIL_CELL).justify_center().rounded(6).tooltip(login ? `${m} needs a login: run ${login}. Click for Copy.` : `${label} · ${info.about}${m ? ` · ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : ""}`))
        .cursor_pointer().hover(s => s.bg(t.hover))
        .when(!collapsed, el => el.on_mouse_down("left", (e) => { this.mPressed = m; this.mOver = m; this.mFrom = e.position; this.mDragging = false; }))
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(!collapsed, el => el.child(tile))
        .when(collapsed, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!collapsed, el => el.child(div().flex_1().min_w(0).truncate().text_size(12.5).font_medium().text_color(connected ? t.foreground : t.muted).child(label))
          .when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(140).truncate().child(repair?.error || "rebuilt ·"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? t.blocked : t.muted)
              .hover(s => s.text_color(t.foreground))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting…" : "Connect"))))
          .when(connected, el => el.child(h_flex().id(`machine-add-${m ?? "local"}`).flex_none().size(20).items_center().justify_center()
            .tooltip(`New space on ${label}`).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child(svg("mods/workspace-chrome/plus.svg").size(12))))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().items_center()
        .text_size(12).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .w(RAIL_CELL).rounded(6).justify_center().tooltip(`New space on ${label}`)
        .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
          .child(svg("mods/workspace-chrome/plus.svg").size(10)));
      // Wide, each machine is a card edged in its color: strongest around the shown
      // space's machine, faint when the machine isn't connected.
      const here = mine.some((r) => r.w.active);
      const edge = !connected ? t.border : here ? tint + "c0" : tint + "50";
      const plain = (kids) => [v_flex().id(`machine-card-${m ?? "local"}`).flex_none().mt(8).p(3).gap(1)
        .rounded(10).border_1().border_color(edge).bg(connected ? tint + "0a" : t.foreground + "05").children(kids)];
      // The shown space's machine gets a rainbow edge instead: a wide hue strip behind an
      // opaque inner card, and the 1.5px gap between them is the border. It slides back
      // and forth while the window is in front: natively every frame ("smooth"), or a
      // step at a time (see STEP_MS); still otherwise, and when switched off.
      const strip = () => {
        const r = this.rainbow, img = image(`${MOD}/icons/rainbow.png`).absolute().top(0).w(1200).h(1400);
        this.rainbowShown = true;
        if (!r.on) return img.left(-SWEEP / 2);
        this.stepDrawn = this.rainbowStep();
        if (!this.active || r.motion === "step") return img.left(this.rainbowAt());
        return img.left(-SWEEP).loop("left", { from: -SWEEP, to: 0, period: r.seconds * 1000, easing: "linear" });
      };
      const rainbow = (kids) => [div().id(`machine-card-${m ?? "local"}`).relative().flex_none().mt(8).p(1.5)
        .rounded(10).overflow_hidden()
        .child(strip())
        .child(v_flex().relative().rounded(8.5).bg(t.chrome).child(v_flex().p(2.5).gap(1).rounded(8.5).bg(tint + "0a").children(kids)))
        // The clip is square, so each corner is painted over in the sidebar's color.
        .children(["tl", "tr", "bl", "br"].map((c) => svg(`${MOD}/icons/corner-${c}.svg`).absolute().size(10)
          .text_color(t.chrome).when(c[0] === "t", (el) => el.top(0)).when(c[0] === "b", (el) => el.bottom(0))
          .when(c[1] === "l", (el) => el.left(0)).when(c[1] === "r", (el) => el.right(0))))];
      // Drag a machine's header onto another card to move it there: above it from the
      // card's top half, below it from the bottom half. A lavender line shows where.
      const drag = (cards) => [div().id(`machine-drop-${m ?? "local"}`).relative().flex_none().mt(8)
        .when(this.mDragging && this.mPressed === m && this.mOver !== m, (el) => el.opacity(0.5))
        .when(this.mDragging && this.mOver === m && this.mPressed !== m, (el) => el.child(
          div().absolute().left(4).right(4).h(2).rounded(1).bg(t.accent)
            .when(this.mAfter, (line) => line.bottom(-5)).when(!this.mAfter, (line) => line.top(-5))))
        .on_mouse_move((e, cx) => {
          if (this.mPressed === undefined) return;
          // A press only becomes a drag once it has moved, so a click on the header
          // (which folds the card) never shows the drop line.
          if (!this.mDragging) {
            const dx = e.position.x - (this.mFrom?.x ?? e.position.x), dy = e.position.y - (this.mFrom?.y ?? e.position.y);
            if (dx * dx + dy * dy < 25) return;
            this.mDragging = true;
          }
          const after = e.local_position.y > e.bounds.height / 2;
          if (this.mOver !== m || this.mAfter !== after) { this.mOver = m; this.mAfter = after; cx.notify(); }
        })
        .on_mouse_up("left", (_e, cx) => {
          const src = this.mPressed, dragging = this.mDragging;
          this.mPressed = this.mOver = undefined;
          this.mDragging = false;
          if (dragging && src !== undefined && src !== m) this.moveMachine(machineNames, src, m, this.mAfter);
          cx.notify();
        })
        .children(cards.map((c) => c.mt(0)))];
      // A dragged card is faded, and fading the rainbow card lets its hue strip show
      // through the inner card, so it is drawn plain while it moves.
      const lifted = this.mDragging && this.mPressed === m;
      const card = (kids) => collapsed ? kids : drag(connected && here && !lifted ? rainbow(kids) : plain(kids));
      if (!collapsed && rebuilt) return card([head]);
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      const body = folded ? [] : mine.length ? mine.flatMap((r, i) => draw(r, i === mine.length - 1))
        : loading(m) ? [loadingRow(m)] : collapsed && connected ? [cell(empty)] : [];
      return card([cell(head), ...guidance, ...body]);
    });
  }

  endDrags(cx) {
    if (this.pressed === null && this.mPressed === undefined) return;
    this.pressed = this.over = null;
    this.mPressed = this.mOver = undefined;
    this.mDragging = false;
    cx.notify();
  }

  // Main and master only show when there is work to push or pull. When the
  // heading itself names the branch, that name takes the Git color.
  // No counts: its color is the state. Green, unpushed work; red, behind; grey, in step.
  branchOf(g, name, t) {
    if (!g) return null;
    const b = g.branch ?? "detached";
    // A worktree's folder spells its branch with dashes: wright-fixes-x is wright/fixes-x.
    const key = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const same = key(b) === key(name);
    const plain = b === "main" || b === "master" || same;
    if (plain && !(g.ahead > 0) && !(g.behind > 0)) return null;
    return { b, same, color: g.ahead > 0 ? t.ansi2 : g.behind > 0 ? t.ansi1 : t.dim };
  }

  // What a space's heading says: the name it was given, else the repo its first terminal
  // is in now, the same place its logo comes from. A name that is only the folder the
  // space began in (mike's spawn names spaces so) is a place, not a name: it follows too.
  title({ w, g, tree, issue }) {
    const chosen = chosenName(w);
    if (issue && (!chosen || /^issue-\d+$/.test(w.name))) return issueName(issue);
    if (tree && g && !g.linked) return g.branch;
    if (chosen || !g) return w.name;
    return g.linked && g.top ? base(g.top) : g.name;
  }

  // Only projects have rules. Branches, names and folds share one baseline.
  heading(w, g, name, tree, on, t, branch, tab) {
    const fill = spaceFill(w, t), icon = this.projectIcons[g?.name];
    const mark = tree
      ? h_flex().size(18).flex_none().items_center().justify_center()
          .child(svg("mods/workspace-chrome/branch.svg").size(13).text_color(on ? fill : t.dim))
      : icon ? div().size(18).flex_none().rounded(4).overflow_hidden().child(image(icon).size(18))
        : h_flex().size(18).flex_none().rounded(4).bg(fill).items_center().justify_center().text_size(10.5)
          .font_bold().text_color("#ffffff").child(avatar(name));
    const editing = tab && this.renaming?.id === tab.id;
    // Leave room for a useful branch prefix before shortening the worktree.
    const room = this.width - (tree ? 158 : 144);
    const showBranch = branch && !branch.same && !this.tight && !editing && name.length * 7 <= room;
    const nameColor = branch && !showBranch && (g.ahead || g.behind) ? branch.color
      : on || !tree ? t.foreground : t.muted;
    return h_flex().relative().pl(8 + (tree ? this.indent : 0)).pr(8).mt(tree ? 1 : 5)
      .h(tree ? 21 : 24).gap(this.tight ? 4 : 7).items_center().flex_none().rounded(6)
      .child(mark)
      .when(editing, (el) => el.child(this.renameField(fill, t).flex_1().min_w(0)))
      .when(!editing, (el) => el.child(div().min_w(0).truncate().text_ellipsis_middle().font_family(mono()).text_size(tree ? 11 : 12).font_semibold()
        .when(showBranch, (el) => el.flex_none().max_w(room))
        .when(Boolean(tab), (el) => el.id(`tab-name-${tab.id}`).cursor_text().tooltip("Rename this tab")
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => this.startRename(tab, cx, name)))
        .text_color(nameColor).child(tree ? name : name.toUpperCase())))
      .when(!editing, (el) => el.child(h_flex().min_w(0).flex_1().items_center().gap(7)
        .child(div().flex_1().min_w(0).h(1).when(!tree, (el) => el.bg(on ? fill : fill + "65")))
        .when(showBranch, (el) => el.child(div().min_w(0).truncate().font_family(mono())
          .text_size(10.5).text_color(branch.color).child(branch.b)))));
  }

  row({ w, i, g, tree, key, target, sharedTab, name, tab }, t) {
    const parts = this.rows.filter((r) => r.key === key);
    const on = parts.some((r) => r.w.active);
    const list = parts.flatMap((r) => [...r.agents, ...r.shells]);
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    return this.heading(w, g, name, tree, on, t, this.branchOf(g, name, t), sharedTab)
      .id(`space-${key}`)
      .tooltip([g?.top ?? w.folder, g?.branch].filter(Boolean).join("\n"))
      .hover((s) => s.bg(t.hover))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(t.accent)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) {
          if (target) run("pane.focus", { pane: target });
          else run("space.select", { id: w.id });
        }
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w, target ? tab : null))
      .when(list.length > 0, (el) => el.child(this.spaceFold(key, list, t)));
  }

  repoHeading({ g, on }, w, t) {
    return this.heading(w, g, g.name, false, on, t, null).id(`repo-${w.id}`).tooltip(g.name);
  }

  // A folded checkout reports only the terminals hidden by that fold.
  spaceFold(key, list, t) {
    const open = !this.foldedSpaces.has(key);
    // Its most urgent agent, the most recent of equals.
    const top = list.filter((p) => p.program?.agent && p.status)
      .sort((a, b) => RANK[b.status] - RANK[a.status] || this.old(a.address ?? a.terminal) - this.old(b.address ?? b.terminal))[0];
    return h_flex().id(`space-fold-${key}`).flex_none().h(18).px(3).gap(4).items_center().rounded(4)
      .text_size(11).text_color(t.dim).cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(open ? "Hide its terminals" : `Show ${list.length} terminal${list.length === 1 ? "" : "s"}`)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        open ? this.foldedSpaces.add(key) : this.foldedSpaces.delete(key);
        localStorage.setItem("spaces.folded", JSON.stringify([...this.foldedSpaces]));
        cx.notify();
      })
      .when(!open && top?.status === "blocked", (el) => el.child(needsYou(t, true)))
      .when(!open && Boolean(top?.program?.icon), (el) => el.child(agentIcon(top.program, 12, t, top.status, this.old(top.address ?? top.terminal))))
      .when(!open, (el) => el.child(String(list.length)))
      .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none());
  }

  // In the state it's in for over an hour.
  old(address) {
    const at = this.changed[address]?.at;
    return Boolean(at) && Date.now() - at > HOUR;
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(addr, lead = []) {
    const kids = this.all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [{ t: k, lines: [...lead, last ? "└" : "├"] }, ...this.tree(k.address, [...lead, last ? "" : "│"])];
    });
  }

  // Session names of this computer's agents from `statusDir`; true when one changed.
  // `changed`: the file names a change named, null for all. An agent not read before is
  // read whatever changed.
  async readNames(changed) {
    const next = {}, live = new Set();
    for (const a of agents()) {
      if (a.address.includes("/")) continue;
      live.add(a.address);
      if (changed && this.namesRead.has(a.address) && !changed.has(`${a.address}.json`)) {
        if (a.address in this.sessionNames) next[a.address] = this.sessionNames[a.address];
        continue;
      }
      this.namesRead.add(a.address);
      try {
        const name = JSON.parse((await readTextFile(`${this.statusDir}/${a.address}.json`)) || "{}").session_name;
        if (typeof name === "string" && name.trim()) next[a.address] = name.trim();
      } catch { /* no file, or one half written: no name */ }
    }
    for (const t of this.namesRead) if (!live.has(t)) this.namesRead.delete(t);
    const same = JSON.stringify(next) === JSON.stringify(this.sessionNames);
    this.sessionNames = next;
    return !same;
  }

  // What an agent is doing, in a few words: a tab someone named, else the agent's
  // own title (Claude Code titles itself after the task), else its session's name
  // (`statusDir`: a session that never titled itself), else its program. Its
  // folder goes in front when it isn't the space's. A tab's name speaks for an agent
  // only when it is the tab's one agent: two agents in one named tab each showed the
  // tab's name and nothing of their own (2026-11-17).
  agentLabel(a, w) {
    const tab = (w.tabs ?? []).find((x) => x.id === a.tab);
    const p = this.paneByTerminal.get(a.address);
    const prog = a.program?.name ?? "";
    const live = tellingTitle(p?.title ?? a.title, a.program, this.termByAddr?.get(a.address));
    const alone = (this.bySpace.get(w.id) ?? []).filter((x) => x.tab === a.tab).length < 2;
    // Tab-mates have the tab's name over them already, so they never repeat it.
    const what = tab?.named && alone ? tab.name
      : taskTitle(live, p?.cwd, a.program, w.issue) || this.sessionNames[a.address] || prog || a.title || a.address;
    return { what, full: live || what, folder: w.issue ? null : this.elsewhere(p?.cwd, w), cwd: p?.cwd ?? "" };
  }

  // A split may be outside its tab's checkout. Label just that pane with its folder.
  elsewhere(cwd, w) {
    const trim = (s) => (s ?? "").replace(/\/+$/, "");
    const at = trim(cwd), home = trim(w.root || place(w, this.ps));
    if (!at || !home || at === home || at.startsWith(home + "/")) return null;
    return base(at) || at;
  }

  // Under a space: its agents (with their sub-agents), then its other terminals.
  // `end`: these are the card's last rows, so the very last one meets the card's bottom.
  agentRows({ w, g, tree, key, agents: list, shells, sharedTab, issue }, t, end) {
    if ((!list.length && !shells.length) || this.foldedSpaces.has(key)) return [];
    w = { ...w, root: g?.top, issue };
    this.ind = tree ? this.indent : 0;
    // Agents sharing a tab (they come in tab order) are joined by a bracket: `link` is
    // where a row sits in it ("first", "mid", "last"), `through` a sub-agent row it passes.
    const mates = (a) => list.filter((x) => x.tab === a.tab);
    const items = list.flatMap((a) => {
      const m = mates(a), k = m.indexOf(a);
      const link = m.length < 2 ? null : k === 0 ? "first" : k === m.length - 1 ? "last" : "mid";
      const busy = m.some((x) => x.status === "working");
      const tab = !sharedTab && link === "first" ? (w.tabs ?? []).find((x) => x.id === a.tab) : null;
      return [
        ...(tab ? [{ label: tab, busy, issue: this.issueOf(m) }] : []),
        { a, link: tab ? "mid" : link, busy },
        ...this.tree(a.address).map((s) => ({ s, link: link && link !== "last" ? "through" : null, busy })),
      ];
    }).concat(shells.map((p) => ({ p })));
    return items.map((it, i) => {
      const last = end && i === items.length - 1;
      if (it.label) return this.tabLabel(it.label, it.busy, w, t, it.issue);
      const row = it.a ? this.agentRow(it.a, w, t, last) : it.s ? this.subRow(it.s, t) : this.shellRow(it.p, w, t, last);
      return it.link ? this.linked(row, it.link, it.busy, w, t) : row;
    });
  }

  // The tab's name over its agents, where their bracket begins.
  // Click it to rename the tab in place: Enter or clicking away keeps the new name,
  // Escape drops it, and an empty name gives the tab back its number.
  tabLabel(tab, busy, w, t, issue) {
    const c = spaceFill(w, t);
    const editing = this.renaming?.id === tab.id;
    return div().id(`tab-label-${tab.id}`).relative().flex_none().h(16).mt(2)
      .child(div().absolute().left(5 + this.ind).top(8).bottom(0).w(9).border_l(2).border_t(2).rounded_tl(6).border_color(c)
        .when(!busy, (el) => el.opacity(0.6)))
      .when(editing, (el) => el.child(this.renameField(c, t).absolute().left(16 + this.ind).top(-1).right(8)))
      .when(!editing, (el) => el.child(div().id(`tab-name-${tab.id}`).absolute().left(18 + this.ind).top(0).h(16).right(8).flex().items_center()
        .cursor_text().tooltip("Rename this tab")
        .font_family(mono()).text_size(9.5).text_color(c).opacity(0.85).hover((s) => s.opacity(1)).truncate()
        .on_click((_e, cx) => this.startRename(tab, cx))
        .child(tab.named ? tab.name : issue ? issueName(issue) : `Tab ${tab.name}`)));
  }

  renameField(c, t) {
    return div().h(18).px(2).rounded(4).border_1().border_color(c + "90").bg(t.chrome)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_key_down((e, cx) => { if (e.key === "escape") this.endRename(false, cx); })
      .child(Input.new(this.renaming.input).w_full().h_full().font_family(mono()).text_size(11).text_color(t.foreground));
  }

  startRename(tab, cx, placeholder = "name this tab") {
    const input = InputState.new({ value: tab.named ? tab.name : "", placeholder });
    this.renaming = { id: tab.id, input };
    input.on("submit", (_e, cx) => this.endRename(true, cx));
    input.on("blur", (_e, cx) => this.endRename(true, cx));
    cx.notify();
    cx.timer.after(30, () => input.focus());
  }

  endRename(keep, cx) {
    const r = this.renaming;
    if (!r) return;
    this.renaming = null;
    const name = r.input.value().trim();
    if (keep) run("tab.rename", { id: r.id, name });
    cx.notify();
  }

  // One row's piece of the bracket joining a tab's agents: down the gutter left of
  // their icons, curling in to each one, in the space's color. While any of them
  // works it is at full strength (no pulse: each frame of one redraws the whole window).
  linked(row, link, busy, w, t) {
    const c = spaceFill(w, t);
    const MID = 12; // an agent row's icon centre, from the row's top
    const rail = div().absolute().left(5 + this.ind).w(9).border_color(c)
      .when(link === "first", (el) => el.top(MID - 1).bottom(0).border_l(2).border_t(2).rounded_tl(6))
      .when(link === "last", (el) => el.top(0).h(MID + 1).border_l(2).border_b(2).rounded_bl(6))
      .when(link === "mid", (el) => el.top(0).bottom(0).border_l(2)
        .child(div().absolute().left(0).top(MID - 1).w(7).h(2).bg(c)))
      .when(link === "through", (el) => el.top(0).bottom(0).border_l(2))
      .when(!busy, (el) => el.opacity(0.6));
    return div().relative().flex_none().child(row).child(rail);
  }

  // Keep the project color at the edge. A negative bottom margin collapses the card,
  // so the selection is painted behind the row and reaches the frame on its own.
  selected(el, w, t, last) {
    return el.relative().rounded(0).child(div().absolute().top(0).left(-CARD_PAD).right(-CARD_PAD)
      .bottom(last ? -CARD_PAD : 0).bg(t.selected).when(last, (e) => e.rounded_b(8.5))
      .child(div().absolute().top(3).left(3).h(18).w(2).rounded(1).bg(spaceFill(w, t))));
  }

  // A terminal that isn't an agent: a shell, an editor, a server. Quieter than agents.
  shellRow(p, w, t, last) {
    const pic = icon(p.program, 14, t.muted);
    const prog = p.program?.name ?? "";
    const live = tellingTitle(p.title, p.program, this.termByAddr?.get(p.terminal));
    const folder = this.elsewhere(p.cwd, w);
    return h_flex()
      .id(`term-${p.pane}`)
      .h(24).pl(16 + this.ind).pr(8).flex_none().rounded(6).items_center().gap(this.tight ? 5 : 9).text_size(11.5)
      .when(p.focused, (el) => this.selected(el, w, t, last))
      .hover((s) => s.bg(t.hover))
      .cursor_pointer()
      .tooltip([p.cwd, prog].filter(Boolean).join("\n"))
      .on_click(() => run("pane.focus", { pane: p.pane }))
      .child(h_flex().size(14).flex_none().items_center().when(Boolean(pic), (el) => el.child(pic)))
      // Somewhere else than its space, the folder is the news: it leads, the program follows.
      .child(h_flex().flex_1().min_w(0).gap(6).items_center()
        .child(div().flex_1().min_w(0).truncate().text_color(p.focused ? t.foreground : t.muted)
          .child(folder ?? (live || prog || "terminal")))
        .when(Boolean(folder) && !this.tight, (el) => el.child(div().max_w(96).truncate().text_size(11).text_color(t.dim).child(live || prog))));
  }

  agentRow(a, w, t, last) {
    const pic = agentIcon(a.program, 14, t, a.status, this.old(a.address));
    const { what, full, folder, cwd } = this.agentLabel(a, w);
    const when = this.changed[a.address]?.at;
    const elapsed = when ? duration(Date.now() - when) : "";
    const state = [a.status === "blocked" ? "Needs you" : a.status, elapsed].filter(Boolean).join(" · ");
    const quiet = a.status === "idle" && !a.focused;
    const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
    return h_flex()
      .id(`ag-${a.address}`)
      .h(24).pl(16 + this.ind).pr(8).flex_none().rounded(6).items_center().gap(this.tight ? 5 : 9).text_size(11.5)
      .when(a.focused, (el) => this.selected(el, w, t, last))
      .hover((s) => s.bg(t.hover))
      .cursor_pointer()
      .tooltip([full, cwd, `${a.program?.name ?? ""} · ${machine ? `${machine} · ` : ""}tab ${a.tab_name}`, state].filter(Boolean).join("\n"))
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .child(h_flex().size(14).flex_none().items_center().when(Boolean(pic), (el) => el.child(pic)))
      .when(Boolean(folder) && !this.tight, (el) => el.child(div().min_w(0).max_w(Math.min(96, this.width * 0.19))
        .truncate().text_ellipsis_middle().font_family(mono()).text_size(10.5).text_color(t.muted).child(folder)))
      .child(div().flex_1().min_w(0).truncate()
        .text_color(quiet ? t.muted : t.foreground)
        .child(what))
      .child(h_flex().h(18).flex_none().gap(5).items_center()
        .when(Boolean(elapsed) && !this.tight, (el) => el.child(div().font_family(mono()).text_size(10).text_color(t.dim).child(elapsed)))
        .when(a.status === "blocked", (el) => el.child(needsYou(t, this.width < 290))));
  }

  subRow(s, t) {
    const k = s.t;
    const status = kidStatus(k, this.listed);
    const pic = agentIcon(k.program, 13, t, status, this.old(k.address));
    const on = k.address === this.shownAgent;
    return h_flex()
      .id(`sub-${k.address}`)
      .h(24).pl(16 + this.ind).pr(8).flex_none().rounded(7).items_center().text_size(11)
      .when(on, (el) => el.bg(t.raised))
      .hover((x) => x.bg(t.hover))
      .cursor_pointer()
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : run("terminal.peek", { terminal: k.address })))
      .children(s.lines.map((l) => div().self_start().mt(-4).w(9).h(16).mr(4).flex_none()
        .when(Boolean(l), (el) => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", (el) => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), (el) => el.child(div().mr(7).child(pic)))
      .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .when(status === "blocked", (el) => el.child(needsYou(t, this.width < 290)));
  }

  compact({ w, i }, t) {
    return railCell(h_flex()
      .id(`space-${w.id}`)
      .relative()
      .w(RAIL_CELL)
      .h(26)
      .rounded(6)
      .justify_center()
      .items_center()
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .on_click(() => run("space.select", { id: w.id }))
      .child(div().text_color(w.active ? t.foreground : t.muted).child(String(i + 1)))
      .child(div().absolute().right(5).text_color(tone(t, w.status)).child(glyph(w.status))));
  }

  render() {
    const t = theme();
    this.rainbowShown = false; // set again if a card draws it
    this.width = find(layout(), "sidebar")?.size?.px ?? 268;
    const collapsed = this.width < 160;
    this.tight = this.width < 240;
    this.indent = this.tight ? 8 : 16;
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    // Agents by space, in model order (space, tab, pane), read once per render.
    const list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    this.all = terminals();
    this.track([...list, ...this.all.filter((k) => k.parent && k.state === "live" && !this.listed.has(k.address))
      .map((k) => ({ address: k.address, status: kidStatus(k, this.listed) }))], Date.now());
    // For the tabs and pane headers, which color the same icon: panes quiet for over an hour.
    const old = list.filter((a) => a.status !== "working" && a.status !== "blocked" && this.old(a.address)).map((a) => a.pane).sort();
    if (JSON.stringify(old) !== JSON.stringify(shared("agents.old") ?? null)) setShared("agents.old", old);
    this.termByAddr = new Map(this.all.map((t) => [t.address, t]));
    this.shownAgent = focused()?.agent;
    this.ps = panes();
    this.paneByTerminal = new Map(this.ps.filter((p) => p.terminal).map((p) => [p.terminal, p]));
    this.bySpace = new Map();
    // A kept sub-agent (one with a pane) is in agents() too: where its parent's tree
    // shows it, it gets no row of its own, unless it's pinned.
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(a.address).map((s) => s.t.address)));
    for (const a of list) {
      if (nested.has(a.address) && !a.pinned) continue;
      if (!this.bySpace.has(a.space)) this.bySpace.set(a.space, []);
      this.bySpace.get(a.space).push(a);
    }
    // Terminals that aren't agents, by space, in tab and pane order.
    const agentPanes = new Set(list.map((a) => a.pane));
    const spaceOfTab = new Map(sp.flatMap((s) => (s.tabs ?? []).map((tb) => [tb.id, s.id])));
    this.shellsBySpace = new Map();
    for (const p of this.ps) {
      const s = spaceOfTab.get(p.tab);
      if (!p.terminal || !s || agentPanes.has(p.pane) || p.status) continue;
      if (!this.shellsBySpace.has(s)) this.shellsBySpace.set(s, []);
      this.shellsBySpace.get(s).push(p);
    }
    return v_flex().id("raster").track_focus(this.handle).on_key_down((e, cx) => this.key(e, cx))
      .size_full().min_h(0).bg(t.chrome).text_size(13)
      // A drag carries on when the pointer leaves the sidebar and comes back; a release
      // out there (seen window-wide) or a press outside ends it rather than leaving one
      // stuck. Releases inside stay with the rows and cards.
      .on_hover((hovered) => { this.outside = !hovered; })
      .on_window_mouse_up("left", (_e, cx) => { if (this.outside) this.endDrags(cx); })
      .on_mouse_down_out((_e, cx) => this.endDrags(cx))
      .when(this.handle.is_focused(), (el) => el.border_r_2().border_color(t.accent))
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(0).justify_center())
        .when(!collapsed, el => el.child("Spaces"))
        .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => run("space.new")).child(svg("mods/workspace-chrome/plus.svg").size(14))))
      .child(v_flex().flex_1().min_h(0).px(collapsed ? 0 : 8).pb(14).overflow_y_scrollbar().mode("always").track_scroll(this.scroll)
        .on_mouse_up("left", (_e, cx) => this.endDrags(cx))
        .children(this.grouped(t, collapsed)));
  }

  key(e, cx) {
    if (e.key === "up" || e.key === "down") {
      this.step(e.key === "down" ? 1 : -1);
      this.handle.focus();
    } else if (e.key === "enter" || e.key === "right" || e.key === "escape") {
      const f = focused();
      if (f?.pane) run("pane.focus", { pane: f.pane });
      else run("pane.go", { direction: "right" });
    } else return;
    cx.stop_propagation();
    cx.notify();
  }
}
