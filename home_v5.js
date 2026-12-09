"use strict";
// =====================================================================
// HOME v5 — overview of the villa (plan 1): less detail, more air than v4. Three layouts to pick from:
//   A "Greeting"  : big greeting + status on the left, weather on the right; one row of 4 large
//                   cards (lights, climate, solar, security), a quiet row of 3 small links under it
//   B "Photo"     : house render across the top with the greeting on it; one glass strip with
//                   6 values (indoor, outdoor, lights, solar, security, alarms)
//   C "Minimal"   : everything centred: date, greeting, status pill; 3 × 2 values without cards
// v5.1: layout B chosen (switcher off), photo = the Gate camera still from SECURITY, hover on a section
//       (lit cell, accent line, label + arrow in accent) shows that a click opens its page.
// v5.2: layout D "List": photo left (original Gate render, home/img/house_gate_v1.jpg), the systems as a
//       list right (icon, name, short line, value); hover = lit row, accent icon / name / value, arrow.
// One value + one short line per system; a click opens its page.
// HOME.variant = the layout shown; HOME.pick = true shows the A / B / C switcher (demo only, to choose).
// Reads the configs of the other pages (BMS.LIGHTING, CLIMATE, ENERGY, SECURITY, AHU, TECHNICAL,
// POWER, ALARMS); a value whose page is not loaded is left out.
// Needs bms_demo_v12.js; load after it, before DOMContentLoaded.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;
  const AMBER = "#ffa93c";
  const HEAT = "#FFB070";
  const COOL = "#4fc3ff";

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const HOME = (BMS.HOME = {
    plan: 1,
    title: "HOME",
    subtitle: "VILLA DEMO · OVERVIEW",
    photo: "home/img/house_gate_v1.jpg", // v5.2: original render of the Gate camera view (no CCTV filter)
    variant: "D", // "A" | "B" | "C" | "D" (v5.2: D = photo + list)
    pick: false,  // true = A / B / C switcher at the bottom (to compare the layouts)
    // KNX groups (stand_v2.js sets their demo values)
    ga: {
      temp: "3/1/1", hum: "3/1/2", // indoor average
      pv: "5/1/1", load: "5/1/2", // W
      alarm: "40/1/5", armed: "8/1/1",
      gate: "6/1/1", garage: "6/1/2",
      outTemp: "7/1/1", wind: "7/1/2", lux: "7/1/3", // weather station
    },
  });

  const NAV_HOME = BMS.NAV.sections.find((s) => s.id === "home");
  if (NAV_HOME) NAV_HOME.plan = HOME.plan; // HOME tab becomes active everywhere
  if (HOME.pick) try { HOME.variant = sessionStorage.getItem("home-variant") || HOME.variant; } catch (e) {}

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const val = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? null : +x; };
  const num = (ga) => val(ga) || 0;
  const fx = (x, d = 1) => (x == null || isNaN(x) ? "–" : (+x).toFixed(d));
  const sectionPlan = (id) => { const s = BMS.NAV.sections.find((x) => x.id === id); return s ? s.plan || BMS.planOf(id, BMS.lastFloor) : null; };

  const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICON = {
    lights: I('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'),
    climate: I('<path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0z"/><path d="M12 9v7"/>'),
    energy: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    security: I('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
    technical: I('<circle cx="12" cy="12" r="9"/><path d="M12 12c0-3 1-5 4-6-1 3-2 5-4 6zM12 12c3 0 5 1 6 4-3-1-5-2-6-4zM12 12c0 3-1 5-4 6 1-3 2-5 4-6zM12 12c-3 0-5-1-6-4 3 1 5 2 6 4z"/>'),
    alarms: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
    home: I('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
    sun: I('<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v2.5M12 20v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M1.5 12H4M20 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>'),
  };

  // -------------------------------------------------------------------
  // DATA: one value + one short line per system
  // -------------------------------------------------------------------
  function data() {
    const G = HOME.ga, out = {};
    // lights
    const LG = BMS.LIGHTING;
    if (LG) {
      const seen = {}; let on = 0, total = 0;
      Object.values(LG.floors).forEach((F) => F.rooms.forEach((r) => r.circuits.forEach((c) => {
        if (seen[c.ga.sw]) return;
        seen[c.ga.sw] = 1; total++;
        if (c.ga.dim ? num(c.ga.valSts) > 0 || !!num(c.ga.swSts) : !!num(c.ga.swSts)) on++;
      })));
      out.lights = { label: "LIGHTS", v: on, u: "on", note: on ? `of ${total} circuits` : "All off", go: sectionPlan("lighting") };
    }
    // climate
    const CL = BMS.CLIMATE;
    if (CL) {
      let heat = 0, cool = 0;
      Object.values(CL.floors).forEach((F) => F.rooms.forEach((r) => {
        const a = val(r.ga.act), s = val(r.ga.set);
        if (a == null || s == null || val(r.ga.reg) === 0) return;
        if (a < s - 0.2) heat++; else if (a > s + 0.2 && (num(r.ga.mode) === 1 || r.ac)) cool++;
      }));
      out.climate = { label: "CLIMATE", v: fx(val(G.temp)), u: "°C", go: sectionPlan("climate"),
        note: [heat && `<i style="color:${HEAT}">${heat} heating</i>`, cool && `<i style="color:${COOL}">${cool} cooling</i>`].filter(Boolean).join(" · ") || "All rooms at setpoint" };
    }
    // solar (= ENERGY page: live solar + home, EV / battery from its snapshot)
    const E = BMS.ENERGY;
    if (E) {
      const S = E.snapshot || {}, pv = num(E.ga.pv) / 1000, use = num(E.ga.load) / 1000 + (S.ev != null ? S.ev : num(E.ga.ev) / 1000);
      const bat = S.batW != null ? S.batW : num(E.ga.batW) / 1000, soc = S.soc != null ? S.soc : num(E.ga.batSoc), grid = use + bat - pv;
      out.energy = { label: "SOLAR", v: fx(pv), u: "kW", go: sectionPlan("energy"),
        note: `Battery ${fx(soc, 0)} % · ${grid < 0 ? "exporting" : "importing"} ${fx(Math.abs(grid))} kW` };
    }
    // security
    const SC = BMS.SECURITY;
    if (SC) {
      const mode = num(SC.ga.mode), open = SC.doors.filter((d) => num(d.pos) > 0);
      out.security = { label: "SECURITY", v: ["Disarmed", "Armed", "Night", "Partial"][mode] || "Armed", go: sectionPlan("security"),
        note: open.length ? `<i style="color:${AMBER}">${open.map((d) => d.name).join(", ")} open</i>` : "Gate and garage closed" };
    }
    // technical: AHU + pool
    const AH = BMS.AHU, TE = BMS.TECHNICAL;
    if (TE) {
      const pool = val(TE.pool.heat.temp);
      let note = `Pool ${fx(pool)} °C`;
      if (AH) {
        const sup = val(AH.ga.tSup), sp = val(AH.ga.set), m = num(AH.ga.mode);
        const k = !m ? "off" : sp < sup - AH.dead ? "cooling" : sp > sup + AH.dead ? "heating" : "on";
        note = `AHU ${k} · ${note.toLowerCase()}`;
      }
      out.technical = { label: "TECHNICAL", v: fx(num(TE.heating.dhw.temp), 0), u: "°C hot water", note, go: AH ? AH.page.plan : 71 };
    }
    // alarms
    const AL = BMS.ALARMS;
    if (AL) {
      const a = AL.active.filter((x) => x.sev === "alarm").length, w = AL.active.filter((x) => x.sev === "warn").length;
      out.alarms = { label: "ALARMS", v: AL.active.length, u: "active", go: sectionPlan("alarms"), c: a ? T.alarm : w ? AMBER : null,
        note: AL.active.length ? [a && `${a} alarm${a > 1 ? "s" : ""}`, w && `${w} warning${w > 1 ? "s" : ""}`].filter(Boolean).join(" · ") : "Nothing to check", a, w };
    }
    // weather
    const lux = num(G.lux);
    out.weather = { t: val(G.outTemp), sky: lux > 1000 ? "Sunny" : lux > 200 ? "Cloudy" : "Dark", wind: val(G.wind), indoor: val(G.temp) };
    return out;
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const A = T.accentRGB;
    const s = document.createElement("style");
    s.id = "home-css";
    s.textContent = `
.h5, .h5 * { box-sizing:border-box; }
.h5 { position:absolute; z-index:5; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.h5 u { text-decoration:none; }
.h5 i { font-style:normal; }
.h5-go { cursor:pointer; }
/* shared: greeting, status pill, value block */
.h5 .day { font-size:13px; font-weight:600; letter-spacing:.28em; color:${T.dim}; }
.h5 .hi { margin-top:10px; font-size:64px; font-weight:200; letter-spacing:-.01em; line-height:1.05; }
.h5-pill { display:inline-flex; align-items:center; gap:10px; margin-top:22px; padding:10px 18px; border-radius:22px; background:${T.glass}; border:1px solid ${T.glassLine};
  font-size:13px; font-weight:600; letter-spacing:.12em; cursor:pointer; }
.h5-pill b { width:9px; height:9px; border-radius:50%; background:${T.accent}; box-shadow:0 0 10px rgba(${A},.8); }
.h5-pill.warn { color:${AMBER}; } .h5-pill.warn b { background:${AMBER}; box-shadow:0 0 10px ${AMBER}; }
.h5-pill.bad { color:${T.alarm}; } .h5-pill.bad b { background:${T.alarm}; box-shadow:0 0 10px ${T.alarm}; }
.h5-v small { display:flex; align-items:center; gap:10px; font-size:12px; font-weight:600; letter-spacing:.2em; color:${T.dim}; }
.h5-v small svg { width:22px; height:22px; color:${T.text}; opacity:.75; }
.h5-v .n { margin-top:14px; font-size:52px; font-weight:200; line-height:1; font-variant-numeric:tabular-nums; white-space:nowrap; }
.h5-v .n u { font-size:18px; font-weight:500; color:${T.dim}; margin-left:8px; }
.h5-v .t { margin-top:12px; font-size:13px; color:${T.dim}; white-space:nowrap; }
.h5-go:hover .n { color:${T.accent}; }
/* A */
.h5.wx { text-align:right; }
.h5.wx .n { display:flex; align-items:center; justify-content:flex-end; gap:18px; font-size:64px; font-weight:200; }
.h5.wx svg { width:54px; height:54px; color:#ffd36b; filter:drop-shadow(0 0 12px rgba(255,211,107,.5)); }
.h5.wx .t { margin-top:10px; font-size:13px; color:${T.dim}; letter-spacing:.04em; }
.h5-card { padding:30px 32px; border-radius:24px; }
.h5-card:hover { border-color:rgba(${A},.4); }
.h5-links { display:flex; gap:56px; }
.h5-links > div { display:flex; align-items:center; gap:14px; font-size:13px; color:${T.dim}; cursor:pointer; white-space:nowrap; }
.h5-links > div svg { width:20px; height:20px; color:${T.text}; opacity:.6; }
.h5-links > div b { font-size:15px; font-weight:500; color:${T.text}; }
.h5-links > div:hover b { color:${T.accent}; }
/* B */
.h5-photo { overflow:hidden; border-radius:28px; }
.h5-photo img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:50% 38%; opacity:.85; }
.h5-photo::after { content:""; position:absolute; inset:0; background:linear-gradient(90deg, rgba(5,10,24,.92) 0%, rgba(5,10,24,.55) 38%, rgba(5,10,24,0) 70%), linear-gradient(0deg, rgba(3,6,12,.9), transparent 45%); }
.h5-photo .in { position:absolute; left:56px; top:56px; z-index:1; }
.h5-strip { display:grid; grid-template-columns:repeat(6, 1fr); padding:30px 0; border-radius:24px; }
.h5-strip > div { padding:0 34px; border-left:1px solid ${T.line}; }
.h5-strip > div:first-child { border-left:none; }
.h5-strip .n { font-size:42px; }
/* v5.1: hover on a section = it opens on click: lit cell, accent line on top, label + arrow in accent */
.h5-strip { padding:14px; gap:0; }
.h5-strip > div { position:relative; padding:20px 26px; border-left:none; border-radius:18px; transition:background .25s, transform .25s, box-shadow .25s; }
.h5-strip > div + div::before { content:""; position:absolute; left:0; top:22%; bottom:22%; width:1px; background:${T.line}; transition:opacity .25s; }
.h5-strip > .h5-go:hover { background:rgba(${A},.07); box-shadow:inset 0 0 0 1px rgba(${A},.35), 0 10px 30px rgba(0,0,0,.35); transform:translateY(-3px); }
.h5-strip > .h5-go:hover::before, .h5-strip > .h5-go:hover + div::before { opacity:0; }
.h5-strip > .h5-go::after { content:""; position:absolute; left:26px; right:26px; top:0; height:2px; border-radius:1px; background:${T.accent}; box-shadow:0 0 10px rgba(${A},.8); opacity:0; transform:scaleX(.3); transition:opacity .25s, transform .25s; }
.h5-strip > .h5-go:hover::after { opacity:1; transform:none; }
.h5-go small::after { content:"→"; margin-left:auto; color:${T.accent}; opacity:0; transform:translateX(-6px); transition:opacity .25s, transform .25s; }
.h5-go:hover small { color:${T.accent}; }
.h5-go:hover small::after { opacity:1; transform:none; }
.h5-go:hover small svg { color:${T.accent}; opacity:1; }
/* C */
.h5-c { text-align:center; }
.h5-c .hi { font-size:72px; }
.h5-grid { display:grid; grid-template-columns:repeat(3, 1fr); row-gap:64px; }
.h5-grid > div { padding:0 40px; border-left:1px solid ${T.line}; text-align:center; }
.h5-grid > div:nth-child(3n+1) { border-left:none; }
.h5-grid .h5-v small { justify-content:center; }
/* D "List" (v5.2): photo left, systems as a list on the right */
.h5-dph { overflow:hidden; border-radius:28px; }
.h5-dph img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:58% 50%; }
.h5-dph::after { content:""; position:absolute; inset:0; pointer-events:none;
  background:linear-gradient(180deg, rgba(5,10,24,.78) 0%, rgba(5,10,24,.25) 32%, rgba(5,10,24,0) 55%, rgba(3,6,12,.75) 100%); }
.h5-dph .in { position:absolute; left:48px; top:44px; z-index:1; }
.h5-dph .hi { font-size:56px; font-weight:300; }
.h5-dph .wx { position:absolute; left:48px; bottom:40px; z-index:1; display:flex; align-items:center; gap:16px; }
.h5-dph .wx svg { width:40px; height:40px; color:#ffd36b; filter:drop-shadow(0 0 10px rgba(255,211,107,.6)); }
.h5-dph .wx b { font-size:40px; font-weight:300; }
.h5-dph .wx span { display:block; font-size:12px; letter-spacing:.06em; color:#c9cfdb; }
.h5-list { display:flex; flex-direction:column; padding:10px; border-radius:28px; }
.h5-li { position:relative; display:flex; align-items:center; gap:20px; flex:1; padding:0 26px; border-radius:20px; cursor:pointer;
  transition:background .25s, box-shadow .25s; }
.h5-li + .h5-li::before { content:""; position:absolute; left:26px; right:26px; top:0; height:1px; background:${T.line}; transition:opacity .25s; }
.h5-li .ic { flex:none; width:52px; height:52px; border-radius:50%; display:flex; align-items:center; justify-content:center;
  background:rgba(255,255,255,.04); border:1px solid ${T.glassLine}; transition:background .25s, border-color .25s, box-shadow .25s; }
.h5-li .ic svg { width:24px; height:24px; color:${T.text}; opacity:.8; transition:color .25s, opacity .25s; }
.h5-li .tx { flex:1; min-width:0; }
.h5-li .tx small { display:block; font-size:12px; font-weight:600; letter-spacing:.2em; color:${T.dim}; transition:color .25s; }
.h5-li .tx div { margin-top:6px; font-size:13px; color:#c9cfdb; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.h5-li .n { font-size:34px; font-weight:300; white-space:nowrap; font-variant-numeric:tabular-nums; transition:color .25s; }
.h5-li .n u { font-size:14px; font-weight:500; color:${T.dim}; margin-left:6px; }
.h5-li .ar { flex:none; width:18px; color:${T.accent}; font-size:20px; opacity:0; transform:translateX(-8px); transition:opacity .25s, transform .25s; }
.h5-li:hover { background:rgba(${A},.06); box-shadow:inset 0 0 0 1px rgba(${A},.3); }
.h5-li:hover::before, .h5-li:hover + .h5-li::before { opacity:0; }
.h5-li:hover .ic { background:rgba(${A},.12); border-color:rgba(${A},.6); box-shadow:0 0 16px rgba(${A},.35); }
.h5-li:hover .ic svg { color:${T.accent}; opacity:1; }
.h5-li:hover .tx small { color:${T.accent}; }
.h5-li:hover .n { color:${T.accent}; }
.h5-li:hover .ar { opacity:1; transform:none; }
/* variant switcher (demo) */
.h5-pick { left:50%; bottom:34px; transform:translateX(-50%); top:auto; }
.h5-pick .bms-tab { min-width:64px; height:36px; padding:0 18px; font-size:12px; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // BUILD
  // -------------------------------------------------------------------
  const U = { v: {} };
  const box = (cls, x, y, w, h, parent) => {
    const e = el("div", "h5 " + cls, parent || U.host);
    Object.assign(e.style, { left: x + "px", top: y + "px", width: w + "px" });
    if (h) e.style.height = h + "px";
    return e;
  };
  // value block (icon, label, big value, note); key = data key
  const vblock = (parent, key, cls = "") => {
    const e = el("div", "h5-v h5-go " + cls, parent, `<small>${ICON[key] || ""}<span data-l></span></small><div class="n" data-n></div><div class="t" data-t></div>`);
    e.onclick = () => { const d = U.d && U.d[key]; if (d && d.go) BMS.go(d.go); };
    (U.v[key] = U.v[key] || []).push(e);
    return e;
  };
  const greet = (parent) => el("div", "", parent, `<div class="day" data-day></div><div class="hi" data-hi></div><div class="h5-pill" data-st><b></b><span></span></div>`);

  function shell(host) {
    el("div", "bms-bg", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "home" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "home") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
      if (s.alarm) BMS.listen(s.alarm, (v) => t.classList.toggle("alarm", !!+v));
    });
    el("div", "bms-ui bms-title", host, `<b>${HOME.title}</b><span>${HOME.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    const clock = el("div", "bms-ui bms-clock", host);
    const src = document.querySelector(".bms-clock:not(:empty)");
    if (src) clock.innerHTML = src.innerHTML;
    if (HOME.pick) {
      const p = el("div", "bms-ui bms-tabs h5-pick", host);
      ["A", "B", "C", "D"].forEach((k) => {
        const t = el("div", "bms-tab" + (k === HOME.variant ? " on" : ""), p, k);
        t.onclick = () => { HOME.variant = k; try { sessionStorage.setItem("home-variant", k); } catch (e) {} draw(); };
      });
    }
  }

  // A: greeting left, weather right; 4 cards; 3 quiet links
  function drawA(L) {
    const g = box("h5-a", 120, 200, 900, 0, L); greet(g);
    const wx = box("h5-a wx", 1300, 210, 500, 0, L);
    wx.innerHTML = `<div class="day">OUTDOOR</div><div class="n">${ICON.sun}<span data-wt></span></div><div class="t" data-ws></div>`;
    U.wx = wx;
    const keys = ["lights", "climate", "energy", "security"].filter((k) => U.d[k]);
    const W = 1680, gap = 32, cw = (W - gap * (keys.length - 1)) / keys.length;
    keys.forEach((k, i) => vblock(box("bms-card h5-card", 120 + i * (cw + gap), 520, cw, 250, L), k));
    const links = box("h5-links", 120, 840, 1680, 0, L);
    ["technical", "alarms"].filter((k) => U.d[k]).forEach((k) => {
      const e = el("div", "", links, `${ICON[k]}<span data-l></span><b data-n></b><span data-t></span>`);
      e.onclick = () => BMS.go(U.d[k].go);
      (U.link = U.link || {})[k] = e;
    });
  }
  // B: photo with greeting, strip of 6 values
  function drawB(L) {
    const ph = box("h5-photo", 120, 160, 1680, 560, L);
    ph.innerHTML = `<img src="${HOME.photo}" alt="">`;
    greet(el("div", "in", ph));
    const st = box("bms-card h5-strip", 120, 750, 1680, 0, L);
    const w = el("div", "h5-v", st, `<small>${ICON.sun}<span>OUTDOOR</span></small><div class="n"><span data-wt></span></div><div class="t" data-ws></div>`);
    U.wx = w;
    ["climate", "lights", "energy", "security", "alarms"].filter((k) => U.d[k]).forEach((k) => vblock(st, k));
  }
  // C: centred greeting, 3 × 2 values
  function drawC(L) {
    const g = box("h5-c", 360, 190, 1200, 0, L); greet(g);
    const grid = box("h5-grid", 260, 540, 1400, 0, L);
    ["lights", "climate", "energy", "security", "technical", "alarms"].filter((k) => U.d[k]).forEach((k) => vblock(grid, k));
  }

  // D: photo (greeting, status, weather on it) left; the systems as a list right
  function drawD(L) {
    const ph = box("h5-dph", 120, 160, 1000, 820, L);
    ph.innerHTML = `<img src="${HOME.photo}" alt="">`;
    greet(el("div", "in", ph));
    U.wx = el("div", "wx", ph, `${ICON.sun}<div><b data-wt></b><span data-ws></span></div>`);
    const list = box("bms-card h5-list", 1150, 160, 650, 820, L);
    ["lights", "climate", "energy", "security", "technical", "alarms"].filter((k) => U.d[k]).forEach((k) => {
      const e = el("div", "h5-li", list, `<div class="ic">${ICON[k]}</div><div class="tx"><small data-l></small><div data-t></div></div><div class="n" data-n></div><div class="ar">→</div>`);
      e.onclick = () => { const d = U.d && U.d[k]; if (d && d.go) BMS.go(d.go); };
      (U.v[k] = U.v[k] || []).push(e);
    });
  }
  function draw() {
    if (U.layer) U.layer.remove();
    U.v = {}; U.link = null; U.wx = null;
    U.layer = el("div", "", U.host);
    U.d = data();
    ({ A: drawA, B: drawB, C: drawC, D: drawD }[HOME.variant] || drawD)(U.layer);
    U.host.querySelectorAll(".h5-pick .bms-tab").forEach((t) => t.classList.toggle("on", t.textContent === HOME.variant));
    render();
  }

  // -------------------------------------------------------------------
  // RENDER
  // -------------------------------------------------------------------
  const put = (e, sel, html) => { const x = e && e.querySelector(sel); if (x && x.innerHTML !== String(html)) x.innerHTML = html; };
  function render() {
    if (!U.layer) return;
    const d = (U.d = data()), now = new Date(), h = now.getHours(), L = U.layer;
    put(L, "[data-day]", now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }).toUpperCase());
    put(L, "[data-hi]", h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
    const st = L.querySelector("[data-st]"), al = d.alarms;
    if (st) {
      st.className = "h5-pill" + (al && al.a ? " bad" : al && al.w ? " warn" : "");
      put(st, "span", al && (al.a || al.w) ? al.note.toUpperCase() : "ALL SYSTEMS NORMAL");
      st.onclick = () => al && al.go && BMS.go(al.go);
    }
    Object.keys(U.v).forEach((k) => U.v[k].forEach((e) => {
      const x = d[k];
      if (!x) return;
      put(e, "[data-l]", x.label);
      put(e, "[data-n]", x.c ? `<span style="color:${x.c}">${x.v}</span>${x.u ? `<u>${x.u}</u>` : ""}` : `${x.v}${x.u ? `<u>${x.u}</u>` : ""}`);
      put(e, "[data-t]", x.note);
    }));
    if (U.link) Object.keys(U.link).forEach((k) => {
      const x = d[k], e = U.link[k];
      put(e, "[data-l]", x.label);
      put(e, "[data-n]", `${x.v}${x.u ? " " + x.u : ""}`);
      put(e, "[data-t]", x.note);
    });
    if (U.wx) {
      const w = d.weather;
      put(U.wx, "[data-wt]", `${fx(w.t)}<u style="font-size:22px;color:${T.dim};margin-left:6px">°C</u>`);
      put(U.wx, "[data-ws]", `${w.sky} · wind ${fx(w.wind, 0)} km/h`);
    }
  }
  let rt = 0;
  const renderSoon = () => { if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 80); };

  function groups() {
    const g = Object.values(HOME.ga);
    const LG = BMS.LIGHTING;
    if (LG) Object.values(LG.floors).forEach((F) => F.rooms.forEach((r) => r.circuits.forEach((c) => { g.push(c.ga.swSts); if (c.ga.dim) g.push(c.ga.valSts); })));
    const CL = BMS.CLIMATE;
    if (CL) Object.values(CL.floors).forEach((F) => F.rooms.forEach((r) => g.push(r.ga.act, r.ga.set, r.ga.reg, r.ga.mode)));
    const E = BMS.ENERGY;
    if (E) g.push(E.ga.batSoc);
    const SC = BMS.SECURITY;
    if (SC) { g.push(SC.ga.mode); SC.doors.forEach((x) => g.push(x.pos)); }
    const AH = BMS.AHU;
    if (AH) g.push(AH.ga.mode, AH.ga.tSup, AH.ga.set);
    const TE = BMS.TECHNICAL;
    if (TE) g.push(TE.pool.heat.temp, TE.heating.dhw.temp);
    return [...new Set(g.filter(Boolean))];
  }

  function init() {
    const host = BMS.planEl(HOME.plan);
    if (!host || host.querySelector(".h5-pick, .bms-tabs")) return;
    css();
    U.host = host;
    shell(host);
    draw();
    groups().forEach((ga) => BMS.listen(ga, renderSoon));
    if (BMS.ALARMS && BMS.ALARMS.onChange) BMS.ALARMS.onChange(renderSoon);
    setTimeout(render, 0); // pages loaded after HOME put their demo values on DOMContentLoaded
    setInterval(renderSoon, 10000); // greeting / date
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
