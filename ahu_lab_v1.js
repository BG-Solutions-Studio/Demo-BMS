"use strict";
// =====================================================================
// AHU LAB v1 — variants of the VENTILATION page (copy of ahu_v1.js, for choosing; NOT in index.html)
//   ?ahu=A solid chevrons + renders · B solid chevrons + drawn SVG parts · C outline chevrons + SVG
//   · D groups of 4 fading chevrons + SVG. Loaded only by ahu_lab_v1.html (variants page ahu_lab_variants_v1.html).
//   Scheme "CLASSIC": dark ducts with running chevrons, plate heat
//   exchanger in the middle, top deck extract -> exhaust straight through it, bottom deck outdoor
//   -> filter -> exchanger branch (its damper) or the bypass under it -> heater -> supply fan.
//   Parts = the 3D renders from technical/img/ahu (made light by tools/ahu_images_v1.ps1: PNG
//   140-220 px, the GIF animations turned into frame strips played with CSS steps()).
//   Right panel = the same cards as the other TECHNICAL pages (mode, supply temperature gauge,
//   air, heat recovery + bypass, filters, alarms with the lamp renders).
// Needs bms_demo_v12.js and technical_v8.js (loaded before this file). Optional: climate_v27.js (gauge).
// DEMO: static values from AH.demo; only what the user switches changes (mode, level, bypass, setpoint).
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
      mode: "14/1/1",      // 0 OFF / 1 AUTO / 2 MANUAL (write + status in the demo)
      level: "14/1/2",     // manual fan level 1 LOW / 2 MEDIUM / 3 HIGH
      supFan: "14/2/1",    // supply fan %
      extFan: "14/2/2",    // extract fan %
      supPa: "14/2/3",     // supply duct pressure Pa
      extPa: "14/2/4",     // extract duct pressure Pa
      tOut: "14/3/1",      // outdoor air °C
      tSup: "14/3/2",      // supply air °C
      tExt: "14/3/3",      // extract air °C (from the house)
      tExh: "14/3/4",      // exhaust air °C (out)
      set: "14/3/10",      // supply temperature setpoint °C
      bypassMode: "14/4/1",// 0 AUTO / 1 BYPASS (open) / 2 RECOVERY (closed)
      bypass: "14/4/2",    // bypass damper position % (status)
      eff: "14/4/3",       // heat recovery efficiency %
      heater: "14/5/1",    // heater valve %
      filterSup: "14/6/1", // 1 = supply filter dirty
      filterExt: "14/6/2", // 1 = extract filter dirty
    },
    // alarms (1 = active): name, group
    alarms: [
      ["Communication error", "14/9/1"], ["AHU fire alarm", "14/9/2"], ["Extract fan alarm", "14/9/3"],
      ["Supply fan alarm", "14/9/4"], ["Filter alarm", "14/9/5"], ["Heater frost protection", "14/9/6"], ["Heater pump alarm", "14/9/7"],
    ],
    setRange: { min: 16, max: 26, step: 0.5 },
    filterDays: 64, // days to the next filter change (demo text)
    // fan % [supply, extract] per manual level
    levels: { 1: [45, 40], 2: [65, 60], 3: [90, 85] },
    demo: { mode: 1, level: 2, supFan: 84, extFan: 74.5, supPa: 413, extPa: 264, tOut: 8.5, tSup: 21.0, tExt: 22.3, tExh: 11.6,
      set: 21, bypassMode: 0, bypass: 0, eff: 82, heater: 70, filterSup: 0, filterExt: 0 },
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
  // air temperature colour (port values): COLD (<= 6 °C) -> HOT (>= 23 °C)
  function tc(t) {
    const k = Math.max(0, Math.min(1, (t - 6) / 17)), a = [0x7a, 0xa7, 0xff], b = [0xff, 0xb0, 0x70];
    return "#" + a.map((x, i) => Math.round(x + (b[i] - x) * k).toString(16).padStart(2, "0")).join("");
  }

  // LAB variants (?ahu=A…D): arrows = solid | outline | group, parts = png (renders) | svg (drawn)
  const LAB = {
    A: { arrows: "solid", parts: "png" },
    B: { arrows: "solid", parts: "svg" },
    C: { arrows: "outline", parts: "svg" },
    D: { arrows: "group", parts: "svg" },
  };
  const VK = (location.search.match(/[?&]ahu=([A-D])/i) || [, "B"])[1].toUpperCase();
  const VAR = LAB[VK];

  // running arrows: solid chevrons as in the reference, one per tile (CHEV px wide); the tile strip
  // slides along the duct. solid = light fill + thin accent edge, outline = accent outline only,
  // group = sets of 4 solid chevrons fading in (as the reference groups) with a gap between sets
  const CHEV_H = 36, CP = "3,2 17,18 3,34 14,34 28,18 14,2";
  const svgUrl = (w, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${CHEV_H}'>${body}</svg>`)}")`;
  const ARROWS = {
    solid: [30, `<polygon points='${CP}' fill='#e5e8ee' stroke='${T.accent}' stroke-width='1' stroke-linejoin='round'/>`],
    outline: [30, `<polygon points='${CP}' fill='rgba(${T.accentRGB},.10)' stroke='${T.accent}' stroke-width='1.6' stroke-linejoin='round'/>`],
    group: [180, [0, 1, 2, 3].map((i) => `<polygon transform='translate(${i * 26} 0)' points='${CP}' fill='#e5e8ee' fill-opacity='${0.25 + i * 0.25}' stroke='${T.accent}' stroke-opacity='${0.25 + i * 0.25}' stroke-width='1' stroke-linejoin='round'/>`).join("")],
  };
  const CHEV = ARROWS[VAR.arrows][0];
  const chevron = svgUrl(CHEV, ARROWS[VAR.arrows][1]);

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
/* ducts + running chevrons */
.ah-d { height:var(--w); transform-origin:0 50%; border-radius:8px; overflow:hidden; background:linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.025)); border:1px solid rgba(140,170,235,.14); }
.ah-d .ar { position:absolute; left:0; right:0; top:50%; height:${CHEV_H}px; margin-top:-${CHEV_H / 2}px; background:${chevron} repeat-x; opacity:.85; animation:ahAr ${((CHEV / 30) * 1.1).toFixed(2)}s linear infinite; }
.ah-d.off .ar { animation-play-state:paused; opacity:.12; }
@keyframes ahAr { to { background-position-x:${CHEV}px; } }
/* parts */
.ah-p { transform:translate(-50%, -50%); display:block; pointer-events:none; }
.ah-p img { display:block; }
.ah-spr { overflow:hidden; }
.ah-spr img { height:100%; width:auto; max-width:none; }
.ah-spr.run img { animation:ahStrip var(--t) steps(var(--n)) infinite; }
@keyframes ahStrip { to { transform:translateX(-100%); } }
.ah-p.glow { filter:drop-shadow(0 0 12px rgba(255,120,60,.3)); }
/* drawn parts (svg) */
.ah-p svg { display:block; overflow:visible; }
.ah-spin { animation:ahSpin 1s linear infinite; transform-box:fill-box; transform-origin:center; }
@keyframes ahSpin { to { transform:rotate(360deg); } }
.ah-dot { display:inline-block; width:10px; height:10px; border-radius:50%; background:#34c759; box-shadow:0 0 8px #34c759; }
.ah-dot.al { background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; animation:ahBlink 1s steps(2) infinite; }
@keyframes ahBlink { 50% { opacity:.3; } }
/* labels */
.ah-l { transform:translate(-50%, 0); text-align:center; white-space:nowrap; }
.ah-l.l { transform:none; text-align:left; }
.ah-l.r { transform:translate(-100%, 0); text-align:right; }
.ah-l small { display:block; font-size:11px; font-weight:600; letter-spacing:.2em; color:${T.dim}; }
.ah-l b { display:block; margin-top:3px; font-size:18px; font-weight:500; font-variant-numeric:tabular-nums; }
.ah-l b.big { font-size:40px; font-weight:400; line-height:1.05; }
.ah-l i { display:block; font-style:normal; font-size:12px; color:${T.dim}; margin-top:2px; }
.ah-l b.warn { color:${AMBER}; }
.ah-l b.dim { color:${T.dim}; }
/* panel */
.ah-lamp { flex:none; width:14px; height:14px; }
.ah-alarms .tp-r { min-height:26px; }
.ah-pn .tp-btns .bms-btn.on { background:${T.pill}; color:${T.pillText}; }
.ah-pn .lvl { display:flex; align-items:center; gap:10px; }
.ah-pn .lvl b { min-width:64px; text-align:center; }
.ah-pn.ah-off .tp-pm { opacity:.35; pointer-events:none; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // PARTS (renders); w = display width on the 1920 stage
  // -------------------------------------------------------------------
  // frame strips: file, frames, ms per loop, h / w of one frame
  const SPR = {
    fanA: ["fan_a_run.png", 10, 700, 173 / 180], fanB: ["fan_b_run.png", 10, 700, 173 / 180],
    lampG: ["lamp_green.png", 62, 4140, 1], lampR: ["lamp_red.png", 13, 400, 1],
  };
  // a window one frame wide over the frame strip; the strip slides in steps (CSS)
  const sprite = (k, w, run, cls = "ah-spr") => {
    const [f, n, t, a] = SPR[k];
    return `<div class="${cls}${run ? " run" : ""}" style="width:${w}px;height:${Math.round(w * a)}px;--n:${n};--t:${t}ms"><img src="${IMG}${f}" alt=""></div>`;
  };
  const lamp = (alarm) => (VAR.parts === "svg" ? `<i class="ah-dot${alarm ? " al" : ""}"></i>` : sprite(alarm ? "lampR" : "lampG", 14, true, "ah-spr ah-lamp"));

  // ----- drawn parts (svg): same shapes as the renders, flat in the demo style -----
  const LINE = "#c9d2e3", BODY = "rgba(14,21,38,.95)", OKC = "#34c759";
  let sid = 0;
  // rounded square housing (damper, filter, heater): 100 × 100, status mark on the left edge
  const housing = (mark) => `<rect x="5" y="5" width="90" height="90" rx="22" fill="${BODY}" stroke="${LINE}" stroke-width="3"/>
    <rect x="15" y="15" width="70" height="70" rx="12" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1.5"/>
    ${mark ? `<rect x="1.5" y="${50 - mark[1] / 2}" width="7" height="${mark[1]}" rx="3.5" fill="${mark[0]}" style="filter:drop-shadow(0 0 4px ${mark[0]})"/>` : ""}`;
  function partSvg(p, s) {
    const w = p.w;
    const box = (vb, h, body) => `<svg width="${w}" height="${Math.round(w * h)}" viewBox="${vb}">${body}</svg>`;
    switch (p.k) {
      case "damper": { // 4 blades: open = seen edge-on (thin), closed = flat (fill the opening)
        const pct = s.off ? 0 : p.pos(s), c = 1 - pct / 100, bh = 3 + 12 * c;
        const blades = [27, 43, 59, 75].map((y) => `<rect x="20" y="${y - bh / 2}" width="60" height="${bh}" rx="${Math.min(3, bh / 2)}" fill="${pct ? LINE : "#9aa3b5"}" opacity="${0.55 + 0.45 * c}"/>`).join("");
        return box("0 0 100 100", 1, housing(pct ? [OKC, 14] : [T.alarm, 14]) + blades);
      }
      case "filter": { // pleated media; dirty = amber
        const d = s[p.dirty], col = d ? AMBER : "#9aa3b5", pts = [];
        for (let i = 0; i <= 10; i++) pts.push(`${20 + i * 6},${i % 2 ? 80 : 20}`);
        return box("0 0 100 100", 1, housing(d ? [AMBER, 30] : null).replace(`stroke="${LINE}"`, `stroke="${d ? AMBER : LINE}"`) +
          `<polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`);
      }
      case "heater": { // water coil: fins, hot + glow when the valve is open
        const on = s.heater > 0 && !s.off, col = on ? "#ff7a45" : "#5b5f66", fins = [];
        for (let x = 22; x <= 78; x += 5) fins.push(`<line x1="${x}" y1="20" x2="${x}" y2="80"/>`);
        return box("0 0 100 112", 1.12, housing(on ? ["#ff3b30", 40] : null) +
          `<g stroke="${col}" stroke-width="2.4" style="${on ? "filter:drop-shadow(0 0 4px #ff6a3d)" : ""}">${fins.join("")}</g>
           <rect x="30" y="95" width="8" height="14" rx="2" fill="${LINE}"/><rect x="62" y="95" width="8" height="14" rx="2" fill="${LINE}"/>`);
      }
      case "fanA": case "fanB": { // impeller seen from the front: ring + curved blades, spins
        const run = !s.off, col = run ? T.accent : "#7f8798", bl = [];
        for (let i = 0; i < 7; i++) bl.push(`<path d="M0 -12 C 9 -18, 16 -28, 12 -36" transform="rotate(${i * (360 / 7)})"/>`);
        return box("-50 -50 100 100", 1, `<circle r="46" fill="${BODY}" stroke="${LINE}" stroke-width="3"/>
          <circle r="38" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1.5"/>
          <g class="${run ? "ah-spin" : ""}"><g fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" style="${run ? `filter:drop-shadow(0 0 4px ${col})` : ""}">${bl.join("")}</g>
          <circle r="10" fill="${LINE}"/></g>`);
      }
      case "plate": { // plate exchanger: stadium frame + plate block, colour cold -> warm
        const id = "ahx" + ++sid, hex = "6,90 30,46 70,46 94,90 70,134 30,134", pl = [];
        for (let x = 22; x <= 78; x += 4) pl.push(`<polyline points="${x - 12},48 ${x + 12},90 ${x - 12},132" />`);
        return box("0 0 100 180", 1.8, `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#6fd3ff"/><stop offset=".55" stop-color="#b48cff"/><stop offset="1" stop-color="#ff9a8a"/></linearGradient>
            <clipPath id="${id}c"><polygon points="${hex}"/></clipPath></defs>
          <polygon points="${hex}" fill="url(#${id})" opacity="${s.off ? 0.35 : 0.85}"/>
          <g clip-path="url(#${id}c)" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.2">${pl.join("")}</g>
          <rect x="22" y="4" width="56" height="172" rx="28" fill="none" stroke="${LINE}" stroke-width="5"/>`);
      }
    }
    return "";
  }

  function partHtml(p, s) {
    if (VAR.parts === "svg") return partSvg(p, s);
    const w = p.w, img = (f) => `<img src="${IMG}${f}" width="${w}" alt="">`;
    switch (p.k) {
      case "damper": { // 10 frames: 01 open ... 10 closed
        const pct = s.off ? 0 : p.pos(s);
        return img(`damper_${String(Math.round(1 + ((100 - pct) / 100) * 9)).padStart(2, "0")}.png`);
      }
      case "filter": return img(`filter_${s[p.dirty] ? "dirty" : "clean"}.png`);
      case "heater": return img(`heater_water_${s.heater > 0 && !s.off ? "on" : "off"}.png`);
      case "fanA": case "fanB": return s.off ? img(`fan_${p.k === "fanA" ? "a" : "b"}_stop.png`) : sprite(p.k, w, true);
      case "plate": return img("exchanger_plate.png");
    }
    return "";
  }

  // -------------------------------------------------------------------
  // SCHEME (box 1230 × 880): ducts in the flow direction, parts, labels, the 4 air ports
  // -------------------------------------------------------------------
  const ON = () => true;
  const exOn = (s) => s.bypass < 100; // air through the exchanger branch
  const byOn = (s) => s.bypass > 0;   // air through the bypass
  const L = {
    open: (s) => (s.off ? "CLOSED" : "OPEN"),
    pct: (k) => (s) => (s.off ? "OFF" : fp(s[k]) + " %"),
    filt: (k) => (s) => (s[k] ? "DIRTY" : "CLEAN"),
    heater: (s) => (s.off || !s.heater ? "OFF" : fp(s.heater) + " %"),
    bypass: (s) => (s.off || !s.bypass ? "CLOSED" : fp(s.bypass) + " %"),
    exD: (s) => (s.off ? "CLOSED" : fp(100 - s.bypass) + " %"),
  };
  const W = 54; // duct width
  const SC = {
    ducts: [
      { p: [1210, 250], q: [680, 250], w: W, on: ON },          // extract (from the house)
      { p: [540, 250], q: [20, 250], w: W, on: ON },            // exhaust (out)
      { p: [20, 640], q: [450, 640], w: W, on: ON },            // outdoor intake
      { p: [430, 640], q: [565, 470], w: 46, on: exOn },        // to the exchanger
      { p: [655, 470], q: [790, 640], w: 46, on: exOn },        // from the exchanger
      { p: [480, 640], q: [740, 640], w: W, on: byOn },         // bypass
      { p: [770, 640], q: [1210, 640], w: W, on: ON },          // supply (to the house)
    ],
    // k, x, y, w; label: [x, y, name, value(s), align]
    parts: [
      { k: "plate", x: 610, y: 345, w: 130, label: [610, 170, "HEAT RECOVERY", (s) => (s.off ? "—" : fp(s.eff) + " %")] },
      { k: "damper", x: 250, y: 250, w: 66, pos: () => 100, label: [250, 172, "EXHAUST DAMPER", L.open] },
      { k: "fanA", x: 880, y: 250, w: 96, label: [880, 156, "EXTRACT FAN", L.pct("extFan")] },
      { k: "filter", x: 1060, y: 250, w: 66, dirty: "filterExt", label: [1060, 172, "FILTER", L.filt("filterExt")] },
      { k: "damper", x: 120, y: 640, w: 66, pos: () => 100, label: [120, 562, "INTAKE DAMPER", L.open] },
      { k: "filter", x: 290, y: 640, w: 66, dirty: "filterSup", label: [290, 562, "FILTER", L.filt("filterSup")] },
      { k: "damper", x: 497, y: 555, w: 52, pos: (s) => 100 - s.bypass, label: [415, 482, "DAMPER", L.exD] },
      { k: "damper", x: 610, y: 640, w: 60, pos: (s) => s.bypass, label: [610, 684, "BYPASS", L.bypass] },
      { k: "heater", x: 900, y: 640, w: 66, label: [900, 557, "HEATER", L.heater] },
      { k: "fanB", x: 1065, y: 640, w: 96, label: [1065, 546, "SUPPLY FAN", L.pct("supFan")] },
    ],
    // the 4 air ports: x, y, name, temperature, align, sub (pressure)
    ports: [
      [20, 110, "EXHAUST", (s) => s.tExh, "l"],
      [1210, 110, "EXTRACT", (s) => s.tExt, "r", (s) => fp(s.extPa) + " Pa"],
      [20, 720, "OUTDOOR", (s) => s.tOut, "l"],
      [1210, 720, "SUPPLY", (s) => s.tSup, "r", (s) => fp(s.supPa) + " Pa"],
    ],
  };

  const U = { parts: [], ducts: [], labels: [], ports: [] };
  function state() {
    const s = {};
    Object.keys(G).forEach((k) => (s[k] = num(G[k])));
    s.off = s.mode === 0;
    if (s.off) s.heater = 0;
    return s;
  }
  const at = (e, x, y) => (Object.assign(e.style, { left: x + "px", top: y + "px" }), e);
  const align = (a) => (a === "l" ? " l" : a === "r" ? " r" : "");

  function buildScheme(host) {
    const B = BMS.TECHNICAL.layout.svg;
    const box = el("div", "ah ah-sc", host);
    Object.assign(box.style, { left: B.x + "px", top: B.y + "px", width: B.w + "px", height: B.h + "px" });
    SC.ducts.forEach((d) => {
      const dx = d.q[0] - d.p[0], dy = d.q[1] - d.p[1];
      const e = el("div", "ah-d", box, `<div class="ar"></div>`);
      Object.assign(e.style, { left: d.p[0] + "px", top: d.p[1] - d.w / 2 + "px", width: Math.hypot(dx, dy) + "px", transform: `rotate(${Math.atan2(dy, dx)}rad)` });
      e.style.setProperty("--w", d.w + "px");
      U.ducts.push({ d, e });
    });
    SC.parts.forEach((p) => {
      U.parts.push({ p, e: at(el("div", "ah-p", box), p.x, p.y), key: "" });
      if (p.label) U.labels.push({ l: at(el("div", "ah-l" + align(p.label[4]), box), p.label[0], p.label[1]), a: p.label });
    });
    SC.ports.forEach((pt) => U.ports.push({ l: at(el("div", "ah-l" + align(pt[4]), box), pt[0], pt[1]), a: pt }));
  }

  function renderScheme(s) {
    U.ducts.forEach(({ d, e }) => e.classList.toggle("off", s.off || !d.on(s)));
    U.parts.forEach((u) => {
      const html = partHtml(u.p, s);
      if (html !== u.key) { u.e.innerHTML = html; u.key = html; }
      u.e.classList.toggle("glow", u.p.k === "heater" && !s.off && s.heater > 0);
    });
    U.labels.forEach(({ l, a }) => {
      const v = a[3](s);
      l.innerHTML = `<small>${a[2]}</small><b class="${/DIRTY/.test(v) ? "warn" : /OFF|CLOSED|—/.test(v) ? "dim" : ""}">${v}</b>`;
    });
    U.ports.forEach(({ l, a }) => {
      const t = a[3](s), sub = a[5] ? a[5](s) : "";
      l.innerHTML = `<small>${a[2]}</small><b class="big" style="color:${tc(t)}">${f1(t)}°</b>${sub && !s.off ? `<i>${sub}</i>` : ""}`;
    });
  }

  // -------------------------------------------------------------------
  // PANEL
  // -------------------------------------------------------------------
  const ICON = {
    minus: '<svg viewBox="0 0 10 10"><path d="M1 5h8"/></svg>',
    plus: '<svg viewBox="0 0 10 10"><path d="M1 5h8M5 1v8"/></svg>',
  };
  const LEVEL = { 1: "LOW", 2: "MEDIUM", 3: "HIGH" };
  function buildPanel(host) {
    const PL = BMS.TECHNICAL.layout.panel;
    const pb = el("div", "bms-ui tp-panel ah-pn", host);
    Object.assign(pb.style, { left: PL.x + "px", top: PL.y + "px", width: PL.w + "px", height: PL.h + "px" });
    U.pn = pb;
    el("div", "bms-ph", pb, `<h2>VENTILATION</h2>`);
    const p = el("div", "bms-list", pb);

    // 1. mode + manual level
    U.mode = el("div", "bms-card tp-c", p,
      `<h4>AIR HANDLING UNIT <em data-ms></em></h4>
       <div class="tp-btns" style="margin:0 0 8px"><button class="bms-btn" data-m="0">OFF</button><button class="bms-btn" data-m="1">AUTO</button><button class="bms-btn" data-m="2">MANUAL</button></div>
       <div class="tp-r"><span>Fan level</span><div class="lvl"><div class="tp-pm" data-lv="-1">${ICON.minus}</div><b data-lvv></b><div class="tp-pm" data-lv="1">${ICON.plus}</div></div></div>`);
    U.mode.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => BMS.write(G.mode, +b.dataset.m)));
    U.mode.querySelectorAll("[data-lv]").forEach((b) => (b.onclick = () => {
      const lv = Math.max(1, Math.min(3, num(G.level) + +b.dataset.lv));
      BMS.write(G.level, lv);
      if (num(G.mode) !== 2) BMS.write(G.mode, 2); // changing the level = manual
    }));

    // 2. supply temperature (the CLIMATE gauge)
    U.temp = el("div", "bms-card tp-c tp-main", p, `<h4>SUPPLY TEMPERATURE</h4>`);
    if (BMS.climateGauge) {
      const R = AH.setRange;
      U.gauge = BMS.climateGauge({ min: R.min, max: R.max, step: R.step, heatOnly: true, small: true, write: (v) => BMS.write(G.set, v), label: () => "" });
      U.temp.appendChild(U.gauge.el);
    }

    // 3. fans + air
    U.air = el("div", "bms-card tp-c", p, `<h4>AIR</h4>
      <div class="tp-r"><span>Supply fan</span><b data-a="sf"></b></div>
      <div class="tp-r"><span>Extract fan</span><b data-a="ef"></b></div>
      <div class="tp-r"><span>Outdoor / extract</span><b data-a="t"></b></div>`);

    // 4. heat recovery + bypass + heater
    U.rec = el("div", "bms-card tp-c", p, `<h4>HEAT RECOVERY <em class="hot" data-ef></em></h4>
      <div class="tp-btns" style="margin:0 0 8px"><button class="bms-btn" data-b="0">AUTO</button><button class="bms-btn" data-b="1">BYPASS</button><button class="bms-btn" data-b="2">RECOVERY</button></div>
      <div class="tp-r"><span>Bypass damper</span><b data-r="by"></b></div>
      <div class="tp-r"><span>Heater valve</span><b data-r="ht"></b></div>`);
    U.rec.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => {
      const m = +b.dataset.b;
      BMS.write(G.bypassMode, m);
      // demo: the damper follows the mode (AUTO keeps it closed - it is cold outside)
      if (window.SIM) setTimeout(() => SIM.set(G.bypass, m === 1 ? 100 : 0), 300);
    }));

    // 5. filters
    U.filt = el("div", "bms-card tp-c", p, `<h4>FILTERS</h4>
      <div class="tp-r"><span>Supply filter</span><b data-f="s"></b></div>
      <div class="tp-r"><span>Extract filter</span><b data-f="e"></b></div>
      <div class="tp-r"><span>Next change</span><b class="dim">in ${AH.filterDays} days</b></div>`);

    // 6. alarms (status lamps = the lamp renders)
    U.al = el("div", "bms-card tp-c ah-alarms", p, `<h4>ALARMS <em data-an></em></h4>` +
      AH.alarms.map(([n], i) => `<div class="tp-r"><span>${n}</span><span data-al="${i}" style="flex:none"></span></div>`).join(""));
  }

  function renderPanel(s) {
    U.pn.classList.toggle("ah-off", s.off);
    U.mode.querySelectorAll("[data-m]").forEach((b) => b.classList.toggle("on", +b.dataset.m === s.mode));
    U.mode.querySelector("[data-ms]").textContent = s.off ? "STOPPED" : s.mode === 1 ? "SCHEDULE" : "";
    U.mode.querySelector("[data-lvv]").textContent = s.mode === 2 ? LEVEL[s.level] || "" : s.off ? "—" : "AUTO";
    if (U.gauge) U.gauge.update({ set: s.set, act: s.tSup, reg: !s.off, demand: !s.off && s.heater > 0 ? "heat" : null });
    const q = (sel) => U.pn.querySelector(sel);
    q('[data-a="sf"]').textContent = s.off ? "OFF" : `${fp(s.supFan)} % · ${fp(s.supPa)} Pa`;
    q('[data-a="ef"]').textContent = s.off ? "OFF" : `${fp(s.extFan)} % · ${fp(s.extPa)} Pa`;
    q('[data-a="t"]').textContent = `${f1(s.tOut)}° / ${f1(s.tExt)}°`;
    q("[data-ef]").textContent = s.off ? "" : fp(s.eff) + " %";
    U.rec.querySelectorAll("[data-b]").forEach((b) => b.classList.toggle("on", +b.dataset.b === s.bypassMode));
    q('[data-r="by"]').textContent = s.bypass ? "OPEN " + fp(s.bypass) + " %" : "CLOSED";
    q('[data-r="ht"]').textContent = s.off || !s.heater ? "OFF" : fp(s.heater) + " %";
    const fl = (k, id) => (s[k] ? `<b class="warn" data-f="${id}">DIRTY</b>` : `<b class="ok" data-f="${id}">CLEAN</b>`);
    q('[data-f="s"]').outerHTML = fl("filterSup", "s");
    q('[data-f="e"]').outerHTML = fl("filterExt", "e");
    let n = 0;
    AH.alarms.forEach(([, ga], i) => {
      const a = !!num(ga);
      n += a;
      const c = q(`[data-al="${i}"]`);
      if (c.dataset.st !== String(a)) { c.innerHTML = lamp(a); c.dataset.st = a; }
    });
    const an = q("[data-an]");
    an.textContent = n ? n + " ACTIVE" : "OK";
    an.className = n ? "warn" : "hot";
  }

  // -------------------------------------------------------------------
  // SIM (stand only): static demo values; the fans follow the mode / manual level
  // -------------------------------------------------------------------
  function simInit() {
    const S = window.SIM;
    Object.keys(AH.demo).forEach((k) => S.values[G[k]] == null && S.set(G[k], AH.demo[k]));
    AH.alarms.forEach(([, ga]) => S.values[ga] == null && S.set(ga, 0));
    const fans = () => {
      const m = num(G.mode);
      const [sf, ef] = m === 2 ? AH.levels[num(G.level)] || AH.levels[2] : [AH.demo.supFan, AH.demo.extFan];
      if (m) { S.set(G.supFan, sf); S.set(G.extFan, ef); S.set(G.supPa, Math.round(AH.demo.supPa * sf / AH.demo.supFan)); S.set(G.extPa, Math.round(AH.demo.extPa * ef / AH.demo.extFan)); }
    };
    BMS.listen(G.mode, fans);
    BMS.listen(G.level, fans);
  }

  let rt = 0;
  const render = () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(() => { const s = state(); renderScheme(s); renderPanel(s); }); };

  function init() {
    const host = BMS.planEl(AH.page.plan);
    if (!host || host.querySelector(".ah-pn")) return;
    css();
    if (window.SIM) simInit();
    buildScheme(host);
    buildPanel(host);
    Object.values(G).concat(AH.alarms.map((a) => a[1])).forEach((ga) => BMS.listen(ga, render));
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
