"use strict";
// =====================================================================
// POWER v1 — page POWER of the TECHNICAL tab (plan 74, last sub-tab); loaded by index.html
//   v1.2: renamed SYSTEM -> POWER (file system_v1.js -> power_v1.js, BMS.SYSTEM -> BMS.POWER).
//   v1.1: only the power metering, centred on the page (no side panel): KNX bus, LogicMachine,
//         system status, gateways, UPS and network were dropped.
//   - MAIN BOARD: site power, 3 × 400 V, frequency, energy today; one block per phase L1 / L2 / L3
//     (power, current against the main fuse, voltage, power factor, THD, kWh today)
//   - PHASE LOAD last 24 h (TRENDS-style chart: dot legend with the values now, hover = one line,
//     cursor line + glass tooltip)
//   - CIRCUITS: sub-meters of the main board (phase, share of the site power, kW now, kWh today)
// Needs bms_demo_v12.js and technical_v8.js (loaded before this file).
// DEMO: static values from SY.demo; energy numbers = the shared demo model (ENERGY page).
// On LM: the energy meter (Modbus) is read by a Lua script and written to the groups below.
// =====================================================================
(function () {
  const BMS = window.BMS;
  if (!BMS || !BMS.TECHNICAL) return;
  const T = BMS.THEME;
  const AMBER = "#ffa93c";


  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const SY = (BMS.POWER = {
    page: { id: "POWER", name: "POWER", plan: 74 }, // last TECHNICAL sub-tab
    supply: "3 × 400 V · TN-S", // text under the site power
    // page box (1920 × 1080 plan): w × h of all cards, centred; h1 = MAIN BOARD height; top / bottom = free
    // space under the sub-tabs and above the logo
    box: { w: 1560, h: 760, h1: 300, gap: 20, top: 150, bottom: 1030 },
    fuse: 40, // main fuse per phase (A) = 100 % of the current bars
    // main energy meter (Modbus RTU -> Lua -> groups)
    meter: {
      kw: "15/1/1",       // site power now kW (all phases)
      hz: "15/1/2",       // frequency Hz
      usedDay: "15/1/3",  // consumed today kWh
      importDay: "15/1/4",// from the grid today kWh
      exportDay: "15/1/5",// to the grid today kWh
      peak: "15/1/6",     // peak today kW
    },
    // phases: colour = the shared chart palette (L1 green, L2 teal, L3 amber)
    phases: [
      { id: "L1", color: T.accent, v: "15/2/1", a: "15/2/2", kw: "15/2/3", pf: "15/2/4", thd: "15/2/5", day: "15/2/6" },
      { id: "L2", color: "rgb(56,220,210)", v: "15/2/11", a: "15/2/12", kw: "15/2/13", pf: "15/2/14", thd: "15/2/15", day: "15/2/16" },
      { id: "L3", color: "#FFB070", v: "15/2/21", a: "15/2/22", kw: "15/2/23", pf: "15/2/24", thd: "15/2/25", day: "15/2/26" },
    ],
    // sub-meters of the main board: ph = phase(s), go = plan opened by a click (optional)
    circuits: [
      { id: "ev", name: "EV charger", ph: "L1", kw: "15/3/1", day: "15/3/2", go: 30 },
      { id: "hp", name: "Heat pump", ph: "L1 L2 L3", kw: "15/3/3", day: "15/3/4", go: 71 },
      { id: "pool", name: "Pool pump", ph: "L2", kw: "15/3/5", day: "15/3/6", go: 70 },
      { id: "sockets", name: "Sockets · IT", ph: "L3", kw: "15/3/7", day: "15/3/8" },
      { id: "kitchen", name: "Kitchen", ph: "L2", kw: "15/3/9", day: "15/3/10" },
      { id: "light", name: "Lighting", ph: "L3", kw: "15/3/11", day: "15/3/12", go: 10 },
      { id: "ahu", name: "AHU", ph: "L1 L2 L3", kw: "15/3/13", day: "15/3/14", go: 73 },
    ],
    // stand with demo_model_v1.js: the meter shows the ENERGY page numbers (consumption = home + EV,
    // energy since midnight); EV on evPhase, home load split over the phases; circuits = EV + home shares
    model: { evPhase: "L1", evCircuit: "ev", split: { L1: 0.34, L2: 0.36, L3: 0.3 },
      share: { hp: 0.24, pool: 0.2, sockets: 0.18, kitchen: 0.12, light: 0.1, ahu: 0.07 } },
    // demo values (stand only, static). With demo_model_v1.js the meter / phases / circuits are
    // replaced by the model numbers (see model above)
    demo: {
      meter: { kw: 5.6, hz: 50.01, usedDay: 31.8, importDay: 9.6, exportDay: 6.2, peak: 9.4 },
      phases: { L1: [230.8, 15.3, 3.42, 0.97, 2.1, 15.2], L2: [231.6, 5.1, 1.12, 0.95, 3.4, 8.3], L3: [229.9, 4.9, 1.06, 0.94, 3.9, 8.3] }, // V A kW PF THD kWh
      circuits: { ev: [3.0, 9.8], hp: [0.95, 4.6], pool: [0.55, 3.1], sockets: [0.42, 6.1], kitchen: [0.31, 2.9], light: [0.18, 1.6], ahu: [0.09, 1.3] },
    },
  });
  const ST = BMS.TECHNICAL;

  // add the page as the LAST TECHNICAL sub-tab (the core builds the tabs on DOMContentLoaded)
  const sec = BMS.NAV.sections.find((s) => s.id === "technical");
  if (sec && !sec.floors.some((f) => f.plan === SY.page.plan)) sec.floors.push({ ...SY.page });

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const num = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? 0 : +x; };
  const fx = (x, d) => (+x).toFixed(d);
  const pct = (x) => Math.max(0, Math.min(100, x));

  // stand: demo values from the shared demo model (= ENERGY / TRENDS), else SY.demo as written
  function fromModel() {
    const M = window.BMS_DEMO, D = SY.demo, md = SY.model;
    if (!M || !M.sum || !md) return;
    const a = M.today().getTime(), b = Date.now(), home = M.at("home"), ev = M.at("ev");
    const hD = M.sum("home", a, b), eD = M.sum("ev", a, b);
    let peak = 0;
    for (let t = a; t < b; t += 300000) peak = Math.max(peak, M.valueAt("cons", t));
    Object.assign(D.meter, { kw: home + ev, usedDay: M.sum("cons", a, b), importDay: M.sum("import", a, b), exportDay: M.sum("export", a, b), peak });
    SY.phases.forEach((p) => {
      const k = md.split[p.id] || 0, e = p.id === md.evPhase, d = D.phases[p.id];
      d[2] = home * k + (e ? ev : 0);
      d[1] = (d[2] * 1000) / (d[0] * d[3]); // A = W / (V · PF)
      d[5] = hD * k + (e ? eD : 0);
    });
    SY.circuits.forEach((c) => {
      const d = D.circuits[c.id];
      if (c.id === md.evCircuit) { d[0] = ev; d[1] = eD; }
      else if (md.share[c.id] != null) { d[0] = home * md.share[c.id]; d[1] = hD * md.share[c.id]; }
    });
  }
  // stand: demo values into the simulator (only groups nobody has set yet)
  function simInit() {
    fromModel();
    const S = window.SIM, D = SY.demo, put = (ga, v) => { if (ga && S.values[ga] == null) S.values[ga] = v; };
    Object.keys(SY.meter).forEach((k) => put(SY.meter[k], D.meter[k]));
    SY.phases.forEach((p) => ["v", "a", "kw", "pf", "thd", "day"].forEach((k, i) => put(p[k], D.phases[p.id][i])));
    SY.circuits.forEach((c) => { put(c.kw, D.circuits[c.id][0]); put(c.day, D.circuits[c.id][1]); });
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.id = "sy-css";
    s.textContent = `
.sy, .sy * { box-sizing:border-box; }
.sy { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; z-index:5; }
.sy.bms-card { padding:16px 20px; display:flex; flex-direction:column; }
.sy h4 { margin:0 0 12px; font-size:12px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.sy h4 em { font-style:normal; font-size:11px; letter-spacing:.1em; color:${T.dim}; }
.sy u { text-decoration:none; }
/* main board: total + 3 phases */
.sy-main { display:grid; grid-template-columns:330px repeat(3, 1fr); flex:1; min-height:0; }
.sy-main > div { padding:0 22px; border-left:1px solid ${T.line}; display:flex; flex-direction:column; }
.sy-main > div:first-child { padding-left:0; border-left:none; }
.sy-main small { font-size:11px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; align-items:center; gap:8px; }
.sy-main small i { width:8px; height:8px; border-radius:50%; }
.sy-big { margin:6px 0 2px; font-size:46px; font-weight:300; line-height:1.05; font-variant-numeric:tabular-nums; white-space:nowrap; }
.sy-big u { font-size:17px; font-weight:500; color:${T.dim}; margin-left:6px; }
.sy-ph .sy-big { font-size:36px; }
.sy-sub { font-size:12px; color:${T.dim}; letter-spacing:.04em; white-space:nowrap; }
.sy-rows { margin-top:auto; }
.sy-r { display:flex; align-items:center; min-height:28px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; white-space:nowrap; }
.sy-r span { flex:1; }
.sy-r b { font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.sy-r b.warn { color:${AMBER}; }
.sy-r b.ok { color:${T.accent}; }
.sy-r b u { font-weight:500; color:${T.dim}; margin-left:3px; }
/* current against the main fuse */
.sy-bar { position:relative; height:6px; margin:14px 0 6px; border-radius:3px; background:rgba(255,255,255,.08); }
.sy-bar i { position:absolute; left:0; top:0; bottom:0; border-radius:3px; }
.sy-bar s { position:absolute; top:-3px; bottom:-3px; width:1px; background:rgba(255,255,255,.35); }
.sy-bl { display:flex; justify-content:space-between; font-size:11px; color:${T.dim}; font-variant-numeric:tabular-nums; margin-bottom:8px; }
.sy-bl b { color:${T.text}; font-weight:600; }
/* phase load chart (= AHU / IRRIGATION trend widget) */
.sy-plt { position:relative; flex:1; min-height:0; }
.sy-ch svg { display:block; width:100%; height:auto; overflow:visible; font-family:${T.font}; }
.sy-ch .gl { stroke:rgba(255,255,255,.06); stroke-width:1; }
.sy-ch .gv { stroke:rgba(255,255,255,.04); stroke-width:1; }
.sy-ch .now { stroke:rgba(255,255,255,.3); stroke-width:1; stroke-dasharray:3 4; }
.sy-ch .ax { font-size:10px; fill:${T.dim}; font-variant-numeric:tabular-nums; }
.sy-ch .ln { fill:none; stroke-width:2; stroke-linejoin:round; transition:opacity .2s; }
.sy-ch.hl .ln { opacity:.2; }
.sy-ch.hl .ln.sel { opacity:1; }
.sy-ch .hit { fill:transparent; cursor:crosshair; }
.sy-ch .cross { stroke:rgba(255,255,255,.35); stroke-width:1; pointer-events:none; }
.sy-tip { position:absolute; top:4px; z-index:3; display:none; pointer-events:none; padding:8px 12px; border-radius:12px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; font-size:11px; white-space:nowrap; }
.sy-tip small { display:block; margin-bottom:4px; font-size:10px; font-weight:600; letter-spacing:.18em; color:${T.dim}; }
.sy-tip div { display:flex; align-items:center; gap:7px; line-height:1.7; color:#c9cfdb; }
.sy-tip i { width:8px; height:8px; border-radius:50%; flex:none; }
.sy-tip b { margin-left:auto; padding-left:14px; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.sy-sl { display:flex; gap:22px; margin-top:8px; }
.sy-sl > div { display:flex; align-items:center; gap:8px; min-height:24px; font-size:12px; color:#c9cfdb; border-radius:6px; padding:0 6px; cursor:default; }
.sy-sl > div.sel { background:rgba(255,255,255,.05); }
.sy-sl i { flex:none; width:8px; height:8px; border-radius:50%; }
.sy-sl b { font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
/* circuits */
.sy-cr { display:grid; grid-template-columns:1fr 90px 200px 80px 90px; align-items:center; gap:16px; min-height:44px; border-top:1px solid ${T.line}; font-size:12px; color:#c9cfdb; white-space:nowrap; }
.sy-cr.hd { min-height:22px; border-top:none; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.sy-cr.go { cursor:pointer; }
.sy-cr.go:hover { background:rgba(255,255,255,.03); }
.sy-cr.go span::after { content:" →"; color:${T.dim}; opacity:0; transition:opacity .2s; }
.sy-cr.go:hover span::after { opacity:1; }
.sy-cr em { font-style:normal; display:flex; gap:4px; }
.sy-cr em i { font-style:normal; font-size:10px; font-weight:600; letter-spacing:.06em; padding:1px 5px; border-radius:6px; border:1px solid currentColor; line-height:14px; }
.sy-cr .br { height:4px; border-radius:2px; background:rgba(255,255,255,.08); overflow:hidden; }
.sy-cr .br div { height:100%; border-radius:2px; background:${T.text}; opacity:.75; }
.sy-cr b { text-align:right; font-weight:600; color:${T.text}; font-variant-numeric:tabular-nums; }
.sy-cr b u { font-weight:500; color:${T.dim}; margin-left:3px; }
.sy-cr.hd b { font-weight:600; color:${T.dim}; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // BUILD
  // -------------------------------------------------------------------
  const U = {};
  const at = (e, x, y, w, h) => { Object.assign(e.style, { left: x + "px", top: y + "px", width: w + "px", height: h + "px" }); return e; };

  function build(host) {
    // v1.1: no side panel - the cards are centred on the page (box = SY.box: w × h, centred
    // horizontally, vertically in the free space under the sub-tabs)
    const B = SY.box, G = B.gap, H1 = B.h1, H2 = B.h - H1 - G;
    const L = { x: Math.round((1920 - B.w) / 2), y: Math.round(B.top + (B.bottom - B.top - B.h) / 2), w: B.w };
    const W2 = Math.round((L.w - G) / 2);
    // chart viewBox = the inside of its card (1:1): card padding 20 / 16, title 26, legend 40
    Object.assign(CH, { w: W2 - 40, h: H2 - 32 - 26 - 40 });
    Object.assign(CH, { x1: CH.w - 8, y1: CH.h - 24 });

    // 1. main board
    const m = at(el("div", "sy bms-card", host), L.x, L.y, L.w, H1);
    m.innerHTML = `<h4>MAIN BOARD <em data-sup></em></h4><div class="sy-main">
      <div><small>SITE POWER</small><div class="sy-big" data-tot></div><div class="sy-sub" data-hz></div>
        <div class="sy-rows" data-totr></div></div>
      ${SY.phases.map((p) => `<div class="sy-ph" data-ph="${p.id}"><small><i style="background:${p.color};box-shadow:0 0 8px ${p.color}"></i>${p.id}</small>
        <div class="sy-big" data-kw></div>
        <div class="sy-bar"><i data-bar style="background:${p.color};box-shadow:0 0 8px ${p.color}"></i><s style="left:80%"></s></div>
        <div class="sy-bl"><span><b data-a></b> A</span><span>FUSE ${SY.fuse} A</span></div>
        <div class="sy-rows" data-rows></div></div>`).join("")}
    </div>`;
    U.main = m;

    // 2a. phase load chart
    const c = at(el("div", "sy bms-card sy-ch", host), L.x, L.y + H1 + G, W2, H2);
    U.chart = c;
    buildChart(c);

    // 2b. circuits
    const cr = at(el("div", "sy bms-card", host), L.x + W2 + G, L.y + H1 + G, L.w - W2 - G, H2);
    cr.innerHTML = `<h4>CIRCUITS <em>SUB-METERS · MAIN BOARD</em></h4>
      <div class="sy-cr hd"><span>CIRCUIT</span><em>PHASE</em><span>SHARE</span><b>NOW</b><b>TODAY</b></div>` +
      SY.circuits.map((x) => `<div class="sy-cr${x.go ? " go" : ""}" data-cr="${x.id}"><span>${x.name}</span>
        <em>${x.ph.split(" ").map((p) => `<i style="color:${(SY.phases.find((q) => q.id === p) || {}).color}">${p}</i>`).join("")}</em>
        <div class="br"><div data-sh></div></div><b data-kw></b><b data-d></b></div>`).join("");
    cr.querySelectorAll("[data-cr]").forEach((r) => {
      const x = SY.circuits.find((q) => q.id === r.dataset.cr);
      if (x.go) r.onclick = () => BMS.go(x.go);
    });
    U.circ = cr;

  }

  // phase load, last 24 h (demo history, every 10 min, ends on the live values)
  const CH = { w: 528, h: 212, x0: 30, x1: 520, y0: 8, y1: 188 }; // viewBox = the card inside (1:1)
  const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5; };
  const bump = (h, a, b) => (h >= a && h < b ? 1 : 0);
  function chartData() {
    const N = 144, now = Date.now(), r = rng(Math.floor(now / 86400000) + 7), out = { t: [], L1: [], L2: [], L3: [] };
    const M = window.BMS_DEMO, md = SY.model;
    for (let i = 0; i <= N; i++) {
      const t = now - (N - i) * 600000, d = new Date(t), h = d.getHours() + d.getMinutes() / 60;
      out.t.push(d);
      if (M && M.valueAt && md) { // stand: the shared demo model (= ENERGY), home load split + EV on its phase
        const home = M.valueAt("home", t), ev = M.valueAt("ev", t);
        SY.phases.forEach((p) => out[p.id].push(home * (md.split[p.id] || 0) + (p.id === md.evPhase ? ev : 0) + r() * 0.06));
        continue;
      }
      // no model: base load, morning / evening peaks, heat pump at night (all phases), pool pump on L2
      const hp = 0.32 * (bump(h, 2, 4) + bump(h, 13, 14.5)), base = 0.25 + 0.45 * bump(h, 6.5, 8.5) + 0.6 * bump(h, 18, 22.5);
      out.L1.push(Math.max(0.1, base + hp + r() * 0.12));
      out.L2.push(Math.max(0.1, base * 0.9 + hp + 0.55 * (bump(h, 8, 12) + bump(h, 15, 20)) + r() * 0.12));
      out.L3.push(Math.max(0.1, base * 0.8 + hp + 0.35 + r() * 0.1));
    }
    // end on the live values
    SY.phases.forEach((p) => {
      const a = out[p.id], dv = num(p.kw) - a[N];
      for (let k = 0; k < 12; k++) a[N - k] += dv * (1 - k / 12);
    });
    return out;
  }
  function chartSvg(d) {
    const n = d.t.length - 1, max = Math.max(...d.L1, ...d.L2, ...d.L3);
    const step = max > 6 ? 2 : 1, hi = Math.ceil(max / step) * step;
    const X = (i) => CH.x0 + (i / n) * (CH.x1 - CH.x0), Y = (v) => CH.y1 - (v / hi) * (CH.y1 - CH.y0);
    let g = "";
    for (let v = 0; v <= hi + 1e-9; v += step) g += `<line class="gl" x1="${CH.x0}" x2="${CH.x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="ax" x="${CH.x0 - 7}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${v}</text>`;
    d.t.forEach((t, i) => { if (i < n - 9 && t.getMinutes() === 0 && t.getHours() % 4 === 0) g += `<line class="gv" x1="${X(i).toFixed(1)}" x2="${X(i).toFixed(1)}" y1="${CH.y0}" y2="${CH.y1}"/><text class="ax" x="${X(i).toFixed(1)}" y="${CH.h - 6}" text-anchor="middle">${hhmm(t)}</text>`; });
    g += `<line class="now" x1="${X(n)}" x2="${X(n)}" y1="${CH.y0}" y2="${CH.y1}"/><text class="ax" x="${X(n)}" y="${CH.h - 6}" text-anchor="end">NOW</text>`;
    SY.phases.slice().reverse().forEach((p) => {
      g += `<path class="ln" data-ln="${p.id}" d="M${d[p.id].map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join("L")}" style="stroke:${p.color};filter:drop-shadow(0 0 4px ${p.color})"/>`;
    });
    CH.X = X; CH.n = n;
    return g;
  }
  function buildChart(card) {
    U.cd = chartData();
    card.innerHTML = `<h4>PHASE LOAD <em>LAST 24 H · kW</em></h4>
      <div class="sy-plt"><svg viewBox="0 0 ${CH.w} ${CH.h}">${chartSvg(U.cd)}
        <line class="cross" y1="${CH.y0}" y2="${CH.y1}" style="display:none"/>
        <rect class="hit" x="${CH.x0}" y="0" width="${CH.x1 - CH.x0}" height="${CH.h}"/></svg><div class="sy-tip"></div></div>
      <div class="sy-sl">${SY.phases.map((p) => `<div data-sl="${p.id}"><i style="background:${p.color}"></i><span>${p.id}</span><b data-slv></b></div>`).join("")}</div>`;
    const svg = card.querySelector("svg"), cross = svg.querySelector(".cross"), tip = card.querySelector(".sy-tip");
    SY.phases.forEach((p) => {
      const r = card.querySelector(`[data-sl="${p.id}"]`), ln = svg.querySelector(`[data-ln="${p.id}"]`);
      r.addEventListener("mouseenter", () => { card.classList.add("hl"); ln.classList.add("sel"); r.classList.add("sel"); });
      r.addEventListener("mouseleave", () => { card.classList.remove("hl"); ln.classList.remove("sel"); r.classList.remove("sel"); });
    });
    svg.addEventListener("mousemove", (e) => {
      const rc = svg.getBoundingClientRect(), d = U.cd;
      const cx = Math.max(CH.x0, Math.min(CH.x1, ((e.clientX - rc.left) / rc.width) * CH.w));
      const i = Math.round(((cx - CH.x0) / (CH.x1 - CH.x0)) * CH.n), x = CH.X(i).toFixed(1);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.style.display = "";
      tip.innerHTML = `<small>${i === CH.n ? "NOW" : hhmm(d.t[i])}</small>` +
        SY.phases.map((p) => `<div><i style="background:${p.color}"></i>${p.id}<b>${fx(d[p.id][i], 2)} kW</b></div>`).join("");
      tip.style.display = "block";
      const px = CH.X(i) * (svg.clientWidth / CH.w);
      tip.style.left = (px > svg.clientWidth / 2 ? px - tip.offsetWidth - 12 : px + 12) + "px";
    });
    svg.addEventListener("mouseleave", () => { tip.style.display = "none"; cross.style.display = "none"; });
  }

  // -------------------------------------------------------------------
  // RENDER
  // -------------------------------------------------------------------
  const row = (n, v, cls) => `<div class="sy-r"><span>${n}</span><b${cls ? ` class="${cls}"` : ""}>${v}</b></div>`;
  function render() {
    const M = SY.meter, tot = num(M.kw);
    // main board
    U.main.querySelector("[data-sup]").textContent = SY.supply;
    U.main.querySelector("[data-tot]").innerHTML = `${fx(tot, 2)}<u>kW</u>`;
    U.main.querySelector("[data-hz]").textContent = `${fx(num(M.hz), 2)} Hz · main fuse 3 × ${SY.fuse} A`;
    U.main.querySelector("[data-totr]").innerHTML =
      row("Consumed today", `${fx(num(M.usedDay), 1)}<u>kWh</u>`) + row("From grid", `${fx(num(M.importDay), 1)}<u>kWh</u>`) +
      row("To grid", `${fx(num(M.exportDay), 1)}<u>kWh</u>`) + row("Peak today", `${fx(num(M.peak), 1)}<u>kW</u>`);
    SY.phases.forEach((p) => {
      const c = U.main.querySelector(`[data-ph="${p.id}"]`), a = num(p.a), k = (100 * a) / SY.fuse;
      c.querySelector("[data-kw]").innerHTML = `${fx(num(p.kw), 2)}<u>kW</u>`;
      c.querySelector("[data-bar]").style.width = pct(k) + "%";
      c.querySelector("[data-a]").textContent = fx(a, 1);
      c.querySelector("[data-rows]").innerHTML = row("Voltage", `${fx(num(p.v), 1)}<u>V</u>`) + row("Power factor", fx(num(p.pf), 2)) +
        row("THD", `${fx(num(p.thd), 1)}<u>%</u>`, num(p.thd) > 8 ? "warn" : "") + row("Today", `${fx(num(p.day), 1)}<u>kWh</u>`);
    });
    // chart legend = values now
    SY.phases.forEach((p) => (U.chart.querySelector(`[data-sl="${p.id}"] [data-slv]`).textContent = `${fx(num(p.kw), 2)} kW`));
    // circuits: share of the site power
    SY.circuits.forEach((x) => {
      const r = U.circ.querySelector(`[data-cr="${x.id}"]`), kw = num(x.kw);
      r.querySelector("[data-sh]").style.width = pct(tot ? (100 * kw) / tot : 0) + "%";
      r.querySelector("[data-kw]").innerHTML = `${fx(kw, 2)}<u>kW</u>`;
      r.querySelector("[data-d]").innerHTML = `${fx(num(x.day), 1)}<u>kWh</u>`;
    });
  }
  let rt = 0;
  const renderSoon = () => { if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 50); };

  function groups() {
    const g = [...Object.values(SY.meter)];
    SY.phases.forEach((p) => g.push(p.v, p.a, p.kw, p.pf, p.thd, p.day));
    SY.circuits.forEach((c) => g.push(c.kw, c.day));
    return g;
  }

  function init() {
    const host = BMS.planEl(SY.page.plan);
    if (!host || host.querySelector(".sy")) return;
    css();
    if (window.SIM) simInit();
    build(host);
    groups().forEach((ga) => BMS.listen(ga, renderSoon));
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
