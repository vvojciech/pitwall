"use strict";
const params = new URLSearchParams(location.search);
const TOKEN = params.get("t") || "";
const $ = (id) => document.getElementById(id);
const ui = { undo: {}, pending: {}, data: null, offset: 0, html: "", timeline: {}, handoff: {}, loopStart: {}, map: { sid: null, mode: "turn", data: null }, ports: [], stopping: null };

// An older service sends no settings: everything shows.
const featureOn = (key) => ui.data?.settings?.[key] !== false;

const LABELS = {
  working: "Working", waiting_permission: "Needs permission", waiting_input: "Waiting for you",
  done: "Done", failed: "Failed", idle: "Idle",
};
const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/></svg>',
  // Background work and scheduled prompts: one icon per kind, so the text keeps the row's width.
  shell: '<svg viewBox="0 0 24 24"><path d="m4 17 6-6-6-6"/><path d="M12 19h8"/></svg>',
  subagent: '<svg viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M12 8V4H8M2 14h2M20 14h2M9 13v2M15 13v2"/></svg>',
  monitor: '<svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>',
  task: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg>',
  loop: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 15.7-6L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.7 6L3 16"/><path d="M8 16H3v5"/></svg>',
  repeats: '<svg viewBox="0 0 24 24"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  once: '<svg viewBox="0 0 24 24"><path d="M10.3 21a2 2 0 0 0 3.4 0"/><path d="M3.3 15.3A1 1 0 0 0 4 17h16a1 1 0 0 0 .7-1.7C19.4 14 18 12.5 18 8A6 6 0 0 0 6 8c0 4.5-1.4 6-2.7 7.3"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="M12 2 2 7l10 5 10-5-10-5z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};
const BG_KIND = { shell: "Shell", subagent: "Sub-agent", monitor: "Monitor", loop: "Loop: Claude times each wake-up",
  repeats: "Repeating job", once: "One-time reminder" };
