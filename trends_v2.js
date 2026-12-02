"use strict";
// =====================================================================
// TRENDS v2 — demo trend viewer laid out like the LogicMachine Trends page, in BMS style
// Left: trend list by category. Centre: trend name, period, chart (Graph / Data).
// Right: calendar, Day / Week / Month / Year, Single / Multiple trends, Export trend data (CSV).
// (Current / Previous / Show previous left out on purpose - arrows and calendar do the job.)
// DEMO ONLY: data from the demo model (demo_model_v1.js, sunny 10 May). On a real
// LogicMachine the built-in Trends page is used (restyled with CSS).
// Needs bms_demo_v10.js (BMS core, THEME, NAV) and demo_model_v1.js. Load before DOMContentLoaded.
// BMS.TRENDS.open(id) shows a trend (used by the ENERGY cards).
// =====================================================================
(function () {
  const BMS = window.BMS, DM = window.BMS_DEMO;
  if (!BMS || !DM) return;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG — trend list (kind = demo model series; "_kwh" = energy counter -> bars)
  // -------------------------------------------------------------------
  const TR = (BMS.TRENDS = {
    plan: 40,
    title: "TRENDS",
    subtitle: "HISTORY · ENERGY & CLIMATE",
    colors: [T.accent, "rgb(56,220,210)", "#FFB070", "#c58cff", "#ff7aa8", "#e9edf5"], // multiple trends (max 6)
    categories: [
      { name: "Energy - 01 Solar", items: [
        { id: "pv_power", name: "Solar - Power", kind: "pv", unit: "kW", dec: 2 },
        { id: "pv_energy", name: "Solar - Energy", kind: "pv_kwh", unit: "kWh", dec: 2 },
      ] },
      { name: "Energy - 02 Site", items: [
        { id: "site_cons", name: "Site - Consumption", kind: "cons", unit: "kW", dec: 2 },
        { id: "home_load", name: "Home - Load", kind: "home", unit: "kW", dec: 2 },
        { id: "grid", name: "Grid - Import / export", kind: "grid", unit: "kW", dec: 2 },
        { id: "bat_soc", name: "Battery - State of charge", kind: "soc", unit: "%", dec: 0 },
        { id: "bat_power", name: "Battery - Power", kind: "bat", unit: "kW", dec: 2 },
        { id: "ev_power", name: "EV charger - Power", kind: "ev", unit: "kW", dec: 1 },
      ] },
      { name: "Climate - 01 Living area", items: [
        { id: "living_t", name: "Living area - Actual temp", kind: "room:living:temp", unit: "°C", dec: 1 },
        { id: "living_s", name: "Living area - Setpoint", kind: "room:living:set", unit: "°C", dec: 1 },
      ] },
      { name: "Climate - 02 Office", items: [
        { id: "office_t", name: "Office - Actual temp", kind: "room:office:temp", unit: "°C", dec: 1 },
        { id: "office_s", name: "Office - Setpoint", kind: "room:office:set", unit: "°C", dec: 1 },
      ] },
      { name: "Climate - 03 Master bedroom", items: [
        { id: "master_t", name: "Master bedroom - Actual temp", kind: "room:master:temp", unit: "°C", dec: 1 },
        { id: "master_s", name: "Master bedroom - Setpoint", kind: "room:master:set", unit: "°C", dec: 1 },
      ] },
      { name: "Climate - 04 Master bathroom", items: [
        { id: "mbath_t", name: "Master bathroom - Actual temp", kind: "room:mbath:temp", unit: "°C", dec: 1 },
        { id: "mbath_s", name: "Master bathroom - Setpoint", kind: "room:mbath:set", unit: "°C", dec: 1 },
      ] },
    ],
  });
  const ITEMS = {};
  TR.categories.forEach((c) => c.items.forEach((it) => (ITEMS[it.id] = it)));

  // TRENDS tab before ALARMS (tabs are built on DOMContentLoaded)
  if (!BMS.NAV.sections.some((s) => s.id === "trends")) {
    const i = BMS.NAV.sections.findIndex((s) => s.id === "alarms");
    BMS.NAV.sections.splice(i < 0 ? BMS.NAV.sections.length : i, 0, { id: "trends", title: "TRENDS", plan: TR.plan });
  }

  // -------------------------------------------------------------------
  // PERIODS
  // -------------------------------------------------------------------
  const DAY = 86400000;
  const mid = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  // period that contains date d: { from, to, res (s) | months, label }
  function period(range, d) {
    const y = d.getFullYear(), m = d.getMonth();
    if (range === "day") { const a = mid(d); return { from: a, to: new Date(y, m, d.getDate() + 1), res: 300, label: a.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) }; }
    if (range === "week") { const a = new Date(y, m, d.getDate() - ((d.getDay() + 6) % 7)), b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 7);
      return { from: a, to: b, res: 3600, label: `${a.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${new Date(b - DAY).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` }; }
    if (range === "month") return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1), res: 86400, label: `${MON[m]} ${y}` };
    return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), months: true, label: String(y) };
  }
  function shift(range, d, n) {
    if (range === "day") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    if (range === "week") return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * n);
    if (range === "month") return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), 28));
    return new Date(d.getFullYear() + n, d.getMonth(), Math.min(d.getDate(), 28));
  }
  // values + slot start times for one trend in a period
  function data(it, P) {
    const energy = it.kind.endsWith("_kwh");
    if (P.months) {
      const t = [], v = [];
      for (let k = 0; k < 12; k++) {
        const a = new Date(P.from.getFullYear(), k, 1), b = new Date(P.from.getFullYear(), k + 1, 1);
        t.push(a.getTime());
        if (a.getTime() >= Date.now()) { v.push(null); continue; }
        v.push(energy ? DM.sum(it.kind.slice(0, -4), a.getTime(), b.getTime()) : DM.series(it.kind, a.getTime(), Math.min(b.getTime(), Date.now()), (Math.min(b.getTime(), Date.now()) - a.getTime()) / 1000)[0]);
      }
      return { t, v };
    }
    const v = DM.series(it.kind, P.from.getTime(), P.to.getTime(), P.res);
    return { t: v.map((_, i) => P.from.getTime() + i * P.res * 1000), v };
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  const TOP = 200; // common top of the three panels (px on the 1920×1080 plan)
  const BOTTOM = 84; // common bottom = ENERGY card row; leaves room for the logo bottom left
  function css() {
    const s = document.createElement("style");
    s.textContent = `
.t2, .t2 * { box-sizing:border-box; }
.t2 { position:absolute; z-index:5; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.t2-list { left:48px; top:${TOP}px; width:330px; bottom:${BOTTOM}px; padding:14px 12px; border-radius:18px; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#2a3040 transparent; }
.t2-cat { margin:14px 8px 8px; font-size:12px; font-weight:600; letter-spacing:.08em; color:${T.accent}; }
.t2-cat:first-child { margin-top:4px; }
.t2-it { position:relative; margin:0 0 6px; padding:10px 14px 10px 30px; border-radius:12px; font-size:13px; font-weight:500; color:#c9cfdb; background:rgba(255,255,255,.03); border:1px solid transparent; cursor:pointer; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; transition:background .2s, border-color .2s; }
.t2-it:hover { border-color:${T.lineStrong}; }
.t2-it i { position:absolute; left:12px; top:50%; width:8px; height:8px; margin-top:-4px; border-radius:50%; background:rgba(255,255,255,.15); }
.t2-it.on { background:rgba(255,255,255,.06); border-color:var(--c); color:${T.text}; font-weight:600; }
.t2-it.on i { background:var(--c); box-shadow:0 0 8px var(--c); }
/* v2: list, chart card and right column share the same top and bottom; trend title above */
.t2-center { left:398px; right:398px; top:${TOP - 78}px; bottom:${BOTTOM}px; display:flex; flex-direction:column; }
.t2-head { display:flex; align-items:center; justify-content:center; gap:16px; height:66px; }
.t2-head h2 { margin:0; text-align:center; font-size:26px; font-weight:500; color:${T.accent}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.t2-head h2 small { display:block; margin-top:4px; font-size:13px; font-weight:600; letter-spacing:.12em; color:${T.text}; }
.t2-round { flex:none; width:48px; height:48px; border-radius:24px; display:flex; align-items:center; justify-content:center; cursor:pointer; background:${T.glass}; border:1px solid ${T.glassLine}; font-size:22px; }
.t2-round:hover { background:${T.pill}; color:${T.pillText}; }
.t2-round.off { opacity:.3; pointer-events:none; }
.t2-card { position:relative; flex:1; min-height:0; margin-top:12px; padding:18px 18px 12px; border-radius:20px; display:flex; flex-direction:column; }
.t2-legend { display:flex; gap:10px; flex-wrap:wrap; }
.t2-legend span { display:flex; align-items:center; gap:8px; padding:6px 12px; border-radius:10px; background:rgba(255,255,255,.04); border:1px solid ${T.line}; font-size:12px; font-weight:600; }
.t2-legend span i { width:12px; height:12px; border-radius:3px; }
.t2-legend span i.prev { background:none !important; border:2px dashed; }
.t2-plot { position:relative; flex:1; min-height:0; margin-top:10px; }
.t2-plot svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.t2-plot text { fill:${T.dim}; font-size:12px; font-family:${T.font}; }
.t2-table { position:absolute; inset:0; overflow-y:auto; display:none; scrollbar-width:thin; scrollbar-color:#2a3040 transparent; }
.t2-table table { width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; }
.t2-table th { position:sticky; top:0; padding:8px 12px; text-align:left; font-size:11px; letter-spacing:.14em; color:${T.dim}; background:#0b1222; }
.t2-table td { padding:6px 12px; border-bottom:1px solid ${T.line}; }
.t2-tabs { display:flex; gap:4px; padding:4px; margin-top:10px; align-self:flex-start; border-radius:14px; background:${T.glass}; border:1px solid ${T.glassLine}; }
.t2-tabs div, .t2-seg div { padding:8px 18px; border-radius:10px; font-size:12px; font-weight:600; letter-spacing:.08em; cursor:pointer; color:${T.dim}; text-align:center; }
.t2-tabs div.on, .t2-seg div.on { background:${T.pill}; color:${T.pillText}; }
.t2-tip { position:absolute; z-index:3; display:none; pointer-events:none; padding:10px 14px; border-radius:12px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; font-size:12px; white-space:nowrap; }
.t2-tip small { display:block; margin-bottom:5px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.t2-tip div { display:flex; align-items:center; gap:8px; margin-top:3px; }
.t2-tip div i { width:8px; height:8px; border-radius:50%; }
.t2-tip div b { margin-left:auto; padding-left:16px; font-weight:600; font-variant-numeric:tabular-nums; }
.t2-side { right:48px; top:${TOP}px; width:330px; display:flex; flex-direction:column; gap:14px; }
.t2-cal { padding:16px 16px 12px; border-radius:18px; }
.t2-cal .hd { display:flex; align-items:center; justify-content:space-between; font-size:14px; font-weight:600; }
.t2-cal .hd span { cursor:pointer; padding:2px 10px; font-size:18px; color:${T.dim}; }
.t2-cal .hd span:hover { color:${T.text}; }
.t2-cal .gr { display:grid; grid-template-columns:repeat(7, 1fr); gap:2px; margin-top:10px; text-align:center; }
.t2-cal .gr b { font-size:11px; font-weight:600; letter-spacing:.06em; color:${T.dim}; padding:4px 0; }
.t2-cal .gr div { padding:6px 0; border-radius:8px; font-size:13px; font-weight:500; cursor:pointer; font-variant-numeric:tabular-nums; }
.t2-cal .gr div:hover { background:rgba(255,255,255,.06); }
.t2-cal .gr div.out { color:#3d4456; }
.t2-cal .gr div.fut { color:#3d4456; pointer-events:none; }
.t2-cal .gr div.inp { background:rgba(${T.accentRGB},.10); }
.t2-cal .gr div.sel { background:${T.accent}; color:${T.pillText}; font-weight:700; }
.t2-sel { width:100%; height:44px; padding:0 14px; border-radius:14px; background:${T.glass}; border:1px solid ${T.glassLine}; color:${T.text}; font:inherit; font-size:14px; font-weight:600; }
.t2-sel option { background:#0b1222; }
.t2-seg { display:flex; gap:4px; padding:4px; border-radius:14px; background:${T.glass}; border:1px solid ${T.glassLine}; }
.t2-seg div { flex:1; padding:9px 6px; }
.t2-seg div.tog.on { background:rgba(${T.accentRGB},.16); color:${T.accent}; }
.t2-btn { height:44px; border-radius:14px; background:${T.glass}; border:1px solid ${T.glassLine}; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:600; letter-spacing:.08em; cursor:pointer; }
.t2-btn:hover { background:${T.pill}; color:${T.pillText}; }
.t2-note { font-size:11px; line-height:1.5; color:${T.dim}; padding:0 4px; }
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
  const S = { sel: ["pv_power"], multi: false, range: "day", date: DM.today(), prevMode: false, showPrev: false, view: "graph", calMonth: DM.today() };
  const UI = {};

  function build() {
    const host = BMS.planEl(TR.plan);
    if (!host || host.querySelector(".t2-center")) return;
    css();
    el("div", "bms-bg", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "trends" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "trends") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>${TR.title}</b><span>${TR.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    const clock = el("div", "bms-ui bms-clock", host);
    const src = document.querySelector(".bms-clock:not(:empty)"); // core refreshes every 10 s
    if (src) clock.innerHTML = src.innerHTML;

    // left: trend list
    UI.list = el("div", "t2 t2-list bms-card", host);
    TR.categories.forEach((c) => {
      el("div", "t2-cat", UI.list, c.name);
      c.items.forEach((it) => {
        it.row = el("div", "t2-it", UI.list, `<i></i>${it.name}`);
        it.row.title = it.name;
        it.row.onclick = () => pick(it.id);
      });
    });

    // centre: title, chart, Graph / Data
    const C = el("div", "t2 t2-center", host);
    const head = el("div", "t2-head", C);
    UI.h2 = el("h2", "", head); // period is chosen in the calendar (no ‹ › arrows)
    const card = el("div", "t2-card bms-card", C);
    UI.legend = el("div", "t2-legend", card);
    UI.plot = el("div", "t2-plot", card);
    UI.table = el("div", "t2-table", UI.plot);
    UI.tip = el("div", "t2-tip", UI.plot);
    UI.plot.addEventListener("mousemove", hover);
    UI.plot.addEventListener("mouseleave", () => { UI.tip.style.display = "none"; const c = UI.plot.querySelector(".cross"); if (c) c.style.display = "none"; });
    UI.views = el("div", "t2-tabs", card, `<div data-v="graph">Graph</div><div data-v="data">Data</div>`);
    UI.views.querySelectorAll("div").forEach((b) => (b.onclick = () => { S.view = b.dataset.v; render(); }));

    // right: calendar + controls
    const R = el("div", "t2 t2-side", host);
    UI.cal = el("div", "t2-cal bms-card", R);
    UI.range = el("select", "t2-sel", R, `<option value="day">Day</option><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option>`);
    UI.range.onchange = () => { S.range = UI.range.value; render(); };
    UI.mode = el("div", "t2-seg", R, `<div data-m="single">Single trend</div><div data-m="multi">Multiple trends</div>`);
    UI.mode.querySelectorAll("div").forEach((b) => (b.onclick = () => {
      S.multi = b.dataset.m === "multi";
      if (!S.multi) S.sel = [S.sel[S.sel.length - 1]];
      render();
    }));
    el("div", "t2-btn", R, "Export trend data").onclick = exportCsv;

    render();
    window.addEventListener("resize", () => { if (window.currentPlanId === TR.plan) render(); });
    document.body.addEventListener("showplan", (e) => { if (+e.detail === TR.plan) setTimeout(render, 30); });
  }

  function pick(id) {
    if (!S.multi) S.sel = [id];
    else if (S.sel.includes(id)) { if (S.sel.length > 1) S.sel = S.sel.filter((x) => x !== id); }
    else S.sel = S.sel.concat(id).slice(-TR.colors.length);
    render();
  }

  // open a trend from another page (ENERGY cards)
  TR.open = (id) => {
    if (!ITEMS[id]) return;
    S.multi = false; S.sel = [id]; S.range = "day"; S.date = DM.today(); S.calMonth = S.date; S.prevMode = false;
    BMS.go(TR.plan);
    setTimeout(render, 30);
  };

  // -------------------------------------------------------------------
  function current() {
    const base = S.prevMode ? shift(S.range, S.date, -1) : S.date;
    const P = period(S.range, base), Q = period(S.range, shift(S.range, base, -1));
    const series = S.sel.map((id, k) => {
      const it = ITEMS[id], d = data(it, P);
      return { it, color: TR.colors[k % TR.colors.length], t: d.t, v: d.v, prev: S.showPrev ? data(it, Q).v : null };
    });
    return { P, Q, series };
  }

  function render() {
    if (!UI.h2) return;
    const D = (S.cur = current());
    // list marks
    TR.categories.forEach((c) => c.items.forEach((it) => {
      const k = S.sel.indexOf(it.id);
      it.row.classList.toggle("on", k >= 0);
      it.row.style.setProperty("--c", k >= 0 ? TR.colors[k] : "transparent");
    }));
    // head
    const name = D.series.length === 1 ? D.series[0].it.name : "Multiple trends";
    UI.h2.innerHTML = `${name}<small>${D.P.label}</small>`;
    UI.range.value = S.range;
    UI.mode.querySelectorAll("div").forEach((b) => b.classList.toggle("on", (b.dataset.m === "multi") === S.multi));
    UI.views.querySelectorAll("div").forEach((b) => b.classList.toggle("on", b.dataset.v === S.view));
    // legend
    UI.legend.innerHTML = D.series.map((s) => `<span><i style="background:${s.color}"></i>${D.series.length > 1 ? s.it.name + " · " : ""}${D.P.label}</span>`).join("") +
      (S.showPrev ? D.series.map((s) => `<span><i class="prev" style="border-color:${s.color}"></i>${D.series.length > 1 ? s.it.name + " · " : ""}${D.Q.label}</span>`).join("") : "");
    calendar();
    if (S.view === "data") { table(D); return; }
    UI.table.style.display = "none";
    chart(D);
  }

  // ----- calendar ------------------------------------------------------
  function calendar() {
    const m = S.calMonth, y = m.getFullYear(), mo = m.getMonth(), first = new Date(y, mo, 1), start = new Date(y, mo, 1 - ((first.getDay() + 6) % 7));
    const P = S.cur.P, today = DM.today().getTime();
    let h = `<div class="hd"><span data-c="-1">‹</span>${MON[mo]} ${y}<span data-c="1">›</span></div><div class="gr">` + ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<b>${d}</b>`).join("");
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), t = d.getTime();
      const cls = [d.getMonth() !== mo ? "out" : "", t > today ? "fut" : "", t >= P.from && t < P.to ? (S.range === "day" ? "sel" : "inp") : ""].join(" ");
      h += `<div class="${cls}" data-t="${t}">${d.getDate()}</div>`;
    }
    UI.cal.innerHTML = h + "</div>";
    UI.cal.querySelectorAll(".hd span").forEach((b) => (b.onclick = () => { S.calMonth = new Date(y, mo + +b.dataset.c, 1); calendar(); }));
    UI.cal.querySelectorAll(".gr div").forEach((b) => (b.onclick = () => { S.date = new Date(+b.dataset.t); S.prevMode = false; render(); }));
  }

  // ----- chart -----------------------------------------------------------
  let G = null;
  function chart(D) {
    UI.plot.querySelectorAll("svg").forEach((n) => n.remove());
    const W = UI.plot.clientWidth || 1000, H = UI.plot.clientHeight || 600;
    const L = 56, R = 12, top = 10, bot = 30;
    const P = D.P, from = P.from.getTime(), to = P.to.getTime();
    const vals = [];
    D.series.forEach((s) => { s.v.concat(s.prev || []).forEach((v) => { if (v != null) vals.push(v); }); });
    const bars = D.series.some((s) => s.it.kind.endsWith("_kwh"));
    let lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1;
    if (bars || D.series.every((s) => ["%", "kW", "kWh"].includes(s.it.unit))) lo = Math.min(0, lo);
    const nice = niceScale(lo, hi);
    const x = (t) => L + ((t - from) / (to - from)) * (W - L - R);
    const y = (v) => H - bot - ((v - nice.lo) / (nice.hi - nice.lo)) * (H - bot - top);
    G = { D, x, from, to, L, R, W };
    let h = "";
    for (let v = nice.lo; v <= nice.hi + 1e-9; v += nice.step) h += `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="rgba(255,255,255,${Math.abs(v) < 1e-9 ? ".18" : ".06"})"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}</text>`;
    // x ticks
    const ticks = [];
    if (S.range === "day") for (let k = 0; k <= 24; k += 2) ticks.push([from + k * 3600000, (k < 10 ? "0" : "") + k + ":00"]);
    else if (S.range === "week") for (let k = 0; k <= 7; k++) { const d = new Date(from + k * DAY); ticks.push([d.getTime(), k < 7 ? d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric" }) : ""]); }
    else if (S.range === "month") { const n = Math.round((to - from) / DAY); for (let k = 0; k < n; k += 2) ticks.push([from + k * DAY + DAY / 2, String(k + 1)]); }
    else for (let k = 0; k < 12; k++) ticks.push([new Date(P.from.getFullYear(), k, 15).getTime(), MON[k].slice(0, 3)]);
    ticks.forEach(([t, s]) => { h += `<line x1="${x(t)}" y1="${top}" x2="${x(t)}" y2="${H - bot}" stroke="rgba(255,255,255,.04)"/><text x="${x(t)}" y="${H - 8}" text-anchor="middle">${s}</text>`; });
    const now = Date.now();
    if (now > from && now < to) h += `<line x1="${x(now)}" y1="${top}" x2="${x(now)}" y2="${H - bot}" stroke="rgba(255,255,255,.3)" stroke-dasharray="3 4"/>`;
    // series
    D.series.forEach((s, k) => {
      const isBar = s.it.kind.endsWith("_kwh");
      const slot = (t, i) => (i + 1 < s.t.length ? s.t[i + 1] : to) - t;
      if (s.prev) h += path(s.prev.map((v, i) => [s.t[i], v]), s, true);
      if (isBar) {
        const nb = D.series.filter((q) => q.it.kind.endsWith("_kwh")).length, bi = D.series.filter((q, j) => j < k && q.it.kind.endsWith("_kwh")).length;
        s.v.forEach((v, i) => {
          if (v == null) return;
          const x0 = x(s.t[i]), w = x(s.t[i] + slot(s.t[i], i)) - x0, bw = Math.max(1, (w * 0.7) / nb);
          h += `<rect x="${(x0 + w * 0.15 + bi * bw).toFixed(1)}" y="${y(Math.max(0, v)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.abs(y(v) - y(0)).toFixed(1)}" rx="2" fill="${s.color}" opacity=".8"/>`;
        });
      } else {
        h += path(s.v.map((v, i) => [s.t[i] + (S.range === "day" ? 0 : slot(s.t[i], i) / 2), v]), s, false, D.series.length === 1);
      }
    });
    h += `<line class="cross" x1="0" y1="${top}" x2="0" y2="${H - bot}" stroke="rgba(255,255,255,.35)" style="display:none"/>`;
    UI.plot.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 ${W} ${H}"><defs><linearGradient id="t2_area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${D.series[0].color}" stop-opacity=".28"/><stop offset="1" stop-color="${D.series[0].color}" stop-opacity="0"/></linearGradient></defs>${h}</svg>`);
    // no intro animation on the trends page (dashboard widgets only)

    function path(pts, s, dashed, area) {
      const segs = []; let cur = [];
      pts.forEach(([t, v]) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(t), y(v)]); });
      if (cur.length) segs.push(cur);
      let out = "";
      if (area) segs.forEach((c) => { out += `<path d="M${c[0][0].toFixed(1)} ${y(Math.max(nice.lo, 0))}L${c.map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L")}L${c[c.length - 1][0].toFixed(1)} ${y(Math.max(nice.lo, 0))}Z" fill="url(#t2_area)"/>`; });
      const d = segs.map((c) => "M" + c.map((q) => q[0].toFixed(1) + " " + q[1].toFixed(1)).join("L")).join("");
      return out + `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${dashed ? 1.4 : 2}" stroke-linejoin="round" ${dashed ? 'stroke-dasharray="5 5" opacity=".6"' : `style="filter:drop-shadow(0 0 4px ${s.color})"`}/>`;
    }
  }

  function niceScale(lo, hi) {
    if (hi - lo < 1e-6) { hi += 1; lo -= lo > 0 ? 1 : 0; }
    const raw = (hi - lo) / 6, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    const step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
    return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
  }

  // ----- hover -----------------------------------------------------------
  function fmtT(t, slotEnd) {
    const d = new Date(t);
    if (S.range === "day") return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (S.range === "week") return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    if (S.range === "month") return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
    return MON[d.getMonth()] + " " + d.getFullYear() + (slotEnd ? "" : "");
  }
  const fmtV = (it, v) => (v == null ? "–" : `${v.toFixed(it.dec)} ${it.unit}`);
  function hover(e) {
    if (!G || S.view !== "graph") return;
    const r = UI.plot.getBoundingClientRect(), k = r.width / (UI.plot.clientWidth || r.width);
    const px = (e.clientX - r.left) / k;
    if (px < G.L || px > G.W - G.R) return;
    const t = G.from + ((px - G.L) / (G.W - G.L - G.R)) * (G.to - G.from);
    const s0 = G.D.series[0];
    let i = 0; while (i + 1 < s0.t.length && s0.t[i + 1] <= t) i++;
    const rows = G.D.series.map((s) => `<div><i style="background:${s.color}"></i>${s.it.name}<b>${fmtV(s.it, s.v[i])}</b></div>` +
      (s.prev ? `<div><i style="background:none;border:1px dashed ${s.color}"></i>previous<b>${fmtV(s.it, s.prev[i])}</b></div>` : "")).join("");
    UI.tip.innerHTML = `<small>${fmtT(s0.t[i]).toUpperCase()}</small>${rows}`;
    UI.tip.style.display = "block";
    UI.tip.style.left = Math.min(px + 16, UI.plot.clientWidth - UI.tip.offsetWidth - 4) + "px";
    UI.tip.style.top = "6px";
    const c = UI.plot.querySelector(".cross");
    if (c) { c.setAttribute("x1", px); c.setAttribute("x2", px); c.style.display = ""; }
  }

  // ----- data table and CSV ----------------------------------------------
  function table(D) {
    UI.plot.querySelectorAll("svg").forEach((n) => n.remove());
    UI.tip.style.display = "none";
    const s0 = D.series[0];
    let h = `<table><tr><th>TIME</th>${D.series.map((s) => `<th style="color:${s.color}">${s.it.name.toUpperCase()}</th>`).join("")}</tr>`;
    s0.t.forEach((t, i) => {
      if (D.series.every((s) => s.v[i] == null)) return;
      h += `<tr><td>${fmtT(t)}</td>${D.series.map((s) => `<td>${fmtV(s.it, s.v[i])}</td>`).join("")}</tr>`;
    });
    UI.table.innerHTML = h + "</table>";
    UI.table.style.display = "block";
  }

  function exportCsv() {
    const D = S.cur, s0 = D.series[0];
    const rows = [["time"].concat(D.series.map((s) => `${s.it.name} (${s.it.unit})`))];
    const p2 = (n) => String(n).padStart(2, "0");
    const loc = (t) => { const d = new Date(t); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
    s0.t.forEach((t, i) => rows.push([loc(t)].concat(D.series.map((s) => (s.v[i] == null ? "" : s.v[i].toFixed(s.it.dec))))));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `trend_${S.sel.join("_")}_${S.range}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
