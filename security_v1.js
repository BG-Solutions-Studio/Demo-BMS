"use strict";
// =====================================================================
// SECURITY v1 — perimeter page (plan 60)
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
    dim: ["#LAMPS_garden", "#LAMPS_p0", "#gate_lights", "#garage_lamps"], // lamps drawn grey here
    lampFill: "#31ff72", // + every shape with the lamp colour from Illustrator (terrace etc.)
    exitDelay: 10, // s, countdown before arming (UI)
    ga: {
      mode: "8/1/1", // alarm mode: 0 disarmed, 1 armed away, 2 armed night (HOME reads it as "armed")
    },
    // sliding gate / sectional garage door: cmd 1 open / 0 close, stop 1, pos 0…100 % (100 = open)
    doors: [
      { id: "gate", name: "Entrance gate", cmd: "6/1/1", stop: "6/1/21", pos: "6/1/11", leaf: "#entrance_gate_leaf", travel: 12, move: [220, 0], fade: 0 },
      { id: "garage", name: "Garage door", cmd: "6/1/2", stop: "6/1/22", pos: "6/1/12", leaf: "#garage_door_leaf", travel: 10, move: [72, 0], fade: 0.65 },
    ],
    // alarm zones: 0 ready, 1 open / violated
    zones: [
      { id: "perimeter", name: "Perimeter · cameras", ga: "8/2/1" },
      { id: "ground", name: "Ground floor", ga: "8/2/2" },
      { id: "first", name: "First floor", ga: "8/2/3" },
      { id: "garage", name: "Garage", ga: "8/2/4" },
    ],
    // cameras: svg = group id in the plan; img = still for the demo live view (security/img, generated
    // from the plan + house photo), optional view = [zoom, x %, y %] crop
    // stream = on LM: snapshot URL of the camera / NVR (refreshed every refreshMs) - not used on the stand
    refreshMs: 1000,
    cameras: [
      { id: "gate", name: "Gate", svg: "#cam_gate", img: "security/img/cam_gate_cctv_v1.jpg" },
      { id: "driveway", name: "Driveway", svg: "#cam_driveway", img: "security/img/cam_driveway_cctv_v1.jpg" },
      { id: "south", name: "South side", svg: "#cam_entry", img: "security/img/cam_south_cctv_v1.jpg" }, // svg id from the plan (was "Entrance")
      { id: "nw", name: "Corner NW", svg: "#cam_corner_nw", img: "security/img/cam_nw_cctv_v1.jpg" },
      { id: "north", name: "North path", svg: "#cam_north_path", img: "security/img/cam_north_cctv_v1.jpg" },
      { id: "ne", name: "North-east", svg: "#cam_north_east", img: "security/img/cam_ne_cctv_v1.jpg" },
      { id: "pool", name: "Pool", svg: "#cam_pool", img: "security/img/cam_pool_cctv_v1.jpg" },
      { id: "garden", name: "Garden", svg: "#cam_garden", img: "security/img/cam_garden_cctv_v1.jpg" },
      { id: "se", name: "Corner SE", svg: "#cam_corner_se", img: "security/img/cam_se_cctv_v1.jpg" },
    ],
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
    s.textContent = `
.sc, .sc * { box-sizing:border-box; }
.sc { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
/* plan */
.sc-dim, .sc-dim * { fill:#2b313d !important; stroke:#4a5263 !important; filter:none !important; }
.sc-cam { cursor:pointer; }
.sc-cam > path:first-child { fill:rgb(${A}) !important; fill-opacity:.05 !important; stroke:rgba(${A},.55) !important; transition:fill-opacity .3s; }
.sc-cam rect { stroke:rgb(${A}) !important; }
.sc-cam circle { fill:rgb(${A}) !important; }
.sc-cam:hover > path:first-child, .sc-cam.sel > path:first-child { fill-opacity:.16 !important; }
.sc-cam.mot > path:first-child { fill:${AMBER} !important; stroke:${AMBER} !important; animation:scPulse 1s ease-in-out infinite; }
.sc-cam.mot rect { stroke:${AMBER} !important; }
.sc-cam.mot circle { fill:${AMBER} !important; }
@keyframes scPulse { 0%,100% { fill-opacity:.10; } 50% { fill-opacity:.32; } }
.sc-leaf { cursor:pointer; transition:transform .25s linear, opacity .25s; }
.sc-leaf rect { stroke:rgb(${A}) !important; }
.sc-leaf.open rect { stroke:${AMBER} !important; }
/* right panel */
.sc-panel { display:flex; flex-direction:column; gap:12px; }
.sc-c { padding:12px 16px; flex:none; }
.sc-c h4 { margin:0 0 8px; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.sc-c h4 em { font-style:normal; font-size:11px; letter-spacing:.08em; color:${T.accent}; }
.sc-state { display:flex; align-items:center; gap:12px; }
.sc-state i { width:12px; height:12px; border-radius:50%; flex:none; background:${T.dim}; }
.sc-state b { font-size:24px; font-weight:500; letter-spacing:.02em; }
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
.sc-tile { position:relative; height:40px; border-radius:9px; overflow:hidden; cursor:pointer; border:1px solid ${T.glassLine};
  background:linear-gradient(160deg, #1b2335, #0c1018); display:flex; align-items:flex-end; padding:5px 7px; }
.sc-tile img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:.85; filter:saturate(.8); }
.sc-tile span { position:relative; font-size:10px; font-weight:600; letter-spacing:.06em; text-shadow:0 1px 3px #000; }
.sc-tile i { position:absolute; right:6px; top:6px; width:5px; height:5px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 5px ${T.alarm}; }
.sc-tile:hover, .sc-tile.sel { border-color:rgba(${A},.7); }
.sc-tile.mot { border-color:${AMBER}; box-shadow:0 0 10px rgba(255,169,60,.45); }
/* events */
.sc-ev { flex:1; min-height:0; display:flex; flex-direction:column; }
.sc-evl { flex:1; min-height:0; overflow-y:auto; scrollbar-width:thin; scrollbar-color:#2a3040 transparent; }
.sc-e { display:flex; gap:10px; padding:6px 2px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; }
.sc-e b { width:40px; flex:none; font-weight:600; color:${T.dim}; font-variant-numeric:tabular-nums; }
.sc-e i { width:6px; height:6px; margin-top:5px; border-radius:50%; flex:none; background:${T.dim}; }
.sc-e.motion i { background:${AMBER}; }
.sc-e.arm i, .sc-e.ok i { background:${T.accent}; }
.sc-e.gate i { background:#9aa6bd; }
.sc-e.new { animation:scNew 1.2s ease-out; }
@keyframes scNew { from { background:rgba(255,169,60,.18); } to { background:transparent; } }
/* live view popup */
.sc-pop { z-index:40; left:170px; top:150px; width:1320px; height:880px; display:none; align-items:center; justify-content:center; background:rgba(3,6,12,.55); -webkit-backdrop-filter:blur(6px); backdrop-filter:blur(6px); }
.sc-pop.show { display:flex; }
.sc-win { width:1040px; padding:14px; border-radius:20px; }
.sc-win .hd { display:flex; align-items:center; gap:12px; padding:2px 4px 12px; }
.sc-win .hd b { font-size:15px; font-weight:600; letter-spacing:.08em; }
.sc-win .hd span { font-size:11px; letter-spacing:.14em; color:${T.dim}; }
.sc-win .hd .x { margin-left:auto; width:34px; height:34px; border-radius:17px; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:18px; color:${T.dim}; border:1px solid ${T.glassLine}; }
.sc-win .hd .x:hover, .sc-win .nav:hover { color:${T.text}; background:rgba(255,255,255,.06); }
.sc-win .nav { width:34px; height:34px; border-radius:17px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${T.dim}; border:1px solid ${T.glassLine}; font-size:16px; }
.sc-view { position:relative; height:585px; border-radius:12px; overflow:hidden; background:#06080d; }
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
.sc-view .mtag { position:absolute; right:16px; bottom:14px; display:none; padding:4px 10px; border-radius:8px; background:rgba(255,169,60,.18); color:${AMBER}; font-size:11px; font-weight:700; letter-spacing:.14em; }
.sc-view.mot .mtag { display:block; }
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
    popup(host);
    if (window.SIM) simInit(); // start values before the listeners (no "disarmed" event on load)
    bind();
    if (window.SIM) simulate();
  }

  // ----- plan: garden drawing with cameras and gates ---------------------
  function plan(host) {
    const srcSvg = window.BMS_SVG && window.BMS_SVG[SC.svgFrom];
    if (!srcSvg) return;
    const L = BMS.LAYOUT.svg;
    const box = el("div", "bms-svg", host, srcSvg.replace(new RegExp(`p${SC.svgFrom}_`, "g"), `p${SC.plan}_`));
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    const svg = box.querySelector("svg");
    SC.dim.forEach((d) => svg.querySelectorAll(sel(d)).forEach((n) => n.classList.add("sc-dim")));
    svg.querySelectorAll("[fill]").forEach((n) => { if (n.getAttribute("fill").toLowerCase() === SC.lampFill) n.classList.add("sc-dim"); });
    UI.tip = el("div", "bms-tip", host);

    SC.cameras.forEach((c) => {
      const g = svg.querySelector(sel(c.svg));
      if (!g) return console.warn("[SECURITY] no camera", c.svg);
      g.classList.add("sc-cam");
      UI.cams[c.id] = g;
      g.addEventListener("click", (e) => { e.stopPropagation(); openCam(c.id); });
      hover(g, () => `<small>CAMERA</small>${c.name}`);
    });
    SC.doors.forEach((d) => {
      const g = svg.querySelector(sel(d.leaf));
      if (!g) return console.warn("[SECURITY] no leaf", d.leaf);
      g.classList.add("sc-leaf");
      g.style.transformBox = "view-box";
      UI.doors[d.id] = { leaf: g };
      g.addEventListener("click", (e) => { e.stopPropagation(); toggleDoor(d); });
      hover(g, () => `<small>${d.name}</small>Click to ${num(d.pos) > 0 ? "close" : "open"}`);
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

  // ----- right panel -----------------------------------------------------
  function panel(host) {
    const P = BMS.LAYOUT.panel;
    const p = el("div", "bms-ui sc-panel", host);
    Object.assign(p.style, { left: P.x + "px", top: P.y + "px", width: P.w + "px", height: P.h + "px" });
    el("div", "bms-ph", p, `<h2>SECURITY</h2>`);

    // alarm system
    UI.alarm = el("div", "bms-card sc-c", p,
      `<h4>ALARM SYSTEM</h4>
       <div class="sc-state"><i></i><div><b data-st></b><small data-sub></small></div></div>
       <div class="sc-btns"><button class="bms-btn" data-m="0">DISARM</button><button class="bms-btn" data-m="2">NIGHT</button><button class="bms-btn" data-m="1">AWAY</button></div>
       <div class="sc-zones">${SC.zones.map((z) => `<div class="sc-z" data-z="${z.id}"><i></i><span>${z.name}</span><b></b></div>`).join("")}</div>`);
    UI.alarm.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => setMode(+b.dataset.m)));

    // gates
    const gc = el("div", "bms-card sc-c", p, `<h4>GATES</h4>`);
    SC.doors.forEach((d) => {
      const r = el("div", "sc-door", gc,
        `<div class="top"><span>${d.name}</span><b data-ds></b></div><div class="tr"><div class="fi"></div></div>
         <div class="sc-btns"><button class="bms-btn" data-a="open">OPEN</button><button class="bms-btn" data-a="stop">STOP</button><button class="bms-btn" data-a="close">CLOSE</button></div>`);
      UI.doors[d.id] = Object.assign(UI.doors[d.id] || {}, { row: r });
      r.querySelector('[data-a="open"]').onclick = () => BMS.write(d.cmd, 1);
      r.querySelector('[data-a="close"]').onclick = () => BMS.write(d.cmd, 0);
      r.querySelector('[data-a="stop"]').onclick = () => BMS.write(d.stop, 1);
    });

    // cameras
    const cc = el("div", "bms-card sc-c", p, `<h4>CAMERAS <em>${SC.cameras.length} / ${SC.cameras.length} ONLINE</em></h4><div class="sc-tiles"></div>`);
    const tl = cc.querySelector(".sc-tiles");
    SC.cameras.forEach((c) => {
      const t = el("div", "sc-tile", tl, `${c.img ? `<img src="${c.img}" alt="" style="${imgStyle(c)}">` : ""}<span>${c.name}</span><i></i>`);
      t.onclick = () => openCam(c.id);
      t.onmouseenter = () => UI.cams[c.id] && UI.cams[c.id].classList.add("sel");
      t.onmouseleave = () => UI.cams[c.id] && UI.cams[c.id].classList.remove("sel");
      UI.tiles[c.id] = t;
    });

    // events
    const ev = el("div", "bms-card sc-c sc-ev", p, `<h4>EVENTS TODAY</h4><div class="sc-evl"></div>`);
    ev.style.flex = "1";
    UI.events = ev.querySelector(".sc-evl");
    SC.events.forEach((e) => addEvent(e[1], e[2], e[0], true));
  }

  const imgStyle = (c) => { const [z, x, y] = c.view || [1, 50, 50]; return `transform:scale(${z});transform-origin:${x}% ${y}%`; };

  function addEvent(text, kind, time, old) {
    const r = el("div", "sc-e " + (kind || "") + (old ? "" : " new"), null, `<b>${time || hhmm()}</b><i></i><span>${text}</span>`);
    if (old) UI.events.appendChild(r);
    else UI.events.prepend(r);
  }

  // ----- alarm mode --------------------------------------------------------
  let arming = null;
  function setMode(m) {
    clearInterval(arming && arming.t);
    arming = null;
    if (m === 0) { BMS.write(SC.ga.mode, 0); return; }
    if (num(SC.ga.mode) === m) return;
    let left = SC.exitDelay;
    arming = { m, left, t: setInterval(() => {
      arming.left = --left;
      if (left <= 0) { clearInterval(arming.t); arming = null; BMS.write(SC.ga.mode, m); }
      renderAlarm();
    }, 1000) };
    renderAlarm();
  }
  function renderAlarm() {
    const m = num(SC.ga.mode), st = UI.alarm.querySelector(".sc-state");
    const open = SC.zones.filter((z) => num(z.ga));
    st.className = "sc-state" + (arming ? " arming" : m ? " armed" : "");
    UI.alarm.querySelector("[data-st]").textContent = arming ? `ARMING · ${arming.left} s` : m === 1 ? "ARMED · AWAY" : m === 2 ? "ARMED · NIGHT" : "DISARMED";
    UI.alarm.querySelector("[data-sub]").textContent = arming
      ? `${arming.m === 1 ? "Away" : "Night"} mode · leave the house`
      : open.length ? `${open.length} zone${open.length > 1 ? "s" : ""} open · ${open.map((z) => z.name).join(", ")}` : "All zones ready";
    UI.alarm.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === (arming ? arming.m : m)));
    SC.zones.forEach((z) => {
      const r = UI.alarm.querySelector(`[data-z="${z.id}"]`), o = !!num(z.ga);
      r.classList.toggle("open", o);
      r.querySelector("b").textContent = o ? "OPEN" : "READY";
    });
  }

  // ----- gates ---------------------------------------------------------------
  const doorState = {}; // id -> { dir, since }
  function toggleDoor(d) { BMS.write(d.cmd, num(d.pos) > 0 ? 0 : 1); }
  function renderDoor(d) {
    const pos = Math.max(0, Math.min(100, num(d.pos))), u = UI.doors[d.id], s = doorState[d.id] || {};
    if (u.leaf) {
      u.leaf.style.transform = `translate(${((d.move[0] * pos) / 100).toFixed(1)}px, ${((d.move[1] * pos) / 100).toFixed(1)}px)`;
      u.leaf.style.opacity = (1 - (d.fade * pos) / 100).toFixed(2);
      u.leaf.classList.toggle("open", pos > 0);
    }
    if (!u.row) return;
    const moving = !!s.dir;
    u.row.classList.toggle("open", pos > 0 && !moving);
    u.row.classList.toggle("moving", moving);
    u.row.querySelector(".fi").style.width = pos.toFixed(0) + "%";
    let txt = "CLOSED";
    if (moving) txt = `${s.dir > 0 ? "OPENING" : "CLOSING"} · ${pos.toFixed(0)} %`;
    else if (pos >= 100) { const min = s.since ? Math.floor((Date.now() - s.since) / 60000) : 0; txt = min ? `OPEN · ${min} MIN` : "OPEN"; }
    else if (pos > 0) txt = `STOPPED · ${pos.toFixed(0)} %`;
    u.row.querySelector("[data-ds]").textContent = txt;
  }

  // ----- cameras: live view popup --------------------------------------------
  let cur = null, tsTimer = 0;
  function popup(host) {
    UI.pop = el("div", "sc sc-pop", host,
      `<div class="sc-win bms-card"><div class="hd"><div class="nav" data-p>‹</div><div class="nav" data-n>›</div><b data-cn></b><span>LIVE</span><div class="x">✕</div></div>
       <div class="sc-view"><div data-img></div><div class="noise"></div><div class="ts" data-ts></div><div class="rec"><i></i>REC</div><div class="nm" data-cm></div><div class="mtag">MOTION</div></div></div>`);
    UI.pop.onclick = (e) => { if (e.target === UI.pop) closeCam(); };
    UI.pop.querySelector(".x").onclick = closeCam;
    const step = (k) => { const i = SC.cameras.findIndex((c) => c.id === cur); openCam(SC.cameras[(i + k + SC.cameras.length) % SC.cameras.length].id); };
    UI.pop.querySelector("[data-p]").onclick = () => step(-1);
    UI.pop.querySelector("[data-n]").onclick = () => step(1);
  }
  function openCam(id) {
    const c = SC.cameras.find((x) => x.id === id);
    if (!c) return;
    cur = id;
    Object.values(UI.cams).forEach((g) => g.classList.remove("sel"));
    Object.values(UI.tiles).forEach((t) => t.classList.remove("sel"));
    UI.cams[id] && UI.cams[id].classList.add("sel");
    UI.tiles[id] && UI.tiles[id].classList.add("sel");
    UI.pop.querySelector("[data-cn]").textContent = `CAMERA · ${c.name.toUpperCase()}`;
    UI.pop.querySelector("[data-cm]").textContent = `CAM ${String(SC.cameras.indexOf(c) + 1).padStart(2, "0")} · ${c.name.toUpperCase()}`;
    const src = c.stream || c.img;
    UI.pop.querySelector("[data-img]").innerHTML = src
      ? `<img src="${src}" alt="" style="${c.stream ? "" : imgStyle(c)}">`
      : `<div class="none"><b>NO PREVIEW IN THE DEMO</b>On LogicMachine this view shows the camera / NVR stream</div>`;
    UI.pop.querySelector(".sc-view").classList.toggle("mot", UI.cams[id] && UI.cams[id].classList.contains("mot"));
    UI.pop.classList.add("show");
    const ts = () => {
      const d = new Date();
      UI.pop.querySelector("[data-ts]").textContent = d.toLocaleDateString("en-GB").replace(/\//g, "-") + "  " + d.toLocaleTimeString("en-GB");
      // on LM: refresh the snapshot of a real camera
      if (c.stream) { const im = UI.pop.querySelector("[data-img] img"); if (im) im.src = c.stream + (c.stream.includes("?") ? "&" : "?") + "t=" + Date.now(); }
    };
    clearInterval(tsTimer);
    ts();
    tsTimer = setInterval(ts, c.stream ? SC.refreshMs : 1000);
  }
  function closeCam() {
    UI.pop.classList.remove("show");
    clearInterval(tsTimer);
    if (cur) { UI.cams[cur] && UI.cams[cur].classList.remove("sel"); UI.tiles[cur] && UI.tiles[cur].classList.remove("sel"); }
    cur = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && cur) closeCam(); });

  function motion(id) {
    const c = SC.cameras.find((x) => x.id === id), g = UI.cams[id], t = UI.tiles[id];
    if (!c) return;
    g && g.classList.add("mot");
    t && t.classList.add("mot");
    if (cur === id) UI.pop.querySelector(".sc-view").classList.add("mot");
    addEvent(`Motion · ${c.name} camera`, "motion");
    setTimeout(() => {
      g && g.classList.remove("mot");
      t && t.classList.remove("mot");
      if (cur === id) UI.pop.querySelector(".sc-view").classList.remove("mot");
    }, SC.motion.show * 1000);
  }
  BMS.SECURITY.motion.trigger = motion;

  // ----- listeners -------------------------------------------------------------
  function bind() {
    BMS.listen(SC.ga.mode, (v) => {
      renderAlarm();
      addEvent(+v === 1 ? "Armed · AWAY" : +v === 2 ? "Armed · NIGHT" : "System disarmed", +v ? "arm" : "ok");
    });
    SC.zones.forEach((z) => BMS.listen(z.ga, renderAlarm));
    renderAlarm();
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
    SC.zones.forEach((z) => { if (S.values[z.ga] == null) S.set(z.ga, 0); });
    if (S.values[SC.ga.mode] == null) S.set(SC.ga.mode, 0);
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
      motion(SC.cameras[Math.floor(Math.random() * SC.cameras.length)].id);
      next();
    }, (SC.motion.min + Math.random() * (SC.motion.max - SC.motion.min)) * 1000);
    next();
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
