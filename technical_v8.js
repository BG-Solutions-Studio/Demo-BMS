"use strict";
// =====================================================================
// TECHNICAL v8 — technical systems, one tab with its own side menu (like the LIGHTS floors)
//   POOL v8: water temperature on the pool in font-weight 500; no LIGHTS card on the panel (lights
//     only in the "Pool" popover); card FILTRATION PUMP -> PUMP.
//   HEATING v8 (later): circuit / outlet pumps = the pool pump icon (spins while running); heat pump =
//     spinning fan + COMPRESSOR % + POWER kW (no bar), no mode text; popover toggles animated; outdoor
//     temperature next to it; no text at the valve, temperatures at the heat pump without labels;
//     HEATING BUFFER / HOT WATER BUFFER; hot water popover with the small gauge; curve points white
//     (= gauge knob), axis titles WATER TO FLOORS / OUTDOOR TEMPERATURE; heat pump popover in plain words.
//   HEATING v8: heating only (no cooling, no solar surplus). Compact scheme: heat pump -> 3-way valve
//     -> heating buffer (2 underfloor circuits, pump each) or hot water tank (coil, electric heater,
//     outlet pump to the taps + circulation return); flow out / return in temperatures. Click on the
//     heat pump / buffer / tank = popover. Panel: HEATING / HOT WATER switch (what the heat pump
//     heats) + Scheduler toggle (AUTO / MANUAL), hot water (small CLIMATE gauge, electric heater
//     toggle, no boost), heating circuits, HEATING CURVE (flow setpoint vs. outdoor, draggable
//     points). Demo = static values (hot water 42 -> 55 °C, buffer under its setpoint).
//   POOL v7: no "HEAT PUMP · HEATING TO" label (the setpoint is on the panel), "TECHNICAL ROOM",
//         glow on the pH / REDOX rings (as the ENERGY arcs); scheme icons: pump = ring + fan (as before), pleated filter cartridge,
//         heat pump = the CLIMATE flame, red when heating / grey); scheme node "PUMP"; heat pump node = outlet water temperature, labelled WATER OUT
//         (it is the water leaving the heat pump, not the setpoint), shown only while heating;
//         STANDBY = pump runs without heating, NO FLOW = pump off. Pool lights: panel toggles only
//         (no clicks on the plan). Click on the pool = popover "Pool": cover (like the gates in SECURITY) + lights.
//   POOL v6: pool lights (underwater lamps + coping LED, same groups as the LIGHTS garden plan,
//         click on the plan or panel toggles); static demo values (25.2°, only the setpoint
//         changes the heat pump), pump node ON / OFF; rings = grey track + value (pH 0…14, redox 0…1000 mV), no status texts (header OK / RUNNING /
//         HEATING, ring OK · AUTO); toggle "Regulator" as in CLIMATE; more air in COVER. Filter = plain CLEAN / DIRTY row in FILTRATION PUMP (no pressure ring), water quality
//         = 2 rings (pH, REDOX); scheme node "FILTER PUMP"; demo 25.2° -> setpoint 27° (heat pump runs).
//   POOL  (plan 70): v5 - schematic back (pool + pump -> filter -> heat pump -> dosing, animated);
//         panel: water temperature = the CLIMATE thermostat gauge (BMS.climateGauge), cover,
//         filtration pump, water quality = small rings pH / redox / filter. v4: rings under the pool:
//         ring gauges water / pH / redox / filter; panel: water temperature setpoint, cover,
//         filtration pump (OFF / AUTO / ON, status, filter clean / dirty). No dosing canisters.
//   HEAT  (plan 71): v2 - air / water heat pump -> 3-way valve -> hot water tank (DHW) or
//         buffer tank -> underfloor circuits per floor; solar surplus feeding the heat pump.
//         Panel: heat pump (mode, compressor, temperatures, power), efficiency today (COP),
//         hot water (setpoint, boost, solar boost, legionella), heating circuits.
//   WATER (plan 72): v3 - garden irrigation, two views (switch above the drawing):
//         PLAN = garden plan with the zones (click a zone = popover: run N min / stop),
//         LIST = supply -> master valve -> filter -> valve manifold + one card per zone.
//         Panel: now running (time left, queue), zones, program (seasonal adjust, rain
//         skip), water used today, master valve, leak detection.
// v5: every on / off switch = the CLIMATE toggle (Apple style).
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
      { id: "WATER", name: "IRRIGATION", plan: 72 },
    ],
    layout: {
      svg: { x: 170, y: 150, w: 1230, h: 880 },
      panel: { x: 1432, y: 150, w: 440, h: 890 },
    },
    pool: {
      info: "10 × 4 M · 52 M³",
      // cover: cmd 1 open / 0 close, stop 1, pos 0 closed … 100 open; travel = s for a full run
      cover: { cmd: "11/1/1", stop: "11/1/2", pos: "11/1/3", travel: 20 },
      // filtration pump: mode 0 off / 1 on / 2 auto (schedule), run = status, speed % (set at
      // commissioning, not on the panel), power W, flow m³/h, filter pressure bar:
      // >= pMax = filter DIRTY (backwash needed)
      pump: { mode: "11/2/1", run: "11/2/2", speed: "11/2/3", power: "11/2/4", flow: "11/2/7", pressure: "11/2/5",
        pMax: 1.2, schedule: [["08:00", "12:00"], ["15:00", "20:00"]] },
      // water temperature: actual, setpoint, heating enable, heating status, heat pump outlet
      heat: { temp: "11/3/1", set: "11/3/2", on: "11/3/3", run: "11/3/4", out: "11/3/5", min: 20, max: 32, step: 0.5 },
      // water quality: pH, redox (mV) with target ranges; dosing runs on its own (AUTO)
      quality: { ph: "11/4/1", rx: "11/4/2", phRange: [7.0, 7.4], rxRange: [650, 750] },
      // pool lights = the same dimmer groups as on the LIGHTS garden plan (base: +0 on/off,
      // +1 on/off sts): underwater lamps in the walls and the LED strip around the coping
      lights: [
        { id: "under", name: "Underwater lights", ga: "1/3/30", color: "#6fd3ff" },
        { id: "led", name: "Coping LED", ga: "1/3/35", color: "#6fd3ff" },
      ],
      // underwater lamp positions along the long walls (0…1 of the pool length)
      lampsAt: [0.3, 0.5, 0.7],
      // small ring gauges on the panel: full scales (pH 0…14, redox 0…1000 mV)
      scale: { ph: [0, 14], rx: [0, 1000] },
      // demo start values (stand only)
      demo: { pos: 100, mode: 2, speed: 60, pressure: 0.86, temp: 25.2, set: 27, on: 1, ph: 7.22, rx: 718 },
    },
    heating: {
      info: "AIR / WATER · 8 KW",
      // heat pump (heating only): mode 0 = OFF (heat pump stopped, valve stays) / 1 = HEATING (3-way valve -> buffer) / 2 = HOT WATER (valve ->
      // tank), written by the switch on the panel; auto 1 = the scheduler switches the mode, 0 = manual
      // (a click on HEATING / HOT WATER turns the scheduler off); state 0 standby / 1 heating buffer /
      // 2 heating hot water; compressor %, flow out / return in °C, thermal + electric power kW,
      // COP now, today's heat + electricity kWh. outdoor = weather station temperature.
      hp: { mode: "12/1/1", auto: "12/1/13", state: "12/1/2", comp: "12/1/3", flow: "12/1/4", ret: "12/1/5", heatKw: "12/1/6", elecKw: "12/1/7",
        cop: "12/1/8", heatDay: "12/1/9", elecDay: "12/1/10", outdoor: "7/1/1", kw: 8,
        retBuf: "12/1/14", retDhw: "12/1/15" }, // return sensors on the pipes from the buffer / hot water tank
      // hot water tank: actual, setpoint, heater = electric heater on / off (manual, same group as
      // status in the demo), circ = outlet / circulation pump status
      dhw: { temp: "12/2/1", set: "12/2/2", heater: "12/2/5", heaterKw: 3, circ: "12/2/6",
        min: 40, max: 60, step: 1, legionella: "SUN 02:00 · 65 °C" },
      buffer: { temp: "12/3/1" },
      // 3-way valve position (status): 0 = heating buffer, 1 = hot water tank
      valve: "12/1/12",
      // heating curve: buffer flow setpoint vs. outdoor temperature. out = fixed outdoor points (°C),
      // pts = one group per point (flow setpoint °C, written when the user drags a point),
      // set = current setpoint from the curve (status), min / max = Y axis and limits
      curve: { out: [-20, -10, 0, 10, 20], pts: ["12/5/1", "12/5/2", "12/5/3", "12/5/4", "12/5/5"], set: "12/5/10",
        min: 20, max: 50, step: 0.5, demo: [46, 42, 38, 35, 33] },
      // underfloor circuits: on = enable, flow / return °C, pump = status
      circuits: [
        { id: "gf", name: "Ground floor", sub: "UNDERFLOOR · 6 ZONES", on: "12/4/1", flow: "12/4/2", ret: "12/4/3", pump: "12/4/4" },
        { id: "ff", name: "First floor", sub: "UNDERFLOOR · 6 ZONES", on: "12/4/11", flow: "12/4/12", ret: "12/4/13", pump: "12/4/14" },
      ],
      // demo values (stand only, static - temperatures do not change): the heat pump heats the hot
      // water tank (42 -> 55 °C), the buffer is under its curve setpoint (switch to HEATING to see it
      // charge); circuits: on + return °C (the first floor gives off less heat -> warmer return)
      demo: { mode: 2, auto: 1, dhw: 42, set: 55, heater: 0, buffer: 31.5, heatDay: 18.4, elecDay: 4.6,
        circuits: { gf: { on: 1, ret: 27 }, ff: { on: 1, ret: 29 } } },
    },
    water: {
      info: "6 ZONES · SPRAY · ROTOR · DRIP",
      svgFrom: 12, // plan drawing reused from the GARDEN plan (coordinates below are in its 1920×1080 viewBox)
      dim: ["#LAMPS_garden", "#LAMPS_p0", "#gate_lights", "#garage_lamps"], // lamps drawn grey here
      lampFill: "#31ff72", // + every shape with the lamp colour from Illustrator
      hide: ["#SECURITY"], // cameras / motion sensors are not needed on this page
      // controller: auto program 1/0, rain skip 1/0, rain sensor (1 = rain), seasonal adjust %,
      // master valve status, flow l/min, water used today (l), leak (1 = leak, master closed),
      // stop all (write 1)
      ga: { auto: "13/1/1", rainSkip: "13/1/2", rain: "13/1/3", season: "13/1/4", master: "13/1/5", flow: "13/1/6",
        today: "13/1/7", leak: "13/1/8", stopAll: "13/1/9" },
      program: { start: "05:00", days: ["MON", "WED", "FRI", "SAT"] },
      forecast: "10 %", // rain probability next 24 h (on LM: from the weather service / Lua)
      dry: 25, // soil moisture below this % = DRY (amber)
      season: { min: 30, max: 200, step: 10 },
      // zones (one valve each, the controller runs one zone at a time, the others wait in a queue):
      //   run   = write minutes to start (0 = stop / cancel)
      //   sts   = 0 idle, 1 running, 2 queued;  left = seconds left;  moist = soil moisture %
      //   min   = default run time (popover, RUN buttons);  flow = l/min
      //   area  = [x, y, w, h] lawn shapes drawn over the plan (spray / rotor heads, reach = spray radius)
      //   svg   = drawing groups of the plan that ARE the zone (drip lines: beds, hedges, trees)
      //   pin   = number badge on the plan
      zones: [
        { id: "front", name: "Front lawn", type: "SPRAY", min: 12, flow: 26, reach: 120, area: [[40, 40, 355, 545]], pin: [300, 200],
          run: "13/2/1", sts: "13/3/1", left: "13/4/1", moist: "13/5/1" },
        { id: "south", name: "South lawn", type: "ROTOR", min: 20, flow: 34, reach: 210, area: [[905, 676, 520, 369]], pin: [1040, 800],
          run: "13/2/2", sts: "13/3/2", left: "13/4/2", moist: "13/5/2" },
        { id: "pool", name: "Pool lawn", type: "ROTOR", min: 18, flow: 30, reach: 200, area: [[1440, 680, 430, 365]], pin: [1660, 930],
          run: "13/2/3", sts: "13/3/3", left: "13/4/3", moist: "13/5/3" },
        { id: "beds", name: "Flower beds", type: "DRIP", min: 15, flow: 9, svg: ["#planting_beds"], pin: [1045, 610],
          run: "13/2/4", sts: "13/3/4", left: "13/4/4", moist: "13/5/4" },
        { id: "hedge", name: "Hedges", type: "DRIP", min: 25, flow: 14, svg: ["#hedges"], pin: [1380, 24],
          run: "13/2/5", sts: "13/3/5", left: "13/4/5", moist: "13/5/5" },
        { id: "trees", name: "Trees & shrubs", type: "BUBBLER", min: 10, flow: 12, svg: ["#trees", "#shrubs"], pin: [1560, 76],
          run: "13/2/6", sts: "13/3/6", left: "13/4/6", moist: "13/5/6" },
      ],
      // demo start values (stand only): flower beds on a manual run, trees dry
      demo: { season: 110, today: 1840, run: { id: "beds", min: 15, left: 7 * 60 + 40 },
        moist: { front: 34, south: 29, pool: 31, beds: 38, hedge: 36, trees: 21 },
        last: { front: "SAT 05:00 · 12 min", south: "SAT 05:13 · 22 min", pool: "SAT 05:35 · 20 min", beds: "SAT 05:55 · 16 min", hedge: "SAT 06:11 · 27 min", trees: "FRI 06:22 · 11 min" } },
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
.tp-svg .big { font-size:64px; font-weight:500; fill:#fff; font-variant-numeric:tabular-nums; }
.tp-svg .bigs { font-size:12px; font-weight:600; letter-spacing:.24em; fill:rgba(255,255,255,.75); }
.tp-svg .pipe { fill:none; stroke:#232b3a; stroke-width:9; stroke-linecap:round; stroke-linejoin:round; }
.tp-svg .flow { fill:none; stroke:${WATER}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 4px ${WATER}); animation:tpFlow 1s linear infinite; }
.tp-svg .flow.off { opacity:0; }
@keyframes tpFlow { to { stroke-dashoffset:-16; } }
.tp-svg .wave { fill:none; stroke:rgba(255,255,255,.08); stroke-width:2; animation:tpWave 7s linear infinite; }
/* pool lights: same look as the LIGHTS plan lamps (grey OFF, colour + glow ON) */
.tp-svg .tp-lamp { fill:${T.lampOff}; stroke:${T.lampOffStroke}; stroke-width:.8; pointer-events:none; transition:fill .35s, stroke .35s; }
.tp-svg .tp-lamp.on { fill:var(--c); stroke:var(--c); filter:drop-shadow(0 0 4px var(--c)) drop-shadow(0 0 12px var(--c)); }
.tp-svg .tp-led { fill:none; stroke:${T.lampOffStroke}; stroke-width:3; pointer-events:none; transition:stroke .35s; }
.tp-svg .tp-led.on { stroke:var(--c); filter:drop-shadow(0 0 4px var(--c)) drop-shadow(0 0 12px var(--c)); }
.tp-svg .tp-beam { opacity:0; pointer-events:none; transition:opacity .5s; }
.tp-svg .tp-beam.on { opacity:1; }
@keyframes tpWave { to { transform:translateX(-120px); } }
.tp-svg .nd rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); stroke-width:1; transition:stroke .3s; }
.tp-svg .nd.on rect { stroke:rgba(79,195,255,.55); }
.tp-svg .nd.warn rect { stroke:${AMBER}; }
.tp-svg .nd .ic { fill:none; stroke:${T.dim}; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; transition:stroke .3s; }
.tp-svg .nd.on .ic { stroke:${WATER}; }
.tp-svg .nd .ic .flame { fill:${T.dim}; stroke:none; transition:fill .3s; }
.tp-svg .nd.on .ic .flame { fill:#ff6a4d; filter:drop-shadow(0 0 6px rgba(255,90,60,.8)); } /* = CLIMATE gauge flame */
.tp-svg .nd.warn .ic { stroke:${AMBER}; }
.tp-svg .nd .n { font-size:11px; font-weight:600; letter-spacing:.2em; fill:${T.dim}; }
.tp-svg .nd .v { font-size:19px; font-weight:500; fill:${T.text}; font-variant-numeric:tabular-nums; }
.tp-svg .nd .s { font-size:11px; font-weight:500; letter-spacing:.06em; fill:${T.dim}; }
.tp-svg .nd.on .s.hl { fill:${WATER}; }
.tp-svg .nd.warn .s { fill:${AMBER}; }
.tp-svg .spin { animation:tpSpin 1.2s linear infinite; transform-box:fill-box; transform-origin:center; }
@keyframes tpSpin { to { transform:rotate(360deg); } }
/* pool: small ring gauges on the panel (270° arc): track, target zone, value */
.tp-rings { display:flex; justify-content:space-around; padding:2px 6px 0; }
.tp-ring { position:relative; width:112px; text-align:center; }
.tp-ring svg { display:block; width:96px; height:96px; margin:0 auto; overflow:visible; }
.tp-ring circle { fill:none; stroke-width:7; }
.tp-ring .bg { stroke:rgba(255,255,255,.12); stroke-linecap:round; }
.tp-ring .v { stroke:${T.accent}; stroke-linecap:round; transition:stroke-dasharray .6s; filter:drop-shadow(0 0 6px ${T.accent}); } /* glow = ENERGY arcs */
.tp-ring.warn .v { stroke:${AMBER}; filter:drop-shadow(0 0 6px ${AMBER}); }
.tp-ring b { position:absolute; left:0; right:0; top:32px; font-size:21px; font-weight:400; font-variant-numeric:tabular-nums; }
.tp-ring i { position:absolute; left:0; right:0; top:58px; font-style:normal; font-size:10px; color:${T.dim}; }
.tp-ring small { display:block; margin-top:-6px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.tp-ring.warn b { color:${AMBER}; }
.tp-svg .lb.heat { fill:${HOT}; }
/* pool: water temperature card with the CLIMATE thermostat gauge */
.tp-main .cl-gauge { margin:2px auto 0; }
.tp-main .tp-tg { margin-top:4px; }
.tp-main .tp-temp .n { font-size:56px; }
.tp-main .tp-temp .set b { font-size:22px; }
.tp-svg .cover { transition:width .25s linear; }
.tp-svg .edge { transition:x .25s linear; }
.tp-svg .ok { fill:${T.accent}; }
.tp-svg .bad { fill:${AMBER}; }
/* right panel */
.tp-panel { display:flex; flex-direction:column; gap:12px; }
.tp-panel .bms-list > * { flex:none; }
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
.tp-r b.ok { color:${T.accent}; }
.tp-r b.dim { color:${T.dim}; font-weight:500; }
.tp-pm { width:26px; height:26px; border-radius:13px; display:flex; align-items:center; justify-content:center; cursor:pointer; border:1px solid ${T.glassLine}; color:${T.dim}; }
.tp-pm:hover { color:${T.text}; background:rgba(255,255,255,.06); }
.tp-pm svg { width:10px; height:10px; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; fill:none; display:block; }
.tp-sm { height:26px; padding:0 12px; border-radius:13px; display:flex; align-items:center; cursor:pointer; border:1px solid ${T.glassLine}; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.text}; }
.tp-sm:hover { background:${T.pill}; color:${T.pillText}; }
.tp-sm.warn { border-color:${AMBER}; color:${AMBER}; }
.tp-sm.warn:hover { background:${AMBER}; color:#111; }
/* on / off switch = the CLIMATE toggle (Apple style), same everywhere in the BMS */
.tp-sw { position:relative; flex:none; width:51px; height:31px; border-radius:16px; cursor:pointer; background:rgba(120,120,128,.36); transition:background .25s; }
.tp-sw::after { content:""; position:absolute; top:2px; left:2px; width:27px; height:27px; border-radius:50%; background:#fff; box-shadow:0 3px 8px rgba(0,0,0,.35), 0 1px 1px rgba(0,0,0,.16); transition:transform .28s cubic-bezier(.3,.7,.4,1.1); }
.tp-sw.on { background:#34c759; }
.tp-sw.on::after { transform:translateX(20px); }
.tp-temp { display:flex; align-items:center; gap:14px; }
.tp-temp .n { font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.tp-temp .n small { font-size:16px; color:${T.dim}; margin-left:2px; }
.tp-temp .set { margin-left:auto; display:flex; align-items:center; gap:10px; }
.tp-temp .set div:not(.tp-pm) { text-align:center; min-width:58px; }
.tp-temp .set small { display:block; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.tp-temp .set b { font-size:18px; font-weight:500; font-variant-numeric:tabular-nums; }
/* range bar: target zone + marker */
.tp-lv { width:110px; height:4px; border-radius:2px; background:rgba(255,255,255,.1); flex:none; overflow:hidden; }
.tp-lv i { display:block; height:100%; background:${T.dim}; transition:width .5s; }
.tp-lv.warn i { background:${AMBER}; }
/* heating schematic */
.tp-svg .hot { fill:none; stroke:${HOT}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 4px ${HOT}); animation:tpFlow 1s linear infinite; }
.tp-svg .cold { fill:none; stroke:${COLD}; stroke-width:3; stroke-linecap:round; stroke-linejoin:round; stroke-dasharray:2 14; filter:drop-shadow(0 0 3px ${COLD}); animation:tpFlow 1.3s linear infinite; opacity:.8; }
.tp-svg .hot.off, .tp-svg .cold.off { opacity:0; }
.tp-svg .tank-bg { fill:#0b0f18; stroke:none; }
.tp-svg .tank { stroke:rgba(255,255,255,.22); stroke-width:1.5; }
.tp-svg .lb.tn { font-size:11px; letter-spacing:.18em; }
.tp-svg .tv { font-size:30px; font-weight:300; fill:#fff; font-variant-numeric:tabular-nums; }
.tp-svg .ts { font-size:11px; font-weight:600; letter-spacing:.14em; fill:rgba(255,255,255,.7); }
.tp-svg .valve { fill:#0b111a; stroke:rgba(255,255,255,.45); stroke-width:1.5; }
.tp-svg .fan [data-fan] { transform-box:view-box; transform-origin:0 0; } /* spin around the hub, not the blade bbox */
.tp-svg .fan { fill:none; stroke:${T.dim}; stroke-width:2; stroke-linecap:round; }
.tp-svg .hpu.on .fan { stroke:${HOT}; }
.tp-svg .hpu .k { font-size:10px; font-weight:600; letter-spacing:.16em; fill:${T.dim}; }
.tp-svg .hpu .kv { font-size:13px; font-weight:600; fill:${T.text}; font-variant-numeric:tabular-nums; }
.tp-svg .odt { font-size:26px; font-weight:400; fill:#fff; font-variant-numeric:tabular-nums; }
.tp-svg .cpm .bg { fill:#0b111a; }
.tp-svg .cpm g { fill:none; stroke:${T.dim}; stroke-width:1.8; stroke-linecap:round; transition:stroke .3s; }
.tp-svg .cpm.on g { stroke:${HOT}; filter:drop-shadow(0 0 4px rgba(255,176,112,.7)); }
.tp-svg .cpm:not(.on) .spin { animation-play-state:paused; }
.tp-svg .hpu > rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); }
.tp-svg .hpu.on > rect { stroke:rgba(255,176,112,.55); }
.tp-svg .cc rect { fill:rgba(16,24,44,.88); stroke:rgba(255,255,255,.12); }
.tp-svg .cc.on rect { stroke:rgba(255,176,112,.45); }
.tp-svg .cc .n { font-size:14px; font-weight:600; fill:${T.text}; }
.tp-svg .cc .s { font-size:10px; font-weight:600; letter-spacing:.12em; fill:${T.dim}; }
.tp-svg .cc .s.r { letter-spacing:.05em; }
.tp-svg .cc .v { font-size:18px; font-weight:500; fill:${T.dim}; font-variant-numeric:tabular-nums; }
.tp-svg .cc.on .v { fill:${HOT}; }
.tp-svg .pmp { fill:#0b111a; stroke:rgba(255,255,255,.3); stroke-width:1.5; }
.tp-svg .cc.on .pmp { stroke:${HOT}; }
/* HEATING v8: 3-way valve, heat pump temperatures, electric heater, outlet pump, click areas */
.tp-svg .vp { fill:#0b111a; stroke:rgba(255,255,255,.45); stroke-width:1.5; stroke-linejoin:round; transition:fill .3s, stroke .3s; }
.tp-svg .vp.pos { stroke:rgba(255,176,112,.6); }
.tp-svg .vp.on { fill:rgba(255,176,112,.35); stroke:${HOT}; filter:drop-shadow(0 0 6px ${HOT}); }
.tp-svg .vs { font-size:11px; font-weight:600; letter-spacing:.14em; fill:${T.dim}; }
.tp-svg .vs.on { fill:${HOT}; }
.tp-svg .tag { transition:opacity .4s; }
.tp-svg .tag.off { opacity:0; }
.tp-svg .tag .t { font-size:20px; font-weight:500; font-variant-numeric:tabular-nums; }
.tp-svg .tag.th .t { fill:${HOT}; filter:drop-shadow(0 0 6px rgba(255,176,112,.6)); }
.tp-svg .tag.tc .t { fill:${COLD}; filter:drop-shadow(0 0 6px rgba(122,167,255,.6)); }
.tp-svg .tag .t { transition:fill .4s, filter .4s; }
.tp-svg .tag.idle .t { fill:${T.dim}; filter:none; }
.tp-svg .tag .l { font-size:10px; font-weight:600; letter-spacing:.16em; fill:${T.dim}; }
.tp-svg .eh .rod { fill:none; stroke:rgba(255,255,255,.3); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; transition:stroke .3s; }
.tp-svg .eh.on .rod { stroke:#ff6a4d; filter:drop-shadow(0 0 6px rgba(255,90,60,.8)); }
.tp-svg .eh .s { font-size:10px; font-weight:600; letter-spacing:.16em; fill:${T.dim}; }
.tp-svg .eh .v { font-size:13px; font-weight:500; fill:${T.dim}; }
.tp-svg .eh.on .v { fill:#ff6a4d; }
.tp-svg .arw { fill:none; stroke:rgba(255,255,255,.45); stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
.tp-svg .th-hit { fill:transparent; stroke:transparent; stroke-width:1.5; cursor:pointer; transition:fill .2s, stroke .2s; }
.tp-svg .th-hit:hover { fill:rgba(255,255,255,.04); stroke:rgba(255,255,255,.3); }
.th-mode .bms-btn { height:44px; font-size:12px; letter-spacing:.14em; }
.th-pop .top em.hot, .th-pop .tp-r b.hot { color:${HOT}; }
.th-pop .tp-temp .set small { white-space:nowrap; }
.th-pop .cl-gauge { margin:0 auto; }
/* heating curve card (panel; neon chart, draggable points) */
.th-cv { flex:none; }
.th-cv h4 em { font-size:12px; letter-spacing:.08em; font-variant-numeric:tabular-nums; }
.th-cv h4 em span { opacity:.6; margin:0 2px; }
.th-cv h4 em b { color:${HOT}; font-weight:600; text-shadow:0 0 8px rgba(255,176,112,.7); }
.th-cv svg { display:block; width:100%; height:auto; overflow:visible; touch-action:none; user-select:none; }
.th-cv .gr { stroke:rgba(255,255,255,.06); stroke-width:1; }
.th-cv .gr.z { stroke:rgba(255,255,255,.14); }
.th-cv .ax { font-size:10px; font-weight:600; letter-spacing:.06em; fill:${T.dim}; font-variant-numeric:tabular-nums; }
.th-cv .ax.t { letter-spacing:.16em; font-size:9px; }
.th-cv .ln { fill:none; stroke:url(#thCvL); stroke-width:3; stroke-linecap:round; stroke-linejoin:round; filter:drop-shadow(0 0 4px rgba(255,110,70,.9)) drop-shadow(0 0 12px rgba(255,110,70,.5)); }
.th-cv .ar { fill:url(#thCvA); }
.th-cv .pt { fill:#fff; filter:drop-shadow(0 0 5px #ff5a4e) drop-shadow(0 1px 2px rgba(0,0,0,.6)); transition:r .15s; pointer-events:none; } /* = CLIMATE gauge knob */
.th-cv .pg:hover .pt, .th-cv .pg.drag .pt { r:8.5; }
.th-cv .hit { fill:transparent; cursor:ns-resize; }
.th-cv .pv { font-size:11px; font-weight:600; fill:#fff; text-anchor:middle; pointer-events:none; font-variant-numeric:tabular-nums; }
.th-cv .pg.drag .pv { fill:${HOT}; font-size:13px; }
.th-cv .now line { stroke:rgba(255,255,255,.35); stroke-width:1; stroke-dasharray:3 4; }
.th-cv .now .d { fill:${HOT}; filter:drop-shadow(0 0 6px ${HOT}); pointer-events:none; }
.th-cv .now .p { fill:none; stroke:${HOT}; stroke-width:1.5; transform-box:fill-box; transform-origin:center; animation:thPulse 2s ease-out infinite; pointer-events:none; }
@keyframes thPulse { from { transform:scale(1); opacity:.8; } to { transform:scale(3.2); opacity:0; } }
.th-cv .hint { margin-top:2px; font-size:9px; font-weight:600; letter-spacing:.14em; color:${T.dim}; opacity:.75; }
.tp-big { display:flex; align-items:baseline; gap:10px; }
.tp-big .n { font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.tp-big .n small { font-size:16px; color:${T.dim}; margin-left:2px; }
.tp-big span { font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.tp-fi.hot { background:${HOT}; box-shadow:0 0 8px ${HOT}; }
.tp-fi.cool { background:${COLD}; box-shadow:0 0 8px ${COLD}; }
/* irrigation: view switch + legend */
.ir-tg { position:absolute; z-index:6; display:flex; gap:6px; }
.ir-tg .bms-btn { flex:none; height:30px; padding:0 22px; font-size:11px; }
.ir-tg .bms-btn.on { background:${T.pill}; color:${T.pillText}; }
.ir-lg { position:absolute; z-index:6; display:flex; gap:22px; align-items:center; font-family:${T.font}; font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.ir-lg i { display:inline-block; width:9px; height:9px; border-radius:50%; margin-right:8px; box-sizing:border-box; }
.ir-view.hide { display:none; }
/* irrigation plan: zones over the garden drawing */
.ir-dim, .ir-dim * { fill:#2b313d !important; stroke:#4a5263 !important; filter:none !important; }
.ir-a { fill:rgba(79,195,255,.03); stroke:rgba(255,255,255,.3); stroke-width:2; stroke-dasharray:8 8; cursor:pointer; transition:fill .3s, stroke .3s; }
.ir-z:hover .ir-a, .ir-z.sel .ir-a { fill:rgba(79,195,255,.10); stroke:rgba(79,195,255,.65); }
.ir-z.que .ir-a { stroke:rgba(79,195,255,.5); }
.ir-z.dry .ir-a { stroke:rgba(255,169,60,.6); }
.ir-z.run .ir-a { fill:rgba(79,195,255,.12); stroke:${WATER}; stroke-dasharray:none; animation:irPulse 2.4s ease-in-out infinite; }
@keyframes irPulse { 50% { fill:rgba(79,195,255,.2); } }
.ir-hd { fill:#0b111a; stroke:rgba(255,255,255,.35); stroke-width:2; pointer-events:none; }
.ir-z.run .ir-hd { fill:${WATER}; stroke:${WATER}; }
.ir-sp { fill:rgba(79,195,255,.16); stroke:${WATER}; stroke-width:2; opacity:0; pointer-events:none; transform-box:fill-box; transform-origin:center; }
.ir-z.run .ir-sp { animation:irSpray 1.8s ease-out infinite; }
@keyframes irSpray { 0% { opacity:.9; transform:scale(.12); } 100% { opacity:0; transform:scale(1); } }
.ir-s { cursor:pointer; }
.ir-s.hl, .ir-s.hl * { stroke:rgba(79,195,255,.7) !important; }
.ir-s.dry, .ir-s.dry * { stroke:rgba(255,169,60,.6) !important; }
.ir-s.run, .ir-s.run * { stroke:${WATER} !important; stroke-width:3px; stroke-dasharray:3 9; animation:tpFlow 1s linear infinite; filter:drop-shadow(0 0 4px ${WATER}); }
.ir-pin { cursor:pointer; }
.ir-pin .c { fill:rgba(16,24,44,.94); stroke:rgba(255,255,255,.4); stroke-width:2; transition:stroke .3s; }
.ir-pin .n { font-size:21px; font-weight:700; fill:${T.text}; pointer-events:none; }
.ir-pin .l { font-size:18px; font-weight:600; letter-spacing:.06em; fill:${T.text}; paint-order:stroke; stroke:#05070c; stroke-width:6px; stroke-linejoin:round; pointer-events:none; font-variant-numeric:tabular-nums; }
.ir-pin .rg { fill:none; stroke:${WATER}; stroke-width:4; stroke-linecap:round; opacity:0; transition:stroke-dasharray .9s linear; }
.ir-z.run .ir-pin .c { stroke:${WATER}; }
.ir-z.run .ir-pin .rg { opacity:1; }
.ir-z.run .ir-pin .l { fill:${WATER}; }
.ir-z.que .ir-pin .c { stroke:rgba(79,195,255,.6); stroke-dasharray:5 4; }
.ir-z.que .ir-pin .l { fill:rgba(79,195,255,.8); }
.ir-z.dry .ir-pin .c { stroke:${AMBER}; }
.ir-z.dry .ir-pin .l { fill:${AMBER}; }
/* irrigation popover on the plan (CLIMATE popup style) */
.ir-dp { z-index:41; width:330px; padding:18px 20px 20px; border-radius:18px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; }
.ir-dp .hd { display:flex; align-items:center; justify-content:space-between; }
.ir-dp .hd b { font-size:16px; font-weight:700; }
.ir-dp .sub { margin:4px 0 12px; font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.ir-dp .sub em { font-style:normal; color:${T.dim}; }
.ir-dp .sub em.on { color:${WATER}; }
.ir-dp .sub em.warn { color:${AMBER}; }
.ir-dp .tp-btns .bms-btn { height:34px; }
.ir-dp .ib { width:24px; height:24px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${T.dim}; }
.ir-dp .ib:hover { color:${T.text}; }
.ir-dp .ib svg { display:block; width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; }
/* pool cover: click area over the pool + popover (same as the gate popover in SECURITY) */
.tp-svg .tp-cvhit { fill:transparent; cursor:pointer; transition:fill .2s; }
.tp-svg .tp-cvhit:hover { fill:rgba(255,255,255,.04); }
.tp-cvp .hd { margin-bottom:12px; }
.tp-cvp .top { display:flex; justify-content:space-between; align-items:baseline; font-size:12px; color:${T.dim}; }
.tp-cvp .top em { font-style:normal; font-size:11px; font-weight:600; letter-spacing:.1em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.tp-cvp .top em.on { color:${WATER}; }
.tp-cvp .tp-btns { margin-top:12px; }
.tp-cvp .tp-sec { margin:16px 0 4px; font-size:11px; font-weight:600; letter-spacing:.16em; color:${T.dim}; } /* = card title */
/* irrigation panel */
.ir-no { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; margin-right:10px; border-radius:10px; border:1px solid ${T.glassLine}; font-size:10px; font-style:normal; font-weight:700; color:${T.dim}; vertical-align:middle; }
.ir-row { cursor:default; }
.ir-row.sel { background:rgba(255,255,255,.04); }
.ir-row.run .ir-no { border-color:${WATER}; color:${WATER}; }
.ir-row b.on { color:${WATER}; }
.ir-row b.warn { color:${AMBER}; }
.ir-row .tp-sm { min-width:74px; justify-content:center; }
.tp-sm.stop { border-color:${WATER}; color:${WATER}; }
.tp-sm.stop:hover { background:${WATER}; color:#08121d; }
.tp-c h4 em.rain { color:${AMBER}; }
/* irrigation list: valve manifold + zone cards */
.ir-cards { position:absolute; left:0; top:300px; width:100%; display:grid; grid-template-columns:repeat(6, 1fr); gap:14px; }
.ir-card { padding:14px 14px 16px; cursor:pointer; transition:border-color .3s; }
.ir-card:hover { border-color:rgba(79,195,255,.45); }
.ir-card.run { border-color:rgba(79,195,255,.7); }
.ir-card .hd { display:flex; align-items:center; justify-content:space-between; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ir-card .hd .ir-no { margin:0; }
.ir-card.run .ir-no { border-color:${WATER}; color:${WATER}; }
.ir-card h5 { margin:12px 0 14px; font-size:15px; font-weight:600; white-space:nowrap; }
.ir-card .m { font-size:38px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.ir-card .m small { font-size:15px; color:${T.dim}; margin-left:3px; }
.ir-card.dry .m { color:${AMBER}; }
.ir-card .ml { margin-top:5px; font-size:10px; font-weight:600; letter-spacing:.16em; color:${T.dim}; }
.ir-card .tp-lv { width:100%; margin:10px 0 12px; }
.ir-card .tp-lv i { background:${WATER}; }
.ir-card.dry .tp-lv i { background:${AMBER}; }
.ir-card .tp-r { font-size:11px; min-height:28px; }
.ir-card .tp-r b { font-size:11px; }
.ir-card .cs { margin-top:12px; height:16px; font-size:11px; font-weight:600; letter-spacing:.12em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.ir-card.run .cs { color:${WATER}; }
.ir-card.que .cs { color:rgba(79,195,255,.8); }
.ir-card .tp-tr { margin-top:6px; }
.ir-card .tp-btns { margin-top:12px; }
.ir-card .tp-btns .bms-btn { height:32px; }
.ir-card .tp-btns .bms-btn.stop { border-color:${WATER}; color:${WATER}; }
.tp-svg .valve.on { fill:${WATER}; stroke:${WATER}; }
.tp-svg .nd.rain rect { stroke:${AMBER}; }
.tp-svg .nd.rain .ic { stroke:${AMBER}; }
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
    // pump: ring + spinning fan
    pump: `<g class="spin" data-spin><circle r="11"/><path d="M0 0 L0 -8 M0 0 L7 4 M0 0 L-7 4"/></g>`,
    // filter: pleated cartridge (top ring with the core, vertical pleats, bottom band)
    filter: `<ellipse cy="-8" rx="10" ry="4"/><ellipse cy="-8" rx="4" ry="1.6"/>
      <path d="M-10 -8 V8 A10 4 0 0 0 10 8 V-8 M-10 5 A10 4 0 0 0 10 5 M-6 -2.8 V8.2 M-2 -4 V9 M2 -4 V9 M6 -2.8 V8.2"/>`,
    // heat pump: the CLIMATE gauge flame (red + glow = heating, grey = not heating)
    heat: `<path class="flame" transform="translate(-13.2 -13.2) scale(1.1)" d="M12.5 2c.8 3.6-2.6 5.2-2.6 8.6 0 1.7 1.2 3 2.8 3 1.4 0 2.4-1 2.4-2.4 0-1.3-.6-2.2-.9-3.3 2.4 1.3 4.3 3.9 4.3 7 0 3.6-2.9 6.6-6.5 6.6S5.5 18.5 5.5 14.9C5.5 9.3 11.9 7.3 12.5 2Z"/>`,
    dose: `<path d="M0 -12 C6 -4 8 1 8 4 A8 8 0 0 1 -8 4 C-8 1 -6 -4 0 -12 Z"/>`,
    sun: `<circle r="5"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<path d="M${(8 * Math.cos(r)).toFixed(1)} ${(8 * Math.sin(r)).toFixed(1)} L${(11 * Math.cos(r)).toFixed(1)} ${(11 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}`,
    // fan of the outdoor unit: ring + 3 blades
    x: `<svg viewBox="0 0 14 14"><path d="M2 2 L12 12 M12 2 L2 12"/></svg>`,
    valve: `<path d="M-13 -9 L13 9 V-9 L-13 9 Z"/><path d="M0 0 V-15 M-7 -15 H7"/>`,
    cloud: `<path d="M-11 4 H10 A6 6 0 0 0 9 -8 A9 9 0 0 0 -8 -6 A5.5 5.5 0 0 0 -11 4 Z"/><path d="M-6 9 L-8 14 M0 9 L-2 14 M6 9 L4 14"/>`,
    clock: `<circle r="12"/><path d="M0 -7 V0 L5 4"/>`,
    fan: `<circle r="58"/><g class="spin" data-fan>${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M0 0 C 10 -12 30 -30 8 -46 C -4 -36 -6 -14 0 0"/>`).join("")}<circle r="6"/></g>`,
  };

  // -------------------------------------------------------------------
  // POOL page (v5)
  //   centre: pool from above (cover, water temperature) + filtration circuit
  //           pump -> filter -> heat pump -> dosing -> return, animated flow
  //   panel:  water temperature (the CLIMATE thermostat gauge), cover, filtration pump,
  //           water quality = small rings pH / redox / filter
  // -------------------------------------------------------------------
  const UI = {};
  // schematic geometry (viewBox 1230 × 880)
  const G = { x: 170, y: 130, w: 890, h: 300 };
  const NODES = [
    { id: "pump", name: "PUMP", x: 257, icon: ICON.pump },
    { id: "filter", name: "FILTER", x: 487, icon: ICON.filter },
    { id: "heat", name: "HEAT PUMP", x: 717, icon: ICON.heat },
    { id: "dose", name: "DOSING", x: 947, icon: ICON.dose },
  ];
  const NY = 700; // node centre y

  function poolSvg() {
    const { x, y, w, h } = G, sk = 257, ret = y + h / 2, LC = P.lights[0].color;
    let s = `<svg viewBox="0 0 1230 880">
<defs>
  <linearGradient id="tpWater" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#145a85"/><stop offset="1" stop-color="#0a2a44"/></linearGradient>
  <pattern id="tpSlats" width="16" height="10" patternUnits="userSpaceOnUse"><rect width="16" height="10" fill="#7f91a6"/><rect x="14" width="2" height="10" fill="#5d6e82"/></pattern>
  <clipPath id="tpClip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/></clipPath>
  <radialGradient id="tpBeam"><stop offset="0" stop-color="${LC}" stop-opacity=".55"/><stop offset="1" stop-color="${LC}" stop-opacity="0"/></radialGradient>
</defs>
<text class="lb" x="${x - 28}" y="${y - 46}">POOL · ${P.info}</text>
<rect x="${x - 28}" y="${y - 28}" width="${w + 56}" height="${h + 56}" rx="8" fill="#17130e" stroke="#3a3022"/>
<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="url(#tpWater)" stroke="rgba(79,195,255,.5)"/>
<rect class="tp-led" data-lt="led" x="${x - 12}" y="${y - 12}" width="${w + 24}" height="${h + 24}" rx="8" style="--c:${P.lights[1].color}"/>
<g clip-path="url(#tpClip)">`;
    for (let i = 0; i < 5; i++) {
      const yy = y + 40 + i * 55;
      let d = `M${x} ${yy}`;
      for (let k = 0; k < 18; k++) d += ` q30 -9 60 0 t60 0`;
      s += `<path class="wave" d="${d}" style="animation-delay:-${i * 1.3}s"/>`;
    }
    // underwater lamps: light pools in the water (shown when ON) + lamp bodies in the long walls
    P.lampsAt.forEach((f) => {
      const lx = x + w * f;
      s += `<ellipse class="tp-beam" data-lt="under" cx="${lx}" cy="${y}" rx="90" ry="70" fill="url(#tpBeam)"/>
  <ellipse class="tp-beam" data-lt="under" cx="${lx}" cy="${y + h}" rx="90" ry="70" fill="url(#tpBeam)"/>`;
    });
    P.lampsAt.forEach((f) => {
      const lx = x + w * f;
      s += `<circle class="tp-lamp" data-lt="under" cx="${lx}" cy="${y + 9}" r="6" style="--c:${LC}"/><circle class="tp-lamp" data-lt="under" cx="${lx}" cy="${y + h - 9}" r="6" style="--c:${LC}"/>`;
    });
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
<rect class="tp-cvhit" data-cvhit x="${x}" y="${y}" width="${w}" height="${h}" rx="4"><title>Pool cover</title></rect>
<text class="lb" x="292" y="${NY - 92}">TECHNICAL ROOM</text>`;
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
    return s + `</svg>`;
  }

  // small ring gauge on the panel (270° arc, open at the bottom): grey track + value (green in
  // range, amber out of range), same track colour as the ENERGY bars; no target zone / status text
  const RR = 38, RC = 2 * Math.PI * RR, RL = 0.75 * RC;
  function ringHtml(id, name) {
    const c = (cls, d) => `<circle class="${cls}" cx="50" cy="50" r="${RR}" transform="rotate(135 50 50)" stroke-dasharray="${d} ${RC.toFixed(1)}"/>`;
    return `<div class="tp-ring" data-rg="${id}"><svg viewBox="0 0 100 100">${c("bg", RL.toFixed(1))}${c("v", 0)}</svg>
      <b data-t></b><i data-u></i><small>${name}</small></div>`;
  }
  function setRing(id, v, scale, ok, txt, unit) {
    const g = UI.qual.querySelector(`[data-rg="${id}"]`);
    const fr = Math.max(0, Math.min(1, (v - scale[0]) / (scale[1] - scale[0])));
    g.querySelector(".v").setAttribute("stroke-dasharray", `${(RL * fr).toFixed(1)} ${RC.toFixed(1)}`);
    g.classList.toggle("warn", !ok);
    g.querySelector("[data-t]").textContent = txt;
    g.querySelector("[data-u]").textContent = unit;
  }

  // pool light: status group = base + 1 (KNX dimmer convention)
  const lsts = (l) => l.ga.replace(/(\d+)$/, (n) => +n + 1);
  const toggleLight = (l) => BMS.write(l.ga, num(lsts(l)) ? 0 : 1);

  function buildPool(host) {
    const L = TE.layout.svg;
    const box = el("div", "tp tp-svg", host, poolSvg());
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px", zIndex: 2 });
    UI.svg = box.querySelector("svg");
    // click on the pool = cover popover (status, position, OPEN / STOP / CLOSE)
    UI.svg.querySelector("[data-cvhit]").addEventListener("click", (e) => { e.stopPropagation(); openCPop(e); });

    const PL = TE.layout.panel;
    const pb = el("div", "bms-ui tp-panel", host);
    Object.assign(pb.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    el("div", "bms-ph", pb, `<h2>POOL</h2>`);
    const p = el("div", "bms-list", pb); // cards scroll like the LIGHTS panel

    // 1. water temperature: the same thermostat gauge as in CLIMATE (drag the knob)
    const H = P.heat;
    UI.heat = el("div", "bms-card tp-c tp-main", p, `<h4>WATER TEMPERATURE</h4>`);
    if (BMS.climateGauge) {
      UI.gauge = BMS.climateGauge({
        min: H.min, max: H.max, step: H.step, heatOnly: true,
        write: (v) => BMS.write(H.set, v),
        // no text while heating / at setpoint (the flame / tick icon says it); only the states
        // the icon cannot show
        label: (k) => (k === "off" ? "Regulator off" : k === "heat" && !num(H.run) ? "Waits for the filtration pump" : ""),
      });
      UI.heat.appendChild(UI.gauge.el);
    } else {
      // fallback without CLIMATE: − / + setpoint
      el("div", "tp-temp", UI.heat, `<div class="n" data-t></div>
        <div class="set"><div class="tp-pm" data-st="-1">${ICON.minus}</div><div><small>SET</small><b data-sv></b></div><div class="tp-pm" data-st="1">${ICON.plus}</div></div>`);
      let setT = 0;
      UI.heat.querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => {
        const v = Math.max(H.min, Math.min(H.max, (pendSet != null ? pendSet : num(H.set)) + +b.dataset.st * H.step));
        pendSet = v;
        UI.heat.querySelector("[data-sv]").textContent = f1(v) + "°";
        clearTimeout(setT);
        setT = setTimeout(() => BMS.write(H.set, v), 600);
      }));
    }
    el("div", "tp-r tp-tg", UI.heat, `<span>Regulator</span><div class="tp-sw" data-hon></div>`);
    UI.heat.querySelector("[data-hon]").onclick = () => BMS.write(H.on, num(H.on) ? 0 : 1);

    // v8: no LIGHTS card on the panel (not enough room) - the lights are in the "Pool" popover

    // 2. cover
    UI.cover = el("div", "bms-card tp-c", p,
      `<h4>COVER <em data-cs></em></h4><div class="tp-tr"><div class="tp-fi" data-cf></div></div>
       <div class="tp-btns" style="margin-top:16px"><button class="bms-btn" data-a="1">OPEN</button><button class="bms-btn" data-a="stop">STOP</button><button class="bms-btn" data-a="0">CLOSE</button></div>`);
    coverBtns(UI.cover);
    host.addEventListener("click", closeCPop); // click anywhere else on the page closes the popover

    // 3. filtration pump (title just "PUMP", as on the scheme)
    UI.filt = el("div", "bms-card tp-c", p,
      `<h4>PUMP</h4>
       <div class="tp-btns" style="margin:0 0 8px"><button class="bms-btn" data-m="0">OFF</button><button class="bms-btn" data-m="2">AUTO</button><button class="bms-btn" data-m="1">ON</button></div>
       <div class="tp-r"><span>Status</span><b data-fn></b></div>
       <div class="tp-r"><span>Filter</span><b data-ff></b></div>
       <div class="tp-r"><span>Schedule (auto)</span><b class="dim">${P.pump.schedule.map((x) => x.join("–")).join(" · ")}</b></div>`);
    UI.filt.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => BMS.write(P.pump.mode, +b.dataset.m)));

    // 4. water quality: small rings
    UI.qual = el("div", "bms-card tp-c", p,
      `<h4>WATER QUALITY</h4><div class="tp-rings">${ringHtml("ph", "pH")}${ringHtml("rx", "REDOX")}</div>`);
  }

  // ----- cover: OPEN / STOP / CLOSE (card + popover on the plan, like the gates in SECURITY) ----
  function coverBtns(b) {
    b.querySelectorAll("[data-a]").forEach((x) => (x.onclick = () => (x.dataset.a === "stop" ? BMS.write(P.cover.stop, 1) : BMS.write(P.cover.cmd, +x.dataset.a))));
  }
  let cpop = null;
  function openCPop(e) {
    closeCPop();
    const host = BMS.planEl(70), r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const p = el("div", "tp ir-dp tp-cvp", host,
      `<div class="hd"><b>Pool</b><div class="ib x" title="Close">${ICON.x}</div></div>
       <div class="top"><span>Cover</span><em data-cs></em></div><div class="tp-tr"><div class="tp-fi" data-cf></div></div>
       <div class="tp-btns"><button class="bms-btn" data-a="1">OPEN</button><button class="bms-btn" data-a="stop">STOP</button><button class="bms-btn" data-a="0">CLOSE</button></div>
       <div class="tp-sec">LIGHTS</div>${P.lights.map((l) => `<div class="tp-r tp-tg" data-lr="${l.id}"><span>${l.name}</span><div class="tp-sw"></div></div>`).join("")}`);
    p.addEventListener("click", (ev) => ev.stopPropagation());
    p.querySelector(".x").onclick = closeCPop;
    coverBtns(p);
    P.lights.forEach((l) => (p.querySelector(`[data-lr="${l.id}"] .tp-sw`).onclick = () => toggleLight(l)));
    cpop = { p };
    render();
    const Wd = p.offsetWidth, Hd = p.offsetHeight;
    p.style.left = Math.max(20, Math.min(1900 - Wd, x - Wd / 2)) + "px";
    p.style.top = (y - Hd - 18 > 20 ? y - Hd - 18 : Math.min(1060 - Hd, y + 18)) + "px";
  }
  function closeCPop() {
    if (!cpop) return;
    cpop.p.remove();
    cpop = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCPop(); });
  const onCPlan = () => closeCPop();
  document.body ? document.body.addEventListener("showplan", onCPlan) : document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", onCPlan));
  if (window.jQuery) window.jQuery(document).ready(() => window.jQuery("body").on("showplan", onCPlan));

  // ----- render ------------------------------------------------------------
  const coverState = { dir: 0 };
  let pendSet = null; // setpoint typed with −/+ (fallback) and not written yet
  // pump status text: running until … / next start …
  function pumpText(run, mode) {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes(), sch = P.pump.schedule;
    if (mode === 0) return "Off";
    if (mode === 1) return run ? "Running · manual" : "Starting…";
    const cur = sch.find(([a, b]) => m >= mins(a) && m < mins(b));
    if (cur && run) return `Running · until ${cur[1]}`;
    const nx = sch.find(([a]) => mins(a) > m);
    return `Next start ${nx ? nx[0] : sch[0][0] + " tomorrow"}`;
  }
  function render() {
    if (!UI.svg) return;
    const q = (s) => UI.svg.querySelector(s), nd = (id) => UI.svg.querySelector(`[data-nd="${id}"]`);
    // cover
    const pos = Math.max(0, Math.min(100, num(P.cover.pos))), cw = (G.w * (100 - pos)) / 100;
    q("[data-cover]").setAttribute("width", cw.toFixed(1));
    q("[data-edge]").setAttribute("x", (G.x + cw - 6).toFixed(1));
    q("[data-edge]").style.display = pos >= 100 ? "none" : "";
    const moving = coverState.dir !== 0;
    const cTxt = moving ? `${coverState.dir > 0 ? "OPENING" : "CLOSING"} · ${pos.toFixed(0)} %`
      : pos >= 100 ? "OPEN" : pos <= 0 ? "CLOSED" : `STOPPED · ${pos.toFixed(0)} %`;
    // the COVER card and the popover on the plan show the same
    [UI.cover, cpop && cpop.p].filter(Boolean).forEach((b) => {
      b.querySelector("[data-cs]").textContent = cTxt;
      b.querySelector("[data-cs]").className = moving ? "on" : "";
      b.querySelector("[data-cf]").style.width = pos.toFixed(0) + "%";
    });

    // water temperature (the heat pump needs the filtration pump: no flow = no heating)
    if (pendSet != null && num(P.heat.set) === pendSet) pendSet = null;
    const tw = num(P.heat.temp), st = pendSet != null ? pendSet : num(P.heat.set), hon = !!num(P.heat.on), hrun = !!num(P.heat.run);
    const run = !!num(P.pump.run), mode = num(P.pump.mode);
    q("[data-tw]").textContent = f1(tw) + "°";
    UI.heat.querySelector("[data-hon]").classList.toggle("on", hon);
    if (UI.gauge) UI.gauge.update({ set: num(P.heat.set), act: tw, reg: hon, demand: hrun ? "heat" : null });
    else {
      UI.heat.querySelector("[data-t]").innerHTML = `${f1(tw)}<small>°C</small>`;
      UI.heat.querySelector("[data-sv]").textContent = f1(st) + "°";
    }

    // schematic nodes
    const sp = num(P.pump.speed) || 60, pw = num(P.pump.power), fl = num(P.pump.flow), pr = num(P.pump.pressure), dirty = pr >= P.pump.pMax;
    nd("pump").classList.toggle("on", run);
    nd("pump").querySelector("[data-v]").textContent = run ? "ON" : "OFF";
    nd("pump").querySelector("[data-s]").textContent = run ? `${(pw / 1000).toFixed(2)} kW · ${fl.toFixed(1)} m³/h` : mode === 2 ? "AUTO · WAITING" : "STOPPED";
    const spin = nd("pump").querySelector("[data-spin]");
    spin.style.animationPlayState = run ? "running" : "paused";
    spin.style.animationDuration = (1.6 - sp / 100).toFixed(2) + "s";
    nd("filter").classList.toggle("on", run && !dirty);
    nd("filter").classList.toggle("warn", dirty);
    nd("filter").querySelector("[data-v]").textContent = `${pr.toFixed(2)} bar`;
    nd("filter").querySelector("[data-s]").textContent = dirty ? "BACKWASH NEEDED" : "CLEAN";
    const out = num(P.heat.out);
    nd("heat").classList.toggle("on", hrun);
    // outlet temperature only while the heat pump heats; STANDBY = pump runs, no heating;
    // NO FLOW = filtration pump off (the whole circuit stops)
    nd("heat").querySelector("[data-v]").textContent = hrun ? `${f1(out)}°` : "--";
    nd("heat").querySelector("[data-s]").textContent = hrun ? "WATER OUT" : run ? "STANDBY" : "NO FLOW";
    nd("heat").querySelector("[data-s]").setAttribute("class", "s hl");
    const Q = P.quality, ph = num(Q.ph), rx = num(Q.rx);
    const phOk = ph >= Q.phRange[0] && ph <= Q.phRange[1], rxOk = rx >= Q.rxRange[0] && rx <= Q.rxRange[1];
    nd("dose").classList.toggle("on", run && phOk && rxOk);
    nd("dose").classList.toggle("warn", !phOk || !rxOk);
    nd("dose").querySelector("[data-v]").textContent = `pH ${ph.toFixed(2)}`;
    nd("dose").querySelector("[data-s]").textContent = `REDOX ${rx.toFixed(0)} mV`;
    UI.svg.querySelectorAll("[data-flow]").forEach((f) => {
      f.classList.toggle("off", !run);
      f.style.animationDuration = (1.4 - (sp / 100) * 0.9).toFixed(2) + "s";
    });
    UI.svg.querySelectorAll(".wave").forEach((w) => (w.style.animationPlayState = run ? "running" : "paused"));

    // panel: pump
    UI.filt.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === mode));
    UI.filt.querySelector("[data-fn]").textContent = pumpText(run, mode);
    const ff = UI.filt.querySelector("[data-ff]");
    ff.textContent = dirty ? "DIRTY · BACKWASH" : "CLEAN";
    ff.className = dirty ? "warn" : "ok";

    // lights: plan + panel toggles
    P.lights.forEach((l) => {
      const on = !!num(lsts(l));
      UI.svg.querySelectorAll(`[data-lt="${l.id}"]`).forEach((e) => e.classList.toggle("on", on));
      [UI.lights, cpop && cpop.p].filter(Boolean).forEach((b) => b.querySelector(`[data-lr="${l.id}"] .tp-sw`).classList.toggle("on", on));
    });

    // panel: water quality rings
    const S = P.scale;
    setRing("ph", ph, S.ph, phOk, ph.toFixed(2), "");
    setRing("rx", rx, S.rx, rxOk, rx.toFixed(0), "mV");
  }

  // ----- listeners ---------------------------------------------------------------
  function bind() {
    const all = [P.cover.pos, P.pump.mode, P.pump.run, P.pump.speed, P.pump.power, P.pump.flow, P.pump.pressure,
      P.heat.temp, P.heat.set, P.heat.on, P.heat.run, P.heat.out, P.quality.ph, P.quality.rx, ...P.lights.map((l) => lsts(l))];
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
    all.forEach((ga) => BMS.listen(ga, later));
    // cover commands = direction until the end position (the drive reports pos)
    BMS.listen(P.cover.cmd, (v) => {
      const p = num(P.cover.pos), dir = +v ? 1 : -1;
      if ((dir > 0 && p >= 100) || (dir < 0 && p <= 0)) return;
      coverState.dir = dir;
      later();
    });
    BMS.listen(P.cover.stop, () => { coverState.dir = 0; later(); });
    setInterval(later, 30000); // schedule text
    render();
  }

  // ----- demo simulator (stand only) --------------------------------------------
  function simInit() {
    const S = window.SIM, D = P.demo;
    const init = (ga, v) => { if (S.values[ga] == null) S.set(ga, v); };
    init(P.cover.pos, D.pos);
    init(P.pump.mode, D.mode); init(P.pump.speed, D.speed); init(P.pump.pressure, D.pressure);
    init(P.heat.temp, D.temp); init(P.heat.set, D.set); init(P.heat.on, D.on);
    init(P.quality.ph, D.ph); init(P.quality.rx, D.rx);
    simPump();
  }
  function inSchedule() {
    const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
    return P.pump.schedule.some(([a, b]) => m >= mins(a) && m < mins(b));
  }
  // pump status, power, flow, heat pump from the current commands (the heat pump needs the pump)
  function simPump() {
    const S = window.SIM, mode = num(P.pump.mode);
    const run = mode === 1 || (mode === 2 && inSchedule());
    const sp = num(P.pump.speed) || 60;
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
    [P.pump.mode, P.heat.on, P.heat.set].forEach((ga) => BMS.listen(ga, () => setTimeout(simPump, 0)));
    // cover drive
    setInterval(() => {
      if (!coverState.dir) return;
      let p = num(P.cover.pos) + (coverState.dir * 100 * 0.25) / P.cover.travel;
      if (p >= 100 || p <= 0) { p = Math.max(0, Math.min(100, p)); coverState.dir = 0; }
      S.set(P.cover.pos, +p.toFixed(1));
    }, 250);
    // demo = a static picture: water temperature, pH, redox and filter pressure stay constant;
    // only the setpoint / regulator / pump mode change the heat pump state (simPump)
    setInterval(simPump, 30000); // pump schedule (AUTO)
  }


  // -------------------------------------------------------------------
  // HEATING page (v8, heating only)
  //   scheme: heat pump -> 3-way valve -> heating buffer (2 underfloor circuits, one pump each) or
  //   hot water tank (heat pump coil, electric heater, outlet pump to the taps). Click on the heat
  //   pump / buffer / tank = popover with the details. Panel: HEATING / HOT WATER switch (what the
  //   heat pump heats = 3-way valve), hot water, heating circuits, heating curve.
  // -------------------------------------------------------------------
  const H = TE.heating;
  const UH = {};
  const HP_STATE = ["STANDBY", "HEATING", "HOT WATER"];
  // schematic geometry (viewBox 1230 × 880 = px on the plan); dx moves the whole drawing right
  const HG = {
    dx: 110,
    card: { xs: [0, 165], y: 50, w: 150, h: 150, ret: 30, sup: 120 }, // circuit cards; ret / sup = pipe x in the card
    pumpY: 290, // circuit pumps
    buf: { x: 310, y: 280, w: 150, h: 280 },
    dhw: { x: 690, y: 280, w: 150, h: 280 },
    valve: { x: 520, y: 350 },
    sup: 350, ret: 500, // supply / return levels at the tanks
    retB: 480, retD: 600, // returns down into the heat pump (buffer / tank)
    hp: { x: 410, y: 610, w: 220, h: 230 },
    out: { y: 350, x: 920, top: 236, rx: 960, ry: 500 }, // y / ry = the same levels as sup / ret // hot water outlet to the taps + circulation return (rx, ry)
  };
  const diamond = (x, y, r = 10) => `M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`;
  // pump symbol = the POOL pump icon (ring + impeller), spins while the pump runs (class "on")
  const pumpSym = (x, y, attr = "") =>
    `<g class="cpm" transform="translate(${x} ${y})" ${attr}><circle class="bg" r="13"/>${ICON.pump}</g>`;

  function heatSvg() {
    const { card, buf, dhw, valve: v, sup, ret, retB, retD, hp, out, pumpY } = HG;
    const hpc = hp.x + hp.w / 2;
    let s = `<svg viewBox="0 0 1230 880">
<defs>
  <linearGradient id="thTank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgba(255,176,112,.42)"/><stop offset=".55" stop-color="rgba(255,176,112,.12)"/><stop offset="1" stop-color="rgba(122,167,255,.18)"/></linearGradient>
</defs>
<g transform="translate(${HG.dx} 0)">
<text class="lb" x="${card.xs[0]}" y="${card.y - 18}">HEATING CIRCUITS</text>`;
    // pipes: [path, kind, group]; returns first (drawn under the supply lines)
    const P2 = [];
    H.circuits.forEach((c, i) => P2.push([`M${card.xs[i] + card.ret} ${card.y + card.h} V${ret} H${buf.x}`, "cold", c.id]));
    P2.push(
      [`M${buf.x + buf.w} ${ret} H${retB} V${hp.y}`, "cold", "buf"],
      [`M${dhw.x} ${ret} H${retD} V${hp.y}`, "cold", "dhw"],
      [`M${out.rx} ${out.top} V${out.ry} H${dhw.x + dhw.w}`, "cold", "circ"],
      [`M${hpc} ${hp.y} V${v.y + 34}`, "hot", "hp"],
      [`M${v.x - 34} ${sup} H${buf.x + buf.w}`, "hot", "buf"],
      [`M${v.x + 34} ${sup} H${dhw.x}`, "hot", "dhw"],
      [`M${dhw.x + dhw.w} ${out.y} H${out.x} V${out.top}`, "hot", "circ"],
    );
    H.circuits.forEach((c, i) => P2.push([`M${buf.x} ${sup} H${card.xs[i] + card.sup} V${card.y + card.h}`, "hot", c.id]));
    P2.forEach(([d]) => (s += `<path class="pipe" d="${d}"/>`));
    P2.forEach(([d, k, g]) => (s += `<path class="${k} off" data-pk="${k}" data-pg="${g}" d="${d}"/>`));

    // tanks: same layout in both - name (2 lines) at the top, temperature + setpoint below it
    [[buf, "buf", "HEATING"], [dhw, "dhw", "HOT WATER"]].forEach(([t, id, n]) => {
      const tx = t.x + t.w / 2, ty = t.y;
      // opaque backing first: hides the pipe ends under the semi-transparent tank
      s += `<rect class="tank-bg" x="${t.x}" y="${ty}" width="${t.w}" height="${t.h}" rx="30"/>
<rect class="tank" x="${t.x}" y="${ty}" width="${t.w}" height="${t.h}" rx="30" fill="url(#thTank)"/>
<g style="filter:drop-shadow(0 2px 8px rgba(0,0,0,.6))">
  <text class="lb tn" x="${tx}" y="${ty + 40}" text-anchor="middle">${n}</text>
  <text class="lb tn" x="${tx}" y="${ty + 56}" text-anchor="middle">BUFFER</text>
  <text class="tv" x="${tx}" y="${ty + 104}" text-anchor="middle" data-tt="${id}"></text>
  <text class="ts" x="${tx}" y="${ty + 124}" text-anchor="middle" data-ts="${id}"></text>
</g>`;
    });
    // electric heater: rod with a zigzag at the bottom of the tank, cable out to the right
    const ey = dhw.y + 250, ex = dhw.x + dhw.w;
    s += `<g class="eh" data-eh>
  <path class="rod" d="M${ex + 40} ${ey} H${ex - 8}${" l-6 -8 l-6 16 l-6 -8".repeat(3)}"/>
  <text class="s" x="${ex + 48}" y="${ey - 4}">E-HEATER</text>
  <text class="v" x="${ex + 48}" y="${ey + 14}" data-ehv></text>
</g>`;
    // hot water outlet: pump, arrow up to the taps
    s += pumpSym(ex + 40, out.y, "data-hcp");
    s += `<path class="arw" d="M${out.x - 7} ${out.top + 9} L${out.x} ${out.top} L${out.x + 7} ${out.top + 9}"/>
<path class="arw" d="M${out.rx - 7} ${out.top + 2} L${out.rx} ${out.top + 11} L${out.rx + 7} ${out.top + 2}"/>`;

    // 3-way valve: inlet from the heat pump (bottom), outlets to the buffer (left) / tank (right);
    // the open outlet glows (no text - the flow shows where the water goes)
    s += `<g class="v3">
  <path class="vp" data-vp="buf" d="M${v.x} ${v.y} L${v.x - 34} ${v.y - 18} V${v.y + 18} Z"/>
  <path class="vp" data-vp="dhw" d="M${v.x} ${v.y} L${v.x + 34} ${v.y - 18} V${v.y + 18} Z"/>
  <path class="vp in" d="M${v.x} ${v.y} L${v.x - 18} ${v.y + 34} H${v.x + 18} Z"/>
</g>`;

    // heat pump water out / back in: temperatures only (return on the active side)
    s += `<g class="tag th" data-tout><text class="t" x="${v.x + 14}" y="${ret - 40}"></text></g>
<g class="tag tc" data-tin="buf"><text class="t" x="${retB - 12}" y="${hp.y - 14}" text-anchor="end"></text></g>
<g class="tag tc" data-tin="dhw"><text class="t" x="${retD + 12}" y="${hp.y - 14}"></text></g>`;

    // outdoor unit: fan (spins while running), compressor load % + power
    const bx0 = hp.x + 24, bx1 = hp.x + hp.w - 24;
    s += `<g class="hpu" data-hpu>
  <rect x="${hp.x}" y="${hp.y}" width="${hp.w}" height="${hp.h}" rx="18"/>
  <g class="fan" transform="translate(${hpc} ${hp.y + 70}) scale(.7)">${ICON.fan}</g>
  <text x="${hpc}" y="${hp.y + 140}" text-anchor="middle" style="font-size:11px;font-weight:600;letter-spacing:.2em;fill:${T.dim}">HEAT PUMP</text>
  <text class="k" x="${bx0}" y="${hp.y + 180}">COMPRESSOR</text><text class="kv" x="${bx1}" y="${hp.y + 180}" text-anchor="end" data-hpc></text>
  <text class="k" x="${bx0}" y="${hp.y + 206}">POWER</text><text class="kv" x="${bx1}" y="${hp.y + 206}" text-anchor="end" data-hpw></text>
</g>
<text class="lb" x="${hp.x + hp.w + 40}" y="${hp.y + 76}">OUTDOOR</text>
<text class="odt" x="${hp.x + hp.w + 38}" y="${hp.y + 104}" data-odt></text>`;
    // circuits: card on top (sub split on " · " into lines), pump on the supply riser
    H.circuits.forEach((c, i) => {
      const cx = card.xs[i], y = card.y, tx = cx + 16;
      const sub = c.sub.split(" · ").map((t, k) => `<text class="s" x="${tx}" y="${y + 50 + k * 15}">${t}</text>`).join("");
      s += `<g class="cc" data-cc="${c.id}">
  ${pumpSym(cx + card.sup, pumpY)}
  <rect x="${cx}" y="${y}" width="${card.w}" height="${card.h}" rx="16"/>
  <text class="n" x="${tx}" y="${y + 30}">${c.name}</text>${sub}
  <text class="s" x="${tx}" y="${y + 112}">FLOW / RETURN</text>
  <text class="v" x="${tx}" y="${y + 136}" data-cv></text></g>`;
    });
    // click areas: heat pump / buffer / tank = popover
    s += `<rect class="th-hit" data-hpop="hp" x="${hp.x}" y="${hp.y}" width="${hp.w}" height="${hp.h}" rx="18"/>
<rect class="th-hit" data-hpop="buf" x="${buf.x}" y="${buf.y}" width="${buf.w}" height="${buf.h}" rx="30"/>
<rect class="th-hit" data-hpop="dhw" x="${dhw.x}" y="${dhw.y}" width="${dhw.w}" height="${dhw.h}" rx="30"/>`;
    return s + `</g></svg>`;
  }

  // ----- heating curve card (panel): flow setpoint vs. outdoor temperature, points dragged vertically -----
  const CV = { w: 408, h: 194, x0: 50, x1: 396, y0: 16, y1: 150 }; // chart box (viewBox units)
  let cvDrag = null; // { i, v } while a point is dragged
  const cvVals = () => H.curve.pts.map((ga, i) => (cvDrag && cvDrag.i === i ? cvDrag.v : num(ga)));
  // flow setpoint for an outdoor temperature (piecewise linear, flat outside the first / last point)
  function curveAt(o, vals = cvVals()) {
    const X = H.curve.out;
    if (o <= X[0]) return vals[0];
    for (let i = 1; i < X.length; i++) if (o <= X[i]) return vals[i - 1] + ((vals[i] - vals[i - 1]) * (o - X[i - 1])) / (X[i] - X[i - 1]);
    return vals[vals.length - 1];
  }
  const cvX = (o) => { const X = H.curve.out; return CV.x0 + ((o - X[0]) / (X[X.length - 1] - X[0])) * (CV.x1 - CV.x0); };
  const cvY = (t) => CV.y1 - ((t - H.curve.min) / (H.curve.max - H.curve.min)) * (CV.y1 - CV.y0);

  function buildCurve(parent) {
    const C = H.curve, X = C.out;
    let grid = "";
    for (let o = X[0]; o <= X[X.length - 1]; o += 5) {
      grid += `<line class="gr${o === 0 ? " z" : ""}" x1="${cvX(o)}" x2="${cvX(o)}" y1="${CV.y0}" y2="${CV.y1}"/>`;
      if (o % 10 === 0) grid += `<text class="ax" x="${cvX(o)}" y="${CV.y1 + 18}" text-anchor="middle">${o > 0 ? "+" : ""}${o}°</text>`;
    }
    for (let t = C.min; t <= C.max; t += 5) {
      grid += `<line class="gr" x1="${CV.x0}" x2="${CV.x1}" y1="${cvY(t)}" y2="${cvY(t)}"/>`;
      if (t % 10 === 0) grid += `<text class="ax" x="${CV.x0 - 8}" y="${cvY(t) + 4}" text-anchor="end">${t}°</text>`;
    }
    const box = el("div", "bms-card tp-c th-cv", parent,
      `<h4>HEATING CURVE <em data-cvn></em></h4>
       <svg viewBox="0 0 ${CV.w} ${CV.h}">
         <defs>
           <linearGradient id="thCvL" gradientUnits="userSpaceOnUse" x1="${CV.x0}" y1="0" x2="${CV.x1}" y2="0">
             <stop offset="0" stop-color="#ff4d5e"/><stop offset=".5" stop-color="#ff8a4d"/><stop offset="1" stop-color="#ffd27a"/></linearGradient>
           <linearGradient id="thCvA" x1="0" y1="0" x2="0" y2="1">
             <stop offset="0" stop-color="rgba(255,120,80,.30)"/><stop offset="1" stop-color="rgba(255,120,80,0)"/></linearGradient>
         </defs>
         ${grid}
         <text class="ax t" transform="translate(10 ${(CV.y0 + CV.y1) / 2}) rotate(-90)" text-anchor="middle">WATER TO FLOORS</text>
         <text class="ax t" x="${(CV.x0 + CV.x1) / 2}" y="${CV.y1 + 38}" text-anchor="middle">OUTDOOR TEMPERATURE</text>
         <path class="ar" data-ar/><path class="ln" data-ln/>
         <g class="now" data-now><line y1="${CV.y0}" y2="${CV.y1}"/><circle class="p" r="5"/><circle class="d" r="4"/></g>
         ${X.map((o, i) => `<g class="pg" data-pi="${i}"><text class="pv"></text><circle class="pt" r="6.5"/><circle class="hit" r="18"/></g>`).join("")}
       </svg>`);
    UH.cv = box;
    const sv = box.querySelector("svg");
    // pointer -> value (getScreenCTM handles the scaled stage)
    const toVal = (e) => {
      const p = sv.createSVGPoint();
      p.x = e.clientX; p.y = e.clientY;
      const y = p.matrixTransform(sv.getScreenCTM().inverse()).y;
      const t = C.min + ((CV.y1 - y) / (CV.y1 - CV.y0)) * (C.max - C.min);
      return Math.max(C.min, Math.min(C.max, Math.round(t / C.step) * C.step));
    };
    sv.querySelectorAll("[data-pi]").forEach((pg) => {
      const i = +pg.dataset.pi, hit = pg.querySelector(".hit");
      hit.addEventListener("pointerdown", (e) => {
        e.preventDefault(); e.stopPropagation();
        hit.setPointerCapture(e.pointerId);
        cvDrag = { i, v: toVal(e) };
        pg.classList.add("drag");
        renderCurve();
      });
      hit.addEventListener("pointermove", (e) => { if (cvDrag && cvDrag.i === i) { cvDrag.v = toVal(e); renderCurve(); } });
      const end = () => {
        if (!cvDrag || cvDrag.i !== i) return;
        const v = cvDrag.v;
        cvDrag = null;
        pg.classList.remove("drag");
        if (Math.abs(v - num(C.pts[i])) > 0.01) BMS.write(C.pts[i], v);
        renderCurve();
      };
      hit.addEventListener("pointerup", end);
      hit.addEventListener("pointercancel", end);
    });
  }

  function renderCurve() {
    if (!UH.cv) return;
    const X = H.curve.out, sv = UH.cv, vals = cvVals();
    const pts = X.map((o, i) => [cvX(o), cvY(vals[i])]);
    const line = "M" + pts.map((p) => p.map((n) => n.toFixed(1)).join(" ")).join(" L");
    sv.querySelector("[data-ln]").setAttribute("d", line);
    sv.querySelector("[data-ar]").setAttribute("d", `${line} V${CV.y1} H${CV.x0} Z`);
    pts.forEach(([x, y], i) => {
      const pg = sv.querySelector(`[data-pi="${i}"]`);
      pg.querySelectorAll("circle").forEach((c) => { c.setAttribute("cx", x); c.setAttribute("cy", y); });
      const t = pg.querySelector(".pv");
      t.setAttribute("x", Math.max(CV.x0 + 12, Math.min(CV.x1 - 12, x))); t.setAttribute("y", y - 14);
      t.textContent = vals[i].toFixed(1) + "°";
    });
    // current outdoor temperature on the curve (clamped to the chart)
    const od = num(H.hp.outdoor), oc = Math.max(X[0], Math.min(X[X.length - 1], od)), set = curveAt(od, vals);
    const nx = cvX(oc), ny = cvY(set), now = sv.querySelector("[data-now]");
    now.querySelector("line").setAttribute("x1", nx); now.querySelector("line").setAttribute("x2", nx);
    now.querySelectorAll("circle").forEach((c) => { c.setAttribute("cx", nx); c.setAttribute("cy", ny); });
    sv.querySelector("[data-cvn]").innerHTML = `OUTDOOR ${f1(od)}° <span>→</span> WATER <b>${f1(set)}°</b>`;
  }

  // ----- hot water setpoint (gauge on the panel, − / + in the popover) -----
  let pendDhw = null, tD = 0; // setpoint typed in the popover and not written yet
  function stepDhw(d) {
    const D = H.dhw, v = Math.max(D.min, Math.min(D.max, (pendDhw != null ? pendDhw : num(D.set)) + d * D.step));
    pendDhw = v;
    clearTimeout(tD);
    tD = setTimeout(() => BMS.write(D.set, v), 600);
    renderHeat();
  }
  const dhwSet = () => (pendDhw != null ? pendDhw : num(H.dhw.set));
  // a click on HEATING / HOT WATER = manual (scheduler off)
  const setMode = (m) => { if (num(H.hp.auto)) BMS.write(H.hp.auto, 0); BMS.write(H.hp.mode, m); };
  const toggleAuto = () => BMS.write(H.hp.auto, num(H.hp.auto) ? 0 : 1);
  const toggleHeater = () => BMS.write(H.dhw.heater, num(H.dhw.heater) ? 0 : 1);

  function buildHeat(host) {
    UH.host = host;
    const L = TE.layout.svg;
    const box = el("div", "tp tp-svg", host, heatSvg());
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px", zIndex: 2 });
    UH.svg = box.querySelector("svg");
    UH.svg.querySelectorAll("[data-hpop]").forEach((h) => h.addEventListener("click", (e) => { e.stopPropagation(); openHPop(h.dataset.hpop, e); }));
    host.addEventListener("click", closeHPop); // click anywhere else closes the popover

    const PL = TE.layout.panel;
    const pb = el("div", "bms-ui tp-panel", host);
    Object.assign(pb.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    el("div", "bms-ph", pb, `<h2>HEATING</h2>`);
    const p = el("div", "bms-list", pb); // cards scroll like the LIGHTS panel

    // 1. what the heat pump heats (= 3-way valve) + scheduler (AUTO)
    UH.mode = el("div", "bms-card tp-c", p,
      `<h4>HEAT PUMP <em data-hs></em></h4>
       <div class="tp-btns th-mode"><button class="bms-btn" data-hm="0">OFF</button><button class="bms-btn" data-hm="1">HEATING</button><button class="bms-btn" data-hm="2">HOT WATER</button></div>
       <div class="tp-r tp-tg" style="margin-top:10px"><span>Scheduler <b class="dim" data-au></b></span><div class="tp-sw" data-auto></div></div>`);
    UH.mode.querySelectorAll("[data-hm]").forEach((b) => (b.onclick = () => setMode(+b.dataset.hm)));
    UH.mode.querySelector("[data-auto]").onclick = toggleAuto;

    // 2. hot water: the CLIMATE thermostat gauge (small, as the electric floor heating)
    const D = H.dhw;
    UH.dhw = el("div", "bms-card tp-c tp-main", p, `<h4>HOT WATER <em data-ds></em></h4>`);
    if (BMS.climateGauge) {
      UH.gauge = BMS.climateGauge({ min: D.min, max: D.max, step: D.step, heatOnly: true, small: true, write: (v) => BMS.write(D.set, v), label: () => "" });
      UH.dhw.appendChild(UH.gauge.el);
    } else {
      el("div", "tp-temp", UH.dhw, `<div class="n" data-dt></div>
        <div class="set"><div class="tp-pm" data-dst="-1">${ICON.minus}</div><div><small>SET</small><b data-dsv></b></div><div class="tp-pm" data-dst="1">${ICON.plus}</div></div>`);
      UH.dhw.querySelectorAll("[data-dst]").forEach((b) => (b.onclick = () => stepDhw(+b.dataset.dst)));
    }
    el("div", "tp-r tp-tg", UH.dhw, `<span>Electric heater · ${D.heaterKw} kW</span><div class="tp-sw" data-eh2></div>`);
    el("div", "tp-r", UH.dhw, `<span>Legionella cycle</span><b class="dim">${D.legionella}</b>`);
    UH.dhw.querySelector("[data-eh2]").onclick = toggleHeater;

    // 3. circuits
    UH.circ = el("div", "bms-card tp-c", p, `<h4>HEATING CIRCUITS</h4>` +
      H.circuits.map((c) => `<div class="tp-r"><span>${c.name}</span><b data-crv="${c.id}"></b><div class="tp-sw" data-crs="${c.id}"></div></div>`).join(""));
    H.circuits.forEach((c) => (UH.circ.querySelector(`[data-crs="${c.id}"]`).onclick = () => BMS.write(c.on, num(c.on) ? 0 : 1)));

    // 4. heating curve
    buildCurve(p);
  }

  // ----- popovers on the scheme: heat pump / buffer / hot water tank -----
  let hpop = null; // { kind, p, body, html }
  function openHPop(kind, e) {
    closeHPop();
    const host = UH.host, r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const title = { hp: "Heat pump", buf: "Heating buffer", dhw: "Hot water" }[kind];
    const p = el("div", "tp ir-dp tp-cvp th-pop", host,
      `<div class="hd"><b>${title}</b><div class="ib x" title="Close">${ICON.x}</div></div><div data-pb></div>`);
    p.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const a = ev.target.closest("[data-act]");
      if (!a) return;
      const act = a.dataset.act;
      if (act === "m0" || act === "m1" || act === "m2") setMode(+act[1]);
      else if (act === "auto") toggleAuto();
      else if (act === "dm" || act === "dp") stepDhw(act === "dp" ? 1 : -1);
      else if (act === "eh") toggleHeater();
    });
    p.querySelector(".x").onclick = (ev) => { ev.stopPropagation(); closeHPop(); };
    hpop = { kind, p, body: p.querySelector("[data-pb]"), html: "" };
    // hot water: the same small thermostat gauge as on the panel
    if (kind === "dhw" && BMS.climateGauge) {
      const D = H.dhw;
      hpop.gauge = BMS.climateGauge({ min: D.min, max: D.max, step: D.step, heatOnly: true, small: true, write: (v) => BMS.write(D.set, v), label: () => "" });
      p.insertBefore(hpop.gauge.el, hpop.body);
    }
    renderHPop();
    const Wd = p.offsetWidth, Hd = p.offsetHeight;
    p.style.left = Math.max(20, Math.min(1900 - Wd, x - Wd / 2)) + "px";
    p.style.top = (y - Hd - 18 > 20 ? y - Hd - 18 : Math.min(1060 - Hd, y + 18)) + "px";
  }
  function closeHPop() {
    if (!hpop) return;
    hpop.p.remove();
    hpop = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeHPop(); });
  const onHPlan = () => closeHPop();
  document.body ? document.body.addEventListener("showplan", onHPlan) : document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", onHPlan));
  if (window.jQuery) window.jQuery(document).ready(() => window.jQuery("body").on("showplan", onHPlan));

  const row = (l, v, cls = "") => `<div class="tp-r"><span>${l}</span><b class="${cls}">${v}</b></div>`;
  const swRow = (l, on, act) => `<div class="tp-r tp-tg"><span>${l}</span><div class="tp-sw${on ? " on" : ""}" data-act="${act}"></div></div>`;
  function renderHPop() {
    if (!hpop) return;
    const st = num(H.hp.state), on = st > 0, mode = num(H.hp.mode), comp = num(H.hp.comp), od = num(H.hp.outdoor);
    let h = "";
    if (hpop.kind === "hp") {
      const hd = num(H.hp.heatDay), ed = num(H.hp.elecDay);
      h = `<div class="tp-btns"><button class="bms-btn${mode === 0 ? " on" : ""}" data-act="m0">OFF</button><button class="bms-btn${mode === 1 ? " on" : ""}" data-act="m1">HEATING</button><button class="bms-btn${mode === 2 ? " on" : ""}" data-act="m2">HOT WATER</button></div>
        <div style="height:8px"></div>
        ${swRow("Scheduler", !!num(H.hp.auto), "auto")}
        ${row("Status", on ? "HEATING " + (st === 2 ? "HOT WATER" : "FLOORS") : mode === 0 ? "OFF" : "STANDBY", on ? "hot" : "dim")}
        ${row("Compressor load", comp.toFixed(0) + " %", on ? "" : "dim")}
        ${row("Water out / back in", on ? `${f1(num(H.hp.flow))}° / ${f1(num(H.hp.ret))}°` : "--", on ? "" : "dim")}
        ${row("Heat delivered", on ? num(H.hp.heatKw).toFixed(1) + " kW" : "0 kW", on ? "" : "dim")}
        ${row("Electricity used", on ? num(H.hp.elecKw).toFixed(2) + " kW" : "0 kW", on ? "" : "dim")}
        ${row("Efficiency (heat ÷ electricity)", on ? "× " + num(H.hp.cop).toFixed(1) : "--", on ? "" : "dim")}
        <div class="tp-sec">TODAY</div>
        ${row("Heat delivered", hd.toFixed(1) + " kWh")}${row("Electricity used", ed.toFixed(1) + " kWh")}${row("Efficiency", ed > 0 ? "× " + (hd / ed).toFixed(1) : "--")}`;
    } else if (hpop.kind === "buf") {
      const buf = num(H.buffer.temp), bset = num(H.curve.set), charging = on && st === 1;
      h = `<div class="tp-temp"><div class="n">${f1(buf)}<small>°C</small></div><div class="set"><div><small>SET · CURVE</small><b>${f1(bset)}°</b></div></div></div>
        <div style="height:8px"></div>
        ${row("Status", charging ? "CHARGING" : buf >= bset ? "OK" : mode === 0 ? "HEAT PUMP OFF" : mode === 2 ? "WAITS · HOT WATER" : "WAITS", charging ? "hot" : "")}
        ${row("Outdoor → flow setpoint", `${f1(od)}° → ${f1(bset)}°`)}
        <div class="tp-sec">CIRCUITS · FLOW / RETURN</div>
        ${H.circuits.map((c) => { const pump = !!num(c.pump), en = !!num(c.on); return row(c.name, pump ? `${f1(num(c.flow))}° / ${f1(num(c.ret))}°` : en ? "NO DEMAND" : "OFF", pump ? "" : "dim"); }).join("")}`;
    } else {
      const dhw = num(H.dhw.temp), heater = !!num(H.dhw.heater), hpOn = on && st === 2;
      if (hpop.gauge) hpop.gauge.update({ set: num(H.dhw.set), act: dhw, reg: true });
      h = (hpop.gauge ? "" : `<div class="tp-temp"><div class="n">${f1(dhw)}<small>°C</small></div>
          <div class="set"><div class="tp-pm" data-act="dm">${ICON.minus}</div><div><small>SET</small><b>${dhwSet().toFixed(0)}°</b></div><div class="tp-pm" data-act="dp">${ICON.plus}</div></div></div>`) + `
        <div style="height:8px"></div>
        ${row("Status", hpOn && heater ? "HEAT PUMP + E-HEATER" : hpOn ? "HEATING · HEAT PUMP" : heater ? "HEATING · E-HEATER" : dhw >= dhwSet() ? "READY" : "WAITS", hpOn || heater ? "hot" : "")}
        ${swRow(`Electric heater · ${H.dhw.heaterKw} kW`, heater, "eh")}
        ${row("Outlet pump", num(H.dhw.circ) ? "ON" : "OFF", num(H.dhw.circ) ? "" : "dim")}
        ${row("Legionella cycle", H.dhw.legionella, "dim")}`;
    }
    if (h === hpop.html) return;
    // the body is rebuilt, so keep the toggles animated: new switches start in their old state
    // and slide to the new one (same as the persistent panel toggles)
    const was = {};
    hpop.body.querySelectorAll(".tp-sw[data-act]").forEach((s) => (was[s.dataset.act] = s.classList.contains("on")));
    hpop.html = h; hpop.body.innerHTML = h;
    hpop.body.querySelectorAll(".tp-sw[data-act]").forEach((s) => {
      const now = s.classList.contains("on"), old = was[s.dataset.act];
      if (old == null || old === now) return;
      s.classList.toggle("on", old);
      void s.offsetWidth; // apply the old state before switching
      s.classList.toggle("on", now);
    });
  }

  function renderHeat() {
    if (!UH.svg) return;
    const sv = UH.svg, q = (s) => sv.querySelector(s);
    const mode = num(H.hp.mode), auto = !!num(H.hp.auto), st = num(H.hp.state), comp = num(H.hp.comp), on = st > 0;
    const flow = num(H.hp.flow), ret = num(H.hp.ret), od = num(H.hp.outdoor);
    const dhw = num(H.dhw.temp), dset = num(H.dhw.set), buf = num(H.buffer.temp);
    const vDhw = !!num(H.valve), heater = !!num(H.dhw.heater), circ = !!num(H.dhw.circ), bset = num(H.curve.set);
    // pipes: heat pump -> valve while running, then the side the valve points to
    const active = { hp: on, dhw: on && vDhw, buf: on && !vDhw, circ };
    H.circuits.forEach((c) => (active[c.id] = !!num(c.pump)));
    sv.querySelectorAll("[data-pg]").forEach((pth) => pth.setAttribute("class", pth.dataset.pk + (active[pth.dataset.pg] ? "" : " off")));
    // outdoor unit
    q("[data-hpu]").setAttribute("class", "hpu" + (on ? " on" : ""));
    const fan = q("[data-fan]");
    fan.style.animationPlayState = on ? "running" : "paused";
    fan.style.animationDuration = (2.4 - comp / 60).toFixed(2) + "s";
    q("[data-hpc]").textContent = comp.toFixed(0) + " %";
    q("[data-hpw]").textContent = num(H.hp.elecKw).toFixed(2) + " kW";
    q("[data-odt]").textContent = f1(od) + "°";
    // tanks
    q('[data-tt="dhw"]').textContent = f1(dhw) + "°";
    q('[data-ts="dhw"]').textContent = `SET ${dset.toFixed(0)}°`;
    q('[data-tt="buf"]').textContent = f1(buf) + "°";
    q('[data-ts="buf"]').textContent = `SET ${f1(bset)}°`;
    // 3-way valve: open outlet marked, glows while the heat pump runs
    const vc = on ? " on" : " pos";
    q('[data-vp="buf"]').setAttribute("class", "vp" + (vDhw ? "" : vc));
    q('[data-vp="dhw"]').setAttribute("class", "vp" + (vDhw ? vc : ""));
    q(".vp.in").setAttribute("class", "vp in" + vc);
    // heat pump flow out / return in
    const tOut = q("[data-tout]");
    tOut.setAttribute("class", "tag th" + (on ? "" : " off"));
    tOut.querySelector(".t").textContent = f1(flow) + "°";
    // return sensors: always shown (real sensors on both pipes); grey when no water flows there
    [["buf", H.hp.retBuf], ["dhw", H.hp.retDhw]].forEach(([k, ga]) => {
      const g = q(`[data-tin="${k}"]`);
      g.setAttribute("class", "tag tc" + (active[k] ? "" : " idle"));
      g.querySelector(".t").textContent = f1(num(ga)) + "°";
    });
    // electric heater + outlet pump
    q("[data-eh]").setAttribute("class", "eh" + (heater ? " on" : ""));
    q("[data-ehv]").textContent = heater ? `ON · ${H.dhw.heaterKw} kW` : "OFF";
    q("[data-hcp]").setAttribute("class", "cpm" + (circ ? " on" : ""));
    // circuits
    H.circuits.forEach((c) => {
      const g = q(`[data-cc="${c.id}"]`), pump = !!num(c.pump), en = !!num(c.on);
      g.setAttribute("class", "cc" + (pump ? " on" : ""));
      g.querySelector(".cpm").setAttribute("class", "cpm" + (pump ? " on" : ""));
      g.querySelector("[data-cv]").textContent = pump ? `${f1(num(c.flow))}° / ${f1(num(c.ret))}°` : "-- / --";
    });

    // ---- panel ----
    const hs = UH.mode.querySelector("[data-hs]");
    hs.textContent = on ? HP_STATE[st] + ` · ${comp.toFixed(0)} %` : mode === 0 ? "OFF" : "STANDBY";
    hs.className = on ? "hot" : "";
    UH.mode.querySelectorAll("[data-hm]").forEach((b) => b.classList.toggle("on", +b.dataset.hm === mode));
    UH.mode.querySelector("[data-auto]").classList.toggle("on", auto);
    UH.mode.querySelector("[data-au]").textContent = auto ? "· AUTO" : "· MANUAL";

    const ds = UH.dhw.querySelector("[data-ds]");
    ds.textContent = on && st === 2 ? "HEAT PUMP" : heater ? "E-HEATER" : dhw >= dset ? "READY" : "";
    ds.className = (on && st === 2) || heater ? "hot" : "";
    if (UH.gauge) UH.gauge.update({ set: dset, act: dhw, reg: true });
    else {
      UH.dhw.querySelector("[data-dt]").innerHTML = `${f1(dhw)}<small>°C</small>`;
      if (pendDhw != null && Math.abs(pendDhw - dset) < 0.01) pendDhw = null;
      UH.dhw.querySelector("[data-dsv]").textContent = dhwSet().toFixed(0) + "°";
    }
    if (pendDhw != null && Math.abs(pendDhw - dset) < 0.01) pendDhw = null;
    UH.dhw.querySelector("[data-eh2]").classList.toggle("on", heater);

    H.circuits.forEach((c) => {
      const pump = !!num(c.pump), en = !!num(c.on);
      UH.circ.querySelector(`[data-crs="${c.id}"]`).classList.toggle("on", en);
      const b = UH.circ.querySelector(`[data-crv="${c.id}"]`);
      b.textContent = pump ? `${f1(num(c.flow))}° / ${f1(num(c.ret))}°` : en ? "NO DEMAND" : "OFF";
      b.className = pump ? "" : "dim";
    });
    renderCurve();
    renderHPop();
  }

  function bindHeat() {
    const all = [H.hp.mode, H.hp.auto, H.hp.state, H.hp.comp, H.hp.flow, H.hp.ret, H.hp.retBuf, H.hp.retDhw, H.hp.heatKw, H.hp.elecKw, H.hp.cop, H.hp.heatDay, H.hp.elecDay, H.hp.outdoor,
      H.dhw.temp, H.dhw.set, H.dhw.heater, H.dhw.circ, H.buffer.temp, H.valve, H.curve.set, ...H.curve.pts,
      ...H.circuits.flatMap((c) => [c.on, c.flow, c.ret, c.pump])];
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderHeat(); }); };
    all.forEach((ga) => BMS.listen(ga, later));
    renderHeat();
  }

  // ----- demo simulator (stand only): a static picture -------------------------
  //   Temperatures stay as in H.demo; only the switches change the state: HEATING -> valve to the
  //   buffer, the heat pump charges it while it is under the curve setpoint; HOT WATER -> valve to
  //   the tank, the heat pump heats it while it is under its setpoint. Electric heater = manual.
  function simHeatInit() {
    const S = window.SIM, D = H.demo;
    const init = (ga, v) => { if (S.values[ga] == null) S.set(ga, v); };
    init(H.hp.mode, D.mode); init(H.hp.auto, D.auto); init(H.dhw.temp, D.dhw); init(H.dhw.set, D.set); init(H.dhw.heater, D.heater);
    init(H.buffer.temp, D.buffer); init(H.hp.heatDay, D.heatDay); init(H.hp.elecDay, D.elecDay);
    H.circuits.forEach((c) => init(c.on, D.circuits[c.id].on));
    H.curve.pts.forEach((ga, i) => init(ga, H.curve.demo[i]));
    simHeat();
  }
  function simHeat() {
    const S = window.SIM, set = (ga, v) => { if (S.values[ga] !== v) S.set(ga, v); };
    const m = num(H.hp.mode), mode = m === 2 ? 2 : m === 0 ? 0 : 1, dhw = num(H.dhw.temp), buf = num(H.buffer.temp);
    const anyC = H.circuits.some((c) => num(c.on));
    const bset = +curveAt(num(H.hp.outdoor), H.curve.pts.map(num)).toFixed(1);
    set(H.curve.set, bset);
    if (mode) set(H.valve, mode === 2 ? 1 : 0); // OFF: the valve stays where it was
    const st = mode === 0 ? 0 : mode === 2 ? (dhw < num(H.dhw.set) ? 2 : 0) : anyC && buf < bset ? 1 : 0;
    set(H.dhw.circ, 1); // outlet / circulation pump (demo: always on)
    const comp = st === 2 ? 68 : st === 1 ? 42 : 0;
    const flow = st === 2 ? dhw + 7 : st === 1 ? buf + 5 : buf;
    const hk = (H.hp.kw * comp) / 100;
    const cop = st === 2 ? 3.6 : st === 1 ? 4.6 : 0;
    const ek = cop ? hk / cop : 0;
    set(H.hp.state, st); set(H.hp.comp, comp); set(H.hp.flow, +flow.toFixed(1)); set(H.hp.ret, +(st ? flow - 5 : flow).toFixed(1));
    // return sensors: the pipe in use = heat pump return, the idle one = cooled down below its tank
    const rIn = +(st ? flow - 5 : flow).toFixed(1), toDhw = mode === 2 && st;
    set(H.hp.retDhw, toDhw ? rIn : +(dhw - 4).toFixed(1));
    set(H.hp.retBuf, st === 1 ? rIn : +(buf - 4).toFixed(1));
    set(H.hp.heatKw, +hk.toFixed(2)); set(H.hp.elecKw, +ek.toFixed(2)); set(H.hp.cop, +cop.toFixed(2));
    // circuits: pump runs while enabled; flow from the buffer, return from the demo values
    H.circuits.forEach((c) => {
      const run = !!num(c.on);
      set(c.pump, run ? 1 : 0);
      set(c.flow, run ? +(buf - 0.5).toFixed(1) : 0);
      set(c.ret, run ? H.demo.circuits[c.id].ret : 0);
    });
  }
  function simulateHeat() {
    [H.hp.mode, H.dhw.set, H.hp.outdoor, ...H.curve.pts, ...H.circuits.map((c) => c.on)].forEach((ga) => BMS.listen(ga, () => setTimeout(simHeat, 0)));
  }

  // -------------------------------------------------------------------
  // IRRIGATION page
  // -------------------------------------------------------------------
  const W = TE.water;
  const UW = { z: {}, cards: {}, rows: {}, tot: {}, view: "plan" };
  let WPLAN = 72;
  const wsel = (s) => s.replace(/#([A-Za-z])/g, `#p${WPLAN}_$1`);
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const hhmm = (d) => String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  const zSt = (z) => num(z.sts); // 0 idle, 1 running, 2 queued
  const zDry = (z) => num(z.moist) < W.dry;
  const lastRun = {}; // zone id -> text (on LM: kept by the controller / Lua storage)
  const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  // next program start: TODAY / TOMORROW / day name
  function nextProgram() {
    const d = new Date(), now = d.getHours() * 60 + d.getMinutes();
    for (let i = 0; i < 8; i++) {
      const day = DAYS[(d.getDay() + i) % 7];
      if (!W.program.days.includes(day) || (i === 0 && now >= mins(W.program.start))) continue;
      return i === 0 ? "TODAY" : i === 1 ? "TOMORROW" : day;
    }
    return "—";
  }
  const progMin = () => Math.round((W.zones.reduce((a, z) => a + z.min, 0) * (num(W.ga.season) || 100)) / 100);

  // lawn heads: corners + middle of the long sides, inset from the edge
  function heads(x, y, w, h) {
    const i = 18, pts = [[x + i, y + i], [x + w - i, y + i], [x + i, y + h - i], [x + w - i, y + h - i]];
    if (w > 300) pts.push([x + w / 2, y + i], [x + w / 2, y + h - i]);
    if (h > 300) pts.push([x + i, y + h / 2], [x + w - i, y + h / 2]);
    return pts;
  }

  function buildWater(host, pg) {
    WPLAN = pg.plan;
    const L = TE.layout.svg;
    W.zones.forEach((z) => (lastRun[z.id] = (W.demo.last && W.demo.last[z.id]) || "—"));
    host.addEventListener("click", closeWPop);
    UW.tip = el("div", "bms-tip", host);

    // view switch + legend above the drawing
    UW.tg = el("div", "ir-tg", host, `<button class="bms-btn" data-v="plan">PLAN</button><button class="bms-btn" data-v="list">LIST</button>`);
    Object.assign(UW.tg.style, { left: L.x + "px", top: L.y + "px" });
    UW.tg.querySelectorAll("[data-v]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); setView(b.dataset.v); }));
    const lg = el("div", "ir-lg", host,
      `<span><i style="background:${WATER}"></i>RUNNING</span><span><i style="border:1.5px dashed ${WATER}"></i>QUEUED</span><span><i style="background:${AMBER}"></i>DRY &lt; ${W.dry} %</span>`);
    Object.assign(lg.style, { right: 1920 - L.x - L.w + "px", top: L.y + 8 + "px" });

    // PLAN view: garden drawing + zones
    UW.pv = el("div", "ir-view bms-svg", host);
    Object.assign(UW.pv.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    const src = window.BMS_SVG && window.BMS_SVG[W.svgFrom];
    if (src) {
      UW.pv.innerHTML = src.replace(new RegExp(`p${W.svgFrom}_`, "g"), `p${WPLAN}_`);
      planZones(UW.pv.querySelector("svg"));
    } else console.warn("[IRRIGATION] no plan drawing", W.svgFrom);

    // LIST view: supply + manifold + zone cards
    UW.lv = el("div", "ir-view tp tp-svg", host, waterListSvg());
    Object.assign(UW.lv.style, { left: L.x + "px", top: L.y + 56 + "px", width: L.w + "px", height: L.h - 56 + "px", zIndex: 2 });
    UW.lsvg = UW.lv.querySelector("svg");
    UW.lsvg.style.height = "300px";
    const cards = el("div", "ir-cards", UW.lv);
    W.zones.forEach((z, i) => {
      const c = el("div", "bms-card ir-card", cards,
        `<div class="hd"><i class="ir-no">${i + 1}</i><span>${z.type}</span></div><h5>${z.name}</h5>
         <div class="m" data-cm></div><div class="ml">SOIL MOISTURE</div><div class="tp-lv"><i data-cb></i></div>
         <div class="tp-r"><span>Last</span><b class="dim" data-cl></b></div>
         <div class="tp-r"><span>Run time</span><b class="dim">${z.min} min</b></div>
         <div class="tp-r"><span>Flow</span><b class="dim">${z.flow} l/min</b></div>
         <div class="cs" data-cs></div><div class="tp-tr"><div class="tp-fi" data-cf></div></div>
         <div class="tp-btns"><button class="bms-btn" data-cr></button></div>`);
      c.onclick = (e) => { e.stopPropagation(); openWPop(z, e); };
      c.querySelector("[data-cr]").onclick = (e) => { e.stopPropagation(); zoneBtn(z); };
      UW.cards[z.id] = c;
    });

    // right panel
    const PL = TE.layout.panel;
    const p = (UW.p = el("div", "bms-ui tp-panel", host));
    Object.assign(p.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    p.addEventListener("click", (e) => e.stopPropagation());
    el("div", "bms-ph", p, `<h2>IRRIGATION</h2>`);

    UW.now = el("div", "bms-card tp-c", p,
      `<h4>NOW <em data-ns></em></h4>
       <div class="tp-big"><div class="n" data-nn></div><span data-nl></span></div>
       <div class="tp-tr"><div class="tp-fi" data-nf></div></div>
       <div class="tp-r" style="margin-top:8px"><span data-nq></span><div class="tp-sm warn" data-stopall>STOP ALL</div></div>`);
    UW.now.querySelector("[data-stopall]").onclick = () => BMS.write(W.ga.stopAll, 1);

    UW.zl = el("div", "bms-card tp-c", p, `<h4>ZONES <em data-zc></em></h4>` +
      W.zones.map((z, i) => `<div class="tp-r ir-row" data-zr="${z.id}"><span><i class="ir-no">${i + 1}</i>${z.name}</span><b data-zv></b><div class="tp-sm" data-zb></div></div>`).join(""));
    W.zones.forEach((z) => {
      const r = UW.zl.querySelector(`[data-zr="${z.id}"]`);
      UW.rows[z.id] = r;
      r.querySelector("[data-zb]").onclick = () => zoneBtn(z);
      r.addEventListener("mouseenter", () => hiZone(z, true));
      r.addEventListener("mouseleave", () => hiZone(z, false));
    });

    UW.prog = el("div", "bms-card tp-c", p,
      `<h4>PROGRAM <em data-ps></em></h4>
       <div class="tp-r"><span>Auto · ${W.program.start} · ${W.program.days.join(" ")}</span><div class="tp-sw" data-auto></div></div>
       <div class="tp-r"><span>Seasonal adjust</span><div class="tp-pm" data-sa="-1">${ICON.minus}</div><b data-sv style="min-width:52px;text-align:center"></b><div class="tp-pm" data-sa="1">${ICON.plus}</div></div>
       <div class="tp-r"><span>Rain skip · sensor + forecast</span><b class="dim" data-rn></b><div class="tp-sw" data-rs></div></div>`);
    UW.prog.querySelector("[data-auto]").onclick = () => BMS.write(W.ga.auto, num(W.ga.auto) ? 0 : 1);
    UW.prog.querySelector("[data-rs]").onclick = () => BMS.write(W.ga.rainSkip, num(W.ga.rainSkip) ? 0 : 1);
    let tS = 0;
    UW.prog.querySelectorAll("[data-sa]").forEach((b) => (b.onclick = () => {
      const S = W.season, v = Math.max(S.min, Math.min(S.max, (pendSeason != null ? pendSeason : num(W.ga.season) || 100) + +b.dataset.sa * S.step));
      pendSeason = v;
      UW.prog.querySelector("[data-sv]").textContent = v + " %";
      clearTimeout(tS);
      tS = setTimeout(() => BMS.write(W.ga.season, v), 600);
    }));

    UW.wat = el("div", "bms-card tp-c", p,
      `<h4>WATER</h4>
       <div class="tp-big"><div class="n" data-wt></div><span>USED TODAY</span></div>
       <div class="tp-r" style="margin-top:8px"><span>Master valve</span><b data-wm></b></div>
       <div class="tp-r"><span>Leak detection</span><b data-wk></b></div>`);

    let v = "plan";
    try { v = localStorage.getItem("bms_irrigation_view") || "plan"; } catch (e) {}
    setView(v);
  }
  let pendSeason = null; // seasonal adjust typed and not written yet

  function setView(v) {
    UW.view = v === "list" ? "list" : "plan";
    UW.pv.classList.toggle("hide", UW.view !== "plan");
    UW.lv.classList.toggle("hide", UW.view !== "list");
    UW.tg.querySelectorAll("[data-v]").forEach((b) => b.classList.toggle("on", b.dataset.v === UW.view));
    closeWPop();
    try { localStorage.setItem("bms_irrigation_view", UW.view); } catch (e) {}
  }

  // RUN (default minutes) / STOP / CANCEL (queued)
  const zoneBtn = (z) => BMS.write(z.run, zSt(z) ? 0 : z.min);

  // zones drawn over the plan: lawn areas with heads, drip groups of the drawing, number pins
  function planZones(svg) {
    W.dim.forEach((d) => svg.querySelectorAll(wsel(d)).forEach((n) => n.classList.add("ir-dim")));
    svg.querySelectorAll("[fill]").forEach((n) => { if (n.getAttribute("fill").toLowerCase() === W.lampFill) n.classList.add("ir-dim"); });
    W.hide.forEach((d) => svg.querySelectorAll(wsel(d)).forEach((n) => (n.style.display = "none")));
    const lay = document.createElementNS("http://www.w3.org/2000/svg", "g");
    let s = "";
    W.zones.forEach((z, i) => {
      s += `<g class="ir-z" data-z="${z.id}">`;
      (z.area || []).forEach(([x, y, w, h], k) => {
        const cid = `p${WPLAN}_ir_clip_${z.id}_${k}`;
        s += `<clipPath id="${cid}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22"/></clipPath>
<rect class="ir-a" x="${x}" y="${y}" width="${w}" height="${h}" rx="22"/>
<g clip-path="url(#${cid})">${heads(x, y, w, h).map(([hx, hy], j) => `<circle class="ir-sp" cx="${hx}" cy="${hy}" r="${z.reach}" style="animation-delay:-${(j * 0.37).toFixed(2)}s"/>`).join("")}</g>
${heads(x, y, w, h).map(([hx, hy]) => `<circle class="ir-hd" cx="${hx}" cy="${hy}" r="6"/>`).join("")}`;
      });
      const [px, py] = z.pin;
      s += `<g class="ir-pin"><circle class="c" cx="${px}" cy="${py}" r="24"/>
<circle class="rg" cx="${px}" cy="${py}" r="31" transform="rotate(-90 ${px} ${py})" stroke-dasharray="0 999"/>
<text class="n" x="${px}" y="${py + 7.5}" text-anchor="middle">${i + 1}</text>
<text class="l" x="${px}" y="${py + 58}" text-anchor="middle" data-l></text></g></g>`;
    });
    lay.innerHTML = s;
    svg.appendChild(lay);
    W.zones.forEach((z) => {
      const g = lay.querySelector(`[data-z="${z.id}"]`);
      const shapes = [];
      (z.svg || []).forEach((d) => svg.querySelectorAll(wsel(d)).forEach((n) => { n.classList.add("ir-s"); shapes.push(n); }));
      UW.z[z.id] = { g, shapes, l: g.querySelector("[data-l]"), rg: g.querySelector(".rg") };
      [g, ...shapes].forEach((n) => {
        n.addEventListener("click", (e) => { e.stopPropagation(); UW.tip.classList.remove("show"); openWPop(z, e); });
        n.addEventListener("mouseenter", () => hiZone(z, true));
        n.addEventListener("mouseleave", () => { hiZone(z, false); UW.tip.classList.remove("show"); });
        n.addEventListener("mousemove", (e) => tipAt(e, zoneTip(z)));
      });
    });
  }
  function zoneTip(z) {
    const st = zSt(z);
    return `<small>ZONE ${W.zones.indexOf(z) + 1} · ${z.type}</small>${z.name} · ${st === 1 ? `<b>${mmss(num(z.left))} left</b>` : st === 2 ? "queued" : `${num(z.moist).toFixed(0)} %`}`;
  }
  function tipAt(e, html) {
    const host = BMS.planEl(WPLAN), r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    UW.tip.innerHTML = html;
    UW.tip.style.left = (e.clientX - r.left) / k + "px";
    UW.tip.style.top = (e.clientY - r.top) / k + "px";
    UW.tip.classList.add("show");
  }
  // highlight a zone on the plan + its panel row
  function hiZone(z, on) {
    const u = UW.z[z.id];
    if (u) { u.g.classList.toggle("sel", on); u.shapes.forEach((n) => n.classList.toggle("hl", on)); }
    if (UW.rows[z.id]) UW.rows[z.id].classList.toggle("sel", on);
  }

  // ----- popover: run a zone for N minutes ----------------------------------------
  let wpop = null;
  function openWPop(z, e) {
    closeWPop();
    const host = BMS.planEl(WPLAN), r = host.getBoundingClientRect(), k = r.width / host.offsetWidth || 1;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    const p = el("div", "tp ir-dp", host,
      `<div class="hd"><b>${z.name}</b><div class="ib x" title="Close">${ICON.x}</div></div>
       <div class="sub">ZONE ${W.zones.indexOf(z) + 1} · ${z.type} · ${z.flow} L/MIN · <em data-ps></em></div>
       <div class="tp-r"><span>Soil moisture</span><b data-pm></b></div>
       <div class="tp-r"><span>Last run</span><b class="dim" data-pl></b></div>
       <div class="tp-r"><span>Run time</span><div class="tp-pm" data-d="-1">${ICON.minus}</div><b data-pd style="min-width:60px;text-align:center"></b><div class="tp-pm" data-d="1">${ICON.plus}</div></div>
       <div class="tp-btns"><button class="bms-btn" data-run>RUN</button><button class="bms-btn" data-stop>STOP</button></div>`);
    p.addEventListener("click", (ev) => ev.stopPropagation());
    p.querySelector(".x").onclick = closeWPop;
    wpop = { p, z, dur: z.min };
    p.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => {
      // 1 min steps up to 10 min, then 5 min steps
      const d = +b.dataset.d, cur = wpop.dur, step = (d > 0 ? cur >= 10 : cur > 10) ? 5 : 1;
      wpop.dur = Math.max(1, Math.min(60, cur + d * step));
      renderWPop();
    }));
    p.querySelector("[data-run]").onclick = () => BMS.write(z.run, wpop.dur);
    p.querySelector("[data-stop]").onclick = () => BMS.write(z.run, 0);
    renderWPop();
    const Wd = p.offsetWidth, Hd = p.offsetHeight;
    p.style.left = Math.max(20, Math.min(1900 - Wd, x - Wd / 2)) + "px";
    p.style.top = (y - Hd - 18 > 20 ? y - Hd - 18 : Math.min(1060 - Hd, y + 18)) + "px";
    hiZone(z, true);
  }
  function renderWPop() {
    if (!wpop) return;
    const { p, z } = wpop, st = zSt(z), q = (s) => p.querySelector(s);
    const ps = q("[data-ps]");
    ps.textContent = st === 1 ? `RUNNING · ${mmss(num(z.left))} LEFT` : st === 2 ? "QUEUED" : zDry(z) ? "DRY" : "IDLE";
    ps.className = st ? "on" : zDry(z) ? "warn" : "";
    q("[data-pm]").textContent = num(z.moist).toFixed(0) + " %";
    q("[data-pm]").className = zDry(z) ? "warn" : "";
    q("[data-pl]").textContent = lastRun[z.id];
    q("[data-pd]").textContent = wpop.dur + " min";
    q("[data-run]").textContent = st === 1 ? "RESTART" : st === 2 ? "QUEUED" : "RUN";
    q("[data-stop]").textContent = st === 2 ? "CANCEL" : "STOP";
  }
  function closeWPop() {
    if (!wpop) return;
    hiZone(wpop.z, false);
    wpop.p.remove();
    wpop = null;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeWPop(); });
  const onWPlan = () => closeWPop();
  document.body ? document.body.addEventListener("showplan", onWPlan) : document.addEventListener("DOMContentLoaded", () => document.body.addEventListener("showplan", onWPlan));
  if (window.jQuery) window.jQuery(document).ready(() => window.jQuery("body").on("showplan", onWPlan));

  // ----- LIST view: supply -> master valve -> filter -> manifold (viewBox 1230 × 300) ----
  const LX = { y: 100, main: 120, master: 380, filter: 640, prog: 875, rain: 1110, hy: 236, vy: 270, bottom: 300 };
  const colX = (i) => 96.5 + i * 207; // card centres (6 cards, gap 14)
  function waterListSvg() {
    const n = W.zones.length;
    let s = `<svg viewBox="0 0 1230 300">`;
    const main = [`M${LX.main + 80} ${LX.y} H${LX.master - 80}`, `M${LX.master + 80} ${LX.y} H${LX.filter - 80}`, `M${LX.filter} ${LX.y + 60} V${LX.hy}`];
    s += `<path class="pipe" d="M${colX(0)} ${LX.hy} H${colX(n - 1)}"/>`;
    W.zones.forEach((z, i) => (s += `<path class="pipe" d="M${colX(i)} ${LX.hy} V${LX.bottom}"/>`));
    main.forEach((d) => (s += `<path class="pipe" d="${d}"/>`));
    main.forEach((d) => (s += `<path class="flow off" data-mf d="${d}"/>`));
    W.zones.forEach((z, i) => (s += `<path class="flow off" data-zf="${z.id}" d="M${LX.filter} ${LX.hy} H${colX(i)} V${LX.bottom}"/>`));
    W.zones.forEach((z, i) => {
      const x = colX(i), y = LX.vy;
      s += `<path class="valve" data-zv="${z.id}" d="M${x - 10} ${y - 11} H${x + 10} L${x - 10} ${y + 11} H${x + 10} Z"/>`;
    });
    const node = (id, name, x, icon) => `<g class="nd" data-nd="${id}">
  <rect x="${x - 80}" y="${LX.y - 60}" width="160" height="120" rx="16"/>
  <g class="ic" transform="translate(${x} ${LX.y - 30})">${icon}</g>
  <text class="n" x="${x}" y="${LX.y + 4}" text-anchor="middle">${name}</text>
  <text class="v" x="${x}" y="${LX.y + 30}" text-anchor="middle" data-v></text>
  <text class="s" x="${x}" y="${LX.y + 48}" text-anchor="middle" data-s></text>
</g>`;
    s += node("main", "WATER MAIN", LX.main, ICON.dose) + node("master", "MASTER VALVE", LX.master, ICON.valve) +
      node("filter", "FILTER", LX.filter, ICON.filter) + node("prog", "PROGRAM", LX.prog, ICON.clock) + node("rain", "RAIN SENSOR", LX.rain, ICON.cloud);
    return s + `</svg>`;
  }

  // ----- render ------------------------------------------------------------
  function renderWater() {
    if (!UW.p) return;
    const run = W.zones.find((z) => zSt(z) === 1), queue = W.zones.filter((z) => zSt(z) === 2);
    const auto = !!num(W.ga.auto), rain = !!num(W.ga.rain), skip = !!num(W.ga.rainSkip) && rain;
    const flow = num(W.ga.flow), master = !!num(W.ga.master), leak = !!num(W.ga.leak);
    let dry = 0;
    W.zones.forEach((z) => {
      const st = zSt(z), m = num(z.moist), isDry = zDry(z), left = num(z.left);
      if (isDry) dry++;
      if (st === 1) { if (!UW.tot[z.id] || left > UW.tot[z.id]) UW.tot[z.id] = left; } else UW.tot[z.id] = 0;
      const frac = st === 1 && UW.tot[z.id] ? left / UW.tot[z.id] : 0;
      const txt = st === 1 ? mmss(left) : st === 2 ? "QUEUED" : isDry ? `DRY · ${m.toFixed(0)} %` : `${m.toFixed(0)} %`;
      // plan
      const u = UW.z[z.id];
      if (u) {
        u.g.classList.toggle("run", st === 1);
        u.g.classList.toggle("que", st === 2);
        u.g.classList.toggle("dry", !st && isDry);
        u.shapes.forEach((n) => { n.classList.toggle("run", st === 1); n.classList.toggle("dry", !st && isDry); });
        u.l.textContent = txt;
        u.rg.setAttribute("stroke-dasharray", `${(frac * 2 * Math.PI * 31).toFixed(1)} 999`);
      }
      // panel row
      const r = UW.rows[z.id], b = r.querySelector("[data-zv]"), btn = r.querySelector("[data-zb]");
      r.classList.toggle("run", st === 1);
      b.textContent = st === 1 ? mmss(left) + " left" : st === 2 ? "queued" : m.toFixed(0) + " %";
      b.className = st ? "on" : isDry ? "warn" : "";
      btn.textContent = st === 1 ? "STOP" : st === 2 ? "CANCEL" : "RUN";
      btn.classList.toggle("stop", !!st);
      // list card
      const c = UW.cards[z.id], q = (s) => c.querySelector(s);
      c.classList.toggle("run", st === 1);
      c.classList.toggle("que", st === 2);
      c.classList.toggle("dry", isDry);
      q("[data-cm]").innerHTML = `${m.toFixed(0)}<small>%</small>`;
      q("[data-cb]").style.width = Math.min(100, (m / 60) * 100).toFixed(0) + "%";
      q("[data-cl]").textContent = lastRun[z.id];
      q("[data-cs]").textContent = st === 1 ? `RUNNING · ${mmss(left)}` : st === 2 ? "QUEUED" : isDry ? "DRY · NEEDS WATER" : "IDLE";
      q("[data-cf]").style.width = (st === 1 ? (1 - frac) * 100 : 0).toFixed(1) + "%";
      const cb = q("[data-cr]");
      cb.textContent = st === 1 ? "STOP" : st === 2 ? "CANCEL" : `RUN ${z.min} MIN`;
      cb.classList.toggle("stop", !!st);
      // manifold
      UW.lsvg.querySelector(`[data-zf="${z.id}"]`).classList.toggle("off", st !== 1);
      UW.lsvg.querySelector(`[data-zv="${z.id}"]`).classList.toggle("on", st === 1);
    });
    UW.zl.querySelector("[data-zc]").textContent = dry ? `${dry} DRY` : `${W.zones.length} ZONES`;
    UW.zl.querySelector("[data-zc]").className = dry ? "warn" : "";

    // now
    const N = UW.now, nq = (s) => N.querySelector(s), ns = nq("[data-ns]");
    if (run) {
      const left = num(run.left), tot = UW.tot[run.id] || left;
      ns.textContent = "RUNNING"; ns.className = "on";
      nq("[data-nn]").textContent = mmss(left);
      nq("[data-nl]").textContent = `${run.name.toUpperCase()} · LEFT`;
      nq("[data-nf]").style.width = (tot ? (1 - left / tot) * 100 : 0).toFixed(1) + "%";
      nq("[data-nq]").textContent = queue.length ? `Next: ${queue.map((z) => z.name).join(", ")}` : "No zones waiting";
    } else {
      ns.textContent = skip && auto ? "RAIN SKIP" : auto ? "IDLE" : "AUTO OFF";
      ns.className = skip && auto ? "rain" : "";
      nq("[data-nn]").textContent = auto ? W.program.start : "—";
      nq("[data-nl]").textContent = auto ? (skip ? "NEXT PROGRAM SKIPPED · RAIN" : `NEXT PROGRAM · ${nextProgram()}`) : "PROGRAM OFF · MANUAL ONLY";
      nq("[data-nf]").style.width = "0%";
      nq("[data-nq]").textContent = `Program ≈ ${progMin()} min · ${W.zones.length} zones`;
    }
    nq("[data-stopall]").style.visibility = run || queue.length ? "" : "hidden";

    // program
    const P2 = UW.prog, ps = P2.querySelector("[data-ps]");
    ps.textContent = auto ? (skip ? "RAIN SKIP" : "AUTO") : "OFF";
    ps.className = auto ? (skip ? "rain" : "on") : "";
    P2.querySelector("[data-auto]").classList.toggle("on", auto);
    P2.querySelector("[data-rs]").classList.toggle("on", !!num(W.ga.rainSkip));
    if (pendSeason != null && num(W.ga.season) === pendSeason) pendSeason = null;
    P2.querySelector("[data-sv]").textContent = (pendSeason != null ? pendSeason : num(W.ga.season) || 100) + " %";
    const rn = P2.querySelector("[data-rn]");
    rn.textContent = rain ? "RAIN" : `DRY · ${W.forecast}`;
    rn.className = rain ? "warn" : "dim";

    // water
    nWater(UW.wat.querySelector("[data-wt]"), num(W.ga.today));
    const wm = UW.wat.querySelector("[data-wm]");
    wm.textContent = master ? `OPEN · ${flow.toFixed(0)} l/min` : "CLOSED";
    wm.className = master ? "" : "dim";
    const wk = UW.wat.querySelector("[data-wk]");
    wk.textContent = leak ? "LEAK · MASTER CLOSED" : "OK";
    wk.className = leak ? "warn" : "";

    // manifold nodes
    const nd = (id) => UW.lsvg.querySelector(`[data-nd="${id}"]`), setN = (id, v, s) => { nd(id).querySelector("[data-v]").textContent = v; nd(id).querySelector("[data-s]").textContent = s; };
    nd("main").classList.toggle("on", flow > 0);
    setN("main", `${flow.toFixed(0)} L/MIN`, `TODAY ${Math.round(num(W.ga.today)).toLocaleString("en-US").replace(/,/g, " ")} L`);
    nd("master").classList.toggle("on", master);
    nd("master").classList.toggle("warn", leak);
    setN("master", leak ? "CLOSED" : master ? "OPEN" : "CLOSED", leak ? "LEAK" : "LEAK CHECK OK");
    nd("filter").classList.toggle("on", flow > 0);
    setN("filter", "OK", "DISC · 130 µM");
    nd("prog").classList.toggle("on", auto && !skip);
    setN("prog", auto ? W.program.start : "OFF", auto ? (skip ? "SKIPPED · RAIN" : `NEXT · ${nextProgram()}`) : "MANUAL ONLY");
    nd("rain").classList.toggle("rain", rain);
    setN("rain", rain ? "RAIN" : "DRY", `FORECAST ${W.forecast}`);
    UW.lsvg.querySelectorAll("[data-mf]").forEach((p) => p.classList.toggle("off", !(flow > 0)));
    renderWPop();
  }
  function nWater(e, l) { e.innerHTML = `${Math.round(l).toLocaleString("en-US").replace(/,/g, " ")}<small>L</small>`; }

  // leak -> alarm in ALARMS
  function leakAlarm() {
    const AL = BMS.ALARMS;
    if (!AL || !AL.raise) return;
    if (num(W.ga.leak)) AL.raise({ id: "irr_leak", sev: "alarm", sys: "technical", text: "Irrigation leak · master valve closed", place: "Garden · irrigation" });
    else AL.resolve("irr_leak");
  }

  function bindWater() {
    const all = [...Object.values(W.ga), ...W.zones.flatMap((z) => [z.sts, z.left, z.moist])];
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderWater(); }); };
    all.forEach((ga) => BMS.listen(ga, later));
    BMS.listen(W.ga.leak, leakAlarm);
    setInterval(later, 30000); // next program day / clock
    renderWater();
    leakAlarm();
  }

  // ----- demo simulator: irrigation controller (stand only) --------------------
  // one zone at a time, the others wait in a queue; minutes written to "run" start / restart,
  // 0 stops (the next queued zone starts). Counts water and raises the soil moisture.
  const WS = { cur: null, queue: [], t0: 0, k: 0 };
  function simWaterInit() {
    const S = window.SIM, D = W.demo;
    const init = (ga, v) => { if (S.values[ga] == null) S.set(ga, v); };
    init(W.ga.auto, 1); init(W.ga.rainSkip, 1); init(W.ga.rain, 0); init(W.ga.season, D.season);
    init(W.ga.today, D.today); init(W.ga.leak, 0); init(W.ga.stopAll, 0);
    W.zones.forEach((z) => { init(z.moist, D.moist[z.id]); init(z.sts, 0); init(z.left, 0); });
    const z = D.run && W.zones.find((x) => x.id === D.run.id);
    if (z && !num(z.sts)) wsStart(z, D.run.left, D.run.min);
    wsMaster();
  }
  function wsStart(z, left, minutes) {
    const S = window.SIM;
    WS.cur = z;
    WS.t0 = Date.now() - (minutes * 60 - left) * 1000;
    S.set(z.left, left);
    S.set(z.sts, 1);
  }
  function wsFinish() {
    const S = window.SIM, z = WS.cur;
    if (!z) return;
    const ran = Math.max(1, Math.round((Date.now() - WS.t0) / 60000));
    lastRun[z.id] = `TODAY ${hhmm(new Date(WS.t0))} · ${ran} min`;
    WS.cur = null;
    S.set(z.left, 0);
    S.set(z.sts, 0);
    const n = WS.queue.shift();
    if (n) wsStart(n.z, n.min * 60, n.min);
    wsMaster();
  }
  function wsMaster() {
    const S = window.SIM, set = (ga, v) => { if (S.values[ga] !== v) S.set(ga, v); };
    const open = !!WS.cur && !num(W.ga.leak);
    set(W.ga.master, open ? 1 : 0);
    set(W.ga.flow, open ? +(WS.cur.flow + (Math.random() - 0.5) * 0.8).toFixed(1) : 0);
  }
  function simulateWater() {
    const S = window.SIM;
    W.zones.forEach((z) => BMS.listen(z.run, (v) => {
      const m = +v || 0;
      if (m > 0) {
        if (WS.cur === z) { S.set(z.left, m * 60); WS.t0 = Date.now(); UW.tot[z.id] = 0; }
        else if (!WS.cur) wsStart(z, m * 60, m);
        else if (!WS.queue.some((q) => q.z === z)) { WS.queue.push({ z, min: m }); S.set(z.sts, 2); }
      } else if (WS.cur === z) wsFinish();
      else if (WS.queue.some((q) => q.z === z)) { WS.queue = WS.queue.filter((q) => q.z !== z); S.set(z.sts, 0); }
      wsMaster();
    }));
    BMS.listen(W.ga.stopAll, (v) => {
      if (!+v) return;
      WS.queue.forEach((q) => S.set(q.z.sts, 0));
      WS.queue = [];
      wsFinish();
      S.set(W.ga.stopAll, 0);
    });
    BMS.listen(W.ga.leak, () => setTimeout(wsMaster, 0));
    setInterval(() => {
      const z = WS.cur;
      if (z) {
        const left = num(z.left) - 1;
        S.set(W.ga.today, +(num(W.ga.today) + num(W.ga.flow) / 60).toFixed(1));
        if (left <= 0) wsFinish();
        else S.set(z.left, left);
      }
      if (++WS.k % 5 === 0) W.zones.forEach((x) => S.set(x.moist, +Math.max(5, Math.min(60, num(x.moist) + (x === WS.cur ? 0.25 : -0.01))).toFixed(2)));
      wsMaster();
    }, 1000);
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
      else if (pg.id === "WATER") buildWater(host, pg);
      else buildSoon(host, pg);
    });
    if (UW.p) {
      if (window.SIM) simWaterInit();
      bindWater();
      if (window.SIM) simulateWater();
    }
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
