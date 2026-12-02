"use strict";
// =====================================================================
// TECHNICAL v2 — technical systems, one tab with its own side menu (like the LIGHTS floors)
//   POOL  (plan 70): pool schematic (basin + cover, filtration circuit: pump -> filter ->
//         heat pump -> dosing -> return) and controls: cover, filtration, water
//         temperature, water quality, extras.
//   HEAT  (plan 71): v2 - air / water heat pump -> 3-way valve -> hot water tank (DHW) or
//         buffer tank -> underfloor circuits per floor; solar surplus feeding the heat pump.
//         Panel: heat pump (mode, compressor, temperatures, power), efficiency today (COP),
//         hot water (setpoint, boost, solar boost, legionella), heating circuits.
//   WATER (plan 72): garden irrigation - in preparation
// Needs bms_demo_v10.js (BMS core, THEME, NAV). Load before DOMContentLoaded, after
// security_v*.js (the tab goes after SECURITY). Optional: alarms_v3.js (BMS.ALARMS.raise).
// DEMO: a small simulator moves the cover, runs the pump on its schedule, heats the water
// and drifts pH / redox. On LM the pool controller reports the real values.
// =====================================================================
(function () {
  const BMS = window.BMS;
  if (!BMS) return;
  const T = BMS.THEME;
  const A = T.accentRGB;
  const AMBER = "#ffa93c";
  const WATER = "#4fc3ff";
  const HOT = "#FFB070"; // heating supply
  const COLD = "#7aa7ff"; // return

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const TE = (BMS.TECHNICAL = {
    after: "security", // tab position in the top menu
    // side menu: id = button label, name = page title, plan = LM plan
    pages: [
      { id: "POOL", name: "POOL", plan: 70 },
      { id: "HEAT", name: "HEATING", plan: 71 },
      { id: "WATER", name: "IRRIGATION", plan: 72, soon: ["Garden plan with irrigation zones (lawn, hedge drip, trees, pots)", "Run a zone for N minutes, running zone with time left", "Schedule, rain skip (rain sensor + forecast), soil moisture", "Water used today, main valve, leak detection"] },
    ],
    layout: {
      svg: { x: 170, y: 150, w: 1230, h: 880 },
      panel: { x: 1432, y: 150, w: 440, h: 890 },
    },
    pool: {
      info: "10 × 4 M · 52 M³",
      // cover: cmd 1 open / 0 close, stop 1, pos 0 closed … 100 open; travel = s for a full run
      cover: { cmd: "11/1/1", stop: "11/1/2", pos: "11/1/3", travel: 20 },
      // filtration pump: mode 0 off / 1 on / 2 auto (schedule), run = status, speed %,
      // power W, flow m³/h, filter pressure bar, backwash 1 = start
      pump: { mode: "11/2/1", run: "11/2/2", speed: "11/2/3", power: "11/2/4", flow: "11/2/7", pressure: "11/2/5", backwash: "11/2/6",
        speedMin: 30, speedStep: 10, pMax: 1.2, schedule: [["08:00", "12:00"], ["15:00", "20:00"]], backwashS: 20 },
      // water temperature: actual, setpoint, heating enable, heating status, heat pump outlet
      heat: { temp: "11/3/1", set: "11/3/2", on: "11/3/3", run: "11/3/4", out: "11/3/5", min: 20, max: 32, step: 0.5 },
      // water quality: pH, redox (mV) with target ranges
      quality: { ph: "11/4/1", rx: "11/4/2", phRange: [7.0, 7.4], rxRange: [650, 750] },
      // dosing canisters (%), low below canLow -> warning in ALARMS
      cans: [
        { id: "ph", name: "pH minus", short: "pH −", ga: "11/4/3" },
        { id: "cl", name: "Chlorine", short: "CL", ga: "11/4/4" },
      ],
      canLow: 20,
      level: "11/4/5", // water level: 1 ok, 0 low (auto refill)
      extras: [
        { id: "counter", name: "Counter-current", ga: "11/5/1" },
        { id: "robot", name: "Robot cleaner", ga: "11/5/2" },
      ],
      // demo start values (stand only)
      demo: { pos: 100, mode: 2, speed: 60, pressure: 0.86, temp: 27.6, set: 28.5, on: 1, ph: 7.22, rx: 718, cans: { ph: 62, cl: 16 }, level: 1 },
    },
    heating: {
      info: "AIR / WATER · 8 KW",
      // heat pump: mode 0 off / 1 heat / 2 cool; state 0 standby / 1 heating / 2 hot water /
      // 3 cooling / 4 defrost; compressor %, flow / return °C, thermal + electric power kW,
      // COP now, today's heat + electricity kWh. outdoor = weather station temperature.
      hp: { mode: "12/1/1", state: "12/1/2", comp: "12/1/3", flow: "12/1/4", ret: "12/1/5", heatKw: "12/1/6", elecKw: "12/1/7",
        cop: "12/1/8", heatDay: "12/1/9", elecDay: "12/1/10", solarKw: "12/1/11", outdoor: "7/1/1", kw: 8 },
      // hot water tank: actual, setpoint, boost (1 = heat once to boostTo), solar boost enable
      dhw: { temp: "12/2/1", set: "12/2/2", boost: "12/2/3", solar: "12/2/4", min: 40, max: 60, step: 1, boostTo: 60, legionella: "SUN 02:00 · 65 °C" },
      buffer: { temp: "12/3/1" },
      // underfloor circuits: on = enable, flow / return °C, pump = status
      circuits: [
        { id: "gf", name: "Ground floor", sub: "UNDERFLOOR · 6 ROOMS", on: "12/4/1", flow: "12/4/2", ret: "12/4/3", pump: "12/4/4" },
        { id: "ff", name: "First floor", sub: "UNDERFLOOR · 6 ROOMS", on: "12/4/11", flow: "12/4/12", ret: "12/4/13", pump: "12/4/14" },
      ],
      // demo start values (stand only): sunny May afternoon -> hot water from the solar surplus
      demo: { mode: 1, dhw: 48.6, set: 55, solar: 1, buffer: 31.5, heatDay: 18.4, elecDay: 4.6, circuits: { gf: 1, ff: 0 } },
    },
  });

  // tab TECHNICAL with the side menu (tabs and menus are built on DOMContentLoaded)
  if (!BMS.NAV.sections.some((s) => s.id === "technical")) {
    const i = BMS.NAV.sections.findIndex((s) => s.id === TE.after);
    BMS.NAV.sections.splice(i < 0 ? BMS.NAV.sections.length : i + 1, 0,
      { id: "technical", title: "TECHNICAL", floors: TE.pages.map((p) => ({ id: p.id, name: p.name, plan: p.plan })) });
  }
  // alarms of this section get their own filter on the ALARMS page
  if (BMS.ALARMS && BMS.ALARMS.systems && !BMS.ALARMS.systems.technical) BMS.ALARMS.systems.technical = "Technical";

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
  const mins = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
  const P = TE.pool;

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.textContent = `
/* side menu labels are words here, not floor numbers */
${TE.pages.map((p) => `#plan-${p.plan} .bms-floor`).join(", ")} { font-size:11px; letter-spacing:.06em; }
.tp, .tp * { box-sizing:border-box; }
.tp { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
/* schematic */
.tp-svg svg { display:block; width:100%; height:100%; overflow:visible; font-family:${T.font}; }
.tp-svg .lb { font-size:12px; font-weight:600; letter-spacing:.2em; fill:${T.dim}; }
.tp-svg .big { font-size:64px; font-weight:300; fill:#fff; font-variant-numeric:tabular-nums; }
.tp-svg .bigs { font-size:12px; font-weight:600; letter-spacing:.24em; fill:rgba(255,255,255,.75); }
.tp-svg .pipe { fill:none; stroke:#232b3a; stroke-width:9; stroke-linecap:round; stroke-linejoin:round; }
.tp-svg .flow { fill:none; stroke:${WATER}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 4px ${WATER}); animation:tpFlow 1s linear infinite; }
.tp-svg .flow.off { opacity:0; }
@keyframes tpFlow { to { stroke-dashoffset:-16; } }
.tp-svg .wave { fill:none; stroke:rgba(255,255,255,.08); stroke-width:2; animation:tpWave 7s linear infinite; }
@keyframes tpWave { to { transform:translateX(-120px); } }
.tp-svg .nd rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); stroke-width:1; transition:stroke .3s; }
.tp-svg .nd.on rect { stroke:rgba(79,195,255,.55); }
.tp-svg .nd.warn rect { stroke:${AMBER}; }
.tp-svg .nd .ic { fill:none; stroke:${T.dim}; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; transition:stroke .3s; }
.tp-svg .nd.on .ic { stroke:${WATER}; }
.tp-svg .nd.warn .ic { stroke:${AMBER}; }
.tp-svg .nd .n { font-size:11px; font-weight:600; letter-spacing:.2em; fill:${T.dim}; }
.tp-svg .nd .v { font-size:19px; font-weight:500; fill:${T.text}; font-variant-numeric:tabular-nums; }
.tp-svg .nd .s { font-size:11px; font-weight:500; letter-spacing:.06em; fill:${T.dim}; }
.tp-svg .nd.on .s.hl { fill:${WATER}; }
.tp-svg .nd.warn .s { fill:${AMBER}; }
.tp-svg .spin { animation:tpSpin 1.2s linear infinite; transform-box:fill-box; transform-origin:center; }
@keyframes tpSpin { to { transform:rotate(360deg); } }
.tp-svg .can { fill:none; stroke:rgba(255,255,255,.22); stroke-width:1.5; }
.tp-svg .canf { transition:height .5s, y .5s; }
.tp-svg .cant { font-size:13px; font-weight:600; fill:${T.text}; font-variant-numeric:tabular-nums; }
.tp-svg .cann { font-size:11px; font-weight:600; letter-spacing:.14em; fill:${T.dim}; }
.tp-svg .cover { transition:width .25s linear; }
.tp-svg .edge { transition:x .25s linear; }
.tp-svg .ok { fill:${T.accent}; }
.tp-svg .bad { fill:${AMBER}; }
/* right panel */
.tp-panel { display:flex; flex-direction:column; gap:12px; }
.tp-c { padding:12px 16px; flex:none; }
.tp-c h4 { margin:0 0 8px; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.tp-c h4 em { font-style:normal; font-size:11px; letter-spacing:.1em; color:${T.dim}; }
.tp-c h4 em.on { color:${WATER}; }
.tp-c h4 em.hot { color:${T.accent}; }
.tp-c h4 em.warn { color:${AMBER}; }
.tp-btns { display:flex; gap:6px; margin-top:8px; }
.tp-btns .bms-btn { height:30px; font-size:11px; }
.tp-btns .bms-btn.on { background:${T.pill}; color:${T.pillText}; }
.tp-tr { height:4px; margin-top:8px; border-radius:2px; background:rgba(255,255,255,.1); }
.tp-fi { height:100%; border-radius:2px; background:${WATER}; box-shadow:0 0 8px ${WATER}; transition:width .25s linear; }
.tp-r { display:flex; align-items:center; gap:8px; min-height:30px; padding:3px 2px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; }
.tp-r > span { flex:1; }
.tp-r b { font-size:12px; font-weight:600; letter-spacing:.04em; color:${T.text}; font-variant-numeric:tabular-nums; }
.tp-r b.warn { color:${AMBER}; }
.tp-r b.dim { color:${T.dim}; font-weight:500; }
.tp-pm { width:26px; height:26px; border-radius:13px; display:flex; align-items:center; justify-content:center; cursor:pointer; border:1px solid ${T.glassLine}; color:${T.dim}; }
.tp-pm:hover { color:${T.text}; background:rgba(255,255,255,.06); }
.tp-pm svg { width:10px; height:10px; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; fill:none; display:block; }
.tp-sm { height:26px; padding:0 12px; border-radius:13px; display:flex; align-items:center; cursor:pointer; border:1px solid ${T.glassLine}; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.text}; }
.tp-sm:hover { background:${T.pill}; color:${T.pillText}; }
.tp-sm.warn { border-color:${AMBER}; color:${AMBER}; }
.tp-sm.warn:hover { background:${AMBER}; color:#111; }
.tp-sw { position:relative; width:30px; height:16px; border-radius:8px; flex:none; cursor:pointer; background:rgba(255,255,255,.14); transition:background .2s; }
.tp-sw::after { content:""; position:absolute; left:2px; top:2px; width:12px; height:12px; border-radius:50%; background:#c9cfdb; transition:transform .2s, background .2s; }
.tp-sw.on { background:rgba(${A},.35); }
.tp-sw.on::after { transform:translateX(14px); background:${T.accent}; }
.tp-temp { display:flex; align-items:center; gap:14px; }
.tp-temp .n { font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.tp-temp .n small { font-size:16px; color:${T.dim}; margin-left:2px; }
.tp-temp .set { margin-left:auto; display:flex; align-items:center; gap:10px; }
.tp-temp .set div:not(.tp-pm) { text-align:center; min-width:58px; }
.tp-temp .set small { display:block; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.tp-temp .set b { font-size:18px; font-weight:500; font-variant-numeric:tabular-nums; }
/* range bar: target zone + marker */
.tp-rg { position:relative; width:110px; height:4px; border-radius:2px; background:rgba(255,255,255,.1); flex:none; }
.tp-rg i { position:absolute; top:0; bottom:0; border-radius:2px; background:rgba(${A},.35); }
.tp-rg u { position:absolute; top:-4px; width:3px; height:12px; margin-left:-1.5px; border-radius:2px; background:${T.text}; transition:left .5s; }
.tp-rg.warn u { background:${AMBER}; }
.tp-lv { width:110px; height:4px; border-radius:2px; background:rgba(255,255,255,.1); flex:none; overflow:hidden; }
.tp-lv i { display:block; height:100%; background:${T.dim}; transition:width .5s; }
.tp-lv.warn i { background:${AMBER}; }
/* heating schematic */
.tp-svg .hot { fill:none; stroke:${HOT}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 4px ${HOT}); animation:tpFlow 1s linear infinite; }
.tp-svg .cold { fill:none; stroke:${COLD}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 3px ${COLD}); animation:tpFlow 1.3s linear infinite; opacity:.8; }
.tp-svg .hot.off, .tp-svg .cold.off, .tp-svg .sun.off { opacity:0; }
.tp-svg .sun { fill:none; stroke:${T.accent}; stroke-width:2; stroke-dasharray:3 9; animation:tpFlow 1.2s linear infinite; filter:drop-shadow(0 0 4px ${T.accent}); }
.tp-svg .tank { stroke:rgba(255,255,255,.22); stroke-width:1.5; }
.tp-svg .coil { fill:none; stroke:rgba(255,255,255,.25); stroke-width:2; }
.tp-svg .tv { font-size:30px; font-weight:300; fill:#fff; font-variant-numeric:tabular-nums; }
.tp-svg .ts { font-size:11px; font-weight:600; letter-spacing:.14em; fill:rgba(255,255,255,.7); }
.tp-svg .valve { fill:#0b111a; stroke:rgba(255,255,255,.45); stroke-width:1.5; }
.tp-svg .fan { fill:none; stroke:${T.dim}; stroke-width:2; stroke-linecap:round; }
.tp-svg .hpu.on .fan { stroke:${HOT}; }
.tp-svg .hpu.cool .fan { stroke:${COLD}; }
.tp-svg .hpu > rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); }
.tp-svg .hpu.on > rect { stroke:rgba(255,176,112,.55); }
.tp-svg .hpu.cool > rect { stroke:rgba(122,167,255,.55); }
.tp-svg .cc rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); }
.tp-svg .cc.on rect { stroke:rgba(255,176,112,.45); }
.tp-svg .cc .n { font-size:14px; font-weight:600; fill:${T.text}; }
.tp-svg .cc .s { font-size:10px; font-weight:600; letter-spacing:.16em; fill:${T.dim}; }
.tp-svg .cc .v { font-size:18px; font-weight:500; fill:${T.dim}; font-variant-numeric:tabular-nums; }
.tp-svg .cc.on .v { fill:${HOT}; }
.tp-svg .pmp { fill:#0b111a; stroke:rgba(255,255,255,.3); stroke-width:1.5; }
.tp-svg .cc.on .pmp { stroke:${HOT}; }
.tp-svg .sn rect { fill:rgba(16,24,44,.88); stroke:rgba(${A},.25); }
.tp-svg .sn.off rect { stroke:rgba(255,255,255,.12); }
.tp-svg .sn .ic { fill:none; stroke:${T.accent}; stroke-width:1.8; stroke-linecap:round; }
.tp-svg .sn.off .ic { stroke:${T.dim}; }
.tp-c h4 em.cool { color:${COLD}; }
.tp-big { display:flex; align-items:baseline; gap:10px; }
.tp-big .n { font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.tp-big .n small { font-size:16px; color:${T.dim}; margin-left:2px; }
.tp-big span { font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.tp-fi.hot { background:${HOT}; box-shadow:0 0 8px ${HOT}; }
.tp-fi.cool { background:${COLD}; box-shadow:0 0 8px ${COLD}; }
/* page in preparation */
.tp-soon { left:50%; top:50%; transform:translate(-50%, -50%); width:620px; padding:34px 40px; border-radius:22px; }
.tp-soon small { font-size:11px; font-weight:600; letter-spacing:.3em; color:${T.accent}; }
.tp-soon h3 { margin:10px 0 18px; font-size:30px; font-weight:700; letter-spacing:.02em; }
.tp-soon li { margin:8px 0; font-size:14px; color:#c9cfdb; }
`;
    document.head.appendChild(s);
  }

  const ICON = {
    minus: `<svg viewBox="0 0 10 10"><path d="M1 5 H9"/></svg>`,
    plus: `<svg viewBox="0 0 10 10"><path d="M1 5 H9 M5 1 V9"/></svg>`,
    // schematic icons, centred on 0 0 (about 24 px)
    pump: `<g class="spin" data-spin><circle r="11"/><path d="M0 0 L0 -8 M0 0 L7 4 M0 0 L-7 4"/></g>`,
    filter: `<rect x="-8" y="-12" width="16" height="24" rx="8"/><path d="M-8 -2 H8 M-8 3 H8"/>`,
    heat: `<path d="M-11 -5 q2.75 -5 5.5 0 t5.5 0 t5.5 0 t5.5 0 M-11 3 q2.75 -5 5.5 0 t5.5 0 t5.5 0 t5.5 0 M-11 11 q2.75 -5 5.5 0 t5.5 0 t5.5 0 t5.5 0"/>`,
    dose: `<path d="M0 -12 C6 -4 8 1 8 4 A8 8 0 0 1 -8 4 C-8 1 -6 -4 0 -12 Z"/>`,
    sun: `<circle r="5"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<path d="M${(8 * Math.cos(r)).toFixed(1)} ${(8 * Math.sin(r)).toFixed(1)} L${(11 * Math.cos(r)).toFixed(1)} ${(11 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}`,
    // fan of the outdoor unit: ring + 3 blades
    fan: `<circle r="58"/><g class="spin" data-fan>${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M0 0 C 10 -12 30 -30 8 -46 C -4 -36 -6 -14 0 0"/>`).join("")}<circle r="6"/></g>`,
  };

  // -------------------------------------------------------------------
  // POOL page
  // -------------------------------------------------------------------
  const UI = {};
  // schematic geometry (viewBox 1230 × 880)
  const G = { x: 170, y: 90, w: 890, h: 300 };
  const NODES = [
    { id: "pump", name: "PUMP", x: 257, icon: ICON.pump },
    { id: "filter", name: "FILTER", x: 487, icon: ICON.filter },
    { id: "heat", name: "HEAT PUMP", x: 717, icon: ICON.heat },
    { id: "dose", name: "DOSING", x: 947, icon: ICON.dose },
  ];
  const NY = 640; // node centre y

  function poolSvg() {
    const { x, y, w, h } = G, sk = 257, ret = y + h / 2;
    let s = `<svg viewBox="0 0 1230 880">
<defs>
  <linearGradient id="tpWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#145a85"/><stop offset="1" stop-color="#0a2a44"/></linearGradient>
  <pattern id="tpSlats" width="16" height="10" patternUnits="userSpaceOnUse"><rect width="16" height="10" fill="#7f91a6"/><rect x="14" width="2" height="10" fill="#5d6e82"/></pattern>
  <clipPath id="tpClip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/></clipPath>
</defs>
<text class="lb" x="${x - 28}" y="${y - 46}">POOL · ${P.info}</text>
<text class="lb" x="${x + w + 28}" y="${y - 46}" text-anchor="end" data-lvl>WATER LEVEL</text>
<rect x="${x - 28}" y="${y - 28}" width="${w + 56}" height="${h + 56}" rx="8" fill="#17130e" stroke="#3a3022"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#tpWater)" stroke="rgba(79,195,255,.5)"/>
<g clip-path="url(#tpClip)">`;
    for (let i = 0; i < 5; i++) {
      const yy = y + 40 + i * 55;
      let d = `M${x} ${yy}`;
      for (let k = 0; k < 18; k++) d += ` q30 -9 60 0 t60 0`;
      s += `<path class="wave" d="${d}" style="animation-delay:-${i * 1.3}s"/>`;
    }
    s += `<rect class="cover" data-cover x="${x}" y="${y}" width="0" height="${h}" fill="url(#tpSlats)" opacity=".96"/>
  <rect class="edge" data-edge x="${x}" y="${y}" width="6" height="${h}" fill="#c9d2df"/>
</g>
<rect x="${x - 24}" y="${y - 14}" width="18" height="${h + 28}" rx="9" fill="#252c38" stroke="#3a4252"/>
<rect x="${sk - 17}" y="${y + h - 2}" width="34" height="12" rx="2" fill="#0b111a" stroke="#4a5263"/>
<circle cx="${x + w}" cy="${ret}" r="6" fill="#0b111a" stroke="#4a5263"/>
<g style="filter:drop-shadow(0 2px 10px rgba(0,0,0,.6))">
  <text class="bigs" x="${x + w / 2}" y="${y + h / 2 - 40}" text-anchor="middle">WATER</text>
  <text class="big" x="${x + w / 2}" y="${y + h / 2 + 30}" text-anchor="middle" data-tw>--</text>
</g>
<text class="lb" x="292" y="${NY - 92}">FILTRATION CIRCUIT · TECHNICAL ROOM</text>`;
    // pipes: suction skimmer -> pump, between nodes, return -> pool wall
    const pipes = [
      `M${sk} ${y + h + 12} V${NY - 60}`,
      ...NODES.slice(0, -1).map((n, i) => `M${n.x + 80} ${NY} H${NODES[i + 1].x - 80}`),
      `M${NODES[3].x + 80} ${NY} H1130 V${ret} H${x + w + 8}`,
    ];
    pipes.forEach((d) => (s += `<path class="pipe" d="${d}"/>`));
    pipes.forEach((d) => (s += `<path class="flow off" data-flow d="${d}"/>`));
    NODES.forEach((n) => {
      s += `<g class="nd" data-nd="${n.id}">
  <rect x="${n.x - 80}" y="${NY - 60}" width="160" height="120" rx="16"/>
  <g class="ic" transform="translate(${n.x} ${NY - 30})">${n.icon}</g>
  <text class="n" x="${n.x}" y="${NY + 4}" text-anchor="middle">${n.name}</text>
  <text class="v" x="${n.x}" y="${NY + 30}" text-anchor="middle" data-v></text>
  <text class="s" x="${n.x}" y="${NY + 48}" text-anchor="middle" data-s></text>
</g>`;
    });
    // dosing canisters under the dosing unit
    P.cans.forEach((c, i) => {
      const cx = NODES[3].x - 42 + i * 84, top = 740, ch = 96;
      s += `<path d="M${cx} ${NY + 60} V${top}" stroke="rgba(255,255,255,.18)" stroke-dasharray="3 4" fill="none"/>
<rect class="canf" data-canf="${c.id}" x="${cx - 24}" y="${top + ch}" width="48" height="0" rx="6"/>
<rect class="can" x="${cx - 26}" y="${top}" width="52" height="${ch}" rx="8"/>
<text class="cant" x="${cx}" y="${top + 22}" text-anchor="middle" data-cant="${c.id}"></text>
<text class="cann" x="${cx}" y="${top + ch + 22}" text-anchor="middle">${c.short}</text>`;
    });
    return s + `</svg>`;
  }

  function buildPool(host) {
    const L = TE.layout.svg;
    const box = el("div", "tp tp-svg", host, poolSvg());
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px", zIndex: 2 });
    UI.svg = box.querySelector("svg");

    const PL = TE.layout.panel;
    const p = el("div", "bms-ui tp-panel", host);
    Object.assign(p.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    el("div", "bms-ph", p, `<h2>POOL</h2>`);

    // cover
    UI.cover = el("div", "bms-card tp-c", p,
      `<h4>COVER <em data-cs></em></h4><div class="tp-tr"><div class="tp-fi" data-cf></div></div>
       <div class="tp-btns"><button class="bms-btn" data-a="1">OPEN</button><button class="bms-btn" data-a="stop">STOP</button><button class="bms-btn" data-a="0">CLOSE</button></div>`);
    UI.cover.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => (b.dataset.a === "stop" ? BMS.write(P.cover.stop, 1) : BMS.write(P.cover.cmd, +b.dataset.a))));

    // filtration
    UI.filt = el("div", "bms-card tp-c", p,
      `<h4>FILTRATION <em data-fs></em></h4>
       <div class="tp-btns" style="margin:0 0 8px"><button class="bms-btn" data-m="0">OFF</button><button class="bms-btn" data-m="2">AUTO</button><button class="bms-btn" data-m="1">ON</button></div>
       <div class="tp-r"><span>Pump speed</span><div class="tp-pm" data-sp="-1">${ICON.minus}</div><b data-spv style="min-width:44px;text-align:center"></b><div class="tp-pm" data-sp="1">${ICON.plus}</div></div>
       <div class="tp-r"><span>Schedule (auto)</span><b class="dim">${P.pump.schedule.map((x) => x.join("–")).join(" · ")}</b></div>
       <div class="tp-r"><span>Filter pressure</span><b data-pr></b><div class="tp-sm" data-bw>BACKWASH</div></div>`);
    UI.filt.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => BMS.write(P.pump.mode, +b.dataset.m)));
    UI.filt.querySelectorAll("[data-sp]").forEach((b) => (b.onclick = () => {
      const v = Math.max(P.pump.speedMin, Math.min(100, num(P.pump.speed) + +b.dataset.sp * P.pump.speedStep));
      BMS.write(P.pump.speed, v);
    }));
    UI.filt.querySelector("[data-bw]").onclick = () => { if (!num(P.pump.backwash) && confirm("Start filter backwash?")) BMS.write(P.pump.backwash, 1); };

    // water temperature
    UI.heat = el("div", "bms-card tp-c", p,
      `<h4>WATER TEMPERATURE <em data-hs></em></h4>
       <div class="tp-temp"><div class="n" data-t></div>
         <div class="set"><div class="tp-pm" data-st="-1">${ICON.minus}</div><div><small>SET</small><b data-sv></b></div><div class="tp-pm" data-st="1">${ICON.plus}</div></div></div>
       <div class="tp-r" style="margin-top:8px"><span>Heating · heat pump</span><div class="tp-sw" data-hon></div></div>`);
    let setT = 0;
    UI.heat.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => {
      const H = P.heat, v = Math.max(H.min, Math.min(H.max, num(H.set) + +b.dataset.st * H.step));
      UI.heat.querySelector("[data-sv]").textContent = f1(v) + "°"; // show at once, write after a pause
      clearTimeout(setT);
      setT = setTimeout(() => BMS.write(H.set, v), 600);
      pendSet = v;
    }));
    UI.heat.querySelector("[data-hon]").onclick = () => BMS.write(P.heat.on, num(P.heat.on) ? 0 : 1);

    // water quality
    const Q = P.quality;
    UI.qual = el("div", "bms-card tp-c", p,
      `<h4>WATER QUALITY <em data-qs></em></h4>
       <div class="tp-r"><span>pH</span><b data-ph style="min-width:40px"></b>${rangeBar("ph", Q.phRange, [6.6, 7.8])}</div>
       <div class="tp-r"><span>Redox (chlorine)</span><b data-rx style="min-width:64px"></b>${rangeBar("rx", Q.rxRange, [550, 850])}</div>
       ${P.cans.map((c) => `<div class="tp-r"><span>${c.name} canister</span><b data-cv="${c.id}" style="min-width:64px"></b><div class="tp-lv" data-cl="${c.id}"><i></i></div></div>`).join("")}
       <div class="tp-r"><span>Water level</span><b data-wl></b></div>`);

    // extras
    UI.ext = el("div", "bms-card tp-c", p, `<h4>EXTRAS</h4>` +
      P.extras.map((x) => `<div class="tp-r"><span>${x.name}</span><b class="dim" data-xs="${x.id}"></b><div class="tp-sw" data-x="${x.id}"></div></div>`).join(""));
    P.extras.forEach((x) => (UI.ext.querySelector(`[data-x="${x.id}"]`).onclick = () => BMS.write(x.ga, num(x.ga) ? 0 : 1)));
  }

  // range bar: target zone [lo, hi] inside the scale [min, max]
  const pct = (v, [a, b]) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
  function rangeBar(id, r, scale) {
    return `<div class="tp-rg" data-rg="${id}" data-min="${scale[0]}" data-max="${scale[1]}"><i style="left:${pct(r[0], scale)}%;width:${pct(r[1], scale) - pct(r[0], scale)}%"></i><u></u></div>`;
  }
  function setRange(id, v, r) {
    const bar = UI.qual.querySelector(`[data-rg="${id}"]`), sc = [+bar.dataset.min, +bar.dataset.max];
    bar.querySelector("u").style.left = pct(v, sc) + "%";
    bar.classList.toggle("warn", v < r[0] || v > r[1]);
    return v < r[0] || v > r[1];
  }

  // ----- render ------------------------------------------------------------
  const coverState = { dir: 0 };
  let pendSet = null; // setpoint typed with −/+ and not written yet
  let bwLeft = 0; // backwash seconds left (demo)
  function render() {
    if (!UI.svg) return;
    const sv = UI.svg, q = (s) => sv.querySelector(s), nd = (id) => sv.querySelector(`[data-nd="${id}"]`);
    // cover
    const pos = Math.max(0, Math.min(100, num(P.cover.pos))), cw = (G.w * (100 - pos)) / 100;
    q("[data-cover]").setAttribute("width", cw.toFixed(1));
    q("[data-edge]").setAttribute("x", (G.x + cw - 6).toFixed(1));
    q("[data-edge]").style.display = pos >= 100 ? "none" : "";
    const moving = coverState.dir !== 0;
    UI.cover.querySelector("[data-cs]").textContent = moving ? `${coverState.dir > 0 ? "OPENING" : "CLOSING"} · ${pos.toFixed(0)} %`
      : pos >= 100 ? "OPEN" : pos <= 0 ? "CLOSED" : `STOPPED · ${pos.toFixed(0)} %`;
    UI.cover.querySelector("[data-cs]").className = moving ? "on" : "";
    UI.cover.querySelector("[data-cf]").style.width = pos.toFixed(0) + "%";

    // water
    const tw = num(P.heat.temp), st = num(P.heat.set);
    q("[data-tw]").textContent = f1(tw) + "°";
    const lvl = num(P.level) ? 1 : 0, lv = q("[data-lvl]");
    lv.textContent = lvl ? "WATER LEVEL OK" : "WATER LEVEL LOW · REFILLING";
    lv.setAttribute("class", "lb " + (lvl ? "" : "bad"));

    // pump
    const run = !!num(P.pump.run), sp = num(P.pump.speed), mode = num(P.pump.mode), bw = !!num(P.pump.backwash);
    const pw = num(P.pump.power), fl = num(P.pump.flow), pr = num(P.pump.pressure), prHi = pr >= P.pump.pMax;
    nd("pump").classList.toggle("on", run);
    nd("pump").querySelector("[data-v]").textContent = run ? `${sp.toFixed(0)} %` : "OFF";
    nd("pump").querySelector("[data-s]").textContent = run ? `${(pw / 1000).toFixed(2)} kW · ${fl.toFixed(1)} m³/h` : mode === 2 ? "AUTO · WAITING" : "STOPPED";
    const spin = nd("pump").querySelector("[data-spin]");
    spin.style.animationPlayState = run ? "running" : "paused";
    spin.style.animationDuration = (1.6 - sp / 100).toFixed(2) + "s";
    // filter
    nd("filter").classList.toggle("on", run && !prHi && !bw);
    nd("filter").classList.toggle("warn", prHi || bw);
    nd("filter").querySelector("[data-v]").textContent = `${pr.toFixed(2)} bar`;
    nd("filter").querySelector("[data-s]").textContent = bw ? `BACKWASH · ${bwLeft} s` : prHi ? "BACKWASH NEEDED" : "CLEAN";
    // heat pump
    const hon = !!num(P.heat.on), hrun = !!num(P.heat.run), out = num(P.heat.out);
    nd("heat").classList.toggle("on", hrun);
    nd("heat").querySelector("[data-v]").textContent = hrun ? `${f1(out)}°` : "--";
    nd("heat").querySelector("[data-s]").textContent = hrun ? "HEATING" : hon ? (run ? "SETPOINT REACHED" : "WAITS FOR PUMP") : "OFF";
    nd("heat").querySelector("[data-s]").setAttribute("class", "s hl");
    // dosing
    const ph = num(P.quality.ph), rx = num(P.quality.rx), Q = P.quality;
    const qBad = ph < Q.phRange[0] || ph > Q.phRange[1] || rx < Q.rxRange[0] || rx > Q.rxRange[1];
    const lowCans = P.cans.filter((c) => num(c.ga) < P.canLow);
    nd("dose").classList.toggle("on", run && !qBad && !lowCans.length);
    nd("dose").classList.toggle("warn", qBad || !!lowCans.length);
    nd("dose").querySelector("[data-v]").textContent = `pH ${ph.toFixed(2)}`;
    nd("dose").querySelector("[data-s]").textContent = lowCans.length ? `${lowCans.map((c) => c.short).join(", ")} CANISTER LOW` : `REDOX ${rx.toFixed(0)} mV`;
    P.cans.forEach((c) => {
      const v = Math.max(0, Math.min(100, num(c.ga))), low = v < P.canLow, fh = (92 * v) / 100;
      const f = q(`[data-canf="${c.id}"]`);
      f.setAttribute("height", fh.toFixed(1));
      f.setAttribute("y", (740 + 94 - fh).toFixed(1));
      f.setAttribute("fill", low ? AMBER : c.id === "cl" ? T.accent : WATER);
      f.setAttribute("opacity", ".55");
      q(`[data-cant="${c.id}"]`).textContent = v.toFixed(0) + " %";
    });
    // flow in the pipes
    sv.querySelectorAll("[data-flow]").forEach((f) => {
      f.classList.toggle("off", !run);
      f.style.animationDuration = (1.4 - (sp / 100) * 0.9).toFixed(2) + "s";
    });

    // ---- panel ----
    UI.filt.querySelector("[data-fs]").textContent = bw ? `BACKWASH · ${bwLeft} s` : run ? `RUNNING${mode === 2 ? " · AUTO" : ""}` : mode === 2 ? "AUTO · OFF SCHEDULE" : "OFF";
    UI.filt.querySelector("[data-fs]").className = bw ? "warn" : run ? "on" : "";
    UI.filt.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === mode));
    UI.filt.querySelector("[data-spv]").textContent = sp.toFixed(0) + " %";
    const prE = UI.filt.querySelector("[data-pr]");
    prE.textContent = pr.toFixed(2) + " bar";
    prE.className = prHi ? "warn" : "";
    UI.filt.querySelector("[data-bw]").classList.toggle("warn", prHi);
    UI.filt.querySelector("[data-bw]").textContent = bw ? `${bwLeft} s` : "BACKWASH";

    UI.heat.querySelector("[data-t]").innerHTML = `${f1(tw)}<small>°C</small>`;
    // setpoint: while a new value waits to be written, keep showing it
    if (pendSet == null || Math.abs(pendSet - st) < 0.01) { pendSet = null; UI.heat.querySelector("[data-sv]").textContent = f1(st) + "°"; }
    UI.heat.querySelector("[data-hon]").classList.toggle("on", hon);
    const hs = UI.heat.querySelector("[data-hs]");
    hs.textContent = hrun ? "HEATING" : hon ? "STANDBY" : "OFF";
    hs.className = hrun ? "hot" : "";

    const phBad = setRange("ph", ph, Q.phRange), rxBad = setRange("rx", rx, Q.rxRange);
    UI.qual.querySelector("[data-ph]").textContent = ph.toFixed(2);
    UI.qual.querySelector("[data-ph]").className = phBad ? "warn" : "";
    UI.qual.querySelector("[data-rx]").textContent = rx.toFixed(0) + " mV";
    UI.qual.querySelector("[data-rx]").className = rxBad ? "warn" : "";
    P.cans.forEach((c) => {
      const v = num(c.ga), low = v < P.canLow;
      const b = UI.qual.querySelector(`[data-cv="${c.id}"]`);
      b.textContent = low ? `${v.toFixed(0)} % · LOW` : `${v.toFixed(0)} %`;
      b.className = low ? "warn" : "";
      const lv2 = UI.qual.querySelector(`[data-cl="${c.id}"]`);
      lv2.classList.toggle("warn", low);
      lv2.querySelector("i").style.width = Math.max(0, Math.min(100, v)) + "%";
    });
    UI.qual.querySelector("[data-wl]").textContent = lvl ? "OK" : "LOW · REFILLING";
    UI.qual.querySelector("[data-wl]").className = lvl ? "" : "warn";
    const qs = UI.qual.querySelector("[data-qs]");
    const nBad = (phBad ? 1 : 0) + (rxBad ? 1 : 0) + lowCans.length + (lvl ? 0 : 1);
    qs.textContent = nBad ? `${nBad} TO CHECK` : "OK";
    qs.className = nBad ? "warn" : "on";

    P.extras.forEach((x) => {
      const on = !!num(x.ga);
      UI.ext.querySelector(`[data-x="${x.id}"]`).classList.toggle("on", on);
      UI.ext.querySelector(`[data-xs="${x.id}"]`).textContent = on ? "ON" : "OFF";
    });
  }

  // low canister -> warning in ALARMS (raised once, resolved when refilled)
  function canAlarms() {
    const AL = BMS.ALARMS;
    if (!AL || !AL.raise) return;
    P.cans.forEach((c) => {
      const id = "pool_can_" + c.id;
      if (num(c.ga) < P.canLow) AL.raise({ id, sev: "warn", sys: "technical", text: `${c.name} canister low · ${num(c.ga).toFixed(0)} %`, place: "Pool · technical room" });
      else AL.resolve(id);
    });
  }

  // ----- listeners ---------------------------------------------------------------
  function bind() {
    const all = [P.cover.pos, P.pump.mode, P.pump.run, P.pump.speed, P.pump.power, P.pump.flow, P.pump.pressure, P.pump.backwash,
      P.heat.temp, P.heat.set, P.heat.on, P.heat.run, P.heat.out, P.quality.ph, P.quality.rx, P.level,
      ...P.cans.map((c) => c.ga), ...P.extras.map((x) => x.ga)];
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
    all.forEach((ga) => BMS.listen(ga, later));
    P.cans.forEach((c) => BMS.listen(c.ga, canAlarms));
    // cover commands = direction until the end position (the drive reports pos)
    BMS.listen(P.cover.cmd, (v) => {
      const p = num(P.cover.pos), dir = +v ? 1 : -1;
      if ((dir > 0 && p >= 100) || (dir < 0 && p <= 0)) return;
      coverState.dir = dir;
      later();
    });
    BMS.listen(P.cover.stop, () => { coverState.dir = 0; later(); });
    render();
    canAlarms();
  }

  // ----- demo simulator (stand only) --------------------------------------------
  function simInit() {
    const S = window.SIM, D = P.demo;
    const init = (ga, v) => { if (S.values[ga] == null) S.set(ga, v); };
    init(P.cover.pos, D.pos);
    init(P.pump.mode, D.mode); init(P.pump.speed, D.speed); init(P.pump.pressure, D.pressure); init(P.pump.backwash, 0);
    init(P.heat.temp, D.temp); init(P.heat.set, D.set); init(P.heat.on, D.on);
    init(P.quality.ph, D.ph); init(P.quality.rx, D.rx); init(P.level, D.level);
    P.cans.forEach((c) => init(c.ga, D.cans[c.id]));
    P.extras.forEach((x) => init(x.ga, 0));
    simPump();
  }
  function inSchedule() {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    return P.pump.schedule.some(([a, b]) => m >= mins(a) && m < mins(b));
  }
  // pump status, power, flow, heat pump from the current commands
  function simPump() {
    const S = window.SIM, mode = num(P.pump.mode), bw = !!num(P.pump.backwash);
    const run = bw || mode === 1 || (mode === 2 && inSchedule());
    const sp = bw ? 100 : num(P.pump.speed) || 60;
    const set = (ga, v) => { if (S.values[ga] !== v) S.set(ga, v); };
    set(P.pump.run, run ? 1 : 0);
    set(P.pump.power, run ? Math.round(90 + 1300 * Math.pow(sp / 100, 3)) : 0);
    set(P.pump.flow, run ? +(16 * sp / 100).toFixed(1) : 0);
    const tw = num(P.heat.temp), hrun = run && !!num(P.heat.on) && tw < num(P.heat.set) - 0.05;
    set(P.heat.run, hrun ? 1 : 0);
    set(P.heat.out, hrun ? +(tw + 3.2).toFixed(1) : 0);
  }
  function simulate() {
    const S = window.SIM;
    // commands
    [P.pump.mode, P.pump.speed, P.heat.on, P.heat.set].forEach((ga) => BMS.listen(ga, () => setTimeout(simPump, 0)));
    BMS.listen(P.pump.backwash, (v) => {
      if (!+v || bwLeft) return;
      bwLeft = P.pump.backwashS;
      simPump();
      const t = setInterval(() => {
        bwLeft--;
        S.set(P.pump.pressure, +Math.max(0.62, num(P.pump.pressure) - 0.03).toFixed(2));
        if (bwLeft <= 0) { clearInterval(t); bwLeft = 0; S.set(P.pump.backwash, 0); simPump(); }
        render();
      }, 1000);
    });
    // cover drive
    setInterval(() => {
      if (!coverState.dir) return;
      let p = num(P.cover.pos) + (coverState.dir * 100 * 0.25) / P.cover.travel;
      if (p >= 100 || p <= 0) { p = Math.max(0, Math.min(100, p)); coverState.dir = 0; }
      S.set(P.cover.pos, +p.toFixed(1));
    }, 250);
    // slow process values (every 4 s)
    setInterval(() => {
      const run = !!num(P.pump.run);
      let tw = num(P.heat.temp);
      tw += num(P.heat.run) ? 0.02 : -0.004; // heating / losses
      S.set(P.heat.temp, +tw.toFixed(2));
      if (run) {
        S.set(P.quality.ph, +(num(P.quality.ph) + (Math.random() - 0.5) * 0.02 + (7.2 - num(P.quality.ph)) * 0.05).toFixed(2));
        S.set(P.quality.rx, Math.round(num(P.quality.rx) + (Math.random() - 0.5) * 6 + (720 - num(P.quality.rx)) * 0.05));
        if (!num(P.pump.backwash)) S.set(P.pump.pressure, +(num(P.pump.pressure) + 0.002).toFixed(3));
      }
      simPump();
    }, 4000);
  }

  // -------------------------------------------------------------------
  // HEATING page
  // -------------------------------------------------------------------
  const H = TE.heating;
  const UH = {};
  const HP_STATE = ["STANDBY", "HEATING", "HOT WATER", "COOLING", "DEFROST"];
  // schematic geometry (viewBox 1230 × 880)
  const HG = {
    hp: { x: 40, y: 320, w: 220, h: 240 }, // outdoor unit
    sup: 380, ret: 520, // main supply / return levels
    valve: 350,
    dhw: { x: 400, y: 80, w: 120, h: 220 },
    buf: { x: 560, y: 330, w: 120, h: 280 },
    card: { x: 900, w: 290, h: 110, ys: [345, 485] },
    dy: 90, // whole drawing moved down (vertical centring in the plan area)
  };
  const diamond = (x, y, r = 10) => `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`;

  function heatSvg() {
    const { hp, sup, ret, valve, dhw, buf, card } = HG;
    let s = `<svg viewBox="0 0 1230 880">
<defs>
  <linearGradient id="thTank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,176,112,.42)"/><stop offset=".55" stop-color="rgba(255,176,112,.12)"/><stop offset="1" stop-color="rgba(122,167,255,.18)"/></linearGradient>
</defs>
<g transform="translate(0 ${HG.dy})">
<text class="lb" x="${hp.x}" y="${hp.y - 20}">OUTDOOR UNIT · ${H.info}</text>
<text class="lb" x="${dhw.x}" y="${dhw.y - 16}">HOT WATER</text>
<text class="lb" x="${buf.x}" y="${buf.y - 16}">BUFFER</text>
<text class="lb" x="${card.x}" y="${card.ys[0] - 20}">HEATING CIRCUITS</text>`;
    // pipes: [path, kind, group]; returns first (drawn under the supply lines)
    const P2 = [
      [`M${buf.x} ${ret} H${hp.x + hp.w}`, "cold", "main"],
      [`M${dhw.x} ${dhw.y + 170} H310 V${ret}`, "cold", "dhw"],
      [`M${hp.x + hp.w} ${sup} H${valve - 10}`, "hot", "main"],
      [`M${valve} ${sup - 10} V${dhw.y + 70} H${dhw.x}`, "hot", "dhw"],
      [`M${valve + 10} ${sup} H${buf.x}`, "hot", "buf"],
    ];
    H.circuits.forEach((c, i) => {
      const y = card.ys[i];
      P2.push([`M${card.x} ${y + 90} H${buf.x + buf.w}`, "cold", c.id]);
      P2.push([`M${buf.x + buf.w} ${y + 50} H${card.x}`, "hot", c.id]);
    });
    P2.forEach(([d]) => (s += `<path class="pipe" d="${d}"/>`));
    P2.forEach(([d, k, g]) => (s += `<path class="${k} off" data-pk="${k}" data-pg="${g}" d="${d}"/>`));
    // 3-way valve
    s += `<path class="valve" d="${diamond(valve, sup)}"/>`;
    // tanks
    [[dhw, "dhw"], [buf, "buf"]].forEach(([t, id]) => {
      s += `<rect class="tank" x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="30" fill="url(#thTank)"/>`;
      if (id === "dhw") s += `<path class="coil" d="M${t.x} ${t.y + 70} H${t.x + 30} l50 12 l-50 12 l50 12 l-50 12 l50 12 l-50 12 l50 12 l-50 12 H${t.x}"/>`;
      const cy = t.y + (id === "dhw" ? 46 : t.h / 2);
      s += `<g style="filter:drop-shadow(0 2px 8px rgba(0,0,0,.6))"><text class="tv" x="${t.x + t.w / 2}" y="${cy}" text-anchor="middle" data-tt="${id}"></text>
        <text class="ts" x="${t.x + t.w / 2}" y="${cy + 20}" text-anchor="middle" data-ts="${id}"></text></g>`;
    });
    // outdoor unit
    s += `<g class="hpu" data-hpu>
  <rect x="${hp.x}" y="${hp.y}" width="${hp.w}" height="${hp.h}" rx="18"/>
  <g class="fan" transform="translate(${hp.x + hp.w / 2} ${hp.y + 92})">${ICON.fan}</g>
  <text class="n" x="${hp.x + hp.w / 2}" y="${hp.y + 182}" text-anchor="middle" style="font-size:11px;font-weight:600;letter-spacing:.2em;fill:${T.dim}">HEAT PUMP</text>
  <text x="${hp.x + hp.w / 2}" y="${hp.y + 206}" text-anchor="middle" style="font-size:15px;font-weight:600;letter-spacing:.08em" data-hps></text>
  <text x="${hp.x + hp.w / 2}" y="${hp.y + 226}" text-anchor="middle" style="font-size:11px;font-weight:500;letter-spacing:.06em;fill:${T.dim}" data-hpo></text>
</g>`;
    // solar surplus -> heat pump
    const sy = hp.y + hp.h + 80;
    s += `<path class="sun off" data-sunl d="M${hp.x + hp.w / 2} ${sy} V${hp.y + hp.h + 4}"/>
<g class="sn off" data-sn>
  <rect x="${hp.x}" y="${sy}" width="${hp.w}" height="80" rx="16"/>
  <g class="ic" transform="translate(${hp.x + 36} ${sy + 40})">${ICON.sun}</g>
  <text x="${hp.x + 66}" y="${sy + 34}" style="font-size:11px;font-weight:600;letter-spacing:.16em;fill:${T.dim}">SOLAR SURPLUS</text>
  <text x="${hp.x + 66}" y="${sy + 58}" style="font-size:15px;font-weight:500;font-variant-numeric:tabular-nums" data-snv></text>
</g>`;
    // circuits: pump + mixing valve on the supply, card on the right
    H.circuits.forEach((c, i) => {
      const y = card.ys[i];
      s += `<g class="cc" data-cc="${c.id}">
  <circle class="pmp" cx="${buf.x + buf.w + 70}" cy="${y + 50}" r="13"/><path d="M${buf.x + buf.w + 64} ${y + 43} L${buf.x + buf.w + 77} ${y + 50} L${buf.x + buf.w + 64} ${y + 57} Z" fill="rgba(255,255,255,.5)"/>
  <path class="valve" d="${diamond(buf.x + buf.w + 140, y + 50, 9)}"/>
  <rect x="${card.x}" y="${y}" width="${card.w}" height="${card.h}" rx="16"/>
  <text class="n" x="${card.x + 20}" y="${y + 30}">${c.name}</text>
  <text class="s" x="${card.x + 20}" y="${y + 50}">${c.sub}</text>
  <text class="v" x="${card.x + 20}" y="${y + 86}" data-cv></text>
  <text class="s" x="${card.x + card.w - 20}" y="${y + 86}" text-anchor="end" data-cs></text>
</g>`;
    });
    return s + `</g></svg>`;
  }

  function buildHeat(host) {
    const L = TE.layout.svg;
    const box = el("div", "tp tp-svg", host, heatSvg());
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px", zIndex: 2 });
    UH.svg = box.querySelector("svg");

    const PL = TE.layout.panel;
    const p = el("div", "bms-ui tp-panel", host);
    Object.assign(p.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    el("div", "bms-ph", p, `<h2>HEATING</h2>`);

    // heat pump
    UH.hp = el("div", "bms-card tp-c", p,
      `<h4>HEAT PUMP <em data-hs></em></h4>
       <div class="tp-btns" style="margin:0 0 6px"><button class="bms-btn" data-hm="0">OFF</button><button class="bms-btn" data-hm="1">HEAT</button><button class="bms-btn" data-hm="2">COOL</button></div>
       <div class="tp-r"><span>Compressor</span><b data-cp></b></div>
       <div class="tp-tr" style="margin:2px 0 6px"><div class="tp-fi hot" data-cpf></div></div>
       <div class="tp-r"><span>Flow / return</span><b data-fr></b></div>
       <div class="tp-r"><span>Output</span><b data-out></b></div>
       <div class="tp-r"><span>Outdoor</span><b data-od></b></div>`);
    UH.hp.querySelectorAll("[data-hm]").forEach((b) => (b.onclick = () => BMS.write(H.hp.mode, +b.dataset.hm)));

    // efficiency
    UH.eff = el("div", "bms-card tp-c", p,
      `<h4>EFFICIENCY TODAY</h4>
       <div class="tp-big"><div class="n" data-cop></div><span>COP NOW</span></div>
       <div class="tp-r" style="margin-top:8px"><span>Heat produced</span><b data-hd></b></div>
       <div class="tp-r"><span>Electricity used</span><b data-ed></b></div>
       <div class="tp-r"><span>Average COP today</span><b data-ac></b></div>`);

    // hot water
    UH.dhw = el("div", "bms-card tp-c", p,
      `<h4>HOT WATER <em data-ds></em></h4>
       <div class="tp-temp"><div class="n" data-dt></div>
         <div class="set"><div class="tp-pm" data-dst="-1">${ICON.minus}</div><div><small>SET</small><b data-dsv></b></div><div class="tp-pm" data-dst="1">${ICON.plus}</div></div></div>
       <div class="tp-r" style="margin-top:8px"><span>Boost to ${H.dhw.boostTo} °C</span><div class="tp-sm" data-boost>BOOST</div></div>
       <div class="tp-r"><span>Solar boost · uses PV surplus</span><div class="tp-sw" data-sol></div></div>
       <div class="tp-r"><span>Legionella cycle</span><b class="dim">${H.dhw.legionella}</b></div>`);
    let tD = 0;
    UH.dhw.querySelectorAll("[data-dst]").forEach((b) => (b.onclick = () => {
      const D = H.dhw, v = Math.max(D.min, Math.min(D.max, (pendDhw != null ? pendDhw : num(D.set)) + +b.dataset.dst * D.step));
      pendDhw = v;
      UH.dhw.querySelector("[data-dsv]").textContent = v.toFixed(0) + "°";
      clearTimeout(tD);
      tD = setTimeout(() => BMS.write(D.set, v), 600);
    }));
    UH.dhw.querySelector("[data-boost]").onclick = () => BMS.write(H.dhw.boost, num(H.dhw.boost) ? 0 : 1);
    UH.dhw.querySelector("[data-sol]").onclick = () => BMS.write(H.dhw.solar, num(H.dhw.solar) ? 0 : 1);

    // circuits
    UH.circ = el("div", "bms-card tp-c", p, `<h4>HEATING CIRCUITS</h4>` +
      H.circuits.map((c) => `<div class="tp-r"><span>${c.name}</span><b data-crv="${c.id}"></b><div class="tp-sw" data-crs="${c.id}"></div></div>`).join(""));
    H.circuits.forEach((c) => (UH.circ.querySelector(`[data-crs="${c.id}"]`).onclick = () => BMS.write(c.on, num(c.on) ? 0 : 1)));
  }
  let pendDhw = null; // hot water setpoint typed and not written yet

  function renderHeat() {
    if (!UH.svg) return;
    const sv = UH.svg, q = (s) => sv.querySelector(s);
    const mode = num(H.hp.mode), st = num(H.hp.state), comp = num(H.hp.comp), cool = st === 3, on = st > 0;
    const flow = num(H.hp.flow), ret = num(H.hp.ret), hk = num(H.hp.heatKw), ek = num(H.hp.elecKw), cop = num(H.hp.cop), od = num(H.hp.outdoor);
    const dhw = num(H.dhw.temp), dset = num(H.dhw.set), boost = !!num(H.dhw.boost), sol = !!num(H.dhw.solar), buf = num(H.buffer.temp), skw = num(H.hp.solarKw);

    // pipes
    const active = { main: on, dhw: st === 2, buf: st === 1 || st === 3 };
    H.circuits.forEach((c) => (active[c.id] = !!num(c.pump)));
    sv.querySelectorAll("[data-pg]").forEach((pth) => {
      const g = pth.dataset.pg, k = pth.dataset.pk;
      // in cooling the supply is cold too
      pth.setAttribute("class", (cool && k === "hot" ? "cold" : k) + (active[g] ? "" : " off"));
    });
    // outdoor unit
    const hpu = q("[data-hpu]");
    hpu.setAttribute("class", "hpu" + (on ? (cool ? " cool" : " on") : ""));
    const fan = q("[data-fan]");
    fan.style.animationPlayState = on ? "running" : "paused";
    fan.style.animationDuration = (2.4 - comp / 60).toFixed(2) + "s";
    const hps = q("[data-hps]");
    hps.textContent = mode === 0 ? "OFF" : HP_STATE[st] || "--";
    hps.style.fill = on ? (cool ? COLD : HOT) : T.dim;
    q("[data-hpo]").textContent = on ? `${comp.toFixed(0)} % · OUTDOOR ${f1(od)}°` : `OUTDOOR ${f1(od)}°`;
    // tanks
    q('[data-tt="dhw"]').textContent = f1(dhw) + "°";
    q('[data-ts="dhw"]').textContent = boost ? `BOOST ${H.dhw.boostTo}°` : `SET ${dset.toFixed(0)}°`;
    q('[data-tt="buf"]').textContent = f1(buf) + "°";
    q('[data-ts="buf"]').textContent = st === 1 ? "CHARGING" : "";
    // solar
    q("[data-sn]").setAttribute("class", "sn" + (skw > 0.05 ? "" : " off"));
    q("[data-sunl]").setAttribute("class", "sun" + (skw > 0.05 ? "" : " off"));
    q("[data-snv]").textContent = skw > 0.05 ? `${skw.toFixed(1)} kW → heat pump` : sol ? "Waiting for surplus" : "Solar boost off";
    // circuits
    H.circuits.forEach((c) => {
      const g = q(`[data-cc="${c.id}"]`), pump = !!num(c.pump), en = !!num(c.on);
      g.setAttribute("class", "cc" + (pump ? " on" : ""));
      g.querySelector("[data-cv]").textContent = pump ? `${f1(num(c.flow))}° / ${f1(num(c.ret))}°` : "-- / --";
      g.querySelector("[data-cs]").textContent = pump ? (cool ? "COOLING" : "PUMP ON") : en ? "NO DEMAND" : "OFF";
    });

    // ---- panel ----
    const hs = UH.hp.querySelector("[data-hs]");
    hs.textContent = mode === 0 ? "OFF" : HP_STATE[st];
    hs.className = on ? (cool ? "cool" : "hot") : "";
    UH.hp.querySelectorAll("[data-hm]").forEach((b) => b.classList.toggle("on", +b.dataset.hm === mode));
    UH.hp.querySelector("[data-cp]").textContent = comp.toFixed(0) + " %";
    const cpf = UH.hp.querySelector("[data-cpf]");
    cpf.style.width = comp + "%";
    cpf.className = "tp-fi " + (cool ? "cool" : "hot");
    UH.hp.querySelector("[data-fr]").textContent = on ? `${f1(flow)}° / ${f1(ret)}°` : "--";
    UH.hp.querySelector("[data-out]").textContent = on ? `${hk.toFixed(1)} kW heat · ${ek.toFixed(2)} kW el.` : "0 kW";
    UH.hp.querySelector("[data-od]").textContent = f1(od) + " °C";

    UH.eff.querySelector("[data-cop]").innerHTML = on ? cop.toFixed(1) : "--";
    const hd = num(H.hp.heatDay), ed = num(H.hp.elecDay);
    UH.eff.querySelector("[data-hd]").textContent = hd.toFixed(1) + " kWh";
    UH.eff.querySelector("[data-ed]").textContent = ed.toFixed(1) + " kWh";
    UH.eff.querySelector("[data-ac]").textContent = ed > 0 ? (hd / ed).toFixed(1) : "--";

    const ds = UH.dhw.querySelector("[data-ds]");
    ds.textContent = st === 2 ? (boost ? "BOOST" : skw > 0.05 ? "HEATING · SOLAR" : "HEATING") : "READY";
    ds.className = st === 2 ? "hot" : "";
    UH.dhw.querySelector("[data-dt]").innerHTML = `${f1(dhw)}<small>°C</small>`;
    if (pendDhw == null || Math.abs(pendDhw - dset) < 0.01) { pendDhw = null; UH.dhw.querySelector("[data-dsv]").textContent = dset.toFixed(0) + "°"; }
    const bb = UH.dhw.querySelector("[data-boost]");
    bb.textContent = boost ? "BOOSTING" : "BOOST";
    bb.classList.toggle("warn", boost);
    UH.dhw.querySelector("[data-sol]").classList.toggle("on", sol);

    H.circuits.forEach((c) => {
      const pump = !!num(c.pump), en = !!num(c.on);
      UH.circ.querySelector(`[data-crs="${c.id}"]`).classList.toggle("on", en);
      const b = UH.circ.querySelector(`[data-crv="${c.id}"]`);
      b.textContent = pump ? `${f1(num(c.flow))}° / ${f1(num(c.ret))}°` : en ? "NO DEMAND" : "OFF";
      b.className = pump ? "" : "dim";
    });
  }

  function bindHeat() {
    const all = [H.hp.mode, H.hp.state, H.hp.comp, H.hp.flow, H.hp.ret, H.hp.heatKw, H.hp.elecKw, H.hp.cop, H.hp.heatDay, H.hp.elecDay, H.hp.solarKw, H.hp.outdoor,
      H.dhw.temp, H.dhw.set, H.dhw.boost, H.dhw.solar, H.buffer.temp, ...H.circuits.flatMap((c) => [c.on, c.flow, c.ret, c.pump])];
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderHeat(); }); };
    all.forEach((ga) => BMS.listen(ga, later));
    renderHeat();
  }

  // ----- demo simulator: heat pump logic (stand only) -------------------------
  let hpState = 0;
  function simHeatInit() {
    const S = window.SIM, D = H.demo;
    const init = (ga, v) => { if (S.values[ga] == null) S.set(ga, v); };
    init(H.hp.mode, D.mode); init(H.dhw.temp, D.dhw); init(H.dhw.set, D.set); init(H.dhw.boost, 0); init(H.dhw.solar, D.solar);
    init(H.buffer.temp, D.buffer); init(H.hp.heatDay, D.heatDay); init(H.hp.elecDay, D.elecDay);
    H.circuits.forEach((c) => init(c.on, D.circuits[c.id] ? 1 : 0));
    simHeat(0);
  }
  // dt = seconds since the last step (0 = only recompute the outputs)
  function simHeat(dt) {
    const S = window.SIM, set = (ga, v) => { if (S.values[ga] !== v) S.set(ga, v); };
    const mode = num(H.hp.mode), boost = !!num(H.dhw.boost), target = boost ? H.dhw.boostTo : num(H.dhw.set);
    let dhw = num(H.dhw.temp), buf = num(H.buffer.temp);
    const anyC = H.circuits.some((c) => num(c.on));
    // state with hysteresis: hot water first (starts 3 K under the setpoint), then the buffer
    if (mode === 0) hpState = 0;
    else if (mode === 2) hpState = anyC ? 3 : 0;
    else if (hpState === 2 && dhw < target) hpState = 2;
    else if (dhw < target - 3 || (boost && dhw < target)) hpState = 2;
    else if (anyC && (buf < 30 || (hpState === 1 && buf < 34))) hpState = 1;
    else hpState = 0;
    const st = hpState;
    const comp = st === 2 ? 68 : st === 1 ? 42 : st === 3 ? 50 : 0;
    const flow = st === 2 ? dhw + 7 : st === 1 ? buf + 4 : st === 3 ? 18 : buf;
    const hk = (H.hp.kw * comp) / 100;
    const cop = st === 2 ? 3.4 - (dhw - 45) * 0.03 : st === 1 ? 4.6 : st === 3 ? 4.0 : 0;
    const ek = cop ? hk / cop : 0;
    set(H.hp.state, st); set(H.hp.comp, comp); set(H.hp.flow, +flow.toFixed(1)); set(H.hp.ret, +(st ? flow - 5 : flow).toFixed(1));
    set(H.hp.heatKw, +hk.toFixed(2)); set(H.hp.elecKw, +ek.toFixed(2)); set(H.hp.cop, +cop.toFixed(2));
    set(H.hp.solarKw, num(H.dhw.solar) && st === 2 ? +ek.toFixed(2) : 0); // hot water on the PV surplus
    // circuits: pump runs while enabled and the buffer is warm enough (or cooling)
    H.circuits.forEach((c) => {
      const run = !!num(c.on) && ((mode === 1 && buf > 24) || mode === 2);
      set(c.pump, run ? 1 : 0);
      const fl = mode === 2 ? 18 : Math.min(buf - 1, 32);
      set(c.flow, run ? +fl.toFixed(1) : 0);
      set(c.ret, run ? +(mode === 2 ? fl + 3 : fl - 3).toFixed(1) : 0);
    });
    if (!dt) return;
    // tanks and counters
    dhw += st === 2 ? 0.06 * dt : -0.0015 * dt;
    buf += st === 1 ? 0.05 * dt : anyC ? -0.006 * dt : -0.001 * dt;
    set(H.dhw.temp, +dhw.toFixed(2));
    set(H.buffer.temp, +buf.toFixed(2));
    if (boost && dhw >= H.dhw.boostTo) S.set(H.dhw.boost, 0);
    set(H.hp.heatDay, +(num(H.hp.heatDay) + (hk * dt) / 3600).toFixed(3));
    set(H.hp.elecDay, +(num(H.hp.elecDay) + (ek * dt) / 3600).toFixed(3));
  }
  function simulateHeat() {
    [H.hp.mode, H.dhw.set, H.dhw.boost, H.dhw.solar, ...H.circuits.map((c) => c.on)].forEach((ga) => BMS.listen(ga, () => setTimeout(() => simHeat(0), 0)));
    setInterval(() => simHeat(2), 2000);
  }

  // -------------------------------------------------------------------
  // pages in preparation
  // -------------------------------------------------------------------
  function buildSoon(host, pg) {
    el("div", "bms-ui bms-card tp-soon", host,
      `<small>IN PREPARATION</small><h3>${pg.name}</h3><ul>${(pg.soon || []).map((x) => `<li>${x}</li>`).join("")}</ul>`);
  }

  function init() {
    css();
    TE.pages.forEach((pg) => {
      const host = BMS.planEl(pg.plan);
      if (!host || host.querySelector(".tp-panel, .tp-soon")) return;
      if (pg.id === "POOL") buildPool(host);
      else if (pg.id === "HEAT") buildHeat(host);
      else buildSoon(host, pg);
    });
    if (UI.svg) {
      if (window.SIM) simInit();
      bind();
      if (window.SIM) simulate();
    }
    if (UH.svg) {
      if (window.SIM) simHeatInit();
      bindHeat();
      if (window.SIM) simulateHeat();
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
