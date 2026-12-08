"use strict";
// =====================================================================
// AHU v3 — air handling unit, page AHU (ventilation) of the TECHNICAL tab, first sub-tab (plan 73); loaded by index.html
//   v3: MODE + SETPOINT merged into one compact card (no gauge ring): supply air + flame, SET − / +,
//       range bar in the CLIMATE heating colours, status line, BOOST. Rest = v2.
//       v3.1: setpoint slider draggable + scale (1° ticks), warm glow on the card while heating;
//       SUPPLY AIR trend = the IRRIGATION soil-moisture widget (fixed viewBox, dot legend with values,
//       hover highlights a line); energy = KPIs only (no chart); schedule ECO in white.
//       v3.2: water coil = heater or COOLER: SET below supply air -> cooling (snowflake, TECHNICAL blue,
//       coil render tinted blue, COOLER in the scheme / popover / energy); summer demo, outdoor = the
//       weather station 7/1/1 (23.5 °C, the same on every page).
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
//       weekly SCHEDULE; under the scheme: ENERGY (no card) - now / today
//   Parts = the 3D renders from technical/img/ahu (tools/ahu_images_v1.ps1).
// Needs bms_demo_v12.js and technical_v8.js (loaded before this file).
// DEMO: static values from AH.demo; only what the user switches changes (mode, setpoint).
// =====================================================================
(function () {
  const BMS = window.BMS;
  if (!BMS || !BMS.TECHNICAL) return;
  const T = BMS.THEME;
  const AMBER = "#ffa93c";
  const ECO = "#e9edf5"; // ECO mode (schedule): white (TRENDS palette), not grey (grey = off)
  const IMG = "technical/img/ahu/";

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const AH = (BMS.AHU = {
    page: { id: "AHU", name: "AHU", plan: 73 }, // first TECHNICAL sub-tab (shown on the first visit)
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
      heater: "14/5/1",    // coil valve % (water coil, change-over: heater in winter, cooler in summer)
      pump: "14/5/2",      // coil pump %
      filterSup: "14/6/1", // 1 = supply (intake) filter dirty
      filterExt: "14/6/2", // 1 = extract filter dirty
      sched: "14/1/2",     // 1 = weekly scheduler switches the mode (a mode button = manual, scheduler off)
      boost: "14/1/3",     // 1 = BOOST (fans to max for boostMin minutes, then back)
      flow: "14/7/1",      // supply air flow m³/h
      recKw: "14/7/2",     // heat recovered now kW
      heatKw: "14/7/3",    // coil power now kW (heating or cooling)
      fanW: "14/7/4",      // both fans W
    },
    boostMin: 30,
    // weekly schedule: [from, mode] (mode until the next entry; the last one runs past midnight)
    schedule: {
      week: { name: "MON – FRI", days: [1, 2, 3, 4, 5], prog: [["06:00", 2], ["08:30", 1], ["16:00", 2], ["22:30", 1]] },
      weekend: { name: "SAT – SUN", days: [6, 0], prog: [["08:00", 2], ["23:00", 1]] },
    },
    ecoDrop: 2.5, // ECO setpoint = COMFORT setpoint − ecoDrop when heating, + ecoDrop when cooling (trend history)
    // energy today (kWh) - demo values
    energy: { rec: 0.4, heat: 2.1, fans: 1.3 }, // heat = coil (heater / cooler) kWh today
    // one outdoor temperature for the whole demo: the AHU outdoor sensor follows the weather station
    // group in the stand (on LM the AHU keeps its own sensor tOut)
    outdoorFrom: "7/1/1",
    // coil kind: heat when SET > supply air + dead, cool when SET < supply air − dead (as CLIMATE autoKind)
    dead: 0.2,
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
    // demo: per mode [supply fan, extract fan, exhaust damper, intake damper, supply Pa, extract Pa, fans W, flow m³/h,
    //   coil %, coil kW, recovered kW]. Summer demo (outdoor 23.5 °C): the coil cools; more air = more cooling,
    //   outdoor ≈ extract air -> the rotor recovers almost nothing
    perMode: { 1: [55, 50, 60, 45, 95, 80, 34, 250, 20, 0.15, 0.03], 2: [100, 100, 90, 65, 260, 210, 86, 450, 35, 0.3, 0.05] },
    boostRow: [100, 100, 100, 100, 330, 270, 140, 560, 55, 0.45, 0.06],
    demo: { mode: 2, supFan: 100, extFan: 100, exhDamper: 90, inDamper: 65, tOut: 23.5, hOut: 48, tSup: 21.6, hSup: 52,
      tExt: 23.2, hExt: 45, tExh: 23.4, hExh: 47, pOut: 1013, pSup: 260, pExt: 210, set: 21, rotor: 97, heater: 35, pump: 60, filterSup: 0, filterExt: 0,
      sched: 1, boost: 0, flow: 450, recKw: 0.05, heatKw: 0.3, fanW: 86 },
  });
  const G = AH.ga;

  // add the page as the FIRST TECHNICAL sub-tab (the core builds the tabs on DOMContentLoaded; a section
  // opens on its first page): AHU, HEATING, IRRIGATION, POOL
  const sec = BMS.NAV.sections.find((s) => s.id === "technical");
  if (sec && !sec.floors.some((f) => f.plan === AH.page.plan)) sec.floors.unshift({ ...AH.page }); // first = default page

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
  const coilName = (s) => (s.cool ? "Cooler" : "Heater"); // water coil: heater in winter, cooler in summer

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
    { id: "heater", k: "heater", br: "supply", x: 840.7, y: BOT, w: 80, label: [800.8, 456, (s) => coilName(s).toUpperCase(), (s) => (s.off || !s.heater ? "OFF" : fp(s.heater) + "%")] },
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
/* popover air rows: a column of values with the port icons (temperature, humidity drop, pressure gauge) */
.ah-pop { width:380px; }
.ah-pop .ah-air { align-items:flex-start; padding-top:8px; padding-bottom:8px; }
.ah-pop .ah-air > span { padding-top:2px; }
.ah-pop .ah-air .v { margin-left:auto; display:flex; flex-direction:column; align-items:flex-end; gap:5px; }
.ah-pop .ah-air .v i { display:inline-flex; align-items:center; gap:7px; font-style:normal; font-size:14px; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.ah-pop .ah-air .v i svg { width:15px; height:15px; flex:none; color:${T.dim}; }
.ah-pop .ah-air .v i:first-child { font-size:18px; font-weight:500; }
.ah-pop .ah-air .v i + i + i svg { color:#9cc4ff; }
/* chevron speed follows the mode: ECO slower, BOOST faster */
.ah-eco .ah-run { animation-duration:3.6s; }
.ah-boost .ah-run { animation-duration:1.3s; }
/* energy under the scheme (no card) + trend card in the panel; charts = the TRENDS page (.t2-legend / .t2-plot / .t2-tip) */
.ah-en { position:absolute; padding:6px 0 0; }
.ah-en .hd b { font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
/* minimal legend (= IRRIGATION .ir-sl dots): dot + name, no chips */
/* SUPPLY AIR trend = IRRIGATION soil-moisture widget (.ir-soil / .ir-tip / .ir-sl), own class names */
.ah-plt { position:relative; }
.ah-tr svg, .ah-sch svg { display:block; width:100%; height:auto; overflow:visible; font-family:${T.font}; }
.ah-tr .gl, .ah-sch .gl { stroke:rgba(255,255,255,.06); stroke-width:1; }
.ah-tr .gv, .ah-sch .gv { stroke:rgba(255,255,255,.04); stroke-width:1; }
.ah-tr .now, .ah-sch .now { stroke:rgba(255,255,255,.3); stroke-width:1; stroke-dasharray:3 4; }
.ah-tr .ax, .ah-sch .ax { font-size:10px; fill:${T.dim}; font-variant-numeric:tabular-nums; }
.ah-sch .ax.td { fill:${T.text}; }
.ah-tr .ln { fill:none; stroke-width:2; stroke-linejoin:round; transition:opacity .2s; }
.ah-tr.hl .ln { opacity:.2; }
.ah-tr.hl .ln.sel { opacity:1; }
.ah-tr .hit, .ah-sch .hit { fill:transparent; cursor:crosshair; }
.ah-tr .cross, .ah-sch .cross { stroke:rgba(255,255,255,.35); stroke-width:1; pointer-events:none; }
.ah-tip2 { position:absolute; top:4px; z-index:3; display:none; pointer-events:none; padding:8px 12px; border-radius:12px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; font-size:11px; white-space:nowrap; }
.ah-tip2 small { display:block; margin-bottom:4px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.ah-tip2 div { display:flex; align-items:center; gap:7px; line-height:1.7; color:#c9cfdb; }
.ah-tip2 i { width:8px; height:8px; border-radius:50%; flex:none; }
.ah-tip2 b { margin-left:auto; padding-left:14px; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.ah-sl { display:grid; grid-template-columns:1fr 1fr; gap:2px 16px; margin-top:6px; }
.ah-sl > div { display:flex; align-items:center; gap:8px; min-height:24px; font-size:12px; color:#c9cfdb; border-radius:6px; padding:0 4px; cursor:default; }
.ah-sl > div.sel { background:rgba(255,255,255,.05); }
.ah-sl i { flex:none; width:8px; height:8px; border-radius:50%; }
.ah-sl span { flex:1; white-space:nowrap; }
.ah-sl b { font-size:12px; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.ah-en .kp { display:flex; gap:56px; margin-top:12px; }
.ah-en .kp > div { flex:none; width:210px; padding-left:14px; border-left:2px solid ${T.line}; white-space:nowrap; } /* fixed width: HEAT / COOLING RECOVERED do not move the next KPI */
.ah-en .kp small { display:block; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-en .kp b { display:block; margin-top:2px; font-size:30px; font-weight:300; color:#fff; font-variant-numeric:tabular-nums; }
.ah-en .kp i { display:block; font-style:normal; font-size:12px; font-weight:500; color:#c9cfdb; font-variant-numeric:tabular-nums; }
/* boost time left, schedule day bars */
.ah-bt { margin-left:6px; color:${AMBER}; font-weight:600; font-variant-numeric:tabular-nums; }
.ah-sch.dis .ah-plt, .ah-sch.dis .ah-sl { opacity:.4; }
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
/* v3: compact thermostat (MODE + SETPOINT card) = the CLIMATE gauge, straight: kinds heat / cool / hold / off
   (heat when SET > supply air + 0.2 °C, cool when SET < supply air − 0.2 °C, as climate autoKind) */
.ah-th { display:flex; align-items:center; gap:14px; margin-top:22px; }
.ah-th .fl { flex:none; width:30px; height:30px; color:${T.dim}; transition:color .3s, filter .3s; }
.ah-th .fl svg { display:block; width:100%; height:100%; }
.ah-ctl.heat .ah-th .fl { color:#ff6a4d; filter:drop-shadow(0 0 6px rgba(255,90,60,.8)) drop-shadow(0 0 14px rgba(255,90,60,.45)); }
.ah-ctl.hold .ah-th .fl { color:#ffb070; filter:drop-shadow(0 0 8px rgba(255,176,112,.5)); }
.ah-th .act b { font-size:44px; font-weight:300; line-height:1; color:#fff; font-variant-numeric:tabular-nums; }
.ah-th .act u { text-decoration:none; font-size:18px; color:${T.dim}; margin-left:3px; }
.ah-th .act small { display:block; margin-top:4px; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-th .set { margin-left:auto; display:flex; align-items:center; gap:10px; }
.ah-th .set > div:not(.tp-pm) { position:relative; text-align:center; min-width:62px; line-height:36px; } /* value centred on the − / + buttons, SET label above */
.ah-th .set small { position:absolute; left:0; right:0; bottom:100%; line-height:1; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ah-th .set b { font-size:24px; font-weight:500; font-variant-numeric:tabular-nums; transition:color .3s, text-shadow .3s; }
.ah-ctl.heat .ah-th .set b { color:#ff7a5c; text-shadow:0 0 8px rgba(255,90,60,.6); }
.ah-ctl.hold .ah-th .set b { color:#ffc48a; }
.ah-ctl.off .ah-th .set b { color:${T.dim}; }
.ah-th .tp-pm { width:36px; height:36px; border-radius:18px; }
/* heating: warm glow behind the card content (fades in / out) */
.ah-ctl { position:relative; isolation:isolate; transition:border-color .4s; }
.ah-ctl::before, .ah-ctl::after { content:""; position:absolute; inset:0; z-index:-1; border-radius:inherit; pointer-events:none; opacity:0; transition:opacity .6s; }
.ah-ctl::before { background:radial-gradient(90% 70% at 12% 62%, rgba(255,90,60,.20), rgba(255,90,60,0) 70%), radial-gradient(70% 60% at 100% 100%, rgba(255,176,112,.10), rgba(255,176,112,0) 70%); }
.ah-ctl.heat::before { opacity:1; }
/* setpoint slider = the gauge arc, straight: 14 px track, gradient by kind, knob = small white dot
   inside the track with a glow of the kind colour, supply air now = a tick across the track */
.ah-rg { position:relative; height:30px; margin-top:20px; cursor:pointer; touch-action:none; }
.ah-rg .tr { position:absolute; left:0; right:0; top:8px; height:14px; border-radius:7px; background:rgba(255,255,255,.08); }
.ah-rg .tr i { position:absolute; left:0; top:0; bottom:0; border-radius:7px; background:linear-gradient(90deg, #ffd9a0, #ffb070); transition:width .3s, background .3s; }
.ah-ctl.heat .ah-rg .tr i { background:linear-gradient(90deg, #ffc46b, #ff3b5c); }
.ah-ctl.off .ah-rg .tr i { background:linear-gradient(90deg, #4d535e, #6b717c); }
.ah-rg s { position:absolute; top:4px; width:1px; height:22px; margin-left:-.5px; background:#fff; transition:left .3s; } /* actual temperature = a tick across the track */
.ah-rg u { position:absolute; top:8.5px; width:13px; height:13px; margin-left:-6.5px; border-radius:50%; background:#fff; cursor:grab; transition:left .3s, filter .3s;
  filter:drop-shadow(0 0 5px #ffb070) drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
.ah-ctl.heat .ah-rg u { filter:drop-shadow(0 0 5px #ff5a4e) drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
.ah-ctl.off .ah-rg u { background:#9aa0a8; filter:none; }
/* cooling (SET below supply air): the same card in the TECHNICAL blue (#4fc3ff) - snowflake, cool glow,
   blue slider; on the scheme the coil = COOLER (own render cooler_water_on.webp) */
.ah-ctl.cool .ah-th .fl { color:#4fc3ff; filter:drop-shadow(0 0 6px rgba(79,195,255,.8)) drop-shadow(0 0 14px rgba(79,195,255,.45)); }
.ah-ctl.cool .ah-th .set b { color:#7fd6ff; text-shadow:0 0 8px rgba(79,195,255,.6); }
.ah-ctl.cool::before { opacity:1; background:radial-gradient(90% 70% at 12% 62%, rgba(79,195,255,.18), rgba(79,195,255,0) 70%), radial-gradient(70% 60% at 100% 100%, rgba(63,120,255,.10), rgba(63,120,255,0) 70%); }
.ah-ctl.cool .ah-rg .tr i { background:linear-gradient(90deg, #3f7bff, #8fe3ff); }
.ah-ctl.cool .ah-rg u { filter:drop-shadow(0 0 5px #4fc3ff) drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
.ah-p.glow.cool { filter:drop-shadow(0 0 14px rgba(79,195,255,.4)); }
.ah-rg.drag u, .ah-rg.drag .tr i { transition:none; }
.ah-rg.drag u { cursor:grabbing; }
.ah-sca { position:relative; height:22px; margin:2px 0 12px; }
.ah-sca b { position:absolute; top:0; width:1px; height:4px; margin-left:-.5px; background:rgba(255,255,255,.18); }
.ah-sca b.mj { height:7px; background:rgba(255,255,255,.4); }
.ah-sca span { position:absolute; top:10px; transform:translateX(-50%); font-size:9px; font-weight:600; letter-spacing:.04em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.ah-ctl.off .ah-th, .ah-ctl.off .ah-rg, .ah-ctl.off .ah-sca { opacity:.45; }
/* BOOST: amber card (border + glow from the top right), amber switch, row with a time-left bar */
.ah-ctl::after { background:radial-gradient(80% 55% at 100% 0%, rgba(255,169,60,.22), rgba(255,169,60,0) 70%), radial-gradient(60% 40% at 0% 100%, rgba(255,169,60,.12), rgba(255,169,60,0) 70%); }
.ah-ctl.boost::after { opacity:1; }
.ah-ctl.boost { border-color:rgba(255,169,60,.45); box-shadow:${T.glassHi}, 0 0 22px rgba(255,169,60,.18); }
.ah-ctl .ah-bx { position:relative; margin-left:-10px; margin-right:-10px; padding-left:10px; padding-right:10px; border-top:0; }
/* boost on: amber plate behind the row, 4 px taller above + below the switch (pseudo: no layout change) */
.ah-ctl .ah-bx::before { content:""; position:absolute; left:0; right:0; top:-4px; bottom:-4px; z-index:-1; border-radius:14px; background:rgba(255,169,60,.09); opacity:0; transition:opacity .3s; pointer-events:none; }
.ah-ctl.boost .ah-bx::before { opacity:1; }
.ah-ctl.boost .ah-bx > span { color:${AMBER}; }
.ah-bx > span svg { display:inline-block; width:14px; height:14px; margin-right:6px; vertical-align:-2px; color:${T.dim}; transition:color .3s, filter .3s; }
.ah-ctl.boost .ah-bx > span svg { color:${AMBER}; filter:drop-shadow(0 0 5px rgba(255,169,60,.8)); }
.ah-ctl.boost .ah-bx .tp-sw.on { background:${AMBER}; box-shadow:0 0 10px rgba(255,169,60,.6); }
.ah-ctl.boost .bms-btn.on { box-shadow:0 0 0 1px rgba(255,169,60,.6), 0 0 12px rgba(255,169,60,.35); }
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
      case "heater": return s.heater > 0 && !s.off ? img(s.coil === "cool" ? "cooler_water_on.webp" : "heater_water_on.png") : img("heater_water_off.png"); // coil off = the same render for both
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
    temp: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M4.8 7.1V2.4a1.2 1.2 0 0 1 2.4 0v4.7a2.3 2.3 0 1 1-2.4 0Z"/><circle cx="6" cy="8.9" r=".9" fill="currentColor" stroke="none"/><path d="M6 8.6V4.6"/></svg>',
    minus: '<svg viewBox="0 0 10 10"><path d="M1 5h8"/></svg>',
    plus: '<svg viewBox="0 0 10 10"><path d="M1 5h8M5 1v8"/></svg>',
    // heating flame = the CLIMATE gauge / tag flame (ICON_FLAME in climate_v27.js)
    flame: '<svg viewBox="0 0 24 24"><path d="M12.5 2c.8 3.6-2.6 5.2-2.6 8.6 0 1.7 1.2 3 2.8 3 1.4 0 2.4-1 2.4-2.4 0-1.3-.6-2.2-.9-3.3 2.4 1.3 4.3 3.9 4.3 7 0 3.6-2.9 6.6-6.5 6.6S5.5 18.5 5.5 14.9C5.5 9.3 11.9 7.3 12.5 2Z" fill="currentColor"/></svg>',
    // cooling snowflake = the CLIMATE gauge / tag snowflake (ICON_SNOW in climate_v27.js)
    snow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.8l3 2.2 3-2.2M9 20.2l3-2.2 3 2.2M4.2 10.6l2.8-1.7-.3-3.6M19.8 13.4L17 15.1l.3 3.6M4.2 13.4l2.8 1.7-.3 3.6M19.8 10.6L17 8.9l.3-3.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.2 9.5"/></svg>', // = CLIMATE ICON_CHECK (holding)
    bolt: '<svg viewBox="0 0 24 24"><path d="M13.5 2 5 13.5h6L10 22l9-12h-6.2L13.5 2Z" fill="currentColor"/></svg>',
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
  const ENERGY = { x: -22, y: 712, w: 1137, h: 270, color: { rec: T.accent, heat: "#ff6a4d", cool: "#4fc3ff" } }; // box coordinates (box is lifted)
  const TREND = { color: { sup: T.accent, set: "#e9edf5", out: "rgb(56,220,210)" } }; // setpoint = palette white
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
  // ECO = set ∓ ecoDrop: lower when heating, higher when cooling) with a lag + controller ripple and sensor noise; outdoor = day curve + clouds
  // + noise; both end on the live values.
  function trendData() {
    const D = AH.demo, N = 144, now = Date.now(), out = { t: [], sup: [], set: [], out: [] };
    const r = rng(Math.floor(now / 86400000));
    const oc = (h) => D.tOut - 2 + 5 * Math.sin(((h - 9) / 24) * 2 * Math.PI); // outdoor day curve around the live value
    // cooling (supply above the setpoint): ECO = set + ecoDrop, supply stays a little above the setpoint
    const cs = D.tSup - D.set > AH.dead ? 1 : -1;
    let sv = null, cloud = 0, rip = 0;
    for (let i = 0; i <= N; i++) {
      const d = new Date(now - (N - i) * 10 * 60000), h = d.getHours() + d.getMinutes() / 60;
      const sp = schedAt(d) === 2 ? D.set : D.set + cs * AH.ecoDrop;
      rip = rip * 0.6 + r() * 0.5;                                   // coil valve ripple
      sv = sv == null ? sp + cs * 0.8 : sv + (sp + cs * 0.6 - sv) * 0.16 + rip * 0.35 + r() * 0.18;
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
  // trend chart = IRRIGATION soil chart: fixed viewBox 408 × 204 (scales with the card), grid + y labels,
  // x ticks every 4 h with faint verticals, dashed "now" line, lines 2 px with glow (setpoint = dashed steps)
  const TC = { w: 408, h: 204, x0: 30, x1: 402, y0: 8, y1: 180 };
  function trendSvg(d) {
    const n = d.t.length - 1, all = [...d.sup, ...d.set, ...d.out], C = TREND.color;
    const sc = niceScale(Math.min(...all), Math.max(...all), 4);
    const X = (i) => TC.x0 + (i / n) * (TC.x1 - TC.x0), Y = (v) => TC.y1 - ((v - sc.lo) / (sc.hi - sc.lo)) * (TC.y1 - TC.y0);
    let g = "";
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.step) g += `<line class="gl" x1="${TC.x0}" x2="${TC.x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${TC.x0 - 7}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${+v.toFixed(1)}</text>`;
    d.t.forEach((t, i) => { if (i < n - 9 && t.getMinutes() === 0 && t.getHours() % 4 === 0) g += `<line class="gv" x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${TC.y0}" y2="${TC.y1}"/><text class="ax" x="${X(i).toFixed(1)}" y="${TC.h - 6}" text-anchor="middle">${hhmm(t)}</text>`; });
    g += `<line class="now" x1="${X(n)}" x2="${X(n)}" y1="${TC.y0}" y2="${TC.y1}"/><text class="ax" x="${X(n)}" y="${TC.h - 6}" text-anchor="end">NOW</text>`;
    const pts = (a) => "M" + a.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("L");
    const step = (a) => a.map((v, i) => (i ? `H${X(i).toFixed(1)}V${Y(v).toFixed(1)}` : `M${X(0).toFixed(1)} ${Y(v).toFixed(1)}`)).join("");
    g += `<path class="ln" data-ln="out" d="${pts(d.out)}" style="stroke:${C.out};filter:drop-shadow(0 0 4px ${C.out})"/>`;
    g += `<path class="ln" data-ln="set" d="${step(d.set)}" style="stroke:${C.set};stroke-width:1.6;stroke-dasharray:5 4"/>`;
    g += `<path class="ln" data-ln="sup" d="${pts(d.sup)}" style="stroke:${C.sup};filter:drop-shadow(0 0 4px ${C.sup})"/>`;
    TREND.g = { X, n };
    return g;
  }
  // trend card in the right panel = IRRIGATION SOIL MOISTURE card: chart + dot legend with the values now;
  // hover a legend row = that line highlighted; cursor line + glass tooltip (side away from the cursor)
  function buildTrend(card) {
    U.td = trendData();
    card.innerHTML = `<h4>SUPPLY AIR <em>LAST 24 H · °C</em></h4>
      <div class="ah-plt"><svg viewBox="0 0 ${TC.w} ${TC.h}">${trendSvg(U.td)}
        <line class="cross" y1="${TC.y0}" y2="${TC.y1}" style="display:none"/>
        <rect class="hit" x="${TC.x0}" y="0" width="${TC.x1 - TC.x0}" height="${TC.h}"/></svg><div class="ah-tip2"></div></div>
      <div class="ah-sl">${TRS.map(([k, nm]) => `<div data-sl="${k}"><i style="background:${TREND.color[k]}"></i><span>${nm}</span><b data-slv></b></div>`).join("")}</div>`;
    const svg = card.querySelector("svg"), cross = svg.querySelector(".cross"), tip = card.querySelector(".ah-tip2");
    TRS.forEach(([k]) => {
      const r = card.querySelector(`[data-sl="${k}"]`), ln = svg.querySelector(`[data-ln="${k}"]`);
      r.addEventListener("mouseenter", () => { card.classList.add("hl"); ln.classList.add("sel"); r.classList.add("sel"); });
      r.addEventListener("mouseleave", () => { card.classList.remove("hl"); ln.classList.remove("sel"); r.classList.remove("sel"); });
    });
    svg.addEventListener("mousemove", (e) => {
      const r = svg.getBoundingClientRect(), g = TREND.g, d = U.td;
      const cx = Math.max(TC.x0, Math.min(TC.x1, ((e.clientX - r.left) / r.width) * TC.w));
      const i = Math.round(((cx - TC.x0) / (TC.x1 - TC.x0)) * g.n), x = g.X(i).toFixed(1);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.style.display = "";
      tip.innerHTML = `<small>${i === g.n ? "NOW" : hhmm(d.t[i])}</small>` +
        TRS.map(([k, nm]) => `<div><i style="background:${TREND.color[k]}"></i>${nm}<b>${f1(d[k][i])} °C</b></div>`).join("");
      tip.style.display = "block";
      const px = g.X(i) * (svg.clientWidth / TC.w);
      tip.style.left = (px > svg.clientWidth / 2 ? px - tip.offsetWidth - 12 : px + 12) + "px";
    });
    svg.addEventListener("mouseleave", () => { tip.style.display = "none"; cross.style.display = "none"; });
  }
  // energy under the scheme (no card, no chart): KPIs now / today in a row
  function buildBottom(box) {
    const en = at(el("div", "ah-en", box), ENERGY.x, ENERGY.y);
    Object.assign(en.style, { width: ENERGY.w + "px", height: ENERGY.h + "px" });
    const E = AH.energy, C = ENERGY.color;
    en.innerHTML = `<div class="hd"><b>ENERGY</b></div>
      <div class="kp">
        <div><small data-ekn="rec">HEAT RECOVERED</small><b data-ek="rec" style="color:${C.rec}"></b><i>${f1(E.rec)} kWh today</i></div>
        <div><small data-ekn="heat">HEATER</small><b data-ek="heat" style="color:${C.heat}"></b><i>${f1(E.heat)} kWh today</i></div>
        <div><small>FANS</small><b data-ek="fan"></b><i>${f1(E.fans)} kWh today</i></div>
      </div>`;
    U.en = en;
  }
  function renderBottom(s) {
    if (!U.en) return;
    const q = (k) => U.en.querySelector(`[data-ek="${k}"]`);
    q("rec").textContent = s.off ? "0.0 kW" : f1(s.recKw) + " kW";
    q("heat").textContent = s.off || !s.heater ? "0.0 kW" : f1(s.heatKw) + " kW";
    // coil: HEATER (red) / COOLER (blue); recovered heat in winter, recovered cooling in summer
    U.en.querySelector('[data-ekn="heat"]').textContent = coilName(s).toUpperCase();
    U.en.querySelector('[data-ekn="rec"]').textContent = s.cool ? "COOLING RECOVERED" : "HEAT RECOVERED";
    q("heat").style.color = s.cool ? ENERGY.color.cool : ENERGY.color.heat;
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
  // air state = a column of values with the port icons: temperature, humidity, pressure (row class "air")
  const air = (s, t, h, p, u) => [`<i>${ICON.temp}${f1(s[t])} °C</i><i>${ICON.hum}${fp(s[h])} %</i>` + (p != null ? `<i>${ICON.press}${fp(p)} ${u}</i>` : ""), "air"];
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
      ["Outdoor air", ...air(s, "tOut", "hOut", s.pOut, "hPa")],
      ["Supply air", ...air(s, "tSup", "hSup", s.off ? 0 : s.pSup, "Pa")],
      ["Setpoint", f1(s.set) + " °C"],
      ["#", "EQUIPMENT"],
      ["Intake damper", ...(s.off || !s.inDamper ? ["CLOSED", "dim"] : ["OPEN " + fp(s.inDamper) + " %", ""])],
      ["Intake filter", ...filt(s.filterSup)],
      ["Heat recovery", ...onOff(s, s.rotor)],
      [coilName(s), ...onOff(s, s.heater)],
      [coilName(s) + " pump", ...onOff(s, s.pump)],
      ["Supply fan", ...onOff(s, s.supFan)],
    ] },
    extract: { name: "Extract air", sub: "HOUSE → EXCHANGER", run: (s) => !s.off && s.extFan > 0, rows: (s) => [
      ["#", "AIR"],
      ["Extract air", ...air(s, "tExt", "hExt", s.off ? 0 : s.pExt, "Pa")],
      ["#", "EQUIPMENT"],
      ["Extract filter", ...filt(s.filterExt)],
      ["Extract fan", ...onOff(s, s.extFan)],
      ["Heat recovery", ...onOff(s, s.rotor)],
    ] },
    exhaust: { name: "Exhaust air", sub: "EXCHANGER → OUTSIDE", run: (s) => !s.off && s.exhDamper > 0, rows: (s) => [
      ["#", "AIR"],
      ["Exhaust air", ...air(s, "tExh", "hExh")],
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
      l === "#" ? `<div class="tp-sec">${v}</div>` : c === "air" ? `<div class="tp-r ah-air"><span>${l}</span><div class="v">${v}</div></div>`
        : `<div class="tp-r"><span>${l}</span><b class="${c || ""}">${v}</b></div>`).join("") +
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
      u.e.classList.toggle("cool", u.p.k === "heater" && s.cool);
      u.e.classList.toggle("al", alarmsAt(u.p.id).length > 0);
    });
    U.labels.forEach(({ l, a, id }) => {
      const al = alarmsAt(id);
      const v = a[3](s);
      l.classList.toggle("al", al.length > 0);
      l.innerHTML = `<small>${al.length ? "<i></i>" : ""}${typeof a[2] === "function" ? a[2](s) : a[2]}</small><b class="${/DIRTY/.test(v) ? "warn" : /OFF|CLOSED/.test(v) ? "dim" : ""}">${v}</b>` +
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
    el("div", "bms-ph", pb, `<h2>${AH.page.name}</h2>`);
    const p = el("div", "bms-list", pb);

    // 1. mode
    // a mode button = manual: the scheduler goes off (as HEATING)
    // v3: MODE + SETPOINT in one compact card (no gauge): mode buttons, supply air now + flame,
    // SET with − / +, range bar (heating colours of the CLIMATE gauge), status line, BOOST
    U.mode = el("div", "bms-card tp-c ah-ctl", p,
      `<h4>MODE <em data-ms></em></h4>
       <div class="tp-btns" style="margin:0">${AH.modes.map((m, i) => `<button class="bms-btn" data-m="${i}">${m}</button>`).join("")}</div>
       <div class="ah-th">
         <i class="fl" data-fl>${ICON.flame}</i>
         <div class="act"><div><b data-ta></b><u>°C</u></div><small>SUPPLY AIR</small></div>
         <div class="set"><div class="tp-pm" data-st="-1">${ICON.minus}</div><div><small>SET</small><b data-sv></b></div><div class="tp-pm" data-st="1">${ICON.plus}</div></div>
       </div>
       <div class="ah-rg" data-rg title="Drag to set"><div class="tr"><i data-rf></i></div><s data-ra title="Supply air now"></s><u data-rk></u></div>
       <div class="ah-sca">${setScale()}</div>
       <div class="tp-r tp-tg ah-bx"><span>${ICON.bolt}Boost</span><div class="tp-sw" data-boost></div></div>`);
    U.mode.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => { if (num(G.sched)) BMS.write(G.sched, 0); BMS.write(G.mode, +b.dataset.m); }));
    U.mode.querySelector("[data-boost]").onclick = () => { if (num(G.mode)) BMS.write(G.boost, num(G.boost) ? 0 : 1); };
    U.mode.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => stepSet(+b.dataset.st)));
    // slider: click / drag on the bar sets SET (steps of setRange.step), written 700 ms after release
    const rg = U.mode.querySelector("[data-rg]");
    const atX = (e) => { const r = rg.getBoundingClientRect(), R = AH.setRange, in7 = (7 * r.width) / (rg.offsetWidth || r.width), k = Math.max(0, Math.min(1, (e.clientX - r.left - in7) / (r.width - 2 * in7))); return R.min + Math.round((k * (R.max - R.min)) / R.step) * R.step; };
    rg.addEventListener("pointerdown", (e) => { e.preventDefault(); try { rg.setPointerCapture(e.pointerId); } catch (_) {} rg.classList.add("drag"); setTo(atX(e)); });
    rg.addEventListener("pointermove", (e) => { if (rg.classList.contains("drag")) setTo(atX(e)); });
    const up = () => rg.classList.remove("drag");
    rg.addEventListener("pointerup", up);
    rg.addEventListener("pointercancel", up);

    // 1b. weekly schedule (variant A of ahu_sched_variants_v1.html): the trend-widget frame (grid, time
    // axis every 4 h, dashed now line, dot legend, cursor tooltip); a thin strip per day group,
    // COMFORT green / ECO white
    const SS = { w: 408, h: 106, x0: 62, x1: 402, y0: 6, y1: 82 }, SX = (t) => SS.x0 + ((SS.x1 - SS.x0) * t) / 1440;
    const SK = Object.keys(AH.schedule), rh = (SS.y1 - SS.y0) / SK.length, SH = 7; // strip height
    let sg = "";
    SK.forEach((k, i) => {
      const g = AH.schedule[k], top = SS.y0 + i * rh, mid = top + rh / 2;
      sg += `<line class="gl" x1="${SS.x0}" x2="${SS.x1}" y1="${top}" y2="${top}"/><text class="ax" data-dl="${k}" x="${SS.x0 - 7}" y="${mid + 3.5}" text-anchor="end">${g.name.replace(/ /g, "")}</text>`;
      schedSegs(g.prog).forEach(([a, b, m]) => {
        const c = m === 2 ? T.accent : ECO;
        sg += `<rect x="${(SX(a) + 1).toFixed(1)}" y="${mid - SH / 2}" width="${Math.max(0, SX(b) - SX(a) - 2).toFixed(1)}" height="${SH}" rx="${SH / 2}" fill="${c}" style="filter:drop-shadow(0 0 4px ${c})"/>`;
      });
    });
    sg += `<line class="gl" x1="${SS.x0}" x2="${SS.x1}" y1="${SS.y1}" y2="${SS.y1}"/>`;
    for (let h = 0; h <= 24; h += 4) sg += `<line class="gv" x1="${SX(h * 60)}" x2="${SX(h * 60)}" y1="${SS.y0}" y2="${SS.y1}"/><text class="ax" x="${SX(h * 60)}" y="${SS.h - 6}" text-anchor="${h ? (h === 24 ? "end" : "middle") : "start"}">${String(h % 24).padStart(2, "0")}:00</text>`;
    U.sch = el("div", "bms-card tp-c ah-sch", p,
      `<h4>SCHEDULE <em data-sn></em></h4>
       <div class="tp-r tp-tg" style="border-top:0"><span>Scheduler</span><div class="tp-sw" data-sched></div></div>
       <div class="ah-plt"><svg viewBox="0 0 ${SS.w} ${SS.h}">${sg}<line class="now" data-snow y1="${SS.y0}" y2="${SS.y1}"/>
         <line class="cross" y1="${SS.y0}" y2="${SS.y1}" style="display:none"/>
         <rect class="hit" x="${SS.x0}" y="0" width="${SS.x1 - SS.x0}" height="${SS.h}"/></svg><div class="ah-tip2"></div></div>
       <div class="ah-sl"><div><i style="background:${T.accent}"></i><span>Comfort</span></div><div><i style="background:${ECO}"></i><span>Eco</span></div></div>`);
    U.sch.querySelector("[data-sched]").onclick = () => BMS.write(G.sched, num(G.sched) ? 0 : 1);
    // cursor: line + tooltip with the mode of each day group at that time
    const ssv = U.sch.querySelector("svg"), scr = ssv.querySelector(".cross"), stp = U.sch.querySelector(".ah-tip2");
    ssv.addEventListener("mousemove", (e) => {
      const r = ssv.getBoundingClientRect(), cx = Math.max(SS.x0, Math.min(SS.x1, ((e.clientX - r.left) / r.width) * SS.w));
      const t = Math.min(1439, Math.round((((cx - SS.x0) / (SS.x1 - SS.x0)) * 1440) / 10) * 10);
      scr.setAttribute("x1", cx.toFixed(1)); scr.setAttribute("x2", cx.toFixed(1)); scr.style.display = "";
      stp.innerHTML = `<small>${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}</small>` + SK.map((k) => {
        const segM = schedSegs(AH.schedule[k].prog).find(([a, b]) => t >= a && t < b)[2];
        return `<div><i style="background:${segM === 2 ? T.accent : ECO}"></i>${AH.schedule[k].name}<b>${AH.modes[segM]}</b></div>`; }).join("");
      stp.style.display = "block";
      const px = cx * (ssv.clientWidth / SS.w);
      stp.style.left = (px > ssv.clientWidth / 2 ? px - stp.offsetWidth - 12 : px + 12) + "px";
    });
    ssv.addEventListener("mouseleave", () => { scr.style.display = "none"; stp.style.display = "none"; });
    U.sx = SX;


    // 3. supply air trend (24 h) - order: MODE, SETPOINT, TREND, SCHEDULE
    // (filters + alarms: on the scheme elements and in the branch popovers, no cards)
    U.trc = el("div", "bms-card tp-c ah-tr", p);
    p.insertBefore(U.trc, U.sch);
    buildTrend(U.trc);
  }

  // setpoint − / + and slider: shown at once, written 700 ms after the last change (as CLIMATE)
  let pendSet = null, setT = 0;
  function setTo(v) {
    const R = AH.setRange;
    v = Math.max(R.min, Math.min(R.max, Math.round(v / R.step) * R.step));
    if (v === (pendSet != null ? pendSet : num(G.set))) return;
    pendSet = v;
    render();
    clearTimeout(setT);
    setT = setTimeout(() => { BMS.write(G.set, pendSet); pendSet = null; }, 700);
  }
  const stepSet = (d) => setTo((pendSet != null ? pendSet : num(G.set)) + d * AH.setRange.step);
  // position on the slider: 7 px inset each side = the knob stays inside the 14 px track (gauge arc caps)
  const posX = (k) => `calc(7px + (100% - 14px) * ${Math.max(0, Math.min(1, k)).toFixed(4)})`;
  // slider scale: a tick every 1°, longer tick + label every 2°
  function setScale() {
    const R = AH.setRange;
    let h = "";
    for (let v = R.min; v <= R.max; v++) {
      const l = posX((v - R.min) / (R.max - R.min)), mj = (v - R.min) % 2 === 0;
      h += `<b${mj ? ' class="mj"' : ""} style="left:${l}"></b>` + (mj ? `<span style="left:${l}">${v}°</span>` : "");
    }
    return h;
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
    // schedule
    q("[data-sched]").classList.toggle("on", !!s.sched);
    const nx = schedNext();
    q("[data-sn]").textContent = s.sched ? `NEXT ${AH.modes[nx.m]} ${nx.t}` : "OFF";
    const d = new Date(), today = d.getDay(), m = d.getHours() * 60 + d.getMinutes();
    U.sch.classList.toggle("dis", !s.sched);
    Object.keys(AH.schedule).forEach((k) => U.sch.querySelector(`[data-dl="${k}"]`).classList.toggle("td", AH.schedule[k].days.includes(today)));
    const nl = U.sch.querySelector("[data-snow]");
    nl.setAttribute("x1", U.sx(m).toFixed(1)); nl.setAttribute("x2", U.sx(m).toFixed(1));
    // compact thermostat = CLIMATE gauge kinds: heat = flame, cool = snowflake (blue), hold = check, off
    const R = AH.setRange, set = pendSet != null ? pendSet : s.set;
    const kind = s.off ? "off" : s.coil || "hold";
    ["heat", "cool", "hold", "off"].forEach((k) => U.mode.classList.toggle(k, kind === k));
    const fl = q("[data-fl]");
    if (fl.dataset.k !== kind) { fl.dataset.k = kind; fl.innerHTML = kind === "cool" ? ICON.snow : kind === "heat" ? ICON.flame : ICON.check; }
    q("[data-ta]").textContent = f1(s.tSup);
    q("[data-sv]").textContent = f1(set) + "°";
    const k = (v) => (v - R.min) / (R.max - R.min);
    q("[data-rf]").style.width = `calc(14px + (100% - 14px) * ${Math.max(0, Math.min(1, k(set))).toFixed(4)})`;
    q("[data-ra]").style.left = posX(k(s.tSup));
    q("[data-rk]").style.left = posX(k(set));
    // boost: amber card
    const bOn = !!s.boost && !s.off;
    U.mode.classList.toggle("boost", bOn);
    TRS.forEach(([k]) => (U.trc.querySelector(`[data-sl="${k}"] [data-slv]`).textContent = f1(k === "sup" ? s.tSup : k === "set" ? set : s.tOut) + " °C"));
  }

  // -------------------------------------------------------------------
  // SIM (stand only): static demo values; fans + dampers follow the mode
  // -------------------------------------------------------------------
  function state() {
    const s = {};
    Object.keys(G).forEach((k) => (s[k] = num(G[k])));
    s.off = s.mode === 0;
    // coil: heat demand (SET above supply air) = heater, cool demand (SET below supply air) = cooler,
    // within the dead band = no load (0 % / 0 kW), as the gauge kinds
    const sp = pendSet != null ? pendSet : s.set;
    s.coil = s.off ? null : sp - s.tSup > AH.dead ? "heat" : s.tSup - sp > AH.dead ? "cool" : null;
    if (!s.coil) { s.heater = 0; s.heatKw = 0; }
    // season of the coil for the names when there is no load: outdoor warmer than the setpoint = cooler
    s.cool = s.coil ? s.coil === "cool" : s.tOut > sp;
    return s;
  }
  function simInit() {
    const S = window.SIM;
    Object.keys(AH.demo).forEach((k) => S.values[G[k]] == null && S.set(G[k], AH.demo[k]));
    AH.alarms.forEach(([, ga]) => S.values[ga] == null && S.set(ga, 0));
    // one outdoor temperature: the AHU outdoor sensor = the weather station group (stand only)
    if (AH.outdoorFrom) {
      const sync = () => { const v = BMS.value(AH.outdoorFrom); if (v != null && v !== "" && !isNaN(+v) && +v !== num(G.tOut)) S.set(G.tOut, +v); };
      BMS.listen(AH.outdoorFrom, sync);
      setTimeout(sync, 0); // the stand sets the weather values after this file
    }
    // fans / dampers / pressures / power / flow / heater / recovery follow the mode; BOOST = boostRow
    const ROW = [G.supFan, G.extFan, G.exhDamper, G.inDamper, G.pSup, G.pExt, G.fanW, G.flow, G.heater, G.heatKw, G.recKw];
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
