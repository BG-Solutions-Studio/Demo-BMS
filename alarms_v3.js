"use strict";
// =====================================================================
// ALARMS v3 — active alarms and event log (history), BMS style
// Left: active alarms (what, where, since when, NEW / ACK), Acknowledge all, Clear active.
// Right: history of events (raised / cleared / acknowledged) with filter by system and
// Clear history. The ALARMS tab shows a red dot while an alarm is active and not acknowledged.
// v3: AL.raise(a) / AL.resolve(id) for alarms of other pages (SECURITY: camera offline).
// v2: dot goes away after ACK (alarm stays in the active list until cleared);
//     dot is a small overlay in the tab corner, the tab keeps its width.
// BMS.ALARMS.list(sys) gives the active alarms of a system (ENERGY "Alerts" card uses it);
// BMS.ALARMS.onChange(fn) is called after every change.
// DEMO: the lists below are demo data held in the page. On LogicMachine they come from
// the alarm scripts (Redis lists active_alarms / alarmslog) and the clear buttons write
// the clear groups - to be wired when the page goes to LM.
// Needs bms_demo_v10.js (BMS core, THEME, NAV). Load before DOMContentLoaded.
// =====================================================================
(function () {
  const BMS = window.BMS;
  if (!BMS) return;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG
  // sev: "alarm" (red) | "warn" (amber) | "info" (grey); sys: energy | climate | security | system
  // chip: status chip on the ENERGY Alerts card ("inv" | "str" | "bat")
  // at: [days back, "HH:MM"] relative to the demo "today"
  // -------------------------------------------------------------------
  const AL = (BMS.ALARMS = {
    plan: 50,
    title: "ALARMS",
    subtitle: "ACTIVE · HISTORY",
    systems: { energy: "Energy", climate: "Climate", security: "Security", system: "System" },
    active: [
      { id: "pv17", sev: "alarm", sys: "energy", chip: "str", text: "Panel 17 underperforming · String 2", place: "Solar plant", at: [0, "11:05"] },
      { id: "inv01", sev: "alarm", sys: "energy", chip: "inv", text: "Inverter 01 · fan service due", place: "Technical room", at: [1, "08:30"] },
      { id: "win_off", sev: "warn", sys: "climate", text: "Window open while cooling", place: "Office", at: [0, "15:52"] },
    ],
    history: [ // newest first; state: RAISED | CLEARED | ACK
      { sev: "warn", sys: "climate", text: "Window open while cooling", place: "Office", at: [0, "15:52"], state: "RAISED" },
      { sev: "alarm", sys: "energy", text: "Panel 17 underperforming · String 2", place: "Solar plant", at: [0, "11:05"], state: "RAISED" },
      { sev: "warn", sys: "security", text: "Entrance gate open > 10 min", place: "Entrance", at: [0, "07:14"], state: "CLEARED" },
      { sev: "warn", sys: "security", text: "Entrance gate open > 10 min", place: "Entrance", at: [0, "07:02"], state: "RAISED" },
      { sev: "alarm", sys: "security", text: "Motion detected while armed", place: "Garden · north path", at: [1, "22:41"], state: "CLEARED" },
      { sev: "alarm", sys: "security", text: "Motion detected while armed", place: "Garden · north path", at: [1, "22:38"], state: "RAISED" },
      { sev: "alarm", sys: "energy", text: "Inverter 01 · fan service due", place: "Technical room", at: [1, "08:30"], state: "RAISED" },
      { sev: "alarm", sys: "climate", text: "Water leak detected", place: "Master bathroom", at: [2, "19:12"], state: "CLEARED" },
      { sev: "alarm", sys: "climate", text: "Water leak detected", place: "Master bathroom", at: [2, "19:05"], state: "RAISED" },
      { sev: "warn", sys: "system", text: "KNX line 1.1 · bus voltage low", place: "Main panel", at: [2, "03:20"], state: "CLEARED" },
      { sev: "warn", sys: "energy", text: "Grid outage · battery backup active", place: "Main panel", at: [3, "14:48"], state: "CLEARED" },
      { sev: "warn", sys: "energy", text: "Grid outage · battery backup active", place: "Main panel", at: [3, "14:31"], state: "RAISED" },
      { sev: "warn", sys: "climate", text: "Pool water temperature low", place: "Pool", at: [4, "09:10"], state: "CLEARED" },
      { sev: "alarm", sys: "security", text: "Smoke detector · battery low", place: "Kitchen", at: [5, "12:30"], state: "CLEARED" },
      { sev: "info", sys: "system", text: "Visualization updated", place: "LogicMachine", at: [5, "21:05"], state: "CLEARED" },
    ],
  });

  // -------------------------------------------------------------------
  const midnight = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  const when = (at) => { const [h, m] = at[1].split(":").map(Number); const d = midnight(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() - at[0], h, m).getTime(); };
  AL.active.forEach((a) => { a.t = when(a.at); a.ack = false; });
  AL.history.forEach((e) => { e.t = when(e.at); });

  const subs = [];
  AL.onChange = (fn) => subs.push(fn);
  AL.list = (sys) => AL.active.filter((a) => !sys || a.sys === sys);
  const changed = () => { paintTabs(); subs.forEach((fn) => { try { fn(); } catch (e) { /* page not built yet */ } }); render(); };
  const log = (a, state) => AL.history.unshift({ sev: a.sev, sys: a.sys, text: a.text, place: a.place, t: Date.now(), state });

  AL.ack = (id) => { AL.active.filter((a) => (!id || a.id === id) && !a.ack).forEach((a) => { a.ack = true; log(a, "ACK"); }); changed(); };
  AL.clearActive = () => { AL.active.forEach((a) => log(a, "CLEARED")); AL.active = []; changed(); };
  AL.clearHistory = () => { AL.history = []; changed(); };
  // other pages raise / resolve their own alarms (e.g. SECURITY: camera offline)
  // a = { id, sev, sys, text, place, t? }; raising an id that is already active does nothing
  AL.raise = (a) => {
    if (AL.active.some((x) => x.id === a.id)) return;
    const n = Object.assign({ t: Date.now() }, a, { ack: false });
    AL.active.unshift(n);
    log(n, "RAISED");
    changed();
  };
  AL.resolve = (id) => {
    const a = AL.active.find((x) => x.id === id);
    if (!a) return;
    log(a, "CLEARED");
    AL.active = AL.active.filter((x) => x !== a);
    changed();
  };

  // ALARMS tab: enable it and show the dot while an alarm is active and not acknowledged
  const NS = BMS.NAV.sections.find((s) => s.id === "alarms");
  if (NS) NS.plan = AL.plan;
  function paintTabs() {
    const on = AL.active.some((a) => a.sev === "alarm" && !a.ack);
    document.querySelectorAll(".bms-tab").forEach((t) => { if (t.textContent.trim() === "ALARMS") t.classList.toggle("alarm", on); });
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  const RED = T.alarm, AMBER = "#ffa93c", GREY = "#9aa6bd";
  const SEV = { alarm: { c: RED, n: "ALARM" }, warn: { c: AMBER, n: "WARNING" }, info: { c: GREY, n: "INFO" } };
  function css() {
    const s = document.createElement("style");
    s.textContent = `
/* ALARMS tab with an unacknowledged alarm: normal text + small red dot overlay in the corner
   (absolute, so the tab keeps its width) */
.bms-tab { position:relative; }
.bms-tab.alarm { color:inherit !important; }
.bms-tab.on.alarm { color:${T.pillText} !important; }
.bms-tab.alarm::after { content:""; position:absolute; top:7px; right:12px; width:7px; height:7px; border-radius:50%; background:${RED}; box-shadow:0 0 8px ${RED}; pointer-events:none; animation:alBlink 1.4s infinite; }
.al, .al * { box-sizing:border-box; }
.al { position:absolute; z-index:5; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.al-card { top:200px; bottom:84px; padding:22px 24px; border-radius:20px; display:flex; flex-direction:column; }
.al-act { left:48px; width:640px; }
.al-his { left:708px; right:48px; }
.al-card h3 { margin:0; display:flex; align-items:center; gap:12px; font-size:13px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.al-card h3 em { font-style:normal; padding:3px 10px; border-radius:10px; font-size:12px; letter-spacing:.06em; background:rgba(255,70,90,.18); color:#ff8a96; }
.al-card h3 em.ok { background:rgba(${T.accentRGB},.14); color:${T.accent}; }
.al-list { flex:1; min-height:0; margin-top:16px; overflow-y:auto; display:flex; flex-direction:column; gap:10px; scrollbar-width:thin; scrollbar-color:#2a3040 transparent; }
.al-item { position:relative; padding:16px 18px 16px 22px; border-radius:14px; background:rgba(255,255,255,.035); border:1px solid ${T.line}; overflow:hidden; }
.al-item::before { content:""; position:absolute; left:0; top:0; bottom:0; width:4px; background:var(--c); box-shadow:0 0 12px var(--c); }
.al-item.ack::before { box-shadow:none; opacity:.5; }
.al-item .t { display:flex; align-items:center; gap:10px; font-size:17px; font-weight:500; }
.al-item .t i { width:9px; height:9px; border-radius:50%; background:var(--c); box-shadow:0 0 10px var(--c); flex:none; animation:alBlink 1.4s infinite; }
.al-item.ack .t i { animation:none; box-shadow:none; }
@keyframes alBlink { 50% { opacity:.35; } }
.al-item .m { margin-top:6px; padding-left:19px; font-size:13px; color:${T.dim}; }
.al-item .m b { color:#c9cfdb; font-weight:500; }
.al-item .r { position:absolute; right:16px; top:14px; display:flex; align-items:center; gap:8px; }
.al-chip { padding:3px 9px; border-radius:8px; font-size:11px; font-weight:700; letter-spacing:.1em; border:1px solid currentColor; }
.al-btn { height:40px; padding:0 18px; border-radius:20px; display:flex; align-items:center; justify-content:center; background:${T.glass}; border:1px solid ${T.glassLine}; font-size:12px; font-weight:600; letter-spacing:.12em; cursor:pointer; }
.al-btn:hover { background:${T.pill}; color:${T.pillText}; }
.al-btn.sm { height:30px; padding:0 12px; font-size:11px; }
.al-btn.red { border-color:rgba(255,70,90,.45); color:#ff9aa5; }
.al-btn.red:hover { background:${RED}; color:#fff; }
.al-foot { display:flex; gap:10px; margin-top:16px; }
.al-foot .al-btn { flex:1; }
.al-empty { margin:auto; text-align:center; font-size:15px; color:${T.dim}; }
.al-empty b { display:block; margin-bottom:6px; font-size:22px; font-weight:500; color:${T.accent}; }
.al-filt { display:flex; gap:4px; margin-left:auto; padding:4px; border-radius:14px; background:${T.glass}; border:1px solid ${T.glassLine}; }
.al-filt div { padding:7px 14px; border-radius:10px; font-size:11px; font-weight:600; letter-spacing:.1em; color:${T.dim}; cursor:pointer; }
.al-filt div.on { background:${T.pill}; color:${T.pillText}; }
.al-tab { flex:1; min-height:0; margin-top:16px; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#2a3040 transparent; }
.al-tab table { width:100%; border-collapse:collapse; font-size:14px; }
.al-tab th { position:sticky; top:0; z-index:1; padding:10px 12px; text-align:left; font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; background:#0c1426; }
.al-tab td { padding:12px; border-bottom:1px solid ${T.line}; vertical-align:middle; }
.al-tab td.tm { white-space:nowrap; color:#c9cfdb; font-variant-numeric:tabular-nums; }
.al-tab td.sev { white-space:nowrap; font-size:11px; font-weight:700; letter-spacing:.1em; }
.al-tab td.sev i { display:inline-block; width:8px; height:8px; margin-right:8px; border-radius:50%; vertical-align:1px; }
.al-tab td.msg small { display:block; margin-top:3px; font-size:12px; color:${T.dim}; }
.al-tab td.sys { color:${T.dim}; font-size:13px; }
.al-tab td.st { text-align:right; }
.al-st { font-size:11px; font-weight:700; letter-spacing:.1em; padding:3px 9px; border-radius:8px; }
.al-st.RAISED { background:rgba(255,70,90,.16); color:#ff8a96; }
.al-st.CLEARED { background:rgba(${T.accentRGB},.12); color:${T.accent}; }
.al-st.ACK { background:rgba(255,255,255,.07); color:#c9cfdb; }
.al-sum { margin-right:auto; align-self:center; font-size:12px; color:${T.dim}; letter-spacing:.06em; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const UI = {};
  let filter = "all";
  const p2 = (n) => String(n).padStart(2, "0");
  const fmtT = (t) => { const d = new Date(t), today = midnight().getTime(); const day = d.getTime() >= today ? "Today" : d.getTime() >= today - 86400000 ? "Yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); return `${day} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  const dur = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`; };

  function build() {
    const host = BMS.planEl(AL.plan);
    if (!host || host.querySelector(".al-act")) return;
    css();
    el("div", "bms-bg", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "alarms" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "alarms") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>${AL.title}</b><span>${AL.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    el("div", "bms-ui bms-clock", host);

    // active
    const A = el("div", "al al-card al-act bms-card", host);
    UI.actH = el("h3", "", A);
    UI.act = el("div", "al-list", A);
    const fa = el("div", "al-foot", A);
    el("div", "al-btn", fa, "ACKNOWLEDGE ALL").onclick = () => AL.ack();
    el("div", "al-btn red", fa, "CLEAR ACTIVE").onclick = () => { if (AL.active.length && confirm("Clear all active alarms?")) AL.clearActive(); };

    // history
    const H = el("div", "al al-card al-his bms-card", host);
    const hh = el("h3", "", H, "HISTORY");
    UI.filt = el("div", "al-filt", hh, [["all", "ALL"]].concat(Object.entries(AL.systems).map(([k, n]) => [k, n.toUpperCase()])).map(([k, n]) => `<div data-f="${k}">${n}</div>`).join(""));
    UI.filt.querySelectorAll("div").forEach((b) => (b.onclick = () => { filter = b.dataset.f; render(); }));
    UI.tab = el("div", "al-tab", H);
    const fh = el("div", "al-foot", H);
    UI.sum = el("div", "al-sum", fh);
    const ch = el("div", "al-btn red", fh, "CLEAR HISTORY");
    ch.style.flex = "none";
    ch.onclick = () => { if (AL.history.length && confirm("Clear the alarm history?")) AL.clearHistory(); };

    render();
    paintTabs();
    setInterval(() => { if (window.currentPlanId === AL.plan) render(); }, 30000); // "since" durations
  }

  function render() {
    if (!UI.act) return;
    // active
    const n = AL.active.length;
    UI.actH.innerHTML = `ACTIVE ALARMS <em class="${n ? "" : "ok"}">${n ? n + " ACTIVE" : "ALL OK"}</em>`;
    UI.act.innerHTML = n ? "" : `<div class="al-empty"><b>All systems running normally</b>No active alarms</div>`;
    AL.active.slice().sort((a, b) => (a.sev === b.sev ? b.t - a.t : a.sev === "alarm" ? -1 : 1)).forEach((a) => {
      const it = el("div", "al-item" + (a.ack ? " ack" : ""), UI.act,
        `<div class="t"><i></i>${a.text}</div>
         <div class="m"><b>${a.place}</b> · ${AL.systems[a.sys]} · since ${fmtT(a.t)} · ${dur(a.t)}</div>
         <div class="r"><span class="al-chip" style="color:${SEV[a.sev].c}">${a.ack ? "ACK" : SEV[a.sev].n}</span></div>`);
      it.style.setProperty("--c", SEV[a.sev].c);
      if (!a.ack) el("div", "al-btn sm", it.querySelector(".r"), "ACK").onclick = () => AL.ack(a.id);
    });
    // history
    UI.filt.querySelectorAll("div").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));
    const rows = AL.history.filter((e) => filter === "all" || e.sys === filter);
    UI.tab.innerHTML = rows.length
      ? `<table><tr><th>TIME</th><th>SEVERITY</th><th>EVENT</th><th>SYSTEM</th><th style="text-align:right">STATE</th></tr>` +
        rows.map((e) => `<tr><td class="tm">${fmtT(e.t)}</td><td class="sev" style="color:${SEV[e.sev].c}"><i style="background:${SEV[e.sev].c}"></i>${SEV[e.sev].n}</td>
          <td class="msg">${e.text}<small>${e.place}</small></td><td class="sys">${AL.systems[e.sys]}</td><td class="st"><span class="al-st ${e.state}">${e.state}</span></td></tr>`).join("") + "</table>"
      : `<div class="al-empty" style="margin-top:80px"><b>No events</b>The history is empty</div>`;
    UI.sum.textContent = `${rows.length} event${rows.length === 1 ? "" : "s"}${filter === "all" ? "" : " · " + AL.systems[filter]}`;
  }

  function init() { build(); setTimeout(paintTabs, 100); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", () => setTimeout(paintTabs, 20)));
})();
