"use strict";
// =====================================================================
// CLIMATE v4 — room climate on the floor plan (first floor only for now)
// v4: thermostat popup — 240° arc gauge (setpoint arc coloured by mode, actual-temp marker),
//     flame / snowflake / check / power icons in the popup and the room tags.
// v3: colours of v1 + glass popup (bms_demo_v10). Graphite variant v2: _variants/graphite_glass_v1.
// Look: BG Solutions GUI (gui_hotel): rooms tinted by mode — red = heating,
// blue = cooling, dark = idle / off; tag in every room: temperature,
// "Heating to 22.5 °C", humidity, CO₂, bathrooms: floor mat + towel heater.
// Click a room (or its row in the panel) -> control popup (setpoint, on/off).
// Needs bms_demo_v10.js loaded first (BMS core, THEME, NAV, LIGHTING views).
// Loaded after bms_demo_v10.js, before DOMContentLoaded.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // KNX groups — same offsets as the Gstaad project (REG / MAT / HEATER),
  // plus write groups for the demo controls and room sensors.
  // Other address in one room -> override the field: ga: { ...REG("4/1"), set: "4/1/26" }
  // -------------------------------------------------------------------
  const REG = (b) => ({
    onoff: b + "/20",   // regulator on/off            (write)
    act: b + "/21",     // actual temperature sts      (°C)
    heat: b + "/22",    // heating / cooling output    (%)
    heating: b + "/23", // valve / output active sts   (on/off)
    setW: b + "/24",    // setpoint                    (write, °C)
    set: b + "/25",     // setpoint sts                (°C)
    mode: b + "/26",    // mode sts: 0 = heating, 1 = cooling
    reg: b + "/28",     // regulator on/off sts        (on/off)
    hum: b + "/30",     // humidity                    (%)
    co2: b + "/31",     // CO₂                         (ppm)
  });
  const MAT = (b, n = 100) => ({
    act: `${b}/${n + 1}`,     // floor temperature sts  (°C)
    heating: `${b}/${n + 3}`, // mat heating sts        (on/off)
    setW: `${b}/${n + 4}`,    // floor setpoint         (write)
    set: `${b}/${n + 5}`,     // floor setpoint sts     (°C)
    onoff: `${b}/${n + 7}`,   // mat regulator on/off   (write)
    reg: `${b}/${n + 8}`,     // mat regulator sts      (on/off)
  });
  const HEATER = (b) => ({ onoff: b + "/13", sts: b + "/14" }); // towel heater

  // -------------------------------------------------------------------
  // CONFIG
  // area: room zone in plan SVG coordinates [x, y, w, h] (same coordinates as the
  //       lighting plan of the floor). Tag sits in the top-left corner of the zone.
  // widget: optional LM widget id — opens instead of the demo popup on LM
  // -------------------------------------------------------------------
  const CL = (BMS.CLIMATE = {
    STEP: 0.5, MIN: 5, MAX: 30, // setpoint buttons
    SEND_MS: 700, // write the setpoint this long after the last click
    floors: {
      // ---------------- FIRST FLOOR ----------------
      21: {
        svgFrom: 11, // plan SVG of the lighting first floor (same drawing)
        hide: ["#LAMPS"], // no lamps on the climate plan
        globals: [
          { title: "CLIMATE", onoff: "9/0/23", setpoint: "9/0/33" },
          { title: "FLOOR MATS", onoff: "9/0/43", setpoint: "9/0/53", dflt: 27 }, // dflt: shown until the group has a value
          { title: "TOWEL HEATERS", onoff: "9/0/63" },
        ],
        rooms: [
          { id: "master", name: "Master bedroom", area: [1235, 230, 433, 620], ga: REG("4/1") },
          { id: "mbath", name: "Master bathroom", area: [945, 603, 277, 247], ga: REG("4/2"), mat: MAT("4/2"), heater: HEATER("4/2") },
          { id: "laundry", name: "Laundry", area: [797, 603, 135, 247], ga: REG("4/3") },
          { id: "bedroom", name: "Bedroom", area: [250, 603, 536, 247], ga: REG("4/4") },
          { id: "bath", name: "Bathroom", area: [556, 230, 152, 240], ga: REG("4/5"), mat: MAT("4/5"), heater: HEATER("4/5") },
          { id: "office", name: "Office", area: [250, 200, 268, 388], ga: REG("4/6") },
        ],
      },
    },
  });

  // CLIMATE section in the navigation (floors with climate plans)
  const NS = BMS.NAV.sections.find((s) => s.id === "climate");
  if (NS) NS.floors = [{ id: "+1", name: "FIRST FLOOR", plan: 21 }];

  // -------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------
  const SVGNS = "http://www.w3.org/2000/svg";
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const num = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);
  const f1 = (v) => (num(v) == null ? "--.-" : num(v).toFixed(1));
  const on = (v) => v === true || +v === 1;
  const val = (ga) => (ga ? BMS.value(ga) : undefined);

  // plan SVG coordinates -> plan (1920×1080) px, for an SVG box with preserveAspectRatio "meet"
  function mapper(view) {
    const L = BMS.LAYOUT.svg;
    const s = Math.min(L.w / view[2], L.h / view[3]);
    const ox = L.x + (L.w - view[2] * s) / 2, oy = L.y + (L.h - view[3] * s) / 2;
    return { s, pt: (x, y) => [ox + (x - view[0]) * s, oy + (y - view[1]) * s] };
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  const HEAT = "226,16,58", COOL = "36,72,235"; // zone colours (RGB)
  function css() {
    const A = T.accentRGB;
    const s = document.createElement("style");
    s.id = "cl-css";
    s.textContent = `
.cl-zone { cursor:pointer; transition:fill-opacity .8s; }
.cl-zone-edge { fill:none; stroke-width:1.5; pointer-events:none; transition:stroke .6s, stroke-opacity .6s; }
.cl-zone.hl + .cl-zone-edge { stroke:rgba(${A},.9) !important; stroke-opacity:1 !important; }

/* room tag (inside the room, like gui_hotel) */
.cl-tag { position:absolute; z-index:4; font-family:${T.font}; color:${T.text}; cursor:pointer; -webkit-user-select:none; user-select:none; pointer-events:auto; }
.cl-tag .n { font-size:16px; font-weight:700; letter-spacing:.01em; white-space:nowrap; }
.cl-tag .t { margin-top:2px; font-size:34px; font-weight:600; line-height:1.05; font-variant-numeric:tabular-nums; white-space:nowrap; }
.cl-tag .t small { font-size:20px; font-weight:600; }
.cl-tag .m { margin-top:6px; font-size:13px; font-weight:400; color:#d9dce3; white-space:nowrap; }
.cl-tag .m b { font-weight:700; color:#fff; }
.cl-tag .x { margin-top:4px; display:flex; gap:14px; font-size:12px; font-weight:500; color:#d9dce3; white-space:nowrap; }
.cl-tag .x span { display:inline-flex; align-items:center; gap:4px; }
.cl-tag .x svg { width:11px; height:11px; }
.cl-tag .x .on { color:#ffb070; }
.cl-tag.compact .n { font-size:13px; }
.cl-tag.compact .t { font-size:24px; }
.cl-tag.compact .t small { font-size:15px; }
.cl-tag.compact .m { font-size:11px; }
.cl-tag.compact .x { flex-direction:column; gap:2px; font-size:11px; }
.cl-tag:hover .n { color:${T.accent}; }

/* right panel */
.cl-panel .bms-list { gap:12px; }
.cl-glob { padding:14px 16px; }
.cl-glob h3 { margin:0 0 10px; font-size:12px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.cl-glob .r { display:flex; gap:8px; align-items:center; }
.cl-glob .r + .r { margin-top:8px; }
.cl-glob .v { flex:1; text-align:center; font-size:20px; font-weight:500; font-variant-numeric:tabular-nums; }
.bms-btn.step { flex:0 0 40px; font-size:18px; letter-spacing:0; }
.cl-row { display:flex; align-items:center; gap:10px; height:40px; padding:0 12px; margin-bottom:6px; border-radius:12px; background:rgba(255,255,255,.03); border:1px solid transparent; cursor:pointer; font-size:13px; transition:border-color .2s; }
.cl-row:hover, .cl-row.hl { border-color:${T.lineStrong}; }
.cl-row i { width:9px; height:9px; border-radius:50%; background:${T.lampOff}; flex:none; }
.cl-row i.heat { background:rgb(${HEAT}); box-shadow:0 0 8px rgb(${HEAT}); }
.cl-row i.cool { background:rgb(${COOL}); box-shadow:0 0 8px rgb(${COOL}); }
.cl-row .nm { flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.cl-row .tv { font-weight:600; font-variant-numeric:tabular-nums; }
.cl-row .sv { width:58px; text-align:right; font-size:12px; color:${T.dim}; font-variant-numeric:tabular-nums; }

/* control popup */
.cl-pop { position:absolute; z-index:30; width:300px; padding:18px 20px; border-radius:18px; background:${T.popup || "rgba(18,22,30,.97)"}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi || "0 20px 60px rgba(0,0,0,.6)"}; -webkit-backdrop-filter:${T.glassBlur || "none"}; backdrop-filter:${T.glassBlur || "none"}; font-family:${T.font}; color:${T.text}; display:none; -webkit-user-select:none; user-select:none; }
.cl-pop.show { display:block; }
.cl-pop .hd { display:flex; justify-content:space-between; align-items:center; }
.cl-pop .hd b { font-size:16px; font-weight:700; }
.cl-pop .hd span { cursor:pointer; font-size:20px; color:${T.dim}; line-height:1; }
.cl-pop .hd span:hover { color:${T.text}; }
/* thermostat gauge */
.cl-gauge { position:relative; width:260px; height:214px; margin:18px auto 0; }
.cl-gauge svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.cl-gauge [data-arc], .cl-gauge [data-knob], .cl-gauge [data-act] { transition:all .45s ease; }
.cl-gauge .c { position:absolute; left:0; right:0; top:62px; text-align:center; }
.cl-gauge .ic { width:30px; height:30px; margin:0 auto 2px; }
.cl-gauge .ic svg { width:100%; height:100%; display:block; }
.cl-gauge .ic.heat { color:#ff6a4d; filter:drop-shadow(0 0 10px rgba(255,90,60,.8)); }
.cl-gauge .ic.cool { color:#6fb6ff; filter:drop-shadow(0 0 10px rgba(80,150,255,.8)); }
.cl-gauge .ic.hold { color:${T.accent}; filter:drop-shadow(0 0 8px rgba(${T.accentRGB},.5)); }
.cl-gauge .ic.off { color:${T.dim}; }
.cl-gauge .a { font-size:46px; font-weight:500; line-height:1; font-variant-numeric:tabular-nums; }
.cl-gauge .a em { font-style:normal; font-size:24px; color:${T.dim}; }
.cl-gauge .s { margin-top:6px; font-size:12px; font-weight:600; letter-spacing:.12em; color:${T.dim}; }
.cl-gauge .s span { color:${T.text}; }
.cl-gauge .md { margin-top:2px; font-size:11px; color:${T.dim}; }
.cl-pop .cl-gr { margin-top:-8px; }
.cl-pop .v.lbl { font-size:11px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
/* small mode icon in the room tag */
.cl-tag .mi { display:inline-block; width:13px; height:13px; margin-right:5px; vertical-align:-2px; }
.cl-tag .mi svg { width:100%; height:100%; display:block; }
.cl-tag .mi.heat { color:#ffb070; filter:drop-shadow(0 0 4px rgba(255,120,60,.9)); }
.cl-tag .mi.cool { color:#bfe3ff; filter:drop-shadow(0 0 4px rgba(120,180,255,.9)); }
.cl-tag .mi.hold { color:${T.accent}; }
.cl-tag .mi.off { color:${T.dim}; }
.cl-pop .sec { margin-top:14px; padding-top:12px; border-top:1px solid ${T.line}; }
.cl-pop .sec small { display:block; margin-bottom:8px; font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.cl-pop .r { display:flex; gap:8px; align-items:center; }
.cl-pop .r + .r { margin-top:8px; }
.cl-pop .v { flex:1; text-align:center; font-size:22px; font-weight:500; font-variant-numeric:tabular-nums; }
.cl-pop .tg { flex:1; height:36px; border-radius:18px; border:1px solid ${T.glassLine}; background:${T.glass}; color:${T.text}; font:inherit; font-size:12px; font-weight:600; letter-spacing:.12em; cursor:pointer; }
.cl-pop .tg.on { background:${T.pill}; color:${T.pillText}; }
`;
    document.head.appendChild(s);
  }

  const ICON_DROP = `<svg viewBox="0 0 12 12"><path d="M6 1C6 1 2.2 5.4 2.2 7.8A3.8 3.8 0 0 0 9.8 7.8C9.8 5.4 6 1 6 1Z" fill="#6fd3ff"/></svg>`;
  const ICON_LEAF = `<svg viewBox="0 0 12 12"><path d="M10.5 1.5C4 1.5 1.5 4.5 1.5 8c0 1 .3 1.8.7 2.5C3 7 5 5 8 4 5.5 5.5 3.6 7.6 2.8 10.9 3.6 11.3 4.5 11.5 5.5 11.5c3.5 0 5-4 5-10Z" fill="#66e08a"/></svg>`;
  const ICON_HEAT = `<svg viewBox="0 0 12 12"><path d="M3 1.5v9M6 1.5v9M9 1.5v9M1.5 3h9M1.5 9h9" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>`;
  // mode icons (24×24): flame = heating, snowflake = cooling, check = holding, power = off
  const ICON_FLAME = `<svg viewBox="0 0 24 24"><path d="M12.5 2c.8 3.6-2.6 5.2-2.6 8.6 0 1.7 1.2 3 2.8 3 1.4 0 2.4-1 2.4-2.4 0-1.3-.6-2.2-.9-3.3 2.4 1.3 4.3 3.9 4.3 7 0 3.6-2.9 6.6-6.5 6.6S5.5 18.5 5.5 14.9C5.5 9.3 11.9 7.3 12.5 2Z" fill="currentColor"/></svg>`;
  const ICON_SNOW = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.8l3 2.2 3-2.2M9 20.2l3-2.2 3 2.2M4.2 10.6l2.8-1.7-.3-3.6M19.8 13.4L17 15.1l.3 3.6M4.2 13.4l2.8 1.7-.3 3.6M19.8 10.6L17 8.9l.3-3.6"/></svg>`;
  const ICON_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.7 2.7L16.2 9.5"/></svg>`;
  const ICON_POWER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v8M7.1 6.4a7.5 7.5 0 1 0 9.8 0"/></svg>`;

  // thermostat gauge geometry: 240° arc, 10…30 °C
  const G = { cx: 130, cy: 124, r: 92, a0: 150, a1: 390, min: 10, max: 30 };
  const pt = (a, r) => [G.cx + r * Math.cos((a * Math.PI) / 180), G.cy + r * Math.sin((a * Math.PI) / 180)];
  const angOf = (v) => G.a0 + ((G.a1 - G.a0) * (Math.min(G.max, Math.max(G.min, v == null ? G.min : v)) - G.min)) / (G.max - G.min);
  const arcPath = (a, b, r = G.r) => { const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
  const GAUGE_SVG = (() => {
    let ticks = "";
    for (let v = G.min; v <= G.max; v += 0.5) {
      const a = angOf(v), major = v % 5 === 0;
      const [x1, y1] = pt(a, G.r + 14), [x2, y2] = pt(a, G.r + (major ? 22 : 18));
      ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(255,255,255,${major ? 0.45 : 0.14})" stroke-width="${major ? 1.4 : 1}"/>`;
    }
    const lbl = (v) => { const [x, y] = pt(angOf(v), G.r + 34); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="10" fill="rgba(255,255,255,.45)">${v}°</text>`; };
    const lg = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    return `<svg viewBox="0 0 260 214"><defs>${lg("clg_heat", "#ffc46b", "#ff3b5c")}${lg("clg_cool", "#8ae6ff", "#3a6bff")}${lg("clg_off", "#4d535e", "#6b717c")}</defs>
      ${ticks}${lbl(10)}${lbl(20)}${lbl(30)}
      <path d="${arcPath(G.a0, G.a1)}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="12" stroke-linecap="round"/>
      <path data-arc fill="none" stroke-width="12" stroke-linecap="round"/>
      <circle data-act r="5" fill="#fff" stroke="#0b1020" stroke-width="2"/>
      <circle data-knob r="9" stroke="#fff" stroke-width="2.5"/></svg>`;
  })();

  // -------------------------------------------------------------------
  // ROOM state from KNX
  // -------------------------------------------------------------------
  function roomState(r) {
    const g = r.ga;
    const st = {
      act: num(val(g.act)), set: num(val(g.set)), out: num(val(g.heat)) || 0,
      active: on(val(g.heating)), cool: on(val(g.mode)), reg: on(val(g.reg)),
      hum: num(val(g.hum)), co2: num(val(g.co2)),
    };
    if (r.mat) st.mat = { act: num(val(r.mat.act)), set: num(val(r.mat.set)), heating: on(val(r.mat.heating)), reg: on(val(r.mat.reg)) };
    if (r.heater) st.heater = on(val(r.heater.sts));
    // demand: regulator on and the output working
    st.demand = st.reg && st.active && st.out > 0 ? (st.cool ? "cool" : "heat") : "";
    return st;
  }
  const modeIcon = (st) => `<i class="mi ${!st.reg ? "off" : st.demand ? st.demand : "hold"}">${!st.reg ? ICON_POWER : !st.demand ? ICON_CHECK : st.cool ? ICON_SNOW : ICON_FLAME}</i>`;
  const modeText = (st) => modeIcon(st) + (!st.reg ? "Off" : st.demand ? `${st.cool ? "Cooling" : "Heating"} to <b>${f1(st.set)}°C</b>` : `Holding <b>${f1(st.set)}°C</b>`);

  // -------------------------------------------------------------------
  // FLOOR
  // -------------------------------------------------------------------
  const ROOMS = []; // { plan, r, zone, edge, tag, row }

  function createFloor(plan) {
    const F = CL.floors[plan];
    const host = BMS.planEl(plan);
    if (!F || !host || host.querySelector(".cl-zones")) return;
    const LF = BMS.LIGHTING.floors[F.svgFrom] || {};
    const view = F.view || LF.view || [0, 0, 1920, 1080];
    const M = mapper(view);

    // plan SVG (copy of the lighting drawing, ids re-prefixed for this plan)
    const src = (window.BMS_SVG || {})[F.svgFrom];
    if (!src) return console.warn("[CLIMATE] no svg for", F.svgFrom);
    const L = BMS.LAYOUT.svg;
    const box = el("div", "bms-svg", host, src.split(`p${F.svgFrom}_`).join(`p${plan}_`));
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    const svg = box.querySelector("svg");
    svg.setAttribute("viewBox", view.join(" "));
    (F.hide || []).forEach((h) => svg.querySelectorAll(h.replace(/#([\w-]+)/g, `#p${plan}_$1`)).forEach((n) => (n.style.display = "none")));
    const interior = svg.querySelector(`#p${plan}_INTERIOR, #p${plan}_Layer_3`);
    if (interior) interior.style.opacity = ".45"; // furniture quieter, zones carry the colour

    // gradients (heat / cool / idle) and the zone layer right above the floor
    const defs = svg.querySelector("defs") || svg.insertBefore(document.createElementNS(SVGNS, "defs"), svg.firstChild);
    const grad = (id, rgb, a0, a1) =>
      `<radialGradient id="${id}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="rgb(${rgb})" stop-opacity="${a0}"/><stop offset="1" stop-color="rgb(${rgb})" stop-opacity="${a1}"/></radialGradient>`;
    defs.insertAdjacentHTML("beforeend",
      grad(`p${plan}_cl_heat`, HEAT, 0.08, 0.85) + grad(`p${plan}_cl_cool`, COOL, 0.08, 0.85) + grad(`p${plan}_cl_idle`, "120,140,190", 0.02, 0.14));
    const zones = document.createElementNS(SVGNS, "g");
    zones.setAttribute("class", "cl-zones");
    const floor = svg.querySelector(`#p${plan}_FLOOR`);
    if (floor && floor.nextSibling) floor.parentNode.insertBefore(zones, floor.nextSibling);
    else svg.insertBefore(zones, svg.firstChild.nextSibling);

    // right panel
    const P = BMS.LAYOUT.panel;
    const panel = el("div", "bms-ui bms-panel cl-panel", host);
    Object.assign(panel.style, { left: P.x + "px", top: P.y + "px", width: P.w + "px", height: P.h + "px" });
    el("div", "bms-ph", panel, `<h2>CLIMATE</h2>`);
    const sum = el("div", "bms-card bms-sum", panel,
      `<div class="kpis"><div class="kpi"><small>AVG TEMP</small><div class="v" data-avg>–</div></div>` +
      `<div class="kpi"><small>HUMIDITY</small><div class="v" data-hum>–</div></div></div>`);
    const list = el("div", "bms-list", panel);
    (F.globals || []).forEach((g) => buildGlobal(g, list));
    const roomsCard = el("div", "bms-card bms-room", list, `<h3><span>Rooms</span></h3>`);

    const pop = buildPopup(host);

    F.rooms.forEach((r) => {
      const [x, y, w, h] = r.area;
      const zone = document.createElementNS(SVGNS, "rect");
      zone.setAttribute("class", "cl-zone");
      ["x", "y", "width", "height"].forEach((k, i) => zone.setAttribute(k, r.area[i]));
      const edge = zone.cloneNode();
      edge.setAttribute("class", "cl-zone-edge");
      zones.appendChild(zone);
      zones.appendChild(edge);

      const [px, py] = M.pt(x + 14, y + 14);
      const tag = el("div", "cl-tag" + (w * M.s < 190 ? " compact" : ""), host);
      Object.assign(tag.style, { left: px + "px", top: py + "px", maxWidth: w * M.s - 20 + "px" });

      const row = el("div", "cl-row", roomsCard, `<i></i><span class="nm">${r.name}</span><span class="tv"></span><span class="sv"></span>`);
      const item = { plan, r, zone, edge, tag, row, pop };
      ROOMS.push(item);

      const open = (e) => {
        e.stopPropagation();
        if (r.widget && window.showWidgetPopup && document.getElementById("widget-" + r.widget) && window.$) {
          return window.showWidgetPopup({ config: { widget: r.widget, id: 0 }, el: $(tag), container: $(host) });
        }
        pop.open(item);
      };
      [zone, tag, row].forEach((n) => n.addEventListener("click", open));
      const hl = (v) => { zone.classList.toggle("hl", v); row.classList.toggle("hl", v); };
      [zone, tag, row].forEach((n) => {
        n.addEventListener("mouseenter", () => hl(true));
        n.addEventListener("mouseleave", () => hl(false));
      });

      // live updates
      const groups = [...Object.values(r.ga), ...(r.mat ? Object.values(r.mat) : []), ...(r.heater ? Object.values(r.heater) : [])];
      groups.forEach((ga) => BMS.listen(ga, () => renderSoon(item)));
      render(item);
    });

    host._cl = { avg: sum.querySelector("[data-avg]"), hum: sum.querySelector("[data-hum]") };
    host.addEventListener("click", () => pop.close());
    renderFloor(plan);
  }

  // ---------- global block: ON / OFF and setpoint for all rooms ----------
  function buildGlobal(g, parent) {
    const b = el("div", "bms-card cl-glob", parent, `<h3>${g.title}</h3>`);
    if (g.onoff) {
      const r = el("div", "r", b);
      el("button", "bms-btn", r, "ON").onclick = () => BMS.write(g.onoff, 1);
      el("button", "bms-btn", r, "OFF").onclick = () => BMS.write(g.onoff, 0);
    }
    if (g.setpoint) {
      const r = el("div", "r", b);
      const dn = el("button", "bms-btn step", r, "−");
      const v = el("div", "v", r);
      const up = el("button", "bms-btn step", r, "+");
      stepper(g.setpoint, g.setpoint, v, dn, up, g.dflt || 21);
    }
  }

  // − value + : shows the status group, writes after the last click
  // live = own status subscription (panel); the popup refreshes from its render() instead
  // onChange(v): called with every shown value (the thermostat gauge redraws from it)
  function stepper(writeGa, stsGa, out, dn, up, dflt, live = true, onChange) {
    let cur = num(val(stsGa)), t = 0, busy = 0;
    if (cur == null) cur = dflt;
    const show = () => { out.textContent = cur.toFixed(1) + "°"; if (onChange) onChange(cur); };
    show();
    if (live) BMS.listen(stsGa, (x) => { if (Date.now() > busy && num(x) != null) { cur = num(x); show(); } });
    const step = (d) => (e) => {
      e.stopPropagation();
      cur = Math.min(CL.MAX, Math.max(CL.MIN, cur + d * CL.STEP));
      show();
      busy = Date.now() + CL.SEND_MS + 1500;
      clearTimeout(t);
      t = setTimeout(() => BMS.write(writeGa, cur), CL.SEND_MS);
    };
    dn.onclick = step(-1);
    up.onclick = step(1);
    return { refresh: () => { const x = num(val(stsGa)); if (x != null && Date.now() > busy) { cur = x; show(); } } };
  }

  // ---------- room control popup (demo; on LM a widget can be used instead) ----------
  function buildPopup(host) {
    const p = el("div", "cl-pop", host);
    p.addEventListener("click", (e) => e.stopPropagation());
    let item = null, subs = [], pendSet = null;

    // thermostat arc: track, coloured arc up to the setpoint, actual-temperature marker
    function drawGauge() {
      if (!item) return;
      const st = roomState(item.r);
      const set = pendSet != null ? pendSet : st.set;
      const kind = !st.reg ? "off" : st.cool ? "cool" : "heat";
      const svg = p.querySelector(".cl-gauge svg");
      if (!svg) return;
      const aSet = angOf(set), aAct = angOf(st.act);
      svg.querySelector("[data-arc]").setAttribute("d", arcPath(G.a0, Math.max(G.a0 + 0.5, aSet)));
      svg.querySelector("[data-arc]").setAttribute("stroke", `url(#clg_${kind})`);
      svg.querySelector("[data-arc]").setAttribute("stroke-opacity", st.demand || kind === "off" ? "1" : ".55");
      const k = pt(aSet, G.r), m = pt(aAct, G.r);
      const knob = svg.querySelector("[data-knob]");
      knob.setAttribute("cx", k[0]); knob.setAttribute("cy", k[1]);
      knob.setAttribute("fill", kind === "heat" ? "#ff5a4e" : kind === "cool" ? "#4f8bff" : "#8a8f99");
      knob.style.filter = kind === "off" ? "" : `drop-shadow(0 0 8px ${kind === "heat" ? "#ff5a4e" : "#4f8bff"})`;
      const mk = svg.querySelector("[data-act]");
      mk.setAttribute("cx", m[0]); mk.setAttribute("cy", m[1]);
      mk.style.display = st.act == null ? "none" : "";
      const ic = p.querySelector("[data-ic]");
      ic.innerHTML = kind === "off" ? ICON_POWER : !st.demand ? ICON_CHECK : st.cool ? ICON_SNOW : ICON_FLAME;
      ic.className = "ic " + (kind === "off" ? "off" : st.demand ? kind : "hold");
    }
    const api = {
      open(it) {
        item = it;
        pendSet = null;
        const r = it.r;
        p.innerHTML = `<div class="hd"><b>${r.name}</b><span>×</span></div>
          <div class="cl-gauge">${GAUGE_SVG}
            <div class="c"><div class="ic" data-ic></div><div class="a" data-a></div><div class="s">SET <span data-sv></span></div><div class="md" data-s></div></div>
          </div>
          <div class="r cl-gr"><button class="bms-btn step">−</button><div class="v lbl">SETPOINT</div><button class="bms-btn step">+</button></div>
          <div class="r" style="margin-top:12px"><button class="tg" data-reg></button></div>` +
          (r.mat ? `<div class="sec"><small>FLOOR HEATING</small>
            <div class="r"><button class="bms-btn step">−</button><div class="v" data-mv></div><button class="bms-btn step">+</button></div>
            <div class="r"><button class="tg" data-mat></button></div></div>` : "") +
          (r.heater ? `<div class="sec"><small>TOWEL HEATER</small><div class="r"><button class="tg" data-ht></button></div></div>` : "");
        p.querySelector(".hd span").onclick = () => api.close();
        const steps = p.querySelectorAll(".bms-btn.step");
        subs = [stepper(r.ga.setW, r.ga.set, p.querySelector("[data-sv]"), steps[0], steps[1], 21, false, (v) => { pendSet = v; drawGauge(); })];
        if (r.mat) subs.push(stepper(r.mat.setW, r.mat.set, p.querySelector("[data-mv]"), steps[2], steps[3], 26, false));
        p.querySelector("[data-reg]").onclick = () => BMS.write(r.ga.onoff, roomState(r).reg ? 0 : 1);
        if (r.mat) p.querySelector("[data-mat]").onclick = () => BMS.write(r.mat.onoff, roomState(r).mat.reg ? 0 : 1);
        if (r.heater) p.querySelector("[data-ht]").onclick = () => BMS.write(r.heater.onoff, roomState(r).heater ? 0 : 1);
        api.render();
        // next to the room tag, kept inside the plan
        const tl = it.tag.offsetLeft, tt = it.tag.offsetTop;
        p.classList.add("show");
        const w = p.offsetWidth, h = p.offsetHeight;
        p.style.left = Math.max(20, Math.min(1920 - w - 20, tl + 180)) + "px";
        p.style.top = Math.max(100, Math.min(1080 - h - 20, tt - 10)) + "px";
      },
      close() { item = null; pendSet = null; p.classList.remove("show"); },
      render() {
        if (!item) return;
        const st = roomState(item.r);
        p.querySelector("[data-a]").innerHTML = `${f1(st.act)}<em>°</em>`;
        p.querySelector("[data-s]").textContent = !st.reg ? "Off" : st.demand ? `${st.cool ? "Cooling" : "Heating"} · ${Math.round(st.out)} %` : "Holding";
        drawGauge();
        const reg = p.querySelector("[data-reg]");
        reg.textContent = st.reg ? "REGULATOR ON" : "REGULATOR OFF";
        reg.classList.toggle("on", st.reg);
        if (st.mat) {
          const m = p.querySelector("[data-mat]");
          m.textContent = `FLOOR ${f1(st.mat.act)}°C · ${st.mat.reg ? (st.mat.heating ? "HEATING" : "ON") : "OFF"}`;
          m.classList.toggle("on", st.mat.reg);
        }
        if (item.r.heater) {
          const hb = p.querySelector("[data-ht]");
          hb.textContent = st.heater ? "ON" : "OFF";
          hb.classList.toggle("on", st.heater);
        }
        subs.forEach((s) => s.refresh());
      },
      get item() { return item; },
    };
    return api;
  }

  // ---------- render ----------
  const pending = new Set();
  let rt = 0;
  function renderSoon(item) {
    pending.add(item);
    if (!rt) rt = setTimeout(() => { rt = 0; pending.forEach(render); pending.clear(); }, 50);
  }

  function render(item) {
    const { r, zone, edge, tag, row, pop, plan } = item;
    const st = roomState(r);
    const k = st.demand ? Math.min(1, 0.45 + st.out / 100) : 1;
    zone.setAttribute("fill", `url(#p${plan}_cl_${st.demand || "idle"})`);
    zone.setAttribute("fill-opacity", st.reg ? k.toFixed(2) : "0.5");
    edge.setAttribute("stroke", st.demand === "heat" ? `rgb(${HEAT})` : st.demand === "cool" ? `rgb(${COOL})` : "rgba(140,160,210,.35)");
    edge.setAttribute("stroke-opacity", st.demand ? ".9" : ".4");

    const extra = [];
    if (st.hum != null) extra.push(`<span>${ICON_DROP}${Math.round(st.hum)}%</span>`);
    if (st.co2 != null) extra.push(`<span>${ICON_LEAF}${Math.round(st.co2)} ppm</span>`);
    if (st.mat) extra.push(`<span class="${st.mat.heating && st.mat.reg ? "on" : ""}">${ICON_HEAT}Floor ${f1(st.mat.act)}°</span>`);
    if (r.heater) extra.push(`<span class="${st.heater ? "on" : ""}">Towel ${st.heater ? "ON" : "OFF"}</span>`);
    tag.innerHTML = `<div class="n">${r.name}</div><div class="t">${f1(st.act)}<small>°C</small></div><div class="m">${modeText(st)}</div><div class="x">${extra.join("")}</div>`;

    row.querySelector("i").className = st.demand;
    row.querySelector(".tv").textContent = f1(st.act) + "°";
    row.querySelector(".sv").textContent = st.reg ? "→ " + f1(st.set) + "°" : "OFF";
    if (pop.item === item) pop.render();
    renderFloorSoon(plan);
  }

  let ft = 0;
  function renderFloorSoon(plan) {
    if (!ft) ft = setTimeout(() => { ft = 0; renderFloor(plan); }, 80);
  }
  function renderFloor(plan) {
    const host = BMS.planEl(plan);
    if (!host || !host._cl) return;
    const list = ROOMS.filter((i) => i.plan === plan).map((i) => roomState(i.r));
    const avg = (k) => { const v = list.map((s) => s[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const t = avg("act"), h = avg("hum");
    host._cl.avg.innerHTML = t == null ? "–" : `${t.toFixed(1)}<em>°C</em>`;
    host._cl.hum.innerHTML = h == null ? "–" : `${Math.round(h)}<em>%</em>`;
  }

  // -------------------------------------------------------------------
  function init() {
    css();
    Object.keys(CL.floors).forEach((p) => createFloor(+p));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
