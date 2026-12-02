"use strict";
// =====================================================================
// ENERGY v5 — solar dashboard, "product shot" layout
//   v5: ENERGY FLOW card (left of the panels): SOLAR / GRID / HOME / BATTERY / EV around a hub,
//       moving dots show where the power goes (faster = more kW). Follows the same live numbers
//       as PRODUCTION / CONSUMPTION. Panels image a bit smaller, shifted right. "PV" -> "Solar".
//   v4: on the demo stand all history comes from the shared demo model (demo_model_v1.js,
//       sunny 10 May, 16:00): battery %, charging, 12 h curve, today / peak, 7 days, 24 h,
//       site energy, EV - the same numbers as the TRENDS page. Without the model the v3 snapshot
//       is used. Units next to the values (not in card titles); cards do not link to trends.
//   v3: demo mode - only PRODUCTION and CONSUMPTION (and the solar chip) follow the live
//       groups; battery, site power, site energy, charts, CO2 and EV are a fixed snapshot
//       (E.snapshot), drawn once; fixed list of active alarms (E.snapshot.alerts).
//       Battery curve fixed (area corner was wrong). Alerts amber (warn) / red (alarm).
//       Production / consumption bars in HTML (card font, no middle mark), production in %.
//       Consumption = whole site (home live + EV snapshot), footer HOME / EV / GRID IMPORT|EXPORT;
//       grid = consumption + battery charging − production, so the numbers always add up.
//       SITE POWER follows the same live total.
// Top: rendered PV array (transparent image) as a hero, solar-now chip and a battery
// card with a state-of-charge trend floating over it.
// Bottom: card grid — home power and sources + last 7 days, production, consumption,
// alerts, CO2 saved, EV battery, site energy today with a 24 h production/consumption chart.
// Needs bms_demo_v10.js loaded first (BMS core, THEME, NAV). Replaces energy_v1.js (same plan).
// Day / week histories are DEMO estimates (curves scaled to the live values); on LM map
// real counters to groups and replace est*() below.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const E = (BMS.ENERGY = {
    plan: 30,
    title: "SOLAR<br>ENERGY",
    subtitle: "SOLAR PLANT · 40 PANELS · 18 kWp",
    kWp: 18, // installed peak power (scale of the production bar)
    loadMax: 15, // kW, scale of the consumption bar
    evMax: 7, // kW, EV charger maximum (EV gauge)
    co2PerKWh: 0.38, // kg CO2 avoided per kWh of solar
    // v4: small weather card (right of the panels). Demo values; on LM: outdoor temperature
    // from the weather station group, forecast e.g. from a weather app / service.
    weather: {
      place: "LOCAL WEATHER", now: "Sunny", tempGa: "7/1/1", wind: 9, uv: 6,
      hours: [["17:00", "sun", 22], ["18:00", "sun", 21], ["19:00", "part", 19], ["20:00", "part", 17]],
      days: [["Mon", "sun", 24, 11], ["Tue", "part", 21, 10], ["Wed", "cloud", 17, 9]],
    },
    hero: {
      img: "energy/img/solar_array_v1.webp", // transparent PNG/WebP of the array
      left: 520, top: 30, width: 1050, // position on the 1920×1080 plan (v4: 330 / -10 / 1260)
      clipBottom: 31, // % cut from the bottom of the image (stray rail pixels)
    },
    chipPos: [1290, 408], // solar-now chip (left, top)
    // v5: energy flow card (left of the panels)
    flow: {
      left: 48, top: 196, width: 470, height: 296,
      idle: 0.05, // kW, below this a line is "off" (no moving dots)
    },
    ga: {
      pv: "5/1/1", // PV power total            (W)
      load: "5/1/2", // home consumption        (W)
      today: "5/1/3", // production today       (kWh)
      peak: "5/1/8", // peak output today       (W)
      invTemp: "5/1/9", // inverter temperature (°C)
      fault: "5/1/20", // underperforming panel: 0 = none, else panel number
      strings: ["5/1/11", "5/1/12", "5/1/13", "5/1/14"], // string power (W)
      batSoc: "5/3/1", // battery state of charge (%)
      batW: "5/3/2", // battery: + charging / − discharging (W)
      grid: "5/4/1", // grid: + import / − export (W)
      ev: "5/5/1", // EV charger power (W)
      evSoc: "5/5/2", // EV battery (%)
    },
    // v3: fixed demo snapshot for everything except production / consumption (kW, kWh, %).
    // Site power = home + EV = solar used on site + grid + battery discharge.
    snapshot: {
      pv: 4.4, load: 2.6, ev: 3.0, evSoc: 52, // solar / home / EV charger now (kW)
      grid: 1.7, batW: 1.3, soc: 64, // grid import, battery charging, state of charge
      today: 24.6, peak: 6800, // production today (kWh), peak (W)
      soc12h: [78, 76, 73, 70, 66, 62, 58, 55, 53, 52, 53, 55, 58, 61, 63, 64], // battery %, −12 h … now
      // active alarms shown in ALERTS; sys: "inv" | "str" | "bat" = status chip that lights up;
      // level: "warn" (amber, default) | "alarm" (red)
      alerts: [
        { text: "Panel 17 underperforming · PV2", sys: "str", level: "alarm" },
        { text: "Inverter 01 · fan service due", sys: "inv", level: "alarm" },
      ],
    },
  });
  const NS = BMS.NAV.sections.find((s) => s.id === "energy");
  if (NS) NS.plan = E.plan;

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const v = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? null : +x; };
  const f = (x, d = 2) => (x == null || isNaN(x) ? "–" : x.toFixed(d));
  const A = T.accentRGB;
  const kwh = (x) => `${f(x)}<small>kWh</small>`; // value with its unit (rows)
  const GRID_C = "#9aa6bd"; // grid / consumption colour
  const BAT_C = "56,220,210"; // battery colour (rgb)

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.textContent = `
.e2, .e2 * { box-sizing:border-box; }
.e2 { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.e2-glow { position:absolute; left:0; right:0; top:0; height:640px; z-index:1; pointer-events:none;
  background:radial-gradient(ellipse 34% 32% at 55% 40%, rgba(120,150,220,.16), rgba(60,90,160,.05) 55%, transparent 75%); }
.e2-hero { z-index:2; pointer-events:none; }
.e2-hero img { display:block; width:100%; filter:drop-shadow(0 40px 50px rgba(0,0,0,.7)) contrast(1.05); }
.e2-shadow { position:absolute; z-index:1; left:690px; top:400px; width:700px; height:56px; border-radius:50%;
  background:radial-gradient(ellipse at center, rgba(0,0,0,.75), transparent 70%); pointer-events:none; }
/* v5: energy flow card */
.e2-flow { z-index:4; padding:16px 20px 10px; border-radius:18px; display:flex; flex-direction:column; }
.e2-flow h4 { margin:0; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.e2-flow h4 em { font-style:normal; padding:2px 8px; border-radius:10px; font-size:11px; letter-spacing:.06em; background:rgba(${A},.14); color:${T.accent}; }
.e2-flow h4 em.imp { background:rgba(154,166,189,.16); color:#c3cbda; }
.e2-flow svg { display:block; width:100%; flex:1; min-height:0; margin-top:4px; overflow:visible; }
.e2-flow svg text { font-family:${T.font}; fill:${T.text}; }
.e2-flow svg text.l { font-size:11px; font-weight:600; letter-spacing:.14em; fill:${T.dim}; }
.e2-flow svg text.v { font-size:17px; font-weight:500; font-variant-numeric:tabular-nums; }
.e2-flow svg text.v tspan { font-size:11px; fill:${T.dim}; }
.e2-flow .bed { fill:none; stroke:rgba(255,255,255,.09); stroke-width:2; }
.e2-flow .dots { fill:none; stroke-width:4.5; stroke-linecap:round; stroke-dasharray:0 13; animation:e2Flow 1s linear infinite; }
.e2-flow .dots.off { display:none; }
.e2-flow .nd { fill:#0d1118; stroke-width:1.6; }
.e2-flow .nd.off { stroke:rgba(255,255,255,.18) !important; }
.e2-flow .ic { fill:none; stroke-width:1.6; stroke-linecap:round; stroke-linejoin:round; }
@keyframes e2Flow { to { stroke-dashoffset:-13; } }

.e2-chip { z-index:4; display:flex; align-items:center; gap:12px; padding:10px 18px 10px 12px; border-radius:30px; }
.e2-chip svg { width:30px; height:30px; flex:none; }
.e2-chip b { display:block; font-size:18px; font-weight:600; font-variant-numeric:tabular-nums; }
.e2-chip span { font-size:11px; color:${T.dim}; letter-spacing:.04em; font-variant-numeric:tabular-nums; white-space:nowrap; }
.e2-chip { width:250px; }
/* v4: weather card, right of the panels */
.e2-wx { right:48px; top:150px; width:300px; z-index:4; padding:18px 20px; border-radius:18px; }
.e2-wx h4 { margin:0; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.e2-wx .now { display:flex; align-items:center; gap:14px; margin-top:10px; }
.e2-wx .now svg { width:52px; height:52px; flex:none; }
.e2-wx .now b { display:block; font-size:40px; font-weight:300; line-height:1; }
.e2-wx .now b small { font-size:16px; color:${T.dim}; margin-left:3px; }
.e2-wx .now span { display:block; margin-top:4px; font-size:12px; color:${T.dim}; }
.e2-wx .hrs, .e2-wx .days { display:flex; justify-content:space-between; margin-top:14px; padding-top:12px; border-top:1px solid ${T.line}; }
.e2-wx .hrs div, .e2-wx .days div { display:flex; flex-direction:column; align-items:center; gap:4px; min-width:52px; }
.e2-wx small { font-size:11px; font-weight:600; letter-spacing:.08em; color:${T.dim}; }
.e2-wx .hrs svg, .e2-wx .days svg { width:26px; height:26px; }
.e2-wx .hrs b, .e2-wx .days b { font-size:15px; font-weight:500; }
.e2-wx .days em { font-style:normal; font-size:12px; color:${T.dim}; } /* v3: fixed width - text changes must not resize the chip */
.e2-chip > div { flex:1; min-width:0; }
.e2-chip .live { width:8px; height:8px; border-radius:50%; background:${T.accent}; box-shadow:0 0 10px rgba(${A},.9); animation:e2Blink 2s infinite; }
.e2-chip.bad .live { background:${T.alarm}; box-shadow:0 0 10px ${T.alarm}; }
@keyframes e2Blink { 50% { opacity:.3; } }

.e2-bat { z-index:4; width:300px; padding:16px 18px 12px; border-radius:18px; }
.e2-bat h4, .e2-c h4 { margin:0; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.e2-bat h4 em, .e2-c h4 em { font-style:normal; padding:2px 8px; border-radius:10px; font-size:11px; letter-spacing:.06em; background:rgba(${A},.14); color:${T.accent}; }
.e2-bat h4 em.bad, .e2-c h4 em.bad { background:rgba(255,70,90,.18); color:#ff8a96; }
.e2-bat .n { margin-top:6px; font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.e2-bat .n small { font-size:15px; color:${T.dim}; margin-left:4px; }
.e2-bat svg { display:block; width:100%; height:64px; margin-top:4px; overflow:visible; }
.e2-bat .ft { display:flex; justify-content:space-between; font-size:11px; color:${T.dim}; margin-top:2px; }

.e2-grid { left:48px; right:48px; top:516px; height:480px; z-index:5; display:grid; gap:14px;
  grid-template-columns:1fr 1.12fr 1.12fr 1fr; gap:16px; grid-template-rows:1fr 1fr; }
.e2-c { position:relative; padding:20px 22px; border-radius:18px; overflow:hidden; display:flex; flex-direction:column; }
.e2-c.tall { grid-row:span 2; }
.e2-pair { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.e2-big { margin-top:12px; font-size:60px; font-weight:300; line-height:1; letter-spacing:-.01em; font-variant-numeric:tabular-nums; }
.e2-big small { font-size:16px; color:${T.dim}; margin-left:6px; letter-spacing:0; }
.e2-mid { margin-top:12px; font-size:42px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.e2-mid small { font-size:15px; color:${T.dim}; margin-left:5px; }
.e2-mid { display:flex; align-items:baseline; }
.e2-mid .pct { margin-left:auto; font-size:26px; font-weight:400; color:${T.accent}; }
.e2-mid .pct small { font-size:11px; letter-spacing:.06em; }
.e2-bar { margin-top:auto; margin-bottom:12px; }
.e2-tip { z-index:30; display:none; pointer-events:none; min-width:170px; padding:10px 14px; border-radius:12px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; font-size:12px; }
.e2-tip small { display:block; margin-bottom:6px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.e2-tip div { display:flex; align-items:center; gap:8px; margin-top:3px; color:#d6dbe6; }
.e2-tip div i { width:8px; height:8px; border-radius:50%; flex:none; }
.e2-tip div b { margin-left:auto; padding-left:16px; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.e2-hl { fill:rgba(255,255,255,.06); opacity:0; transition:opacity .15s; pointer-events:none; }
.e2-c svg.ch { cursor:crosshair; }
.e2-cap { margin-top:12px; font-size:12px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.e2-days { display:flex; margin-top:4px; }
/* label above value, three columns (consumption: HOME / EV / GRID) */
.e2-split { display:flex; gap:10px; margin-top:4px; }
.e2-split > span { flex:1; display:flex; flex-direction:column; gap:3px; font-size:12px; font-weight:600; letter-spacing:.1em; color:${T.dim}; white-space:nowrap; }
.e2-split > span b { font-size:17px; font-weight:500; letter-spacing:0; color:${T.text}; font-variant-numeric:tabular-nums; }
.e2-split > span b small { font-size:12px; color:${T.dim}; margin-left:3px; }
.e2-two small { display:block; margin:4px 0 0 2px !important; }
.e2-two i { font-style:normal; font-size:15px; color:${T.dim}; margin-left:5px; }
.e2-days span { flex:1; text-align:center; font-size:12px; font-weight:600; letter-spacing:.08em; color:${T.dim}; }
.e2-c.tall .e2-bar { margin-top:14px; margin-bottom:8px; } /* consumption bar under the big number */
.e2-batc .spk { display:block; width:100%; height:52px; margin-top:auto; overflow:visible; }
.e2-batc .e2-ft { margin-top:6px; justify-content:space-between; }
.e2-bar .tr { height:4px; border-radius:2px; background:rgba(255,255,255,.12); }
.e2-bar .fi { height:100%; width:0; border-radius:2px; transition:width .6s ease; }
.e2-bar .sc { display:flex; justify-content:space-between; margin-top:8px; font-size:13px; font-weight:500; letter-spacing:.05em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.e2-rows { margin-top:14px; }
.e2-row { display:flex; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid ${T.line}; font-size:15px; padding:8px 0; }
.e2-row i { width:7px; height:7px; border-radius:50%; flex:none; }
.e2-row span { flex:1; color:#c9cfdb; }
.e2-row b { font-weight:600; font-variant-numeric:tabular-nums; }
.e2-row b small { font-weight:500; color:${T.dim}; margin-left:3px; font-size:11px; }
.e2-c svg.ch { display:block; width:100%; flex:1; min-height:0; overflow:visible; margin-top:10px; }
.e2-c svg text { fill:${T.dim}; font-size:10px; font-family:${T.font}; }
.e2-two { display:flex; justify-content:space-between; align-items:baseline; margin-top:10px; }
.e2-two div { font-size:36px; font-weight:300; font-variant-numeric:tabular-nums; }
.e2-two small { font-size:12px; color:${T.dim}; margin-left:5px; letter-spacing:.06em; }
.e2-meta { margin-top:auto; display:flex; gap:18px; font-size:13px; color:${T.dim}; letter-spacing:.04em; }
.e2-meta > span { white-space:nowrap; }
.e2-meta b { color:${T.text}; font-weight:600; margin-left:4px; font-variant-numeric:tabular-nums; }

.e2-alist { margin-top:10px; display:flex; flex-direction:column; gap:8px; font-size:14px; }
.e2-alist div { display:flex; align-items:center; gap:8px; color:#d6dbe6; }
.e2-alist div i { width:7px; height:7px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; flex:none; }
.e2-alist div.ok i { background:${T.accent}; box-shadow:0 0 8px rgba(${A},.8); }
.e2-sys { margin-top:auto; display:flex; gap:8px; }
.e2-sys div { flex:1; padding:7px 10px; border-radius:10px; background:rgba(255,255,255,.04); border:1px solid ${T.line}; font-size:11px; font-weight:600; letter-spacing:.12em; color:${T.dim}; display:flex; align-items:center; gap:7px; }
.e2-sys div i { width:6px; height:6px; border-radius:50%; background:${T.accent}; }
.e2-sys div.bad { border-color:rgba(255,70,90,.4); color:#ff9aa5; }
.e2-sys div.bad i { background:${T.alarm}; box-shadow:0 0 6px ${T.alarm}; }
/* v3: warnings (not critical) in amber */
.e2-chip.warn .live { background:#ffa93c; box-shadow:0 0 10px #ffa93c; }
.e2-c h4 em.warn { background:rgba(255,176,60,.16); color:#ffbe5c; }
.e2-alist div.warn i { background:#ffa93c; box-shadow:0 0 8px #ffa93c; }
.e2-sys div.warn { border-color:rgba(255,176,60,.4); color:#ffc678; }
.e2-sys div.warn i { background:#ffa93c; box-shadow:0 0 6px #ffa93c; }
.e2-c.small { align-items:center; text-align:center; }
.e2-c.small h4 { width:100%; }
.e2-c.small .sub { font-size:13px; color:${T.dim}; margin-top:6px; letter-spacing:.04em; }
.e2-c.small .gw { position:relative; width:150px; height:84px; margin-top:auto; }
.e2-c.small svg { display:block; width:150px; height:84px; overflow:visible; }
.e2-c.small .gv { position:absolute; left:0; right:0; bottom:4px; text-align:center; font-size:30px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; color:${T.text}; }
.e2-c.small .gv small { font-size:14px; color:${T.dim}; margin-left:4px; }
`;
    document.head.appendChild(s);
  }

  // ----- weather card (v4) ---------------------------------------------
  const WX_ICON = {
    sun: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="6" fill="#ffcf4d"/><g stroke="#ffcf4d" stroke-width="2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${(16 + 9.5 * Math.cos(r)).toFixed(1)}" y1="${(16 + 9.5 * Math.sin(r)).toFixed(1)}" x2="${(16 + 13 * Math.cos(r)).toFixed(1)}" y2="${(16 + 13 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}</g></svg>`,
    part: `<svg viewBox="0 0 32 32"><circle cx="12" cy="12" r="5.5" fill="#ffcf4d"/><path d="M11 25h13a5 5 0 0 0 0-10 7 7 0 0 0-13 2 4 4 0 0 0 0 8z" fill="#cfd6e4"/></svg>`,
    cloud: `<svg viewBox="0 0 32 32"><path d="M9 25h15a6 6 0 0 0 0-12 8 8 0 0 0-15 2 5 5 0 0 0 0 10z" fill="#9aa6bd"/></svg>`,
  };
  function weatherCard(host) {
    const W = E.weather;
    if (!W) return;
    const t = v(W.tempGa);
    const c = el("div", "e2 e2-wx bms-card", host,
      `<h4>${W.place}</h4>
       <div class="now">${WX_ICON.sun}<div><b data-wt>${t == null ? "–" : t.toFixed(0)}<small>°C</small></b><span>${W.now} · wind ${W.wind} km/h · UV ${W.uv}</span></div></div>
       <div class="hrs">${W.hours.map((h) => `<div><small>${h[0]}</small>${WX_ICON[h[1]]}<b>${h[2]}°</b></div>`).join("")}</div>
       <div class="days">${W.days.map((d) => `<div><small>${d[0]}</small>${WX_ICON[d[1]]}<b>${d[2]}°</b><em>${d[3]}°</em></div>`).join("")}</div>`);
    if (W.tempGa) BMS.listen(W.tempGa, (x) => { if (x != null && !isNaN(+x)) c.querySelector("[data-wt]").innerHTML = `${(+x).toFixed(0)}<small>°C</small>`; });
  }

  // ----- energy flow card (v5) ------------------------------------------
  // Nodes around a hub (viewBox 430×250). from: "src" = power flows node -> hub, "dst" = hub -> node;
  // battery and grid flip with the sign. Dots run from source to sink, faster with more kW.
  const FLOW_NODES = {
    solar: { x: 215, y: 32, label: "SOLAR", c: () => T.accent, lab: [36, 0, "start"] },
    grid: { x: 42, y: 128, label: "GRID", c: () => GRID_C, lab: [0, 40, "middle"] },
    home: { x: 388, y: 128, label: "HOME", c: () => "#e6eaf2", lab: [0, 40, "middle"] },
    bat: { x: 100, y: 214, label: "BATTERY", c: () => `rgb(${BAT_C})`, lab: [-32, 0, "end"] },
    ev: { x: 330, y: 214, label: "EV", c: () => `rgb(${BAT_C})`, lab: [32, 0, "start"] },
  };
  const HUB = [215, 128], NODE_R = 21, HUB_R = 7;
  const FLOW_ICON = {
    solar: `<circle r="4"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${(6.5 * Math.cos(r)).toFixed(1)}" y1="${(6.5 * Math.sin(r)).toFixed(1)}" x2="${(9 * Math.cos(r)).toFixed(1)}" y2="${(9 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}`,
    grid: `<path d="M-4.5 9 L-1.5 -8 H1.5 L4.5 9 M-8 -4 H8 M-6 1.5 H6 M-2.6 -1.2 L2.9 4.5 M2.6 -1.2 L-2.9 4.5"/>`,
    home: `<path d="M-8 0 L0 -7.5 L8 0 M-5.5 -2 V7.5 H5.5 V-2 M-1.8 7.5 V3 H1.8 V7.5"/>`,
    bat: `<rect x="-8" y="-4.5" width="14.5" height="9" rx="1.8"/><path d="M8.6 -1.8 V1.8"/><rect data-lvl x="-6" y="-2.5" width="0" height="5" rx=".6" stroke="none"/>`,
    ev: `<path d="M-8.5 4 V0.5 L-5.5 -4.5 H5.5 L8.5 0.5 V4 Z M-8.5 0.5 H8.5"/><circle cx="-4.6" cy="4.6" r="1.8"/><circle cx="4.6" cy="4.6" r="1.8"/>`,
  };
  function flowCard(host) {
    const F = E.flow;
    UI.flow = el("div", "e2 e2-flow bms-card", host, `<h4>ENERGY FLOW <em data-fs></em></h4><svg viewBox="0 0 430 250"></svg>`);
    Object.assign(UI.flow.style, { left: F.left + "px", top: F.top + "px", width: F.width + "px", height: F.height + "px" });
    const svg = UI.flow.querySelector("svg");
    let s = "";
    Object.keys(FLOW_NODES).forEach((k) => {
      const N = FLOW_NODES[k];
      s += `<path class="bed" data-bed="${k}"/><path class="dots off" data-dots="${k}"/>`;
    });
    s += `<circle cx="${HUB[0]}" cy="${HUB[1]}" r="${HUB_R}" fill="#0d1118" stroke="rgba(255,255,255,.35)" stroke-width="1.5"/>
      <circle cx="${HUB[0]}" cy="${HUB[1]}" r="2.5" fill="rgba(255,255,255,.6)"/>`;
    Object.keys(FLOW_NODES).forEach((k) => {
      const N = FLOW_NODES[k], c = N.c(), [dx, dy, anc] = N.lab;
      // label + value: beside the node (dy = 0) or under it
      const ly = dy ? N.y + dy - 6 : N.y - 4, vy = dy ? N.y + dy + 14 : N.y + 16;
      s += `<circle class="nd" data-nd="${k}" cx="${N.x}" cy="${N.y}" r="${NODE_R}" stroke="${c}" style="filter:drop-shadow(0 0 6px ${c.replace("rgb(", "rgba(").replace(")", ",.35)")})"/>
        <g class="ic" transform="translate(${N.x} ${N.y})" stroke="${c}" fill="${c}" style="fill:none">${FLOW_ICON[k]}</g>
        <text class="l" x="${N.x + dx}" y="${ly}" text-anchor="${anc}" data-fl="${k}">${N.label}</text>
        <text class="v" x="${N.x + dx}" y="${vy}" text-anchor="${anc}" data-fv="${k}"></text>`;
    });
    // battery: state of charge on a third line
    const B = FLOW_NODES.bat;
    s += `<text class="l" x="${B.x + B.lab[0]}" y="${B.y + 34}" text-anchor="end" data-fsoc></text>`;
    svg.innerHTML = s;
    // sun icon: filled centre; battery level: filled bar
    svg.querySelector(`[data-nd="solar"] + g circle`)?.setAttribute("style", `fill:${T.accent}`);
    const lvl = svg.querySelector("[data-lvl]");
    if (lvl) lvl.setAttribute("style", `fill:rgb(${BAT_C})`);
  }
  // path between a node and the hub, trimmed to the circles; toHub = direction of the dots
  function flowPath(k, toHub) {
    const N = FLOW_NODES[k], dx = HUB[0] - N.x, dy = HUB[1] - N.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
    const a = [N.x + ux * (NODE_R + 3), N.y + uy * (NODE_R + 3)], b = [HUB[0] - ux * (HUB_R + 3), HUB[1] - uy * (HUB_R + 3)];
    const [p, q] = toHub ? [a, b] : [b, a];
    return `M${p[0].toFixed(1)} ${p[1].toFixed(1)} L${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  }
  // kW per line (+ = into the hub), colour of the energy on it
  function flowUpdate(o) {
    if (!UI.flow) return;
    const idle = E.flow.idle, svg = UI.flow.querySelector("svg");
    // where the energy for home / EV comes from: solar if it covers the site, else grid or battery
    const supply = o.pv >= o.home + o.ev - idle ? T.accent : o.grid > idle ? GRID_C : `rgb(${BAT_C})`;
    const L = {
      solar: { kw: o.pv, toHub: true, c: T.accent, txt: `${f(o.pv)}` },
      grid: { kw: Math.abs(o.grid), toHub: o.grid > 0, c: o.grid > 0 ? GRID_C : T.accent, txt: `${f(Math.abs(o.grid))}` },
      home: { kw: o.home, toHub: false, c: supply, txt: `${f(o.home)}` },
      bat: { kw: Math.abs(o.bat), toHub: o.bat < 0, c: o.bat < 0 ? `rgb(${BAT_C})` : T.accent, txt: `${f(Math.abs(o.bat))}` },
      ev: { kw: o.ev, toHub: false, c: supply, txt: `${f(o.ev)}` },
    };
    Object.keys(L).forEach((k) => {
      const l = L[k], on = l.kw > idle, d = flowPath(k, l.toHub);
      svg.querySelector(`[data-bed="${k}"]`).setAttribute("d", d);
      const dots = svg.querySelector(`[data-dots="${k}"]`);
      if (dots.getAttribute("d") !== d) dots.setAttribute("d", d);
      dots.classList.toggle("off", !on);
      dots.style.stroke = l.c;
      dots.style.filter = `drop-shadow(0 0 4px ${l.c})`;
      const dur = Math.max(0.35, Math.min(2.2, 1.4 / Math.sqrt(Math.max(l.kw, 0.05)))).toFixed(2) + "s"; // more kW = faster
      if (dots.style.animationDuration !== dur) dots.style.animationDuration = dur;
      svg.querySelector(`[data-nd="${k}"]`).classList.toggle("off", !on && k !== "home");
      svg.querySelector(`[data-fv="${k}"]`).innerHTML = `${l.txt}<tspan dx="3">kW</tspan>`;
    });
    // labels with state
    svg.querySelector(`[data-fl="grid"]`).textContent = o.grid > idle ? "GRID · IN" : o.grid < -idle ? "GRID · OUT" : "GRID";
    svg.querySelector("[data-fsoc]").textContent = `${o.soc.toFixed(0)} %`;
    const lvl = svg.querySelector("[data-lvl]");
    if (lvl) lvl.setAttribute("width", (10.5 * Math.max(0, Math.min(100, o.soc)) / 100).toFixed(1));
    const fs = UI.flow.querySelector("[data-fs]");
    fs.textContent = o.grid < -idle ? "EXPORTING" : o.grid > idle ? "IMPORTING" : "SELF-POWERED";
    fs.className = o.grid > idle ? "imp" : "";
  }

  const ICON_SUN =`<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="6.5" fill="${T.accent}"/><g stroke="${T.accent}" stroke-width="2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${(16 + 10 * Math.cos(r)).toFixed(1)}" y1="${(16 + 10 * Math.sin(r)).toFixed(1)}" x2="${(16 + 13.5 * Math.cos(r)).toFixed(1)}" y2="${(16 + 13.5 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}</g></svg>`;

  // -------------------------------------------------------------------
  // DEMO estimates (day profiles, week history)
  // -------------------------------------------------------------------
  const sun = (h) => (h < 6.5 || h > 20 ? 0 : Math.max(0, Math.sin(((h - 6.5) / 13.5) * Math.PI)) ** 1.6); // 0…1
  const use = (h) => 0.55 + 1.3 * Math.exp(-(((h - 7.5) / 1.2) ** 2)) + 2.2 * Math.exp(-(((h - 19.5) / 2) ** 2)) + 0.5 * Math.exp(-(((h - 13) / 3) ** 2)); // kW
  const hNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const integ = (fn, a, b) => { let s = 0; for (let h = a; h < b; h += 0.05) s += fn(h) * 0.05; return s; };

  // energy today: production scaled so its integral up to now = today counter
  function estToday(todayKWh, peakW) {
    const now = hNow();
    const shape = integ(sun, 0, now);
    const k = shape > 0.05 ? todayKWh / shape : Math.max(peakW, 1500) / 1000; // kW at full sun
    const prod = (h) => k * sun(h);
    const prodNow = integ(prod, 0, now);
    const consNow = integ(use, 0, now);
    const self = integ((h) => Math.min(prod(h), use(h)), 0, now);
    return { k, prod, prodNow, consNow, self };
  }
  // last 7 days (deterministic pseudo history around today)
  function estWeek(todayKWh) {
    const base = Math.max(todayKWh, 30);
    const day = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(day); d.setDate(day.getDate() - 6 + i);
      const r = ((Math.sin((d.getDate() + 3) * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const p = i === 6 ? todayKWh : base * (0.55 + 0.6 * r);
      const c = 26 + 12 * (((Math.sin(d.getDate() * 78.233) * 12345.678) % 1 + 1) % 1);
      return { d, p, c };
    });
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const UI = {};

  function build() {
    const host = BMS.planEl(E.plan);
    if (!host || host.querySelector(".e2-hero")) return;
    css();
    el("div", "bms-bg", host);
    el("div", "e2-glow", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "energy" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "energy") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>${E.title}</b><span>${E.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    const clock = el("div", "bms-ui bms-clock", host);
    const src = document.querySelector(".bms-clock:not(:empty)"); // core refreshes every 10 s
    if (src) clock.innerHTML = src.innerHTML;

    // hero
    const H = E.hero;
    el("div", "e2-shadow", host);
    const hero = el("div", "e2 e2-hero", host, `<img src="${H.img}" alt="">`);
    Object.assign(hero.style, { left: H.left + "px", top: H.top + "px", width: H.width + "px", clipPath: `inset(0 0 ${H.clipBottom}% 0)` });
    UI.chip = el("div", "e2 e2-chip bms-card", host, `${ICON_SUN}<div><b data-pv></b><span data-pvs></span></div><i class="live"></i>`);
    weatherCard(host);
    flowCard(host);
    Object.assign(UI.chip.style, { left: E.chipPos[0] + "px", top: E.chipPos[1] + "px" });
    // cards
    const G = el("div", "e2 e2-grid", host);
    // v3: one consumption card (whole site + bar + HOME / EV / GRID + sources + 7 days)
    UI.power = el("div", "bms-card e2-c tall", G,
      `<h4>CONSUMPTION <em data-cl></em></h4><div class="e2-big" data-load></div>
       ${barHtml("cb", GRID_C, E.loadMax)}
       <div class="e2-split" data-cf></div>
       <div class="e2-cap" style="margin-top:22px">LAST 7 DAYS</div>
       <svg class="ch" viewBox="0 0 360 132" preserveAspectRatio="none" data-wk data-anim="bars"></svg>
       <div class="e2-days" data-wkd></div>`);
    UI.prod = el("div", "bms-card e2-c", G,
      `<h4>PRODUCTION <em data-pl></em></h4><div class="e2-mid" data-p></div>
       ${barHtml("pb", T.accent, E.kWp)}
       <div class="e2-meta"><span>TODAY<b data-pt></b></span><span>PEAK<b data-pk></b></span><span>→ BATTERY<b data-pbat></b></span></div>`);
    // v3: battery moved from the hero into the card grid (former consumption slot)
    UI.bat = el("div", "bms-card e2-c e2-batc", G,
      `<h4>BATTERY <em data-bs></em></h4><div class="e2-mid" data-soc></div>
       <svg class="spk" viewBox="0 0 264 64" preserveAspectRatio="none" data-sp data-anim="wipe"></svg>
       <div class="e2-meta e2-ft"><span>−12 h</span><span data-bw></span><span>now</span></div>`);
    UI.site = el("div", "bms-card e2-c tall", G,
      `<h4>SITE ENERGY TODAY</h4>
       <div class="e2-two"><div data-ep></div><div data-ec></div></div>
       <div class="e2-rows">
         <div class="e2-row"><i style="background:${T.accent}"></i><span>Solar used on site</span><b data-r1></b></div>
         <div class="e2-row"><i style="background:rgb(${BAT_C})"></i><span>Solar to battery / grid</span><b data-r2></b></div>
         <div class="e2-row"><i style="background:${GRID_C}"></i><span>Bought from grid</span><b data-r3></b></div>
       </div>
       <svg class="ch" viewBox="0 0 360 130" preserveAspectRatio="none" data-day data-anim="wipe"></svg>`);
    UI.alerts = el("div", "bms-card e2-c", G,
      `<h4>ALERTS <em data-ac></em></h4><div class="e2-alist" data-al></div>
       <div class="e2-sys"><div data-sy="inv"><i></i>INVERTER</div><div data-sy="str"><i></i>STRINGS</div><div data-sy="bat"><i></i>BATTERY</div></div>`);
    const pair = el("div", "e2-pair", G);
    // gauge value is HTML over the arc (same font as the other card numbers)
    UI.co2 = el("div", "bms-card e2-c small", pair, `<h4>CO₂</h4><div class="sub">Emissions saved today</div><div class="gw"><svg viewBox="0 0 150 84" data-g></svg><div class="gv" data-gv></div></div>`);
    UI.evc = el("div", "bms-card e2-c small", pair, `<h4>EV CHARGING</h4><div class="sub" data-evs></div><div class="gw"><svg viewBox="0 0 150 84" data-g></svg><div class="gv" data-gv></div></div>`);

    // v4: snapshot from the demo model (same numbers as TRENDS)
    const DM = window.BMS_DEMO;
    if (DM) {
      const S = E.snapshot, a = DM.today().getTime(), now = Date.now(), day = DM.day(new Date());
      const i = Math.min(day.n - 1, Math.floor((now - a) / 300000));
      S.today = DM.sum("pv", a, now);
      S.peak = Math.max(...day.pv.slice(0, i + 1)) * 1000;
      S.soc = day.soc[i];
      S.batW = day.bat[i];
      S.ev = day.ev[i];
      S.soc12h = Array.from({ length: 25 }, (_, k) => DM.valueAt("soc", now - (24 - k) * 1800000)); // every 30 min
    }

    // v3: only production and consumption are live
    [E.ga.pv, E.ga.load].forEach((ga) => BMS.listen(ga, renderSoon));
    render();
  }

  let rt = 0;
  function renderSoon() { if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 120); }

  // ----- small drawing helpers ---------------------------------------
  // horizontal scale bar (v3: HTML, not a stretched SVG - labels keep the card font;
  // no middle mark): thin track, thick glowing fill, "0" and max under it
  function barHtml(key, color, max) {
    return `<div class="e2-bar" data-${key}><div class="tr"><div class="fi" style="background:${color};box-shadow:0 0 8px ${color}"></div></div>
      <div class="sc"><span>0</span><span>${max} kW</span></div></div>`;
  }
  function scaleBar(bar, val, max) {
    bar.querySelector(".fi").style.width = Math.max(0, Math.min(100, (100 * val) / max)).toFixed(1) + "%";
  }
  // semicircle gauge with value in the middle
  function gauge(svg, k, txt, color) {
    const cx = 75, cy = 76, r = 62, pt = (a) => [cx - r * Math.cos(Math.PI * a), cy - r * Math.sin(Math.PI * a)];
    const arc = (a) => { const [x, y] = pt(a); return `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`; };
    k = Math.max(0.001, Math.min(1, k));
    svg.innerHTML = `<path d="${arc(1)}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="11" stroke-linecap="round"/>
      <path data-anim="arc" d="${arc(k)}" fill="none" stroke="${color}" stroke-width="11" stroke-linecap="round" style="filter:drop-shadow(0 0 6px ${color})"/>`;
    const gv = svg.parentNode.querySelector("[data-gv]"); // value as HTML (txt = [number, unit])
    if (gv) gv.innerHTML = `${txt[0]}<small>${txt[1]}</small>`;
  }

  // ----- render -------------------------------------------------------
  // v3: LIVE = solar chip, production and consumption (value + bar). Everything else is the
  // fixed demo snapshot E.snapshot, drawn once (no moving charts, no alarms).
  let drawn = false;
  function render() {
    const g = E.ga;
    const pv = (v(g.pv) || 0) / 1000, load = (v(g.load) || 0) / 1000;
    UI.chip.querySelector("[data-pv]").textContent = `${f(pv)} kW`;
    UI.chip.querySelector("[data-pvs]").textContent = `Solar now · ${((100 * pv) / E.kWp).toFixed(0)} % of ${E.kWp} kWp`;
    const pl = pv / E.kWp, plE = UI.prod.querySelector("[data-pl]");
    UI.prod.querySelector("[data-p]").innerHTML = `${f(pv)}<small>kW</small><span class="pct">${(100 * pl).toFixed(0)} %</span>`;
    plE.textContent = pl < 0.15 ? "LOW" : pl < 0.6 ? "NORMAL" : "HIGH";
    scaleBar(UI.prod.querySelector("[data-pb]"), pv, E.kWp);
    // consumption = whole site: home (live) + EV charger (snapshot); grid is the balance:
    // grid = consumption + battery charging − production  (+ import / − export)
    const S = E.snapshot, ev = S.ev, home = load, total = home + ev;
    const charge = Math.max(0, Math.min(S.batW, pv)); // battery charges only from solar
    const bat = S.batW >= 0 ? charge : S.batW; // v5: + charging / − discharging (discharge lowers import)
    const grid = total + bat - pv;
    UI.prod.querySelector("[data-pbat]").textContent = `${f(charge)} kW`; // part of production that charges the battery
    const cl = UI.power.querySelector("[data-cl]");
    cl.textContent = total > E.loadMax * 0.7 ? "HIGH" : "NORMAL";
    cl.className = total > E.loadMax * 0.7 ? "bad" : "";
    scaleBar(UI.power.querySelector("[data-cb]"), total, E.loadMax);
    UI.power.querySelector("[data-cf]").innerHTML = `<span>HOME<b>${f(home)}<small>kW</small></b></span><span>EV<b>${f(ev)}<small>kW</small></b></span>` +
      `<span>${grid >= 0 ? "GRID IMPORT" : "GRID EXPORT"}<b>${f(Math.abs(grid))}<small>kW</small></b></span>`;

    UI.power.querySelector("[data-load]").innerHTML = `${f(total)}<small>kW</small>`;
    // v5: energy flow (battery: + charging from solar / − discharging, as in the snapshot)
    flowUpdate({ pv, home, ev, grid, bat, soc: S.soc });
    if (!drawn) { drawn = true; renderStatic(); }
  }

  function renderStatic() {
    const S = E.snapshot;
    const batW = S.batW, soc = S.soc, ev = S.ev, today = S.today, peak = S.peak;

    // battery: fixed 12 h curve, area closed under the line from the first to the last point
    const n = S.soc12h.length;
    const pts = S.soc12h.map((s, i) => [(i / (n - 1)) * 264, 60 - (s / 100) * 56]);
    const sp = pts.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
    UI.bat.querySelector("[data-sp]").innerHTML = `<defs><linearGradient id="e2_sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${BAT_C})" stop-opacity=".35"/><stop offset="1" stop-color="rgb(${BAT_C})" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,64 ${sp} 264,64" fill="url(#e2_sp)"/><polyline points="${sp}" fill="none" stroke="rgb(${BAT_C})" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px rgba(${BAT_C},.8))"/>`;
    UI.bat.querySelector("[data-soc]").innerHTML = `${soc.toFixed(0)}<small>%</small>`;
    const bs = UI.bat.querySelector("[data-bs]");
    bs.textContent = batW > 0.05 ? "CHARGING" : batW < -0.05 ? "DISCHARGING" : "IDLE";
    UI.bat.querySelector("[data-bw]").textContent = `${batW >= 0 ? "+" : "−"}${f(Math.abs(batW), 1)} kW`;

    // site power numbers are live (render()); the week chart is static
    const DM = window.BMS_DEMO;
    let wk;
    if (DM) { // v4: last 7 days from the demo model
      const t0 = DM.today();
      wk = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() - 6 + i), a = d.getTime(), b = a + 86400000;
        return { d, p: DM.sum("pv", a, b), c: DM.sum("cons", a, b) };
      });
    } else {
      wk = estWeek(today);
      wk[6].c = estToday(today, peak).consNow; // today's bar = the same "consumed" as SITE ENERGY TODAY
    }
    drawWeek(wk);

    // production footer (consumption footer is live in render())
    UI.prod.querySelector("[data-pt]").textContent = `${f(today)} kWh`;
    UI.prod.querySelector("[data-pk]").textContent = `${f(peak / 1000, 1)} kW`;

    // site energy today
    if (DM) { // v4: from the demo model (kWh since midnight)
      const a = DM.today().getTime(), b = Date.now();
      UI.site.querySelector("[data-ep]").innerHTML = `${f(DM.sum("pv", a, b))}<i>kWh</i><small>PRODUCED</small>`;
      UI.site.querySelector("[data-ec]").innerHTML = `${f(DM.sum("cons", a, b))}<i>kWh</i><small>CONSUMED</small>`;
      UI.site.querySelector("[data-r1]").innerHTML = kwh(DM.sum("self", a, b));
      UI.site.querySelector("[data-r2]").innerHTML = kwh(DM.sum("charge", a, b) + DM.sum("export", a, b));
      UI.site.querySelector("[data-r3]").innerHTML = kwh(DM.sum("import", a, b));
      const day = DM.day(new Date());
      drawDay(null, Array.from({ length: 24 }, (_, h) => {
        let p = 0, c = 0;
        for (let i = h * 12; i < h * 12 + 12; i++) { p += day.pv[i] / 12; c += day.cons[i] / 12; }
        return { h, p, c };
      }));
    } else {
      const D = estToday(today, peak);
      UI.site.querySelector("[data-ep]").innerHTML = `${f(today)}<i>kWh</i><small>PRODUCED</small>`;
      UI.site.querySelector("[data-ec]").innerHTML = `${f(D.consNow)}<i>kWh</i><small>CONSUMED</small>`;
      const selfK = D.prodNow > 0 ? D.self * (today / D.prodNow) : 0;
      UI.site.querySelector("[data-r1]").innerHTML = kwh(selfK);
      UI.site.querySelector("[data-r2]").innerHTML = kwh(Math.max(0, today - selfK));
      UI.site.querySelector("[data-r3]").innerHTML = kwh(Math.max(0, D.consNow - selfK));
      drawDay(D);
    }

    renderAlerts();
    if (BMS.ALARMS && !renderStatic.sub) { renderStatic.sub = true; BMS.ALARMS.onChange(renderAlerts); }

    // CO2 + EV
    renderGauges(today, ev);
  }

  // alerts: energy alarms from the ALARMS page (BMS.ALARMS), else the snapshot list;
  // sys = which status chip lights up
  function renderAlerts() {
    const S = E.snapshot;
    const list = BMS.ALARMS ? BMS.ALARMS.list("energy").map((a) => ({ text: a.text, sys: a.chip, level: a.sev === "alarm" ? "alarm" : "warn" })) : S.alerts || [];
    const ac = UI.alerts.querySelector("[data-ac]");
    ac.textContent = list.length ? `${list.length} ACTIVE` : "ALL OK";
    const lvl = (a) => (a.level === "alarm" ? "bad" : "warn"); // default: warning (amber)
    // solar chip dot: red with an alarm, amber with a warning, green when all is OK
    UI.chip.classList.toggle("bad", list.some((a) => a.level === "alarm"));
    UI.chip.classList.toggle("warn", list.length > 0 && !list.some((a) => a.level === "alarm"));
    ac.className = !list.length ? "" : list.some((a) => a.level === "alarm") ? "bad" : "warn";
    UI.alerts.querySelector("[data-al]").innerHTML = list.length
      ? list.map((a) => `<div class="${lvl(a)}"><i></i>${a.text}</div>`).join("")
      : `<div class="ok"><i></i>All systems running normally</div>`;
    ["inv", "str", "bat"].forEach((k) => {
      const c = UI.alerts.querySelector(`[data-sy="${k}"]`), hit = list.filter((a) => a.sys === k);
      c.classList.toggle("bad", hit.some((a) => a.level === "alarm"));
      c.classList.toggle("warn", hit.length > 0 && !hit.some((a) => a.level === "alarm"));
    });
  }

  function renderGauges(today, ev) {
    const co2 = today * E.co2PerKWh;
    gauge(UI.co2.querySelector("[data-g]"), co2 / (E.kWp * 5 * E.co2PerKWh), [co2.toFixed(0), "kg"], T.accent);
    // EV charger: charging power of the charger's maximum
    UI.evc.querySelector("[data-evs]").textContent = `of ${E.evMax} kW charger`;
    gauge(UI.evc.querySelector("[data-g]"), ev / E.evMax, [f(ev, 1), "kW"], `rgb(${BAT_C})`);
  }

  // last 7 days: production up (accent), consumption down (grey)
  function drawWeek(W) {
    const svg = UI.power.querySelector("[data-wk]");
    const w = 360, mid = 70, hUp = 52, hDn = 44, max = Math.max(...W.map((d) => Math.max(d.p, d.c)), 1);
    const step = w / 7;
    const bars = W.map((d, i) => {
      const x = (i + 0.5) * step, up = (d.p / max) * hUp, dn = (d.c / max) * hDn, last = i === 6;
      return `<line class="up" x1="${x}" y1="${mid - 2}" x2="${x}" y2="${(mid - 2 - up).toFixed(1)}" stroke="${T.accent}" stroke-width="${last ? 5 : 3}" stroke-linecap="round" ${last ? `style="filter:drop-shadow(0 0 5px rgba(${A},.8))"` : `opacity=".75"`}/>
        <line class="dn" x1="${x}" y1="${mid + 2}" x2="${x}" y2="${(mid + 2 + dn).toFixed(1)}" stroke="${GRID_C}" stroke-width="${last ? 5 : 3}" stroke-linecap="round" opacity="${last ? 1 : 0.55}"/>`;
    }).join("");
    svg.innerHTML = `<line x1="0" y1="${mid}" x2="${w}" y2="${mid}" stroke="rgba(255,255,255,.08)"/>${bars}`;
    // day names in HTML (an SVG with preserveAspectRatio="none" stretches text)
    UI.power.querySelector("[data-wkd]").innerHTML = W.map((d, i) => `<span>${i === 6 ? "TODAY" : d.d.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase()}</span>`).join("");
    hoverChart(svg, w, 7, 8, 132, (i) => {
      const d = W[i], last = i === 6;
      return {
        title: last ? "TODAY · SO FAR" : d.d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }).toUpperCase(),
        rows: [[T.accent, "Produced", f(d.p, 1) + " kWh"], [GRID_C, "Consumed", f(d.c, 1) + " kWh"]],
      };
    });
  }

  // ----- hover read-out for the charts ----------------------------------
  // svg: chart with viewBox width vbW split in n equal columns; y0..y1 = highlight band;
  // info(i) -> { title, rows:[[colour, label, value]] }. One shared tooltip per plan.
  function hoverChart(svg, vbW, n, y0, y1, info) {
    const host = BMS.planEl(E.plan);
    if (!UI.tip) UI.tip = el("div", "e2 e2-tip", host);
    const col = vbW / n;
    svg.insertAdjacentHTML("beforeend", `<rect class="e2-hl" x="0" y="${y0}" width="${col}" height="${y1 - y0}" rx="4"/>`);
    const hl = svg.querySelector(".e2-hl");
    svg.onmousemove = (e) => {
      const r = svg.getBoundingClientRect(), hr = host.getBoundingClientRect(), k = hr.width / host.offsetWidth || 1;
      const i = Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)));
      const d = info(i);
      hl.setAttribute("x", (i * col).toFixed(1));
      hl.style.opacity = 1;
      UI.tip.innerHTML = `<small>${d.title}</small>` + d.rows.map((q) => `<div><i style="background:${q[0]}"></i>${q[1]}<b>${q[2]}</b></div>`).join("");
      UI.tip.style.display = "block";
      let x = (e.clientX - hr.left) / k + 18, y = (e.clientY - hr.top) / k - UI.tip.offsetHeight - 14;
      if (x + UI.tip.offsetWidth > host.offsetWidth - 10) x -= UI.tip.offsetWidth + 36;
      UI.tip.style.left = x + "px";
      UI.tip.style.top = Math.max(10, y) + "px";
    };
    svg.onmouseleave = () => { UI.tip.style.display = "none"; hl.style.opacity = 0; };
  }

  // 24 h: production (accent area) and consumption (grey step), past solid, future dashed
  function drawDay(D, hours) {
    const svg = UI.site.querySelector("[data-day]");
    const W = 360, top = 6, bot = 128, now = hNow();
    const hrs = hours || Array.from({ length: 24 }, (_, h) => ({ h, p: integ(D.prod, h, h + 1), c: integ(use, h, h + 1) }));
    const max = Math.max(...hrs.map((x) => Math.max(x.p, x.c)), 1);
    const x = (h) => (h / 24) * W, y = (k) => bot - (k / max) * (bot - top);
    const step = (key, from, to) => hrs.filter((r) => r.h + 1 > from && r.h < to).map((r) => `${x(Math.max(r.h, from)).toFixed(1)},${y(r[key]).toFixed(1)} ${x(Math.min(r.h + 1, to)).toFixed(1)},${y(r[key]).toFixed(1)}`).join(" ");
    // v4: only what already happened - no forecast after "now"
    const pPast = step("p", 0, now), cPast = step("c", 0, now);
    const lastX =(s) => (s.trim().split(" ").pop() || "0,0").split(",")[0];
    svg.innerHTML = `<defs><linearGradient id="e2_day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${T.accent}" stop-opacity="0"/></linearGradient></defs>
      <line x1="0" y1="${bot}" x2="${W}" y2="${bot}" stroke="rgba(255,255,255,.1)"/>
      ${pPast ? `<polygon points="${x(0)},${bot} ${pPast} ${lastX(pPast)},${bot}" fill="url(#e2_day)"/><polyline points="${pPast}" fill="none" stroke="${T.accent}" stroke-width="1.8" style="filter:drop-shadow(0 0 4px rgba(${A},.8))"/>` : ""}
      ${cPast ? `<polyline points="${cPast}" fill="none" stroke="${GRID_C}" stroke-width="1.6"/>` : ""}
      <line x1="${x(now).toFixed(1)}" y1="${top}" x2="${x(now).toFixed(1)}" y2="${bot}" stroke="rgba(255,255,255,.3)" stroke-dasharray="2 3"/>`;
    hoverChart(svg, W, 24, top, bot, (h) => ({
      title: `${String(h).padStart(2, "0")}:00 – ${String(h + 1).padStart(2, "0")}:00`,
      rows: h >= now ? [[T.accent, "Produced", "–"], [GRID_C, "Consumed", "–"]] // not yet
        : [[T.accent, "Produced", f(hrs[h].p) + " kWh"], [GRID_C, "Consumed", f(hrs[h].c) + " kWh"]],
    }));
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