// The icon for a background task or scheduled prompt; the name is in its tooltip and for screen readers.
function kindIcon(kind) {
  const name = BG_KIND[kind] || kind || "Task";
  return `<span class="bg-type" role="img" title="${esc(name)}" aria-label="${esc(name)}">${ICON[kind] || ICON.task}</span>`;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// "shop", or "shop › feature" for a worktree under .claude/worktrees (as ports.project_name does).
function base(p) {
  const [repo, rest] = (p || "").replace(/\/+$/, "").split("/.claude/worktrees/");
  const name = repo.split("/").pop() || repo;
  return rest ? `${name} › ${rest.split("/")[0]}` : name;
}

// The prompt without image placeholders, else the title Claude gave the tab ("✳ Fix login (claude)").
function taskText(s) {
  const prompt = (s.task || "").replace(/\[Image #\d+\]/g, "").trim();
  if (prompt) return prompt;
  const title = (s.title || "").replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return ["Chat", "Claude Code", "Codex"].includes(title) ? "" : title;
}

function since(ts) {
  const s = Math.max(0, Math.floor(Date.now() / 1000 + ui.offset - ts));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

async function api(path, body) {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "X-Pitwall-Token": TOKEN, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

let toastTimer;
function toast(text) {
  const el = $("toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 4000);
}

function clockAt(ts) {
  return new Date((ts - ui.offset) * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function timerAttr(s) {
  if (s.state === "working" || s.state.startsWith("waiting")) {
    return s.started ? `data-since="${s.started}" title="Time on this prompt, started at ${clockAt(s.started)}"` : "";
  }
  return s.finished ? `data-since="${s.finished}" data-suffix=" ago" title="Last prompt ended at ${clockAt(s.finished)}"` : "";
}

function undoPanel(s) {
  const u = ui.undo[s.sid];
  if (!u || !featureOn("undo")) return "";
  if (u.loading) return `<div class="undo" data-stop>Checking what changed…</div>`;
  if (!u.files.length) {
    return `<div class="undo" data-stop><p>Nothing changed since that prompt.</p>
      <div class="row"><button class="btn" data-act="undo-cancel">Close</button></div></div>`;
  }
  const shown = u.files.slice(0, 12).map(([action, path]) =>
    `<li><span>${action === "delete" ? "remove" : "restore"}</span><span>${esc(path)}</span></li>`).join("");
  const more = u.files.length > 12 ? `<li><span></span><span>and ${u.files.length - 12} more</span></li>` : "";
  return `<div class="undo" data-stop>
    <p>Put ${u.files.length} file${u.files.length === 1 ? "" : "s"} back to before “${esc(u.task || "the last prompt")}”?</p>
    <ul>${shown}${more}</ul>
    <div class="row"><button class="btn primary" data-act="undo-go" ${ui.pending[s.sid] ? "disabled" : ""}>Restore</button>
    <button class="btn" data-act="undo-cancel">Cancel</button></div></div>`;
}

function card(s) {
  const busy = ui.pending[s.sid] ? "disabled" : "";
  const waiting = s.state === "waiting_permission";
  const text = taskText(s);
  const task = text ? `<div class="task">${esc(text)}</div>` : `<div class="task empty">No task yet</div>`;
  const action = s.action && s.state !== "done" && !s.questions ? `<div class="action">${esc(s.action)}</div>` : "";
  const ask = s.questions ? questionPanel(s, busy) : waiting ? `<div class="ask" data-stop>
      ${s.permission ? `<div class="what">${esc(s.permission)}</div>` : ""}
      <div class="row"><button class="btn primary" data-act="allow" ${busy}>${ICON.check}Allow</button>
      <button class="btn" data-act="deny" ${busy}>${ICON.x}Deny</button></div></div>` : "";
  const tools = ui.undo[s.sid] ? "" : cardTools(s, busy);
  return `<article class="card ${s.state}${s.unseen ? " unseen" : ""}${s.focused ? " focused" : ""}" data-sid="${esc(s.sid)}">
    <div class="head"><span class="dot"></span>${cardName(s)}
      <span class="timer" ${timerAttr(s)}></span>${contextRing(s)}</div>
    <div class="meta"><span class="agent ${esc(s.agent)}">${s.agent === "claude" ? "Claude" : "Codex"}</span>·
      <span class="state-label">${s.questions ? "Asks you" : LABELS[s.state] || esc(s.state)}</span></div>
    ${task}${action}${backgroundList(s)}${s.state === "failed" && s.error ? `<div class="error">${esc(s.error)}</div>` : ""}
    ${ask}${loopStrip(s)}${undoPanel(s)}${tools}${loopStartPanel(s)}${timelinePanel(s)}${handoffPanel(s)}</article>`;
}

function summary(list) {
  const n = (st) => list.filter((s) => st.includes(s.state)).length;
  const parts = [];
  const waiting = n(["waiting_permission", "waiting_input"]);
  if (waiting) parts.push(`<b>${waiting} waiting</b>`);
  if (n(["working"])) parts.push(`${n(["working"])} working`);
  const background = featureOn("background") ? list.reduce((sum, s) => sum + (s.background || []).length, 0) : 0;
  const jobs = featureOn("schedules") ? list.flatMap((s) => s.schedules || []) : [];
  const next = Math.min(...jobs.filter((j) => j.next && !j.stopping).map((j) => j.next));
  // Icons with counts keep the top bar on one line: [layers] 2  [clock] 3 · in 4m
  const scheduled = jobs.length ? `<span class="count">${ICON.clock}${jobs.length}</span>${isFinite(next)
    ? ` <span class="count-next">· <span data-until="${next}"></span></span>` : ""}` : "";
  const counts = [background && `<span class="count">${ICON.layers}${background}</span>`, scheduled].filter(Boolean).join(" ");
  if ($("bgcount").dataset.html !== counts) {
    $("bgcount").innerHTML = counts;
    $("bgcount").dataset.html = counts;
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    $("bgcount").title = [background && plural(background, "background task"), jobs.length && plural(jobs.length, "scheduled prompt")]
      .filter(Boolean).join(", ") + " across all agents" + (isFinite(next) ? `, next at ${clockAt(next)}` : "");
  }
  return parts.join(" · ") || (list.length ? "All quiet" : "");
}

function render() {
  const list = ui.data ? ui.data.sessions : [];
  let html;
  if (!ui.data) {
    html = ui.updating
      ? `<div class="empty-state"><strong>Updating Pitwall</strong>The panel comes back in a few seconds.</div>`
      : `<div class="empty-state"><strong>Pitwall is not running</strong>Run <code>pitwall doctor</code> in a terminal.</div>`;
  } else if (!list.length) {
    html = `<div class="empty-state"><strong>No agents yet</strong>Start Claude Code or Codex in any iTerm2 tab and it shows up here.</div>`;
  } else {
    html = ordered(list).map(card).join("");
  }
  if (ui.data) {
    const show = (key, part) => (featureOn(key) ? part() : "");
    html = settingsForm() + show("races", raceForm) + show("races", racesSection)
      + show("failed_commands", () => failuresSection(ui.data.failures)) + html + show("map", () => mapSection(list))
      + show("schedules", () => schedulesSection(list)) + show("ports", portsSection);
  }
  $("race").hidden = !featureOn("races");
  const bar = featureOn("plan_limits") ? usageBar() : "";
  if (bar !== ui.usageHtml) { $("usage").innerHTML = bar; ui.usageHtml = bar; }
  $("summary").innerHTML = summary(list);
  updateButton();
  document.title = list.some((s) => s.state.startsWith("waiting")) ? "Pitwall (needs you)" : "Pitwall";
  // Rebuilding the list would drop the caret in the hand-off text, so wait while it has focus.
  const typing = document.activeElement && ["TEXTAREA", "INPUT"].includes(document.activeElement.tagName);
  if (html !== ui.html && !typing) {
    $("cards").innerHTML = html;
    ui.html = html;
    document.querySelectorAll(".timeline ol").forEach((ol) => { ol.scrollTop = ol.scrollHeight; });
  }
  tick();
}

function tick() {
  document.querySelectorAll("[data-since]").forEach((el) => {
    el.textContent = since(Number(el.dataset.since)) + (el.dataset.suffix || "");
  });
  document.querySelectorAll("[data-until]").forEach((el) => {
    const text = until(Number(el.dataset.until));
    el.textContent = (el.dataset.prefix || "") + text;
    el.classList.toggle("due", text === "due");
  });
}

// One slow reply on a loaded Mac must not blank the panel: keep the last state through a few misses.
const MISSES_BEFORE_DOWN = 3;
let misses = 0, polling = false;
async function poll() {
  try {
    const data = await api("/api/state");
    ui.offset = data.now - Date.now() / 1000;
    ui.data = data;
    misses = 0;
    updateTimedOut();
  } catch {
    if (++misses >= MISSES_BEFORE_DOWN) ui.data = null;
  }
  render();
}

async function act(sid, name) {
  if (name === "undo-cancel") { delete ui.undo[sid]; return render(); }
  if (name === "rename") return startRename(sid);
  const s = ui.data?.sessions.find((x) => x.sid === sid);
  if (name === "pick" && !(s?.questions && pick(s, ui.button))) return render();
  ui.pending[sid] = true;
  render();
  try {
    if (await featureAct(sid, name, ui.button)) {
      // handled in features.js
    } else if (name === "pick" || name === "answer") {
      await api("/api/answer", { sid, picks: picksFor(s) });
      delete ui.picks[sid];
    } else if (name === "allow" || name === "deny") {
      await api("/api/respond", { sid, allow: name === "allow" });
    } else if (name === "undo") {
      ui.undo[sid] = { loading: true };
      render();
      const res = await api(`/api/undo?sid=${encodeURIComponent(sid)}`);
      ui.undo[sid] = { files: res.files, task: res.task };
    } else if (name === "undo-go") {
      await api("/api/undo", { sid });
      delete ui.undo[sid];
      toast("Turn undone. Your files are back to before that prompt.");
    } else if (name === "redo") {
      await api("/api/redo", { sid });
      toast("Redone. The agent's changes are back.");
    }
  } catch (e) {
    if (name === "undo") delete ui.undo[sid];
    toast(e.message);
  } finally {
    delete ui.pending[sid];
    await poll();
  }
}

$("cards").addEventListener("click", (e) => {
  const fail = e.target.closest("[data-fail]");
  if (fail) return failureAct(fail);
  const mapMode = e.target.closest("[data-map-mode]");
  if (mapMode) return setMapMode(mapMode.dataset.mapMode);
  const port = e.target.closest("[data-port]");
  if (port) return portAct(port);
  const sched = e.target.closest("[data-sched]");
  if (sched) return schedAct(sched);
  const raceButton = e.target.closest("[data-race]");
  if (raceButton) return raceAct(raceButton);
  const el = e.target.closest("[data-sid]");
  if (!el) return;
  const button = e.target.closest("[data-act]");
  if (button) {
    ui.button = button;
    return act(el.dataset.sid, button.dataset.act);
  }
  if (e.target.closest("[data-stop]")) return;
  api("/api/focus", { sid: el.dataset.sid }).catch((err) => toast(err.message));
});
$("cards").addEventListener("input", (e) => {
  const sid = e.target.dataset.handoff;
  if (sid && ui.handoff[sid]) ui.handoff[sid].text = e.target.value;
  if (ui.raceForm && "raceTask" in e.target.dataset) {
    ui.raceForm.task = e.target.value;
    const why = raceBlocker(ui.raceForm), start = document.querySelector('[data-race="start"]');
    if (start) {
      start.disabled = Boolean(why) || ui.raceBusy;
      start.title = why || `Start ${ui.raceForm.claude + ui.raceForm.codex} agents on this task`;
    }
    const note = document.querySelector(".race-form .why");
    if (note) note.textContent = why;
  }
});
$("cards").addEventListener("change", (e) => {
  if (ui.raceForm && "raceRepo" in e.target.dataset) ui.raceForm.repo = e.target.value;
});
$("race").addEventListener("click", toggleRaceForm);
$("update").addEventListener("click", startUpdate);
$("usage").addEventListener("click", (e) => {
  if (e.target.closest("[data-usage]")) api("/api/open", {}).catch((err) => toast(err.message));
});

setInterval(() => {  // a slow reply must not stack more requests behind it
  if (document.hidden || polling) return;
  polling = true;
  poll().finally(() => { polling = false; });
}, 1000);
setInterval(tick, 1000);
const every = (ms, key, fn) => setInterval(() => { if (!document.hidden && featureOn(key)) fn(); }, ms);
poll().then(() => Promise.all([featureOn("ports") && pollPorts(), featureOn("races") && pollRaces(),
  featureOn("plan_limits") && pollUsage()])).then(render);
every(60000, "plan_limits", pollUsage);
every(5000, "ports", pollPorts);
every(3000, "races", pollRaces);
every(2000, "timeline", pollTimelines);
every(2000, "map", pollMaps);
