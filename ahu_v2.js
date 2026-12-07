"use strict";
// =====================================================================
// AHU v2 — air handling unit, page VENTILATION of the TECHNICAL tab (WORK FILE, not in index.html
//   yet: loaded by ahu_lab_v2.html; index.html still has ahu_v1.js)
//   v2: scheme redrawn after the reference screen (rotary exchanger AHU):
//     - two straight decks: top = extract (house, right) -> filter -> extract fan -> rotor -> exhaust
//       damper -> out (left); bottom = outdoor (left) -> intake damper -> filter -> rotor -> heater
//       (+ pump under it) -> supply fan -> house (right)
//     - ducts = wide dark arrow ribbons (pointed head, notched tail) as in the reference, with running
//       groups of 4 solid chevrons inside (light fill, accent edge = the reference animation SVG)
//     - rotary exchanger render in the middle, label EXCHANGER + %
//     - positions from the Illustrator layout ../demo_source/illustrator/ahu/ahu_layout_v1.svg
//     - ports: outdoor (left, middle), extract + supply (right, on the duct axis): °C, humidity, pressure
//     - click a duct / part / port = branch popover (supply, extract, exhaust, exchanger); hover lights the branch
//     - alarms on the elements (red name + text, red glow) and in the branch popovers; no alarm card
//     - panel: MODE OFF / ECO / COMFORT + BOOST, SETPOINT gauge, SUPPLY AIR trend 24 h (supply + outdoor),
//       weekly SCHEDULE; under the scheme: ENERGY (no card) - now / today + 7 days bars
//   Parts = the 3D renders from technical/img/ahu (tools/ahu_images_v1.ps1).
// Needs bms_demo_v12.js and technical_v8.js (loaded before this file). Optional: climate_v27.js (gauge).
// DEMO: static values from AH.demo; only what the user switches changes (mode, setpoint).
// =====================================================================
(function () {
  const BMS = window.BMS;
  if (!BMS || !BMS.TECHNICAL) return;
  const T = BMS.THEME;
  const AMBER = "#ffa93c";
  const IMG = "technical/img/ahu/";

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const AH = (BMS.AHU = {
    page: { id: "AHU", name: "VENTILATION", plan: 73 }, // added to the TECHNICAL sub-tabs
    ga: {
      mode: "14/1/1",      // 0 OFF / 1 ECO / 2 COMFORT (write + status in the demo)
      supFan: "14/2/1",    // supply fan %
      extFan: "14/2/2",    // extract fan %
      exhDamper: "14/2/5", // exhaust damper %
      inDamper: "14/2/6",  // intake damper %
      tOut: "14/3/1", hOut: "14/3/5",  // outdoor air °C / %RH
      tSup: "14/3/2", hSup: "14/3/6",  // supply air
      tExt: "14/3/3", hExt: "14/3/7",  // extract air (from the house)
      tExh: "14/3/4", hExh: "14/3/8",  // exhaust air (out, after the rotor)
      pOut: "14/3/11",     // outdoor air pressure hPa (weather station)
      pSup: "14/3/12",     // supply duct static pressure Pa
      pExt: "14/3/13",     // extract duct static pressure Pa
      set: "14/3/10",      // supply temperature setpoint °C
      rotor: "14/4/3",     // rotary exchanger %
      heater: "14/5/1",    // heater valve %
      pump: "14/5/2",      // heater pump %
      filterSup: "14/6/1", // 1 = supply (intake) filter dirty
      filterExt: "14/6/2", // 1 = extract filter dirty
      sched: "14/1/2",     // 1 = weekly scheduler switches the mode (a mode button = manual, scheduler off)
      boost: "14/1/3",     // 1 = BOOST (fans to max for boostMin minutes, then back)
      flow: "14/7/1",      // supply air flow m³/h
      recKw: "14/7/2",     // heat recovered now kW
      heatKw: "14/7/3",    // heater power now kW
      fanW: "14/7/4",      // both fans W
    },
    boostMin: 30,
    // weekly schedule: [from, mode] (mode until the next entry; the last one runs past midnight)
    schedule: {
      week: { name: "MON – FRI", days: [1, 2, 3, 4, 5], prog: [["06:00", 2], ["08:30", 1], ["16:00", 2], ["22:30", 1]] },
      weekend: { name: "SAT – SUN", days: [6, 0], prog: [["08:00", 2], ["23:00", 1]] },
    },
    ecoDrop: 2.5, // ECO setpoint = COMFORT setpoint − ecoDrop (trend history)
    // energy today (kWh) and heat recovered on the last 7 days (kWh, today last) - demo values
    energy: { rec: 6.1, heat: 1.4, fans: 1.3,
      weekRec: [6.2, 8.9, 11.4, 4.8, 7.5, 10.6, 6.1],  // heat recovered kWh / day, last 7 days (today = so far)
      weekHeat: [3.9, 2.6, 1.2, 5.1, 3.0, 1.5, 1.4] }, // heater kWh / day
    // alarms (1 = active): name, group, at = the element (part / port id) that shows it on the scheme
    // and in its branch popover (no separate alarm card)
    alarms: [
      ["Supply air high temp.", "14/9/1", "sup"], ["Supply air low temp.", "14/9/2", "sup"],
      ["Humidity high limit", "14/9/3", "sup"], ["Humidity low limit", "14/9/4", "sup"],
      ["Open circuit", "14/9/5", "heater"], ["Thermal overload", "14/9/6", "supFan"],
      ["Actuator feedback error", "14/9/7", "inDamper"], ["Static pressure high limit", "14/9/8", "sup"],
    ],
    modes: ["OFF", "ECO", "COMFORT"],
    setRange: { min: 16, max: 28, step: 0.5 },
    // demo: per mode [supply fan, extract fan, exhaust damper, intake damper, supply Pa, extract Pa, fans W, flow m³/h]
    perMode: { 1: [55, 50, 60, 45, 95, 80, 34, 250], 2: [100, 100, 90, 65, 260, 210, 86, 450] },
    boostRow: [100, 100, 100, 100, 330, 270, 140, 560],
    demo: { mode: 2, supFan: 100, extFan: 100, exhDamper: 90, inDamper: 65, tOut: 17.2, hOut: 42, tSup: 22.4, hSup: 30,
      tExt: 22.1, hExt: 33, tExh: 17.6, hExh: 49, pOut: 1013, pSup: 260, pExt: 210, set: 23.5, rotor: 97, heater: 40, pump: 60, filterSup: 0, filterExt: 0,
      sched: 1, boost: 0, flow: 450, recKw: 0.68, heatKw: 0.12, fanW: 86 },
  });
  const G = AH.ga;

  // add the page to the TECHNICAL sub-tabs (the core builds the tabs on DOMContentLoaded)
  const sec = BMS.NAV.sections.find((s) => s.id === "technical");
  if (sec && !sec.floors.some((f) => f.plan === AH.page.plan)) sec.floors.push({ ...AH.page });

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const num = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? 0 : +x; };
  const f1 = (x) => (+x).toFixed(1);
  const fp = (x) => (+x % 1 ? f1(x) : (+x).toFixed(0));

  // -------------------------------------------------------------------
  // SCHEME GEOMETRY (box 1230 × 880 = TECHNICAL layout.svg)
  // -------------------------------------------------------------------
  // positions from Bogdan's layout ../demo_source/illustrator/ahu/ahu_layout_v1.svg (stage 1920 × 1080),
  // here minus the scheme box origin (170, 150)
  const H = 92;                    // duct height
  const TOP = 300, BOT = 560;      // duct centre lines
  const RX = 552.75, RY = 430;     // rotor centre
  const LIFT = 100;                // the whole scheme box moved up (px); the space below = trend + energy
  // ducts: x0..x1, row y, dir -1 = air to the left (top deck), 1 = to the right (bottom deck)
  const DUCTS = [
    { id: "exh", x0: -22.14, x1: 426.1, y: TOP, dir: -1, br: "exhaust" },
    { id: "ext", x0: 667.03, x1: 1115.27, y: TOP, dir: -1, br: "extract" },
    { id: "out", x0: -22.14, x1: 426.1, y: BOT, dir: 1, br: "supply" },
    { id: "sup", x0: 667.03, x1: 1115.27, y: BOT, dir: 1, br: "supply" },
  ];
  // parts: k, br = branch (popover), x, y (centre), w, flip = mirrored; label [x, y] = top left of the name, name, value(s)
  const PARTS = [
    { id: "rotor", k: "rotor", x: RX, y: RY, w: 204, br: "rotor" },
    { id: "exhDamper", k: "damper", br: "exhaust", x: 228.4, y: TOP, w: 80, pos: (s) => s.exhDamper, label: [188.5, 196, "EXHAUST DAMPER", (s) => damperTxt(s.exhDamper, s)] },
    { id: "extFilter", k: "filter", br: "extract", x: 836.1, y: TOP, w: 80, dirty: "filterExt", label: [796.2, 196, "FILTER", (s) => (s.filterExt ? "DIRTY" : "CLEAR")] },
    { id: "extFan", k: "fanA", br: "extract", x: 1001.4, y: TOP, w: 90, label: [956.4, 196, "EXTRACT FAN", (s) => (s.off ? "OFF" : fp(s.extFan) + "%")] },
    { id: "inDamper", k: "damper", br: "supply", x: 82.9, y: BOT, w: 80, pos: (s) => s.inDamper, label: [46, 456, "INTAKE DAMPER", (s) => damperTxt(s.inDamper, s)] },
    { id: "supFilter", k: "filter", br: "supply", x: 268.4, y: BOT, w: 80, dirty: "filterSup", label: [228.5, 456, "FILTER", (s) => (s.filterSup ? "DIRTY" : "CLEAR")] },
    { id: "heater", k: "heater", br: "supply", x: 840.7, y: BOT, w: 80, label: [800.8, 456, "HEATER", (s) => (s.off || !s.heater ? "OFF" : fp(s.heater) + "%")] },
    { id: "pump", k: "pump", br: "supply", x: 827.6, y: 636.9, w: 51, label: [742.5, 630, "PUMP", (s) => (s.off || !s.pump ? "OFF" : fp(s.pump) + "%")] },
    { id: "supFan", k: "fanA", br: "supply", x: 991.6, y: BOT, w: 90, flip: true, label: [956.5, 456, "SUPPLY FAN", (s) => (s.off ? "OFF" : fp(s.supFan) + "%")] },
  ];
  const damperTxt = (v, s) => (s.off || !v ? "CLOSED" : "OPEN " + fp(v) + "%");
  // ports: x, y = vertical centre (duct centre line; outdoor between the two decks), align,
  // temperature / humidity / pressure keys + unit, br = branch popover on click
  const PORTS = [
    { id: "out", x: -122, y: RY, a: "l", n: "OUTDOOR", t: "tOut", h: "hOut", p: "pOut", u: "hPa", br: "supply" },
    { id: "ext", x: 1245, y: TOP, a: "r", n: "EXTRACT", t: "tExt", h: "hExt", p: "pExt", u: "Pa", duct: true, br: "extract" },
    { id: "sup", x: 1245, y: BOT, a: "r", n: "SUPPLY", t: "tSup", h: "hSup", p: "pSup", u: "Pa", duct: true, br: "supply" },
  ];
  const EX_LABEL = [667, 407]; // EXCHANGER label (top left)

  // reference chevron (from the AHU animation SVG): 44.8 × 56.7, solid light fill, accent edge;
  // groups of 4 fading in along the flow (as in the layout), the group slides one PERIOD per loop
  const CHEV = "19.86,56.71 44.83,28.39 19.86,0.07 0.07,0 24.96,28.39 0,56.71";
  const CW = 44.83, CK = 1.186, GROUP = 4, GAP = 190;     // chevron width, scale, per group, gap
  const PERIOD = GROUP * CW * CK + GAP;                     // one group + gap (px)

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.textContent = `
.ah { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.ah * { box-sizing:border-box; }
.ah-sc { z-index:2; }
.ah-sc > * { position:absolute; }
.ah-sc > svg { left:0; top:0; overflow:visible; }
/* ducts: arrow ribbons + running chevron groups */
.ah-duct { fill:rgba(28,35,51,.52); stroke:#2c3650; stroke-width:1; }
.ah-chev { opacity:.77; transition:opacity .4s; }
.ah-chev polygon { fill:#e5e8ee; stroke:${T.accent}; stroke-width:.81; stroke-linejoin:round; }
.ah-run { animation:ahRun 2.4s linear infinite; }
.ah-run.l { animation-direction:reverse; }
.ah-off .ah-run { animation-play-state:paused; }
.ah-off .ah-chev { opacity:.15; }
@keyframes ahRun { from { transform:translateX(${-PERIOD}px); } to { transform:translateX(0); } }
/* parts */
.ah-p { transform:translate(-50%, -50%); display:block; pointer-events:none; }
.ah-p img { display:block; }
.ah-spr { overflow:hidden; }
.ah-spr img { height:100%; max-width:none; }  /* width = frames × window width (set inline): exact steps, no drift */
.ah-spr.run img { animation:ahStrip var(--t) steps(var(--n)) infinite; }
@keyframes ahStrip { to { transform:translateX(-100%); } }
.ah-p.glow { filter:drop-shadow(0 0 14px rgba(255,110,50,.35)); }
.ah-p.flip { transform:translate(-50%, -50%) scaleX(-1); }
/* labels = the TECHNICAL scheme nodes (POOL / HEATING): name 11 px 600 dim, value 19 px 500 */
.ah-l { white-space:nowrap; }
.ah-l small { display:block; font-size:11px; font-weight:600; letter-spacing:.2em; color:${T.dim}; }
.ah-l b { display:block; margin-top:4px; font-size:19px; font-weight:500; color:${T.text}; font-variant-numeric:tabular-nums; }
.ah-l b.warn { color:${AMBER}; }
.ah-l b.dim { color:${T.dim}; }
.ah-rl { left:${EX_LABEL[0]}px; top:${EX_LABEL[1]}px; }
/* ports: name (= .lb), temperature °C (= .tv, 300), humidity (CLIMATE drop) + pressure; centred on y */
.ah-pt { white-space:nowrap; font-variant-numeric:tabular-nums; transform:translateY(-50%); cursor:pointer; }
.ah-pt.r { transform:translate(-100%, -50%); text-align:right; }
.ah-pt small { display:block; font-size:13px; font-weight:600; letter-spacing:.2em; color:${T.dim}; }
.ah-pt .t { margin-top:4px; font-size:36px; font-weight:300; line-height:1.1; color:#fff; }
.ah-pt .t u { text-decoration:none; font-size:20px; color:${T.dim}; margin-left:3px; }
.ah-pt .h { margin-top:4px; display:flex; flex-direction:column; align-items:flex-start; gap:3px; font-size:16px; font-weight:500; color:#d9dce3; }
.ah-pt.r .h { align-items:flex-end; }
.ah-pt .h span { display:inline-flex; align-items:center; gap:5px; }
.ah-pt .h svg { width:16px; height:16px; flex:none; }
.ah-pt .h span + span svg { color:#9cc4ff; }
/* branches: hover lights the whole branch, click = popover */
.ah-sc svg .ah-duct { cursor:pointer; transition:stroke .2s, fill .2s; }
.ah-sc svg .ah-duct.hl { fill:rgba(44,56,82,.72); }  /* hover: lighter fill only, no outline */
.ah-p > * { transition:filter .25s; }
.ah-p.hl > * { filter:brightness(1.12) drop-shadow(0 0 10px rgba(255,255,255,.16)); }
.ah-p.hl[data-br="rotor"] > * { filter:brightness(1.1) drop-shadow(0 0 22px rgba(130,190,255,.4)); }
.ah-sc svg [clip-path] { pointer-events:none; }
.ah-p[data-br] { pointer-events:auto; cursor:pointer; }
.ah-pop .tp-r b.warn { color:${AMBER}; }
.ah-pop .tp-r b.dim { color:${T.dim}; font-weight:500; }
.ah-pop .sub em.on { color:${T.accent}; }
/* chevron speed follows the mode: ECO slower, BOOST faster */
.ah-eco .ah-run { animation-duration:3.6s; }
.ah-boost .ah-run { animation-duration:1.3s; }
/* energy under the scheme (no card) + trend card in the panel; charts = the TRENDS page (.t2-legend / .t2-plot / .t2-tip) */
.ah-en { position:absolute; padding:6px 0 0; }
.ah-en .hd b { font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-en .row { display:flex; gap:48px; margin-top:12px; }
.ah-en .ch { flex:1; min-width:0; display:flex; flex-direction:column; }
.ah-en .ch .ah-legend { margin-top:0; }
.ah-legend { display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-top:10px; }
.ah-legend span { display:flex; align-items:center; gap:8px; padding:6px 12px; border-radius:10px; background:rgba(255,255,255,.04); border:1px solid ${T.line}; font-size:12px; font-weight:600; }
.ah-legend span i { width:12px; height:12px; border-radius:3px; }
.ah-legend em { margin-left:auto; font-style:normal; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.ah-plot { position:relative; flex:1; min-height:0; margin-top:10px; }
.ah-plot svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.ah-tr .ah-legend { margin-top:2px; }
.ah-tr .ah-plot { flex:none; height:170px; }
.ah-en .ah-plot { flex:none; height:196px; } /* fixed heights: the svg is drawn to these sizes */
.ah-plot text { fill:${T.dim}; font-size:12px; font-family:${T.font}; font-variant-numeric:tabular-nums; }
.ah-tip { position:absolute; z-index:3; display:none; pointer-events:none; padding:10px 14px; border-radius:12px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; font-size:12px; white-space:nowrap; }
.ah-tip small { display:block; margin-bottom:5px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.ah-tip div { display:flex; align-items:center; gap:8px; margin-top:3px; }
.ah-tip div i { width:8px; height:8px; border-radius:50%; }
.ah-tip div b { margin-left:auto; padding-left:16px; font-weight:600; font-variant-numeric:tabular-nums; }
.ah-en .kp { flex:none; width:250px; display:flex; flex-direction:column; gap:16px; }
.ah-en .kp > div { padding-left:14px; border-left:2px solid ${T.line}; }
.ah-en .kp small { display:block; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-en .kp b { display:block; margin-top:2px; font-size:30px; font-weight:300; color:#fff; font-variant-numeric:tabular-nums; }
.ah-en .kp i { display:block; font-style:normal; font-size:12px; font-weight:500; color:#c9cfdb; font-variant-numeric:tabular-nums; }
.ah-en .bar .hit { fill:transparent; cursor:default; }
.ah-en .bar:hover .hit { fill:rgba(255,255,255,.04); }
.ah-en .bar rect:not(.hit) { opacity:.55; transition:opacity .2s; }
.ah-en .bar.now rect:not(.hit), .ah-en .bar:hover rect:not(.hit) { opacity:.95; }
.ah-en .bar.now text { fill:${T.text}; }
/* boost time left, schedule day bars */
.ah-bt { margin-left:6px; color:${AMBER}; font-weight:600; font-variant-numeric:tabular-nums; }
.ah-sch .tp-r { margin-bottom:4px; }
.ah-day { margin-top:8px; }
.ah-day small { display:block; margin-bottom:4px; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-day.today small { color:${T.text}; }
.ah-day .bar { position:relative; height:10px; border-radius:5px; background:rgba(255,255,255,.05); overflow:visible; }
.ah-day .bar i, .ah-leg i { position:absolute; top:0; bottom:0; }
.ah-day .bar i:first-child { border-radius:5px 0 0 5px; }
.ah-day .bar i:nth-last-child(2) { border-radius:0 5px 5px 0; }
.ah-m2 { background:${T.accent}; opacity:.85; }
.ah-m1 { background:rgba(255,255,255,.22); }
.ah-day .bar u { position:absolute; top:-4px; bottom:-4px; width:2px; margin-left:-1px; border-radius:1px; background:#fff; box-shadow:0 0 6px rgba(255,255,255,.9); }
.ah-axis { display:flex; justify-content:space-between; margin-top:4px; font-size:9px; font-weight:600; letter-spacing:.06em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.ah-leg { display:flex; gap:16px; margin-top:8px; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.ah-leg span { display:inline-flex; align-items:center; gap:6px; }
.ah-leg i { position:static; display:inline-block; width:14px; height:6px; border-radius:3px; }
.ah-sch.dis .ah-day, .ah-sch.dis .ah-leg, .ah-sch.dis .ah-axis { opacity:.4; }
/* panel; alarm status dots = SECURITY (.sc-z / .sc-state): CSS only */
.ah-alarms .tp-r { min-height:26px; }
.ah-dot { width:8px; height:8px; border-radius:50%; flex:none; background:${T.accent}; box-shadow:0 0 6px rgba(${T.accentRGB},.6); }
.ah-dot.on { background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; animation:ahBlink 1.2s infinite; }
@keyframes ahBlink { 50% { opacity:.25; } }
/* alarm on an element: red name + blinking dot, alarm text under the value, red glow on the render */
.ah-l.al small, .ah-pt.al small { color:${T.alarm}; }
.ah-l small i, .ah-pt small i { display:inline-block; width:8px; height:8px; margin-right:6px; border-radius:50%; vertical-align:1px; background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; animation:ahBlink 1.2s infinite; }
.ah-l em, .ah-pt em { display:block; margin-top:3px; font-style:normal; font-size:10px; font-weight:600; letter-spacing:.12em; color:${T.alarm}; }
.ah-p.al > * { filter:drop-shadow(0 0 12px rgba(255,80,80,.55)); }
.ah-pop .ah-ar span { color:${T.text}; }
.ah-pop b.al { color:${T.alarm}; }
.ah-pop .tp-r .ah-dot { margin-right:2px; }
.ah-pn .tp-btns .bms-btn.on { background:${T.pill}; color:${T.pillText}; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // PARTS (renders); w = display width on the 1920 stage
  // -------------------------------------------------------------------
  // frame strips: file, frames, ms per loop, h / w of one frame
  const SPR = {
    fanA: ["fan_a_run.png", 10, 700, 173 / 180], fanB: ["fan_b_run.png", 10, 700, 173 / 180],
    pump: ["pump_on.png", 9, 700, 202 / 160],
  };
  const sprite = (k, w, run, cls = "ah-spr") => {
    const [f, n, t, a] = SPR[k];
    return `<div class="${cls}${run ? " run" : ""}" style="width:${w}px;height:${Math.round(w * a)}px;--n:${n};--t:${t}ms"><img src="${IMG}${f}" style="width:${n * w}px" alt=""></div>`;
  };

  function partHtml(p, s) {
    const w = p.w, img = (f) => `<img src="${IMG}${f}" width="${w}" alt="">`;
    switch (p.k) {
      case "damper": { // 10 frames: 01 open ... 10 closed
        const pct = s.off ? 0 : p.pos(s);
        return img(`damper_${String(Math.round(1 + ((100 - pct) / 100) * 9)).padStart(2, "0")}.png`);
      }
      case "filter": return img(`filter_${s[p.dirty] ? "dirty" : "clean"}.png`);
      case "heater": return img(`heater_water_${s.heater > 0 && !s.off ? "on" : "off"}.png`);
      case "fanA": case "fanB": return s.off ? img(`fan_${p.k === "fanA" ? "a" : "b"}_stop.png`) : sprite(p.k, w, true);
      case "rotor": return img(`exchanger_rotor_${s.off || !s.rotor ? "stop" : "run"}.png`);
      case "pump": return s.off || !s.pump ? img("pump_off.png") : sprite("pump", w, false); // static: first frame of the run strip
    }
    return "";
  }

  // -------------------------------------------------------------------
  // SCHEME
  // -------------------------------------------------------------------
  // arrow ribbon: pointed head on the flow side, V-notch at the tail
  function ductPath(d) {
    const h = H / 2, n = h * 0.85; // head / notch depth
    if (d.dir < 0) return `M${d.x0} ${d.y} L${d.x0 + n} ${d.y - h} L${d.x1} ${d.y - h} L${d.x1 - n} ${d.y} L${d.x1} ${d.y + h} L${d.x0 + n} ${d.y + h} Z`;
    return `M${d.x1} ${d.y} L${d.x1 - n} ${d.y - h} L${d.x0} ${d.y - h} L${d.x0 + n} ${d.y} L${d.x0} ${d.y + h} L${d.x1 - n} ${d.y + h} Z`;
  }
  // fade mask: chevrons fade in at the tail and fade out at the head of the duct.
  // FADE = share of the length on each end; FADE_CURVE = [position in the fade zone, opacity] (eased, dark ends)
  const FADE = 0.36;
  const FADE_CURVE = [[0, 0], [0.18, 0], [0.45, 0.12], [0.7, 0.45], [0.88, 0.82], [1, 1]];
  const fadeStops = () => {
    const a = FADE_CURVE.map(([p, o]) => [p * FADE, o]);
    const b = FADE_CURVE.slice().reverse().map(([p, o]) => [1 - p * FADE, o]);
    return a.concat(b).map(([p, o]) => `<stop offset="${p.toFixed(3)}" stop-color="#fff" stop-opacity="${o}"/>`).join("");
  };
  const fadeMask = (d) => `<linearGradient id="ahF_${d.id}" gradientUnits="userSpaceOnUse" x1="${d.x0}" y1="0" x2="${d.x1}" y2="0">
    ${fadeStops()}</linearGradient>
    <mask id="ahM_${d.id}" maskUnits="userSpaceOnUse" x="${d.x0}" y="${d.y - H}" width="${d.x1 - d.x0}" height="${2 * H}">
    <rect x="${d.x0}" y="${d.y - H}" width="${d.x1 - d.x0}" height="${2 * H}" fill="url(#ahF_${d.id})"/></mask>`;
  // chevron groups along a duct, inside its clip; the group slides one PERIOD per loop
  function chevrons(d) {
    const len = d.x1 - d.x0, ch = [], y0 = d.y - (56.71 * CK) / 2;
    for (let x = -PERIOD; x < len + PERIOD; x += PERIOD)
      for (let i = 0; i < GROUP; i++) {
        const cx = x + i * CW * CK;
        const t = d.dir > 0 ? `translate(${d.x0 + cx} ${y0}) scale(${CK})` : `translate(${d.x1 - cx} ${y0}) scale(${-CK} ${CK})`;
        const o = d.dir > 0 ? 0.3 + i * 0.23 : 0.3 + i * 0.23; // fading in along the flow
        ch.push(`<polygon points="${CHEV}" transform="${t}" opacity="${o.toFixed(2)}"/>`);
      }
    return `<g clip-path="url(#ahC_${d.id})" mask="url(#ahM_${d.id})"><g class="ah-chev"><g class="ah-run${d.dir < 0 ? " l" : ""}">${ch.join("")}</g></g></g>`;
  }

  const ICON = {
    // pressure: small gauge (stroke = currentColor)
    press: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M1.6 9.2A5 5 0 1 1 10.4 9.2"/><path d="M6 7.2L8.4 4.4"/><circle cx="6" cy="7.2" r=".7" fill="currentColor"/></svg>',
    // humidity drop = the CLIMATE tag drop (ICON_DROP in climate_v27.js)
    hum: '<svg viewBox="0 0 12 12"><path d="M6 1C6 1 2.2 5.4 2.2 7.8A3.8 3.8 0 0 0 9.8 7.8C9.8 5.4 6 1 6 1Z" fill="#6fd3ff"/></svg>',
    minus: '<svg viewBox="0 0 10 10"><path d="M1 5h8"/></svg>',
    plus: '<svg viewBox="0 0 10 10"><path d="M1 5h8M5 1v8"/></svg>',
    x: '<svg viewBox="0 0 14 14"><path d="M2 2 L12 12 M12 2 L2 12"/></svg>',
  };

  const U = { parts: [], labels: [], ports: [] };
  const at = (e, x, y) => (Object.assign(e.style, { left: x + "px", top: y + "px" }), e);

  // ----- schedule helpers -----
  const mins = (t) => { const [h, m] = t.split(":"); return +h * 60 + +m; };
  // day program -> segments [from, to, mode] over 0..1440 (before the first entry = the last mode)
  function schedSegs(prog) {
    const p = prog.map(([t, m]) => [mins(t), m]), out = [];
    if (p[0][0] > 0) out.push([0, p[0][0], p[p.length - 1][1]]);
    p.forEach(([a, m], i) => out.push([a, i + 1 < p.length ? p[i + 1][0] : 1440, m]));
    return out;
  }
  const schedGroup = (day) => Object.values(AH.schedule).find((g) => g.days.includes(day));
  // mode at a time (Date)
  function schedAt(d) {
    const m = d.getHours() * 60 + d.getMinutes(), g = schedGroup(d.getDay());
    return g ? schedSegs(g.prog).find(([a, b]) => m >= a && m < b)[2] : 2;
  }
  // next change from now: { t: "HH:MM", m: mode } (looks up to 7 days ahead)
  function schedNext() {
    const now = new Date(), cur = schedAt(now);
    for (let k = 1; k <= 7 * 96; k++) {
      const d = new Date(now.getTime() + k * 15 * 60000);
      d.setMinutes(Math.floor(d.getMinutes() / 15) * 15);
      const m = schedAt(d);
      if (m !== cur) return { t: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`, m };
    }
    return { t: "–", m: cur };
  }
  // boost: end time kept here (on LM: a status group with the minutes left would replace it)
  let boostEnd = null;
  const boostLeft = () => {
    const ms = Math.max(0, (boostEnd || Date.now()) - Date.now()), m = Math.floor(ms / 60000), sec = Math.floor((ms % 60000) / 1000);
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  function buildScheme(host) {
    const B = BMS.TECHNICAL.layout.svg;
    const box = el("div", "ah ah-sc", host);
    Object.assign(box.style, { left: B.x + "px", top: B.y - LIFT + "px", width: B.w + "px", height: B.h + "px" });
    U.box = box;
    box.insertAdjacentHTML("beforeend", `<svg width="${B.w}" height="${B.h}" viewBox="0 0 ${B.w} ${B.h}">
      <defs><linearGradient id="ahDuctG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,255,255,.10)"/><stop offset="1" stop-color="rgba(255,255,255,.05)"/></linearGradient>
      ${DUCTS.map((d) => `<clipPath id="ahC_${d.id}"><path d="${ductPath(d)}"/></clipPath>${fadeMask(d)}`).join("")}</defs>
      ${DUCTS.map((d) => `<path class="ah-duct" data-br="${d.br}" d="${ductPath(d)}"/>`).join("")}
      ${DUCTS.map(chevrons).join("")}</svg>`);
    PARTS.forEach((p) => {
      const e = at(el("div", "ah-p" + (p.flip ? " flip" : ""), box), p.x, p.y);
      e.dataset.br = p.br;
      U.parts.push({ p, e, key: "" });
      if (p.label) U.labels.push({ l: at(el("div", "ah-l", box), p.label[0], p.label[1]), a: p.label, id: p.id });
    });
    U.rl = el("div", "ah-l ah-rl", box);
    PORTS.forEach((pt) => {
      const e = at(el("div", "ah-pt" + (pt.a === "r" ? " r" : ""), box), pt.x, pt.y);
      e.dataset.br = pt.br;
      U.ports.push({ e, pt });
    });
    buildBottom(box);
    // branch hover + click (ducts, parts, ports)
    box.querySelectorAll("[data-br]").forEach((n) => {
      const br = n.dataset.br;
      n.addEventListener("mouseenter", () => hlBranch(br));
      n.addEventListener("mouseleave", () => hlBranch(null));
      n.addEventListener("click", (e) => { e.stopPropagation(); openPop(br, e); });
    });
  }
  // -------------------------------------------------------------------
  // CHARTS: supply / outdoor trend (24 h, right panel) + energy (under the scheme, no card)
  // Look = the TRENDS page (trends_v2.js): legend chips, grid .06, x ticks, dashed "now" line,
  // series with a glow, floating tip (time + rows). Own copy of the CSS: on LM trends_v2 is
  // not loaded (the built-in Trends page is used there).
  // -------------------------------------------------------------------
  const ENERGY = { x: -22, y: 712, w: 1137, h: 270, color: { rec: T.accent, heat: "#FFB070" } }; // box coordinates (box is lifted)
  const TREND = { color: { sup: T.accent, set: "#FFB070", out: "rgb(56,220,210)" } };
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  // nice axis (= TRENDS niceScale)
  function niceScale(lo, hi, n = 5) {
    if (hi - lo < 1e-6) { hi += 1; lo -= 1; }
    const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    const step = (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
    return { lo: Math.floor(lo / step) * step, hi: Math.ceil(hi / step) * step, step };
  }
  // seeded random (same curve all day, a new one tomorrow): history only, live values stay static
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };
  // trend history (demo): 24 h back from now, every 10 min. Supply follows the setpoint (schedule:
  // ECO = set − ecoDrop) with a lag + controller ripple and sensor noise; outdoor = day curve + clouds
  // + noise; both end on the live values.
  function trendData() {
    const D = AH.demo, N = 144, now = Date.now(), out = { t: [], sup: [], set: [], out: [] };
    const r = rng(Math.floor(now / 86400000));
    const oc = (h) => 13 + 5 * Math.sin(((h - 9) / 24) * 2 * Math.PI); // outdoor day curve
    let sv = null, cloud = 0, rip = 0;
    for (let i = 0; i <= N; i++) {
      const d = new Date(now - (N - i) * 10 * 60000), h = d.getHours() + d.getMinutes() / 60;
      const sp = schedAt(d) === 2 ? D.set : D.set - AH.ecoDrop;
      rip = rip * 0.6 + r() * 0.5;                                   // heater valve ripple
      sv = sv == null ? sp - 0.8 : sv + (sp - 0.6 - sv) * 0.16 + rip * 0.35 + r() * 0.18;
      cloud = cloud * 0.85 + r() * 0.6;                              // slow clouds / wind
      out.t.push(d); out.sup.push(sv); out.set.push(sp); out.out.push(oc(h) + cloud + r() * 0.25);
    }
    const dn = new Date(now), dOut = D.tOut - out.out[N], dSup = D.tSup - out.sup[N]; // end on the live values
    out.sup = out.sup.map((v, i) => v + dSup * (i / N));
    out.out = out.out.map((v, i) => v + dOut * (i / N) * 0.5 + (D.tOut - oc(dn.getHours() + dn.getMinutes() / 60)) * 0.5);
    out.out[N] = D.tOut;
    return out;
  }
  const TRS = [["sup", "Supply air"], ["set", "Setpoint"], ["out", "Outdoor air"]];
  function trendSvg(d, W, H) {
    const L = 36, R = 6, top = 8, bot = 24, n = d.t.length - 1;
    const sc = niceScale(Math.min(...d.sup, ...d.set, ...d.out), Math.max(...d.sup, ...d.set, ...d.out), 4);
    const x = (i) => L + (i / n) * (W - L - R), y = (v) => H - bot - ((v - sc.lo) / (sc.hi - sc.lo)) * (H - bot - top);
    let h = "";
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.step) h += `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="rgba(255,255,255,.06)"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}°</text>`;
    d.t.forEach((t, i) => { if (i < n - 6 && t.getMinutes() === 0 && t.getHours() % 6 === 0) h += `<line x1="${x(i)}" y1="${top}" x2="${x(i)}" y2="${H - bot}" stroke="rgba(255,255,255,.04)"/><text x="${x(i)}" y="${H - 6}" text-anchor="middle">${hhmm(t)}</text>`; });
    h += `<line x1="${x(n)}" y1="${top}" x2="${x(n)}" y2="${H - bot}" stroke="rgba(255,255,255,.3)" stroke-dasharray="3 4"/><text x="${x(n)}" y="${H - 6}" text-anchor="end">NOW</text>`;
    const pts = (a) => a.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L");
    const C = TREND.color;
    h += `<path d="M${pts(d.out)}" fill="none" stroke="${C.out}" stroke-width="2" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px ${C.out})"/>`;
    const step = (a) => a.map((v, i) => (i ? `H${x(i).toFixed(1)}V${y(v).toFixed(1)}` : `M${x(0).toFixed(1)} ${y(v).toFixed(1)}`)).join(""); // setpoint = steps
    h += `<path d="${step(d.set)}" fill="none" stroke="${C.set}" stroke-width="1.6" stroke-dasharray="5 4" stroke-linejoin="round" opacity=".9"/>`;
    h += `<path d="M${pts(d.sup)}" fill="none" stroke="${C.sup}" stroke-width="2" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px ${C.sup})"/>`;
    h += `<line class="cross" y1="${top}" y2="${H - bot}" stroke="rgba(255,255,255,.35)" style="display:none"/>`;
    TREND.g = { x, L, R, W, n };
    return `<svg viewBox="0 0 ${W} ${H}">${h}</svg>`;
  }
  // floating tip (= .t2-tip): header + rows [colour, name, value]
  function tipAt(tip, plot, px, head, rows) {
    tip.innerHTML = `<small>${head}</small>` + rows.map(([c, nm, v]) => `<div><i style="background:${c}"></i>${nm}<b>${v}</b></div>`).join("");
    tip.style.display = "block";
    tip.style.left = Math.max(4, Math.min(px + 16, plot.clientWidth - tip.offsetWidth - 4)) + "px";
    tip.style.top = "6px";
  }
  U.draw = []; // charts are drawn once the page is visible (sizes known)
  // trend card in the right panel
  function buildTrend(card) {
    U.td = trendData();
    card.innerHTML = `<h4>SUPPLY AIR <em>LAST 24 H</em></h4>
      <div class="ah-legend">${TRS.map(([k, nm]) => `<span><i style="background:${TREND.color[k]}"></i>${nm}</span>`).join("")}</div>
      <div class="ah-plot"><div class="ah-tip"></div></div>`;
    const plot = card.querySelector(".ah-plot"), tip = plot.querySelector(".ah-tip");
    U.draw.push(() => {
      plot.insertAdjacentHTML("afterbegin", trendSvg(U.td, plot.clientWidth, plot.clientHeight));
      const cross = plot.querySelector(".cross"), g = TREND.g;
      plot.addEventListener("mousemove", (e) => {
        const r = plot.getBoundingClientRect(), k = r.width / (plot.clientWidth || r.width), px = (e.clientX - r.left) / k;
        if (px < g.L || px > g.W - g.R) return;
        const i = Math.round(((px - g.L) / (g.W - g.L - g.R)) * g.n), d = U.td;
        cross.setAttribute("x1", g.x(i)); cross.setAttribute("x2", g.x(i)); cross.style.display = "";
        tipAt(tip, plot, px, i === g.n ? "NOW" : hhmm(d.t[i]), TRS.map(([key, nm]) => [TREND.color[key], nm, f1(d[key][i]) + " °C"]));
      });
      plot.addEventListener("mouseleave", () => { tip.style.display = "none"; cross.style.display = "none"; });
    });
  }
  // energy under the scheme (no card): KPIs now / today (left) + 7 days bars recovered vs heater (right)
  function buildBottom(box) {
    const en = at(el("div", "ah-en", box), ENERGY.x, ENERGY.y);
    Object.assign(en.style, { width: ENERGY.w + "px", height: ENERGY.h + "px" });
    const E = AH.energy, C = ENERGY.color;
    en.innerHTML = `<div class="hd"><b>ENERGY</b></div>
      <div class="row">
        <div class="kp">
          <div><small>HEAT RECOVERED</small><b data-ek="rec" style="color:${C.rec}"></b><i>${f1(E.rec)} kWh today</i></div>
          <div><small>HEATER</small><b data-ek="heat" style="color:${C.heat}"></b><i>${f1(E.heat)} kWh today</i></div>
          <div><small>FANS</small><b data-ek="fan"></b><i>${f1(E.fans)} kWh today</i></div>
        </div>
        <div class="ch">
          <div class="ah-legend"><span><i style="background:${C.rec}"></i>Heat recovered</span><span><i style="background:${C.heat}"></i>Heater</span><em>kWh · LAST 7 DAYS</em></div>
          <div class="ah-plot"><div class="ah-tip"></div></div>
        </div>
      </div>`;
    U.en = en;
    const eplot = en.querySelector(".ah-plot"), etip = eplot.querySelector(".ah-tip");
    U.draw.push(() => {
      const W = eplot.clientWidth, H = eplot.clientHeight, L = 30, R = 4, top = 6, bot = 22;
      const sc = niceScale(0, Math.max(...E.weekRec, ...E.weekHeat), 3), n = E.weekRec.length, slot = (W - L - R) / n;
      const y = (v) => H - bot - (v / sc.hi) * (H - bot - top);
      const DN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
      const day = (i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return d; };
      let h = "";
      for (let v = 0; v <= sc.hi + 1e-9; v += sc.step) h += `<line x1="${L}" y1="${y(v)}" x2="${W - R}" y2="${y(v)}" stroke="rgba(255,255,255,${v ? ".06" : ".18"})"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
      E.weekRec.forEach((v, i) => {
        const x0 = L + i * slot, bw = Math.min(26, slot * 0.3), hv = E.weekHeat[i], now = i === n - 1, cx = x0 + slot / 2;
        h += `<g class="bar${now ? " now" : ""}" data-i="${i}"><rect class="hit" x="${x0}" y="${top}" width="${slot}" height="${H - bot - top}"/>
          <rect x="${(cx - bw - 2).toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(v)).toFixed(1)}" rx="2" fill="${C.rec}"/>
          <rect x="${(cx + 2).toFixed(1)}" y="${y(hv).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(0) - y(hv)).toFixed(1)}" rx="2" fill="${C.heat}"/>
          <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle">${now ? "TODAY" : DN[day(i).getDay()]}</text></g>`;
      });
      eplot.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 ${W} ${H}">${h}</svg>`);
      eplot.querySelectorAll(".bar").forEach((b) => {
        b.addEventListener("mouseenter", () => {
          const i = +b.dataset.i, d = day(i), px = L + (i + 0.5) * slot;
          tipAt(etip, eplot, px, i === n - 1 ? "TODAY · SO FAR" : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).toUpperCase(),
            [[C.rec, "Heat recovered", f1(E.weekRec[i]) + " kWh"], [C.heat, "Heater", f1(E.weekHeat[i]) + " kWh"]]);
        });
        b.addEventListener("mouseleave", () => (etip.style.display = "none"));
      });
    });
  }
  function renderBottom(s) {
    if (!U.en) return;
    if (U.draw && U.box.offsetWidth && U.en.querySelector(".ah-plot").clientWidth) { U.draw.forEach((f) => f()); U.draw = null; }
    const q = (k) => U.en.querySelector(`[data-ek="${k}"]`);
    q("rec").textContent = s.off ? "0.0 kW" : f1(s.recKw) + " kW";
    q("heat").textContent = s.off || !s.heater ? "0.0 kW" : f1(s.heatKw) + " kW";
    q("fan").textContent = s.off ? "0 W" : fp(s.fanW) + " W";
  }

  function hlBranch(br) {
    U.box.querySelectorAll(".ah-duct, .ah-p").forEach((d) => d.classList.toggle("hl", !!br && d.dataset.br === br));
  }

  // -------------------------------------------------------------------
  // BRANCH POPOVERS (style = the POOL cover popover: tp ir-dp tp-cvp)
  //   supply  = outdoor -> intake damper -> filter -> rotor -> heater + pump -> supply fan -> house
  //   extract = house -> filter -> extract fan -> rotor
  //   exhaust = rotor -> exhaust damper -> out
  //   rotor   = rotary heat exchanger
  // rows: [label, value, class] ; ["#", title] = section
  // -------------------------------------------------------------------
  const air = (s, t, h, p, u) => `${f1(s[t])} °C · ${fp(s[h])} %` + (p ? ` · ${fp(p)} ${u}` : "");
  const onOff = (s, v) => (s.off || !v ? ["OFF", "dim"] : [fp(v) + " %", ""]);
  const filt = (v) => (v ? ["DIRTY", "warn"] : ["CLEAR", ""]);
  // heat recovery efficiency (temperature, extract side) = (extract - exhaust) / (extract - outdoor)
  const eff = (s) => { const d = s.tExt - s.tOut; return s.off || Math.abs(d) < 0.5 ? null : Math.max(0, Math.min(100, ((s.tExt - s.tExh) / d) * 100)); };
  // alarms: active alarm names at an element id; branch of an element id
  const alarmsAt = (id) => AH.alarms.filter(([, ga, at]) => at === id && num(ga)).map(([n]) => n);
  const brOf = (id) => { const e = PARTS.find((p) => p.id === id) || PORTS.find((p) => p.id === id); return e ? e.br : null; };
  const BRANCHES = {
    supply: { name: "Supply air", sub: "OUTDOOR → HOUSE", run: (s) => !s.off && s.supFan > 0, rows: (s) => [
      ["#", "AIR"],
      ["Outdoor air", air(s, "tOut", "hOut", s.pOut, "hPa")],
      ["Supply air", air(s, "tSup", "hSup", s.off ? 0 : s.pSup, "Pa")],
      ["Setpoint", f1(s.set) + " °C"],
      ["#", "EQUIPMENT"],
      ["Intake damper", ...(s.off || !s.inDamper ? ["CLOSED", "dim"] : ["OPEN " + fp(s.inDamper) + " %", ""])],
      ["Intake filter", ...filt(s.filterSup)],
      ["Heat recovery", ...onOff(s, s.rotor)],
      ["Heater", ...onOff(s, s.heater)],
      ["Heater pump", ...onOff(s, s.pump)],
      ["Supply fan", ...onOff(s, s.supFan)],
    ] },
    extract: { name: "Extract air", sub: "HOUSE → EXCHANGER", run: (s) => !s.off && s.extFan > 0, rows: (s) => [
      ["#", "AIR"],
      ["Extract air", air(s, "tExt", "hExt", s.off ? 0 : s.pExt, "Pa")],
      ["#", "EQUIPMENT"],
      ["Extract filter", ...filt(s.filterExt)],
      ["Extract fan", ...onOff(s, s.extFan)],
      ["Heat recovery", ...onOff(s, s.rotor)],
    ] },
    exhaust: { name: "Exhaust air", sub: "EXCHANGER → OUTSIDE", run: (s) => !s.off && s.exhDamper > 0, rows: (s) => [
      ["#", "AIR"],
      ["Exhaust air", air(s, "tExh", "hExh")],
      ["Heat recovered", s.off ? "–" : `${f1(s.tExt)} → ${f1(s.tExh)} °C`],
      ["#", "EQUIPMENT"],
      ["Exhaust damper", ...(s.off || !s.exhDamper ? ["CLOSED", "dim"] : ["OPEN " + fp(s.exhDamper) + " %", ""])],
    ] },
    rotor: { name: "Heat exchanger", sub: "ROTARY", run: (s) => !s.off && s.rotor > 0, rows: (s) => {
      const e = eff(s);
      return [
        ["Rotor speed", ...onOff(s, s.rotor)],
        ["Efficiency", e == null ? "–" : fp(Math.round(e)) + " %"],
        ["#", "TEMPERATURES"],
        ["Outdoor → supply side", `${f1(s.tOut)} → ${e == null ? "–" : f1(s.tOut + (e / 100) * (s.tExt - s.tOut))} °C`],
        ["Extract → exhaust", `${f1(s.tExt)} → ${f1(s.tExh)} °C`],
      ];
    } },
  };

  let pop = null;
  function openPop(br, e) {
    const same = pop && pop.br === br;
    closePop();
    if (same) return; // second click on the same branch closes it
    const B = BRANCHES[br], host = BMS.planEl(AH.page.plan);
    const r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const p = el("div", "tp ir-dp tp-cvp ah-pop", host,
      `<div class="hd"><b>${B.name}</b><div class="ib x" title="Close">${ICON.x}</div></div>
       <div class="sub" data-ps></div><div data-pb></div>`);
    p.addEventListener("click", (ev) => ev.stopPropagation());
    p.querySelector(".x").onclick = closePop;
    pop = { br, p };
    renderPop(state());
    const Wd = p.offsetWidth, Hd = p.offsetHeight;
    p.style.left = Math.max(20, Math.min(1900 - Wd, x - Wd / 2)) + "px";
    p.style.top = (y - Hd - 18 > 20 ? y - Hd - 18 : Math.min(1060 - Hd, y + 18)) + "px";
  }
  function renderPop(s) {
    if (!pop) return;
    const B = BRANCHES[pop.br], run = B.run(s);
    pop.p.querySelector("[data-ps]").innerHTML = `${B.sub} · <em class="${run ? "on" : ""}">${run ? "RUNNING" : "STOPPED"}</em>`;
    pop.p.querySelector("[data-pb]").innerHTML = B.rows(s).map(([l, v, c]) =>
      l === "#" ? `<div class="tp-sec">${v}</div>` : `<div class="tp-r"><span>${l}</span><b class="${c || ""}">${v}</b></div>`).join("") +
      // alarms of this branch (elements of the branch)
      `<div class="tp-sec">ALARMS</div>` + (() => {
        const a = AH.alarms.filter(([, ga, at]) => num(ga) && brOf(at) === pop.br);
        return a.length ? a.map(([n]) => `<div class="tp-r ah-ar"><i class="ah-dot on"></i><span>${n}</span><b class="al">ACTIVE</b></div>`).join("")
          : `<div class="tp-r"><i class="ah-dot"></i><span>No active alarms</span><b class="dim">OK</b></div>`;
      })();
  }
  function closePop() {
    if (!pop) return;
    pop.p.remove();
    pop = null;
  }
  document.addEventListener("click", closePop);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closePop(); });
  const onPlan = () => { closePop(); setTimeout(render, 50); }; // + draw the charts once the page is shown
  document.body ? document.body.addEventListener("showplan", onPlan) : document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", onPlan));
  if (window.jQuery) window.jQuery(document).ready(() => window.jQuery("body").on("showplan", onPlan));

  function renderScheme(s) {
    U.box.classList.toggle("ah-off", s.off);
    U.box.classList.toggle("ah-eco", !s.off && s.mode === 1 && !s.boost);
    U.box.classList.toggle("ah-boost", !s.off && !!s.boost);
    U.parts.forEach((u) => {
      const html = partHtml(u.p, s);
      if (html !== u.key) { u.e.innerHTML = html; u.key = html; }
      u.e.classList.toggle("glow", u.p.k === "heater" && !s.off && s.heater > 0);
      u.e.classList.toggle("al", alarmsAt(u.p.id).length > 0);
    });
    U.labels.forEach(({ l, a, id }) => {
      const al = alarmsAt(id);
      const v = a[3](s);
      l.classList.toggle("al", al.length > 0);
      l.innerHTML = `<small>${al.length ? "<i></i>" : ""}${a[2]}</small><b class="${/DIRTY/.test(v) ? "warn" : /OFF|CLOSED/.test(v) ? "dim" : ""}">${v}</b>` +
        (al.length ? `<em>${al.length > 1 ? al.length + " ALARMS" : al[0].toUpperCase()}</em>` : "");
    });
    U.rl.innerHTML = `<small>EXCHANGER</small><b class="${s.off ? "dim" : ""}">${s.off ? "OFF" : fp(s.rotor) + "%"}</b>`;
    U.ports.forEach(({ e, pt }) => {
      const pv = pt.duct && s.off ? 0 : num(G[pt.p]);
      const al = alarmsAt(pt.id);
      e.classList.toggle("al", al.length > 0);
      e.innerHTML = `<small>${al.length ? "<i></i>" : ""}${pt.n}</small><div class="t">${f1(s[pt.t])}<u>°C</u></div>` +
        `<div class="h"><span>${ICON.hum}${fp(s[pt.h])} %</span><span>${ICON.press}${fp(pv)} ${pt.u}</span></div>` +
        (al.length ? `<em>${al.length > 1 ? al.length + " ALARMS" : al[0].toUpperCase()}</em>` : "");
    });
  }

  // -------------------------------------------------------------------
  // PANEL
  // -------------------------------------------------------------------
  function buildPanel(host) {
    const PL = BMS.TECHNICAL.layout.panel;
    const pb = el("div", "bms-ui tp-panel ah-pn", host);
    Object.assign(pb.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    U.pn = pb;
    el("div", "bms-ph", pb, `<h2>VENTILATION</h2>`);
    const p = el("div", "bms-list", pb);

    // 1. mode
    // a mode button = manual: the scheduler goes off (as HEATING)
    U.mode = el("div", "bms-card tp-c", p,
      `<h4>MODE <em data-ms></em></h4>
       <div class="tp-btns" style="margin:0">${AH.modes.map((m, i) => `<button class="bms-btn" data-m="${i}">${m}</button>`).join("")}</div>
       <div class="tp-r tp-tg" style="margin-top:10px"><span>Boost · ${AH.boostMin} min <b class="ah-bt" data-bt></b></span><div class="tp-sw" data-boost></div></div>`);
    U.mode.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { if (num(G.sched)) BMS.write(G.sched, 0); BMS.write(G.mode, +b.dataset.m); }));
    U.mode.querySelector("[data-boost]").onclick = () => { if (num(G.mode)) BMS.write(G.boost, num(G.boost) ? 0 : 1); };

    // 1b. weekly schedule: a day bar per day group (COMFORT / ECO), now marker on today
    U.sch = el("div", "bms-card tp-c ah-sch", p,
      `<h4>SCHEDULE <em data-sn></em></h4>
       <div class="tp-r tp-tg" style="border-top:0"><span>Scheduler</span><div class="tp-sw" data-sched></div></div>` +
      Object.keys(AH.schedule).map((k) => { const g = AH.schedule[k];
        return `<div class="ah-day" data-day="${k}"><small>${g.name}</small><div class="bar">${schedSegs(g.prog).map(([a, b, m]) =>
          `<i class="ah-m${m}" style="left:${(a / 1440) * 100}%;width:${((b - a) / 1440) * 100}%"></i>`).join("")}<u data-now></u></div></div>`; }).join("") +
      `<div class="ah-axis"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
       <div class="ah-leg"><span><i class="ah-m2"></i>COMFORT</span><span><i class="ah-m1"></i>ECO</span></div>`);
    U.sch.querySelector("[data-sched]").onclick = () => BMS.write(G.sched, num(G.sched) ? 0 : 1);

    // 2. setpoint (the CLIMATE gauge)
    U.temp = el("div", "bms-card tp-c tp-main", p, `<h4>SETPOINT</h4>`);
    if (BMS.climateGauge) {
      const R = AH.setRange;
      U.gauge = BMS.climateGauge({ min: R.min, max: R.max, step: R.step, heatOnly: true, small: true, write: (v) => BMS.write(G.set, v), label: () => "" });
      U.temp.appendChild(U.gauge.el);
    }
    p.insertBefore(U.temp, U.sch); // order: MODE, SETPOINT, SCHEDULE

    // 3. supply air trend (24 h) - order: MODE, SETPOINT, TREND, SCHEDULE
    // (filters + alarms: on the scheme elements and in the branch popovers, no cards)
    U.trc = el("div", "bms-card tp-c ah-tr", p);
    p.insertBefore(U.trc, U.sch);
    buildTrend(U.trc);
  }

  function renderPanel(s) {
    const q = (sel) => U.pn.querySelector(sel);
    U.mode.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === s.mode));
    const ms = q("[data-ms]");
    ms.textContent = s.off ? "STOPPED" : s.boost ? "BOOST" : s.sched ? "AUTO" : "MANUAL";
    ms.className = s.boost && !s.off ? "warn" : "";
    // boost: switch + time left
    const bs = q("[data-boost]");
    bs.classList.toggle("on", !!s.boost && !s.off);
    bs.style.opacity = s.off ? 0.35 : 1;
    q("[data-bt]").textContent = s.boost && !s.off ? boostLeft() : "";
    // schedule
    q("[data-sched]").classList.toggle("on", !!s.sched);
    const nx = schedNext();
    q("[data-sn]").textContent = s.sched ? `NEXT ${AH.modes[nx.m]} ${nx.t}` : "OFF";
    const d = new Date(), today = d.getDay(), m = d.getHours() * 60 + d.getMinutes();
    U.sch.classList.toggle("dis", !s.sched);
    Object.keys(AH.schedule).forEach((k) => {
      const row = U.sch.querySelector(`[data-day="${k}"]`), on = AH.schedule[k].days.includes(today);
      row.classList.toggle("today", on);
      const u = row.querySelector("[data-now]");
      u.style.display = on ? "block" : "none";
      u.style.left = (m / 1440) * 100 + "%";
    });
    if (U.gauge) U.gauge.update({ set: s.set, act: s.tSup, reg: !s.off, demand: !s.off && s.heater > 0 ? "heat" : null });
  }

  // -------------------------------------------------------------------
  // SIM (stand only): static demo values; fans + dampers follow the mode
  // -------------------------------------------------------------------
  function state() {
    const s = {};
    Object.keys(G).forEach((k) => (s[k] = num(G[k])));
    s.off = s.mode === 0;
    return s;
  }
  function simInit() {
    const S = window.SIM;
    Object.keys(AH.demo).forEach((k) => S.values[G[k]] == null && S.set(G[k], AH.demo[k]));
    AH.alarms.forEach(([, ga]) => S.values[ga] == null && S.set(ga, 0));
    // fans / dampers / pressures / power / flow follow the mode; BOOST = boostRow
    const ROW = [G.supFan, G.extFan, G.exhDamper, G.inDamper, G.pSup, G.pExt, G.fanW, G.flow];
    const apply = () => {
      const mode = num(G.mode), v = mode && num(G.boost) ? AH.boostRow : AH.perMode[mode];
      if (v) ROW.forEach((ga, i) => S.values[ga] !== v[i] && S.set(ga, v[i]));
    };
    BMS.listen(G.mode, () => { if (!num(G.mode) && num(G.boost)) S.set(G.boost, 0); apply(); });
    BMS.listen(G.boost, apply);
    // scheduler: switches the mode on the program (checked every 30 s)
    const tick = () => { if (num(G.sched) && num(G.mode) !== schedAt(new Date())) S.set(G.mode, schedAt(new Date())); };
    BMS.listen(G.sched, tick);
    setInterval(tick, 30000);
    // boost ends after boostMin
    setInterval(() => { if (num(G.boost) && boostEnd && Date.now() >= boostEnd) S.set(G.boost, 0); }, 1000);
  }

  let rt = 0;
  const render = () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(() => { const s = state(); renderScheme(s); renderPanel(s); renderPop(s); renderBottom(s); }); };

  function init() {
    const host = BMS.planEl(AH.page.plan);
    if (!host || host.querySelector(".ah-pn")) return;
    css();
    if (window.SIM) simInit();
    buildScheme(host);
    buildPanel(host);
    Object.values(G).concat(AH.alarms.map((a) => a[1])).forEach((ga) => BMS.listen(ga, render));
    // boost countdown (display): starts when the boost group turns on
    BMS.listen(G.boost, () => { boostEnd = num(G.boost) ? boostEnd || Date.now() + AH.boostMin * 60000 : null; });
    setInterval(() => { if (boostEnd) render(); }, 1000);
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
