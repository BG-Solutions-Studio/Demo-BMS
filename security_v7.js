"use strict";
// =====================================================================
// SECURITY v7 — perimeter page (plan 60)
// v7: PLAN / CAMERAS = the same centred sub-tabs as TECHNICAL (.bms-sub of the core) instead of the
//     buttons above the drawing; the CAMERAS grid starts level with the first panel card (layout.grid).
//     With a popup open (live view / gate), a click outside it only closes it, also on a camera or tile.
//     GHOST plan (SC.ghost, variant D of security_plan_variants_v1.html): the drawing as faint lines,
//     lamps and PV hidden, camera fields of view a bit stronger.
// v6: PLAN / CAMERAS switch above the drawing (like PLAN / LIST in IRRIGATION): CAMERAS = grid of
//     all cameras in the plan box (time, LIVE, name, motion, offline); click = the big live view.
//     Live view: soft blurred dim behind it (fades in) instead of a hard dark box.
// v5: smaller zone switches (same CLIMATE style); right panel scrolls like LIGHTING (.bms-list),
//     longer EVENTS list; plan dimmed while the camera popup is open.
// v4: root class .sc renamed .sc-w (the global .sc broke the ENERGY bar scale "0 … 15 kW");
//     zone switches = the CLIMATE toggle (Apple style).
// v3: camera online status (online GA, 1 = online): offline camera = grey tile "OFFLINE", red camera
//     on the plan, NO SIGNAL in the live view, "n / 9 ONLINE", event + alarm in ALARMS (demo: Gate, cam 01).
// v2: click on a gate leaf opens a small control popover (status, %, OPEN / STOP / CLOSE - same
//     as the GATES card) instead of moving the gate at once, so a misclick does nothing;
//     own layout (plan moved left, panel 440 px like the ENERGY cards); zones follow the mode
//     (NIGHT leaves the first floor off: READY / OPEN / ARMED / OFF); camera popup in the style
//     of the CLIMATE popup (no dark overlay, plain ×, chevrons), closes on any click outside
//     and when the page changes; status dot aligned to the title line.
// Centre: garden plan (same drawing as the GARDEN lighting plan 12, ids re-prefixed p60_):
//   cameras with their field of view (click = live view popup, motion = amber pulse),
//   entrance gate and garage door leaves moved by their real position (click = open / close).
// Right panel: ALARM SYSTEM (disarm / night / away + zones), GATES (position, open / stop /
//   close), CAMERAS (tiles -> live view), EVENTS (today's log).
// Needs bms_demo_v10.js (BMS core, THEME, NAV) and plans_svg_v12.js (BMS_SVG[12]).
// Load before DOMContentLoaded. On the demo stand a small simulator moves the gates and
// raises motion events; on LM the actuators / alarm panel / NVR report the real values.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;
  const A = T.accentRGB;
  const AMBER = "#ffa93c";

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const SC = (BMS.SECURITY = {
    plan: 60,
    title: "SECURITY",
    subtitle: "PERIMETER · 9 CAMERAS",
    svgFrom: 12, // plan drawing reused from the GARDEN plan
    // page layout on the 1920×1080 plan (this page has no floor menu, so the plan starts at the left edge)
    layout: {
      svg: { x: 48, y: 150, w: 1352, h: 880 },
      panel: { x: 1432, y: 150, w: 440, h: 890 },
      grid: { top: 212, bottom: 1010 }, // CAMERAS grid: top = first panel card (ALARM SYSTEM), bottom = 20 px above the logo
    },
    dim: ["#LAMPS_garden", "#LAMPS_p0", "#gate_lights", "#garage_lamps"], // lamps drawn grey here
    lampFill: "#31ff72", // + every shape with the lamp colour from Illustrator (terrace etc.)
    // GHOST plan: the drawing as faint lines only (cameras / gates stay in colour); lamps above are
    // hidden, plus these layers (ids without the p60_ prefix)
    ghost: { hide: ["pv_panels"], line: "#9aa3b5", lineOpacity: 0.22, fillOpacity: 0.025, wallOpacity: 0.35 },
    exitDelay: 10, // s, countdown before arming (UI)
    ga: {
      // alarm mode (summary): 0 disarmed, 1 away (all zones), 2 night (the night zones),
      // 3 partial (any other set). HOME reads it as "armed" when not 0.
      mode: "8/1/1",
    },
    // sliding gate / sectional garage door: cmd 1 open / 0 close, stop 1, pos 0…100 % (100 = open)
    doors: [
      { id: "gate", name: "Entrance gate", cmd: "6/1/1", stop: "6/1/21", pos: "6/1/11", leaf: "#entrance_gate_leaf", travel: 12, move: [220, 0], fade: 0 },
      { id: "garage", name: "Garage door", cmd: "6/1/2", stop: "6/1/22", pos: "6/1/12", leaf: "#garage_door_leaf", travel: 10, move: [72, 0], fade: 0.65 },
    ],
    // alarm zones (partitions), each can be armed on its own (switch on the row):
    //   ga  = zone state from the alarm panel: 0 ready (closed, no motion), 1 open (door / window / motion)
    //   arm = zone armed: write 1 / 0, read the state back
    //   night: armed by the NIGHT button (people sleep upstairs, so the first floor stays off)
    // AWAY arms every zone, DISARM disarms every zone.
    zones: [
      { id: "garden", name: "Garden · perimeter", ga: "8/2/1", arm: "8/3/1", night: true },
      { id: "ground", name: "Ground floor", ga: "8/2/2", arm: "8/3/2", night: true },
      { id: "first", name: "First floor", ga: "8/2/3", arm: "8/3/3", night: false },
      { id: "garage", name: "Garage", ga: "8/2/4", arm: "8/3/4", night: true },
    ],
    // cameras: svg = group id in the plan; img = still for the demo live view (security/img, generated
    // from the plan + house photo), optional view = [zoom, x %, y %] crop
    // stream = on LM: snapshot URL of the camera / NVR (refreshed every refreshMs) - not used on the stand
    // online = camera status from the NVR (1 online, 0 offline / no signal); no GA = always online
    refreshMs: 1000,
    cameras: [
      { id: "gate", name: "Gate", svg: "#cam_gate", img: "security/img/cam_gate_cctv_v2.jpg", online: "8/4/1" },
      { id: "driveway", name: "Driveway", svg: "#cam_driveway", img: "security/img/cam_driveway_cctv_v2.jpg", online: "8/4/2" },
      { id: "south", name: "South side", svg: "#cam_entry", img: "security/img/cam_south_cctv_v2.jpg", online: "8/4/3" }, // svg id from the plan (was "Entrance")
      { id: "nw", name: "Corner NW", svg: "#cam_corner_nw", img: "security/img/cam_nw_cctv_v2.jpg", online: "8/4/4" },
      { id: "north", name: "North path", svg: "#cam_north_path", img: "security/img/cam_north_cctv_v2.jpg", online: "8/4/5" },
      { id: "ne", name: "North-east", svg: "#cam_north_east", img: "security/img/cam_ne_cctv_v2.jpg", online: "8/4/6" },
      { id: "pool", name: "Pool", svg: "#cam_pool", img: "security/img/cam_pool_cctv_v2.jpg", online: "8/4/7" },
      { id: "garden", name: "Garden", svg: "#cam_garden", img: "security/img/cam_garden_cctv_v2.jpg", online: "8/4/8" },
      { id: "se", name: "Corner SE", svg: "#cam_corner_se", img: "security/img/cam_se_cctv_v2.jpg", online: "8/4/9" },
    ],
    // demo: cameras that start offline on the stand, and since when (shown in the live view)
    demoOffline: { gate: "13:47" },
    // demo: random motion on a camera every 18…32 s
    motion: { min: 18, max: 32, show: 6 },
    // today's log (demo); new events are added on top
    events: [
      ["16:11", "Gate closed", "gate"],
      ["16:10", "Gate opened · app", "gate"],
      ["15:42", "Motion · Garden camera", "motion"],
      ["14:31", "Garage door closed", "gate"],
      ["14:27", "Garage door opened · remote", "gate"],
      ["11:05", "Motion · Pool camera", "motion"],
      ["07:02", "System disarmed · keypad Entrance", "ok"],
      ["00:14", "Armed · NIGHT", "arm"],
    ],
  });

  // SECURITY tab after ENERGY (tabs are built on DOMContentLoaded)
  if (!BMS.NAV.sections.some((s) => s.id === "security")) {
    const i = BMS.NAV.sections.findIndex((s) => s.id === "energy");
    BMS.NAV.sections.splice(i < 0 ? BMS.NAV.sections.length : i + 1, 0, { id: "security", title: "SECURITY", plan: SC.plan });
  }

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const num = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? 0 : +x; };
  const sel = (s) => s.replace(/#([\w-]+)/g, `#p${SC.plan}_$1`);
  const hhmm = () => new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    // GHOST plan (see SC.ghost): every drawn shape except cameras / gate leaves -> faint line;
    // outline-only shapes (fill="none", e.g. the hedge ring) stay unfilled
    const G = SC.ghost, SV = `#plan-${SC.plan} .bms-svg svg`;
    const SH = `${SV} :is(path,rect,circle,polygon,polyline,line,ellipse,text,tspan):not(.sc-cam *):not(.sc-leaf *)`;
    const ghost = !G ? "" : `
${SV} .sc-dim${G.hide.map((x) => `, ${SV} #p${SC.plan}_${x}`).join("")} { display:none; }
${SH} { stroke:${G.line} !important; stroke-opacity:${G.lineOpacity} !important; stroke-width:.6px !important; }
${SH}:not([fill="none"]) { fill:${G.line} !important; fill-opacity:${G.fillOpacity} !important; }
${SV} #p${SC.plan}_walls * { fill:${G.line} !important; fill-opacity:${G.wallOpacity} !important; stroke:none !important; }`;
    s.textContent = ghost + `
.sc-w, .sc-w * { box-sizing:border-box; }
.sc-w { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
/* plan */
.sc-dim, .sc-dim * { fill:#2b313d !important; stroke:#4a5263 !important; filter:none !important; }
.sc-cam { cursor:pointer; }
.sc-cam > path:first-child { fill:rgb(${A}) !important; fill-opacity:.09 !important; stroke:rgba(${A},.85) !important; transition:fill-opacity .3s; }
.sc-cam rect { stroke:rgb(${A}) !important; }
.sc-cam circle { fill:rgb(${A}) !important; }
.sc-cam:hover > path:first-child, .sc-cam.sel > path:first-child { fill-opacity:.2 !important; }
.sc-cam.mot > path:first-child { fill:${AMBER} !important; stroke:${AMBER} !important; animation:scPulse 1s ease-in-out infinite; }
.sc-cam.mot rect { stroke:${AMBER} !important; }
.sc-cam.mot circle { fill:${AMBER} !important; }
/* camera offline: red body + red dashed field of view */
.sc-cam.off > path:first-child { fill:${T.alarm} !important; fill-opacity:.08 !important; stroke:${T.alarm} !important; stroke-opacity:.7; stroke-dasharray:4 4; animation:none; }
.sc-cam.off rect { stroke:${T.alarm} !important; }
.sc-cam.off circle { fill:${T.alarm} !important; }
/* offline camera highlighted on hover (plan or its tile): stronger red */
.sc-cam.off:hover > path:first-child, .sc-cam.off.sel > path:first-child { fill:${T.alarm} !important; fill-opacity:.18 !important; stroke:${T.alarm} !important; stroke-opacity:1; }
@keyframes scPulse { 0%,100% { fill-opacity:.10; } 50% { fill-opacity:.32; } }
.sc-leaf { cursor:pointer; transition:transform .25s linear, opacity .25s; }
.sc-leaf rect { stroke:rgb(${A}) !important; }
.sc-leaf.open rect { stroke:${AMBER} !important; }
/* right panel */
.sc-panel { display:flex; flex-direction:column; gap:12px; }
.sc-c { padding:12px 16px; flex:none; }
.sc-c h4 { margin:0 0 8px; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.sc-c h4 em { font-style:normal; font-size:11px; letter-spacing:.08em; color:${T.accent}; }
/* dot centred on the title line (not on title + subtitle) */
.sc-state { display:flex; align-items:flex-start; gap:12px; }
.sc-state i { width:12px; height:12px; margin-top:9px; border-radius:50%; flex:none; background:${T.dim}; }
.sc-state b { display:block; font-size:24px; line-height:30px; font-weight:500; letter-spacing:.02em; }
.sc-state small { display:block; margin-top:2px; font-size:11px; color:${T.dim}; letter-spacing:.06em; }
.sc-state.armed i { background:${T.accent}; box-shadow:0 0 10px rgba(${A},.9); }
.sc-state.arming i { background:${AMBER}; box-shadow:0 0 10px ${AMBER}; animation:scBlink 1s infinite; }
.sc-state.armed b { color:${T.accent}; }
.sc-state.arming b { color:${AMBER}; }
@keyframes scBlink { 50% { opacity:.25; } }
.sc-btns { display:flex; gap:6px; margin-top:10px; }
.sc-btns .bms-btn { height:30px; font-size:11px; }
.sc-btns .bms-btn.on { background:${T.pill}; color:${T.pillText}; }
.sc-zones { margin-top:10px; }
.sc-z { display:flex; align-items:center; gap:8px; padding:4px 2px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; }
.sc-z i { width:6px; height:6px; border-radius:50%; background:${T.accent}; flex:none; }
.sc-z span { flex:1; }
.sc-z b { font-size:11px; font-weight:600; letter-spacing:.1em; color:${T.dim}; }
.sc-z.open i { background:${AMBER}; box-shadow:0 0 6px ${AMBER}; }
.sc-z.open b { color:${AMBER}; }
.sc-z.armed b { color:${T.accent}; }
.sc-z.armed i { box-shadow:0 0 6px rgba(${A},.9); }
.sc-z.off { color:${T.dim}; }
.sc-z.off i { background:#3a4252; }
/* per-zone arm switch (same idea as the CLIMATE toggles) */
.sc-z { cursor:pointer; }
.sc-z b { width:52px; text-align:right; }
/* zone switch = the CLIMATE toggle (Apple style), same everywhere in the BMS */
.sc-sw { position:relative; flex:none; width:38px; height:23px; margin-left:10px; border-radius:12px; background:rgba(120,120,128,.36); transition:background .25s; }
.sc-sw::after { content:""; position:absolute; top:2px; left:2px; width:19px; height:19px; border-radius:50%; background:#fff; box-shadow:0 2px 6px rgba(0,0,0,.35), 0 1px 1px rgba(0,0,0,.16); transition:transform .28s cubic-bezier(.3,.7,.4,1.1); }
.sc-z.on .sc-sw { background:#34c759; }
.sc-z.on .sc-sw::after { transform:translateX(15px); }
.sc-z:hover span { color:${T.text}; }
/* gates */
.sc-door + .sc-door { margin-top:10px; padding-top:10px; border-top:1px solid ${T.line}; }
.sc-door .top { display:flex; justify-content:space-between; align-items:baseline; font-size:13px; }
.sc-door .top b { font-size:11px; font-weight:600; letter-spacing:.1em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.sc-door.open .top b, .sc-door.moving .top b { color:${AMBER}; }
.sc-door .tr { height:4px; margin-top:8px; border-radius:2px; background:rgba(255,255,255,.1); }
.sc-door .fi { height:100%; border-radius:2px; background:${T.accent}; box-shadow:0 0 8px rgba(${A},.7); transition:width .25s linear; }
.sc-door.open .fi, .sc-door.moving .fi { background:${AMBER}; box-shadow:0 0 8px ${AMBER}; }
.sc-door .sc-btns { margin-top:8px; }
/* camera tiles */
.sc-tiles { display:grid; grid-template-columns:repeat(3, 1fr); gap:6px; }
.sc-tile { position:relative; height:52px; border-radius:9px; overflow:hidden; cursor:pointer; border:1px solid ${T.glassLine};
  background:linear-gradient(160deg, #1b2335, #0c1018); display:flex; align-items:flex-end; padding:5px 7px; }
.sc-tile img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:.85; filter:saturate(.8); }
.sc-tile span { position:relative; font-size:10px; font-weight:600; letter-spacing:.06em; text-shadow:0 1px 3px #000; }
.sc-tile i { position:absolute; right:6px; top:6px; width:5px; height:5px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 5px ${T.alarm}; }
.sc-tile:hover, .sc-tile.sel { border-color:rgba(${A},.7); }
.sc-tile.mot { border-color:${AMBER}; box-shadow:0 0 10px rgba(255,169,60,.45); }
.sc-tile.off { border-color:rgba(255,70,70,.45); background:#0b0e14; }
.sc-tile.off img, .sc-tile.off i { display:none; }
.sc-tile.off span { color:${T.dim}; }
.sc-tile.off::before { content:"OFFLINE"; position:absolute; right:7px; top:6px; font-size:9px; font-weight:700; letter-spacing:.12em; color:${T.alarm}; }
.sc-tile.off:hover, .sc-tile.off.sel { border-color:rgba(255,255,255,.5); }
.sc-c h4 em[data-on] { color:${T.dim}; } /* "n / 9 ONLINE": plain grey text */
/* events */
/* no inner scroll: the whole panel scrolls (.bms-list, like LIGHTING) */
.sc-ev { flex:none; }
.sc-evl { min-height:240px; }
.sc-e { display:flex; gap:10px; padding:6px 2px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; }
.sc-e b { width:40px; flex:none; font-weight:600; color:${T.dim}; font-variant-numeric:tabular-nums; }
.sc-e i { width:6px; height:6px; margin-top:5px; border-radius:50%; flex:none; background:${T.dim}; }
.sc-e.motion i { background:${AMBER}; }
.sc-e.arm i, .sc-e.ok i { background:${T.accent}; }
.sc-e.gate i { background:#9aa6bd; }
.sc-e.err i { background:${T.alarm}; box-shadow:0 0 6px ${T.alarm}; }
.sc-e.new { animation:scNew 1.2s ease-out; }
@keyframes scNew { from { background:rgba(255,169,60,.18); } to { background:transparent; } }
/* live view popup: same look as the CLIMATE popup (.cl-pop) - glass card, bold title, plain ×.
   The wrapper only centres the window over the plan; clicks outside fall through to the page
   and close it. */
.sc-pop { z-index:40; display:none; align-items:center; justify-content:center; pointer-events:none; }
.sc-pop.show { display:flex; }
/* dim under the live view: blurred layer (soft edges, no hard box), fades in; clicks still fall through */
.sc-pop::before { content:""; position:absolute; inset:10px; background:rgba(4,6,10,.6); filter:blur(28px); pointer-events:none; }
.sc-pop.show::before { animation:scDim .35s ease-out; }
.sc-pop.show .sc-win { animation:scWin .3s cubic-bezier(.3,.8,.25,1); }
.sc-win { position:relative; }
@keyframes scDim { from { opacity:0; } to { opacity:1; } }
@keyframes scWin { from { opacity:0; transform:translateY(8px) scale(.98); } to { opacity:1; transform:none; } }
.sc-win { pointer-events:auto; width:1000px; padding:18px 20px 20px; border-radius:18px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; }
.sc-win .hd { display:flex; align-items:center; gap:10px; margin-bottom:14px; }
.sc-win .hd b { font-size:16px; font-weight:700; }
.sc-win .hd span { font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.sc-win .hd .sp { flex:1; }
/* icon buttons: equal boxes, icon centred by flex (no text baseline offset) */
.sc-win .ib { width:24px; height:24px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${T.dim}; }
.sc-win .ib:hover { color:${T.text}; }
.sc-win .ib svg { display:block; width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
.sc-win .ib.x svg { width:14px; height:14px; }
/* gate popover on the plan (same card as .sc-win / CLIMATE popup) */
.sc-dp { z-index:41; width:320px; padding:18px 20px 20px; border-radius:18px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; }
.sc-dp .hd { display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; }
.sc-dp .hd b { font-size:16px; font-weight:700; }
.sc-dp .top span { color:${T.dim}; font-size:12px; }
.sc-dp .sc-btns .bms-btn { height:34px; }
.sc-dp .ib { width:24px; height:24px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${T.dim}; }
.sc-dp .ib:hover { color:${T.text}; }
.sc-dp .ib svg { display:block; width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; }
.sc-view { position:relative; height:540px; border-radius:12px; overflow:hidden; background:#06080d; }
.sc-view img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:grayscale(.25) contrast(1.08) brightness(.92); }
.sc-view .noise { position:absolute; inset:-50%; opacity:.10; pointer-events:none; animation:scNoise .4s steps(3) infinite;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E"); }
@keyframes scNoise { 0% { transform:translate(0,0); } 33% { transform:translate(-5%,3%); } 66% { transform:translate(4%,-4%); } }
.sc-view .ts { position:absolute; left:16px; top:14px; font-size:14px; font-weight:600; letter-spacing:.08em; font-variant-numeric:tabular-nums; text-shadow:0 1px 4px #000; }
.sc-view .rec { position:absolute; right:16px; top:14px; display:flex; align-items:center; gap:7px; font-size:12px; font-weight:700; letter-spacing:.16em; text-shadow:0 1px 4px #000; }
.sc-view .rec i { width:9px; height:9px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; animation:scBlink 1.2s infinite; }
.sc-view .nm { position:absolute; left:16px; bottom:14px; font-size:13px; font-weight:600; letter-spacing:.14em; text-shadow:0 1px 4px #000; }
.sc-view .none { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; color:${T.dim}; font-size:13px; letter-spacing:.06em; text-align:center; }
.sc-view .none b { font-size:15px; color:${T.text}; letter-spacing:.14em; }
.sc-view .none.lost { background:rgba(3,5,9,.35); }
.sc-view img.dead { filter:grayscale(1) brightness(.2) blur(1.5px) !important; }
.sc-view .none.lost b { color:${T.alarm}; font-size:22px; letter-spacing:.24em; }
.sc-view.lost .rec, .sc-view.lost .ts { display:none; }
.sc-view .mtag { position:absolute; right:16px; bottom:14px; display:none; padding:4px 10px; border-radius:8px; background:rgba(255,169,60,.18); color:${AMBER}; font-size:11px; font-weight:700; letter-spacing:.14em; }
.sc-view.mot .mtag { display:block; }
/* CAMERAS view: grid of all cameras (NVR style); click = the big live view */
.sc-grid { z-index:2; display:grid; grid-template-columns:repeat(3, 1fr); grid-auto-rows:1fr; gap:12px; }
.sc-cell { position:relative; overflow:hidden; border-radius:12px; cursor:pointer; background:#06080d; border:1px solid ${T.glassLine}; transition:border-color .2s, box-shadow .2s; }
.sc-cell:hover { border-color:rgba(${A},.7); }
.sc-cell img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:grayscale(.25) contrast(1.08) brightness(.92); }
.sc-cell .ts { position:absolute; left:12px; top:10px; font-size:11px; font-weight:600; letter-spacing:.08em; font-variant-numeric:tabular-nums; text-shadow:0 1px 4px #000; }
.sc-cell .lv { position:absolute; right:12px; top:10px; display:flex; align-items:center; gap:6px; font-size:10px; font-weight:700; letter-spacing:.16em; text-shadow:0 1px 4px #000; }
.sc-cell .lv i { width:7px; height:7px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 6px ${T.alarm}; animation:scBlink 1.2s infinite; }
.sc-cell .nm { position:absolute; left:12px; bottom:10px; font-size:11px; font-weight:600; letter-spacing:.14em; text-shadow:0 1px 4px #000; }
.sc-cell .mtag { position:absolute; right:12px; bottom:9px; display:none; padding:3px 8px; border-radius:7px; background:rgba(255,169,60,.18); color:${AMBER}; font-size:10px; font-weight:700; letter-spacing:.14em; }
.sc-cell.mot { border-color:${AMBER}; box-shadow:0 0 14px rgba(255,169,60,.45); }
.sc-cell.mot .mtag { display:block; }
.sc-cell .lost { position:absolute; inset:0; display:none; align-items:center; justify-content:center; background:rgba(3,5,9,.35); }
.sc-cell .lost b { color:${T.alarm}; font-size:15px; letter-spacing:.24em; }
.sc-cell.off { border-color:rgba(255,70,70,.45); }
.sc-cell.off img { filter:grayscale(1) brightness(.2) blur(1.5px); }
.sc-cell.off .lost { display:flex; }
.sc-cell.off .lv, .sc-cell.off .ts { display:none; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const UI = { cams: {}, tiles: {}, doors: {} };

  function build() {
    const host = BMS.planEl(SC.plan);
    if (!host || host.querySelector(".sc-panel")) return;
    css();
    el("div", "bms-bg", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "security" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "security") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>${SC.title}</b><span>${SC.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    const clock = el("div", "bms-ui bms-clock", host);
    const src = document.querySelector(".bms-clock:not(:empty)");
    if (src) clock.innerHTML = src.innerHTML;

    plan(host);
    panel(host);
    views(host);
    popup(host);
    if (window.SIM) simInit(); // start values before the listeners (no "disarmed" event on load)
    bind();
    if (window.SIM) simulate();
  }

  // ----- plan: garden drawing with cameras and gates ---------------------
  function plan(host) {
    const srcSvg = window.BMS_SVG && window.BMS_SVG[SC.svgFrom];
    if (!srcSvg) return;
    const L = (SC.layout && SC.layout.svg) || BMS.LAYOUT.svg;
    const box = el("div", "bms-svg", host, srcSvg.replace(new RegExp(`p${SC.svgFrom}_`, "g"), `p${SC.plan}_`));
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    UI.planBox = box;
    const svg = box.querySelector("svg");
    SC.dim.forEach((d) => svg.querySelectorAll(sel(d)).forEach((n) => n.classList.add("sc-dim")));
    svg.querySelectorAll("[fill]").forEach((n) => { if (n.getAttribute("fill").toLowerCase() === SC.lampFill) n.classList.add("sc-dim"); });
    UI.tip = el("div", "bms-tip", host);

    SC.cameras.forEach((c) => {
      const g = svg.querySelector(sel(c.svg));
      if (!g) return console.warn("[SECURITY] no camera", c.svg);
      g.classList.add("sc-cam");
      UI.cams[c.id] = g;
      g.addEventListener("click", camClick(c.id));
      hover(g, () => `<small>CAMERA</small>${c.name}`);
    });
    SC.doors.forEach((d) => {
      const g = svg.querySelector(sel(d.leaf));
      if (!g) return console.warn("[SECURITY] no leaf", d.leaf);
      g.classList.add("sc-leaf");
      g.style.transformBox = "view-box";
      UI.doors[d.id] = { leaf: g, rows: [] };
      // click = control popover first (no direct open / close: a misclick must not move the gate)
      g.addEventListener("click", (e) => { e.stopPropagation(); UI.tip.classList.remove("show"); if (closeAll()) return; openDoorPop(d, e); });
      hover(g, () => `<small>${d.name}</small>Click for controls`);
    });
  }

  function hover(node, html) {
    const host = BMS.planEl(SC.plan);
    node.addEventListener("mousemove", (e) => {
      const r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
      UI.tip.innerHTML = html();
      UI.tip.style.left = (e.clientX - r.left) / k + "px";
      UI.tip.style.top = (e.clientY - r.top) / k + "px";
      UI.tip.classList.add("show");
    });
    node.addEventListener("mouseleave", () => UI.tip.classList.remove("show"));
  }

  // ----- view switch: PLAN (drawing) / CAMERAS (grid of all cameras, same box as the plan) ----
  function views(host) {
    const L = (SC.layout && SC.layout.svg) || BMS.LAYOUT.svg;
    UI.vw = el("div", "bms-ui bms-sub", host, `<div data-v="plan">PLAN</div><div data-v="cams">CAMERAS</div>`); // = TECHNICAL sub-tabs
    UI.vw.querySelectorAll("[data-v]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); setView(b.dataset.v); }));

    // grid in the plan box, 3 columns (rows follow the camera count)
    UI.grid = el("div", "sc-w sc-grid", host);
    const G = (SC.layout && SC.layout.grid) || { top: L.y + 14, bottom: L.y + L.h - 20 };
    Object.assign(UI.grid.style, { left: L.x + "px", top: G.top + "px", width: L.w + "px", height: G.bottom - G.top + "px" });
    UI.cells = {};
    SC.cameras.forEach((c, i) => {
      const no = String(i + 1).padStart(2, "0");
      const g = el("div", "sc-cell", UI.grid,
        `${c.img ? `<img src="${c.img}" alt="" style="${imgStyle(c)}">` : ""}
         <div class="ts" data-ts></div><div class="lv"><i></i>LIVE</div>
         <div class="nm">CAM ${no} · ${c.name.toUpperCase()}</div><div class="mtag">MOTION</div><div class="lost"><b>NO SIGNAL</b></div>`);
      g.onclick = camClick(c.id);
      UI.cells[c.id] = g;
    });
    // one clock for all cells (only while the grid is shown)
    setInterval(() => {
      if (UI.view !== "cams") return;
      const d = new Date(), t = d.toLocaleDateString("en-GB").replace(/\//g, "-") + "  " + d.toLocaleTimeString("en-GB");
      UI.grid.querySelectorAll("[data-ts]").forEach((x) => (x.textContent = t));
    }, 1000);

    let v = "plan";
    try { v = localStorage.getItem("bms_security_view") || "plan"; } catch (e) {}
    setView(v);
  }
  function setView(v) {
    UI.view = v === "cams" ? "cams" : "plan";
    if (UI.planBox) UI.planBox.style.display = UI.view === "plan" ? "" : "none";
    UI.grid.style.display = UI.view === "cams" ? "" : "none";
    UI.vw.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === UI.view));
    closeDoorPop();
    if (UI.tip) UI.tip.classList.remove("show");
    try { localStorage.setItem("bms_security_view", UI.view); } catch (e) {}
  }

  // ----- right panel -----------------------------------------------------
  function panel(host) {
    const P = (SC.layout && SC.layout.panel) || BMS.LAYOUT.panel;
    const box = el("div", "bms-ui sc-panel", host);
    Object.assign(box.style, { left: P.x + "px", top: P.y + "px", width: P.w + "px", height: P.h + "px" });
    el("div", "bms-ph", box, `<h2>SECURITY</h2>`);
    const p = el("div", "bms-list", box); // cards scroll like the LIGHTING panel

    // alarm system
    UI.alarm = el("div", "bms-card sc-c", p,
      `<h4>ALARM SYSTEM</h4>
       <div class="sc-state"><i></i><div><b data-st></b><small data-sub></small></div></div>
       <div class="sc-btns"><button class="bms-btn" data-m="0">DISARM</button><button class="bms-btn" data-m="2">NIGHT</button><button class="bms-btn" data-m="1">AWAY</button></div>
       <div class="sc-zones">${SC.zones.map((z) => `<div class="sc-z" data-z="${z.id}" title="Arm / disarm this zone"><i></i><span>${z.name}</span><b></b><div class="sc-sw"></div></div>`).join("")}</div>`);
    UI.alarm.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => setMode(+b.dataset.m)));
    SC.zones.forEach((z) => (UI.alarm.querySelector(`[data-z="${z.id}"]`).onclick = () => toggleZone(z)));

    // gates
    const gc = el("div", "bms-card sc-c", p, `<h4>GATES</h4>`);
    SC.doors.forEach((d) => doorBlock(gc, d, d.name));

    // cameras
    const cc = el("div", "bms-card sc-c", p, `<h4>CAMERAS <em data-on></em></h4><div class="sc-tiles"></div>`);
    UI.camCount = cc.querySelector("[data-on]");
    const tl = cc.querySelector(".sc-tiles");
    SC.cameras.forEach((c) => {
      const t = el("div", "sc-tile", tl, `${c.img ? `<img src="${c.img}" alt="" style="${imgStyle(c)}">` : ""}<span>${c.name}</span><i></i>`);
      t.onclick = camClick(c.id);
      t.onmouseenter = () => UI.cams[c.id] && UI.cams[c.id].classList.add("sel");
      t.onmouseleave = () => UI.cams[c.id] && UI.cams[c.id].classList.remove("sel");
      UI.tiles[c.id] = t;
    });

    // events
    const ev = el("div", "bms-card sc-c sc-ev", p, `<h4>EVENTS TODAY</h4><div class="sc-evl"></div>`);
    UI.events = ev.querySelector(".sc-evl");
    SC.events.forEach((e) => addEvent(e[1], e[2], e[0], true));
  }

  const imgStyle = (c) => { const [z, x, y] = c.view || [1, 50, 50]; return `transform:scale(${z});transform-origin:${x}% ${y}%`; };

  // the log stays in time order (newest on top), also for events with an earlier time
  // (e.g. "camera offline since 13:47" reported later)
  function addEvent(text, kind, time, old) {
    const t = time || hhmm();
    const r = el("div", "sc-e " + (kind || "") + (old ? "" : " new"), null, `<b>${t}</b><i></i><span>${text}</span>`);
    r.dataset.t = t;
    const after = [...UI.events.children].find((n) => n.dataset.t < t); // "HH:MM" compares as text
    UI.events.insertBefore(r, after || null);
  }

  // ----- alarm mode --------------------------------------------------------
  // buttons = presets of zones: DISARM none, NIGHT the night zones, AWAY all; one zone = its switch.
  // The mode GA is the summary of the armed set (computed here for the demo; on LM the alarm panel
  // reports it).
  let arming = null;
  const presetOf = (m) => SC.zones.filter((z) => m === 1 || (m === 2 && z.night !== false));
  function modeOf() {
    const on = SC.zones.filter((z) => num(z.arm)).map((z) => z.id).join(), night = presetOf(2).map((z) => z.id).join();
    return !on ? 0 : on === SC.zones.map((z) => z.id).join() ? 1 : on === night ? 2 : 3;
  }
  const writeMode = () => { const m = modeOf(); if (num(SC.ga.mode) !== m) BMS.write(SC.ga.mode, m); };
  function applyPreset(m) {
    const set = presetOf(m);
    SC.zones.forEach((z) => { const v = set.includes(z) ? 1 : 0; if (num(z.arm) !== v) BMS.write(z.arm, v); });
    writeMode();
  }
  function setMode(m) {
    clearInterval(arming && arming.t);
    arming = null;
    if (m === 0) { applyPreset(0); renderAlarm(); return; }
    if (num(SC.ga.mode) === m) { renderAlarm(); return; }
    let left = SC.exitDelay; // exit delay: time to leave before the zones arm
    arming = { m, left, t: setInterval(() => {
      arming.left = --left;
      if (left <= 0) { clearInterval(arming.t); arming = null; applyPreset(m); }
      renderAlarm();
    }, 1000) };
    renderAlarm();
  }
  function toggleZone(z) {
    if (arming) { clearInterval(arming.t); arming = null; } // manual change cancels a running preset
    const v = num(z.arm) ? 0 : 1;
    BMS.write(z.arm, v);
    addEvent(`${z.name} ${v ? "armed" : "disarmed"}`, v ? "arm" : "ok");
    writeMode();
    renderAlarm();
  }
  const MODE_TXT = ["DISARMED", "ARMED · AWAY", "ARMED · NIGHT", "ARMED · PARTIAL"];
  function renderAlarm() {
    const m = num(SC.ga.mode), st = UI.alarm.querySelector(".sc-state");
    const open = SC.zones.filter((z) => num(z.ga)), armed = SC.zones.filter((z) => num(z.arm));
    st.className = "sc-state" + (arming ? " arming" : m ? " armed" : "");
    UI.alarm.querySelector("[data-st]").textContent = arming ? `ARMING · ${arming.left} s` : MODE_TXT[m] || MODE_TXT[3];
    UI.alarm.querySelector("[data-sub]").textContent = arming
      ? `${arming.m === 1 ? "Away" : "Night"} mode`
      : open.length ? `${open.length} zone${open.length > 1 ? "s" : ""} open · ${open.map((z) => z.name).join(", ")}`
      : m === 3 ? `Armed: ${armed.map((z) => z.name).join(", ")}`
      : m ? "All armed zones closed" : "All zones ready";
    UI.alarm.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === (arming ? arming.m : m)));
    // zone row: OPEN (door / window / motion) wins; armed -> ARMED; not armed while others are -> OFF
    SC.zones.forEach((z) => {
      const r = UI.alarm.querySelector(`[data-z="${z.id}"]`), o = !!num(z.ga), a = !!num(z.arm);
      const s = o ? "open" : a ? "armed" : m ? "off" : "ready";
      ["open", "off", "armed"].forEach((k) => r.classList.toggle(k, s === k));
      r.classList.toggle("on", a);
      r.querySelector("b").textContent = s.toUpperCase();
    });
  }

  // ----- gates ---------------------------------------------------------------
  const doorState = {}; // id -> { dir, since }
  // one control block (status, position bar, OPEN / STOP / CLOSE): used in the GATES card and
  // in the popover on the plan; renderDoor updates every block of the door
  function doorBlock(parent, d, label) {
    const r = el("div", "sc-door", parent,
      `<div class="top"><span>${label}</span><b data-ds></b></div><div class="tr"><div class="fi"></div></div>
       <div class="sc-btns"><button class="bms-btn" data-a="open">OPEN</button><button class="bms-btn" data-a="stop">STOP</button><button class="bms-btn" data-a="close">CLOSE</button></div>`);
    UI.doors[d.id] = UI.doors[d.id] || { rows: [] };
    UI.doors[d.id].rows.push(r);
    r.querySelector('[data-a="open"]').onclick = () => BMS.write(d.cmd, 1);
    r.querySelector('[data-a="close"]').onclick = () => BMS.write(d.cmd, 0);
    r.querySelector('[data-a="stop"]').onclick = () => BMS.write(d.stop, 1);
    if (doorState[d.id]) renderDoor(d);
    return r;
  }
  function renderDoor(d) {
    const pos = Math.max(0, Math.min(100, num(d.pos))), u = UI.doors[d.id], s = doorState[d.id] || {};
    if (u.leaf) {
      u.leaf.style.transform = `translate(${((d.move[0] * pos) / 100).toFixed(1)}px, ${((d.move[1] * pos) / 100).toFixed(1)}px)`;
      u.leaf.style.opacity = (1 - (d.fade * pos) / 100).toFixed(2);
      u.leaf.classList.toggle("open", pos > 0);
    }
    const moving = !!s.dir;
    let txt = "CLOSED";
    if (moving) txt = `${s.dir > 0 ? "OPENING" : "CLOSING"} · ${pos.toFixed(0)} %`;
    else if (pos >= 100) { const min = s.since ? Math.floor((Date.now() - s.since) / 60000) : 0; txt = min ? `OPEN · ${min} MIN` : "OPEN"; }
    else if (pos > 0) txt = `STOPPED · ${pos.toFixed(0)} %`;
    (u.rows || []).forEach((row) => {
      row.classList.toggle("open", pos > 0 && !moving);
      row.classList.toggle("moving", moving);
      row.querySelector(".fi").style.width = pos.toFixed(0) + "%";
      row.querySelector("[data-ds]").textContent = txt;
    });
  }

  // popover on the plan after a click on a gate leaf (CLIMATE popup style), placed above the click
  let doorPop = null;
  function openDoorPop(d, e) {
    closeDoorPop();
    if (cur) closeCam();
    const host = BMS.planEl(SC.plan), r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const p = el("div", "sc-w sc-dp", host, `<div class="hd"><b>${d.name}</b><div class="ib x" title="Close">${ICON.x}</div></div>`);
    const row = doorBlock(p, d, "Position");
    p.addEventListener("click", (ev) => ev.stopPropagation());
    p.querySelector(".x").onclick = closeDoorPop;
    const W = p.offsetWidth, H = p.offsetHeight;
    p.style.left = Math.max(20, Math.min(1900 - W, x - W / 2)) + "px";
    p.style.top = (y - H - 18 > 20 ? y - H - 18 : Math.min(1060 - H, y + 18)) + "px";
    doorPop = { p, d, row };
  }
  function closeDoorPop() {
    if (!doorPop) return;
    const u = UI.doors[doorPop.d.id];
    u.rows = u.rows.filter((x) => x !== doorPop.row);
    doorPop.p.remove();
    doorPop = null;
  }

  // ----- cameras: live view popup --------------------------------------------
  let cur = null, tsTimer = 0;
  const ICON = {
    prev: `<svg viewBox="0 0 16 16"><path d="M10 3 L5 8 L10 13"/></svg>`,
    next: `<svg viewBox="0 0 16 16"><path d="M6 3 L11 8 L6 13"/></svg>`,
    x: `<svg viewBox="0 0 14 14"><path d="M2 2 L12 12 M12 2 L2 12"/></svg>`,
  };
  function popup(host) {
    const L = (SC.layout && SC.layout.svg) || BMS.LAYOUT.svg; // centred over the plan
    UI.pop = el("div", "sc-w sc-pop", host,
      `<div class="sc-win"><div class="hd"><b data-cn></b><span data-cs></span><div class="sp"></div>
         <div class="ib" data-p title="Previous camera">${ICON.prev}</div><div class="ib" data-n title="Next camera">${ICON.next}</div><div class="ib x" title="Close">${ICON.x}</div></div>
       <div class="sc-view"><div data-img></div><div class="noise"></div><div class="ts" data-ts></div><div class="rec"><i></i>REC</div><div class="nm" data-cm></div><div class="mtag">MOTION</div></div></div>`);
    Object.assign(UI.pop.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    // clicks inside the window stay there; any other click on the page closes it (as in CLIMATE)
    UI.pop.querySelector(".sc-win").addEventListener("click", (e) => e.stopPropagation());
    host.addEventListener("click", closeAll);
    UI.pop.querySelector(".x").onclick = closeCam;
    const step = (k) => { const i = SC.cameras.findIndex((c) => c.id === cur); openCam(SC.cameras[(i + k + SC.cameras.length) % SC.cameras.length].id); };
    UI.pop.querySelector("[data-p]").onclick = () => step(-1);
    UI.pop.querySelector("[data-n]").onclick = () => step(1);
  }
  function openCam(id) {
    const c = SC.cameras.find((x) => x.id === id);
    if (!c) return;
    closeDoorPop(); // one popup at a time
    cur = id;
    Object.values(UI.cams).forEach((g) => g.classList.remove("sel"));
    Object.values(UI.tiles).forEach((t) => t.classList.remove("sel"));
    UI.cams[id] && UI.cams[id].classList.add("sel");
    UI.tiles[id] && UI.tiles[id].classList.add("sel");
    UI.pop.querySelector("[data-cn]").textContent = c.name;
    const no = String(SC.cameras.indexOf(c) + 1).padStart(2, "0"), on = camOn(c);
    UI.pop.querySelector("[data-cs]").textContent = `CAM ${no} · ${on ? "LIVE" : "OFFLINE"}`;
    UI.pop.querySelector("[data-cm]").textContent = `CAM ${no} · ${c.name.toUpperCase()}`;
    UI.pop.querySelector(".sc-view").classList.toggle("lost", !on);
    const src = c.stream || c.img;
    // offline: last frame barely visible under the NO SIGNAL text
    UI.pop.querySelector("[data-img]").innerHTML = !on
      ? `${c.img ? `<img class="dead" src="${c.img}" alt="" style="${imgStyle(c)}">` : ""}<div class="none lost"><b>NO SIGNAL</b>Camera unavailable · connection lost at ${offSince[c.id] || "--:--"}</div>`
      : src
      ? `<img src="${src}" alt="" style="${c.stream ? "" : imgStyle(c)}">`
      : `<div class="none"><b>NO PREVIEW IN THE DEMO</b>On LogicMachine this view shows the camera / NVR stream</div>`;
    UI.pop.querySelector(".sc-view").classList.toggle("mot", UI.cams[id] && UI.cams[id].classList.contains("mot"));
    UI.pop.classList.add("show");
    const ts = () => {
      const d = new Date();
      UI.pop.querySelector("[data-ts]").textContent = d.toLocaleDateString("en-GB").replace(/\//g, "-") + "  " + d.toLocaleTimeString("en-GB");
      // on LM: refresh the snapshot of a real camera
      if (c.stream && camOn(c)) { const im = UI.pop.querySelector("[data-img] img"); if (im) im.src = c.stream + (c.stream.includes("?") ? "&" : "?") + "t=" + Date.now(); }
    };
    clearInterval(tsTimer);
    ts();
    tsTimer = setInterval(ts, c.stream ? SC.refreshMs : 1000);
  }
  // with a popup open, a click outside it only closes it (also on a camera / tile / gate); returns true if one was open
  function closeAll() {
    const open = !!(cur || doorPop);
    if (cur) closeCam();
    closeDoorPop();
    return open;
  }
  function camClick(id) { return (e) => { e.stopPropagation(); if (closeAll()) return; openCam(id); }; }
  function closeCam() {
    UI.pop.classList.remove("show");
    clearInterval(tsTimer);
    if (cur) { UI.cams[cur] && UI.cams[cur].classList.remove("sel"); UI.tiles[cur] && UI.tiles[cur].classList.remove("sel"); }
    cur = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (cur) closeCam(); closeDoorPop(); });
  // leaving the page (any plan change) closes the popups, so they are not open on return
  const onPlan = () => { if (cur) closeCam(); closeDoorPop(); };
  document.body ? document.body.addEventListener("showplan", onPlan) : document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", onPlan));
  if (window.jQuery) window.jQuery(document).ready(() => window.jQuery("body").on("showplan", onPlan));

  // ----- camera online status ------------------------------------------------
  const offSince = {}; // id -> "HH:MM" when the camera went offline
  const camOn = (c) => { if (!c.online) return true; const v = BMS.value(c.online); return v == null || v === "" || +v === 1; };
  function renderCams() {
    let n = 0;
    SC.cameras.forEach((c) => {
      const on = camOn(c);
      if (on) n++;
      UI.cams[c.id] && UI.cams[c.id].classList.toggle("off", !on);
      UI.tiles[c.id] && UI.tiles[c.id].classList.toggle("off", !on);
      UI.cells && UI.cells[c.id] && UI.cells[c.id].classList.toggle("off", !on);
    });
    UI.camCount.textContent = `${n} / ${SC.cameras.length} ONLINE`;
    UI.camCount.classList.toggle("bad", n < SC.cameras.length);
    if (cur) openCam(cur); // refresh the open live view
  }
  // camera went offline / back online: event, alarm on the ALARMS page
  function camChanged(c) {
    const on = camOn(c), al = BMS.ALARMS, id = "cam_" + c.id;
    if (!on) {
      offSince[c.id] = offSince[c.id] || hhmm();
      const [h, m] = offSince[c.id].split(":").map(Number), t = new Date().setHours(h, m, 0, 0);
      addEvent(`${c.name} camera · offline`, "err", offSince[c.id]);
      if (al && al.raise) al.raise({ id, sev: "alarm", sys: "security", text: "Camera offline · no signal", place: c.name, t });
    } else {
      delete offSince[c.id];
      addEvent(`${c.name} camera · back online`, "ok");
      if (al && al.resolve) al.resolve(id);
    }
    renderCams();
  }

  function motion(id) {
    const c = SC.cameras.find((x) => x.id === id), g = UI.cams[id], t = UI.tiles[id];
    if (!c || !camOn(c)) return; // an offline camera reports nothing
    const cell = UI.cells && UI.cells[id];
    g && g.classList.add("mot");
    t && t.classList.add("mot");
    cell && cell.classList.add("mot");
    if (cur === id) UI.pop.querySelector(".sc-view").classList.add("mot");
    addEvent(`Motion · ${c.name} camera`, "motion");
    setTimeout(() => {
      g && g.classList.remove("mot");
      t && t.classList.remove("mot");
      cell && cell.classList.remove("mot");
      if (cur === id) UI.pop.querySelector(".sc-view").classList.remove("mot");
    }, SC.motion.show * 1000);
  }
  BMS.SECURITY.motion.trigger = motion;

  // ----- listeners -------------------------------------------------------------
  function bind() {
    let lastMode = num(SC.ga.mode);
    BMS.listen(SC.ga.mode, (v) => {
      renderAlarm();
      if (+v === lastMode) return;
      lastMode = +v;
      // partial: the zone switch already logged its own event
      if (+v !== 3) addEvent(+v === 1 ? "Armed · AWAY" : +v === 2 ? "Armed · NIGHT" : "System disarmed", +v ? "arm" : "ok");
    });
    SC.zones.forEach((z) => { BMS.listen(z.ga, renderAlarm); BMS.listen(z.arm, renderAlarm); });
    renderAlarm();
    // cameras: offline at start -> event + alarm once; later changes -> camChanged
    SC.cameras.forEach((c) => {
      if (!c.online) return;
      let was = camOn(c);
      if (!was) camChanged(c);
      BMS.listen(c.online, () => { const on = camOn(c); if (on !== was) { was = on; camChanged(c); } });
    });
    renderCams();
    SC.doors.forEach((d) => {
      doorState[d.id] = { dir: 0, since: num(d.pos) >= 100 ? Date.now() : 0 };
      BMS.listen(d.pos, (v) => {
        const s = doorState[d.id];
        if (+v >= 100 && !s.since) s.since = Date.now();
        if (+v < 100) s.since = 0;
        renderDoor(d);
      });
      // commands = direction until the end position (the actuator reports pos)
      BMS.listen(d.cmd, (v) => {
        const s = doorState[d.id], p = num(d.pos), dir = +v ? 1 : -1;
        if ((dir > 0 && p >= 100) || (dir < 0 && p <= 0)) return;
        s.dir = dir;
        addEvent(`${d.name} ${dir > 0 ? "opening" : "closing"}`, "gate");
        renderDoor(d);
      });
      BMS.listen(d.stop, () => { doorState[d.id].dir = 0; renderDoor(d); });
      renderDoor(d);
    });
    setInterval(() => SC.doors.forEach(renderDoor), 30000); // "OPEN · n MIN"
  }

  // ----- demo simulator (stand only): gate drives, garage zone, random motion ---
  function simInit() {
    const S = window.SIM;
    SC.doors.forEach((d) => { if (S.values[d.pos] == null) S.set(d.pos, 0); });
    SC.zones.forEach((z) => { if (S.values[z.ga] == null) S.set(z.ga, 0); if (S.values[z.arm] == null) S.set(z.arm, 0); });
    if (S.values[SC.ga.mode] == null) S.set(SC.ga.mode, 0);
    const off = SC.demoOffline || {};
    SC.cameras.forEach((c) => {
      if (!c.online || S.values[c.online] != null) return;
      S.set(c.online, off[c.id] ? 0 : 1);
      if (off[c.id]) offSince[c.id] = off[c.id];
    });
  }
  function simulate() {
    const S = window.SIM;
    const gz = SC.zones.find((z) => z.id === "garage");
    setInterval(() => {
      SC.doors.forEach((d) => {
        const s = doorState[d.id];
        if (!s.dir) return;
        let p = num(d.pos) + (s.dir * 100 * 0.25) / d.travel;
        if (p >= 100 || p <= 0) {
          p = Math.max(0, Math.min(100, p));
          s.dir = 0;
          addEvent(`${d.name} ${p >= 100 ? "open" : "closed"}`, "gate");
        }
        S.set(d.pos, +p.toFixed(1));
        if (d.id === "garage" && gz) S.set(gz.ga, p > 0 ? 1 : 0); // garage zone open while the door is not closed
      });
    }, 250);
    const next = () => setTimeout(() => {
      const live = SC.cameras.filter(camOn);
      if (live.length) motion(live[Math.floor(Math.random() * live.length)].id);
      next();
    }, (SC.motion.min + Math.random() * (SC.motion.max - SC.motion.min)) * 1000);
    next();
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
