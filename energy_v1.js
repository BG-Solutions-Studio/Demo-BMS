"use strict";
// =====================================================================
// ENERGY v1 — solar plant dashboard (prototype)
// Centre: isometric PV array (4 strings × 10 panels) with the power of every panel,
// inverter, MPPT inputs and animated DC lines; an underperforming panel is flagged.
// Sides: production today, inverter, strings, solar PR (west / east), battery,
// home / grid / EV; bottom: production over the day.
// Needs bms_demo_v10.js loaded first (BMS core, THEME, NAV). Loaded before DOMContentLoaded.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG — KNX / Modbus groups (in LM: inverter, battery and meter values mapped to groups)
  // -------------------------------------------------------------------
  const E = (BMS.ENERGY = {
    plan: 30,
    panelWp: 450, // W peak per panel
    racks: 4, // = strings
    perRack: 10, // panels per string
    mppt: [[0, 1], [2, 3]], // strings per inverter input
    rackSide: ["West", "West", "East", "East"],
    ga: {
      pv: "5/1/1", // PV power total            (W)  — shared with HOME
      load: "5/1/2", // home consumption        (W)  — shared with HOME
      today: "5/1/3", // production today       (kWh)
      dcIn: "5/1/4", // inverter DC input        (W)
      acOut: "5/1/5", // inverter AC output       (W)
      invTemp: "5/1/9", // inverter temperature (°C)
      prWest: "5/1/6", // month production west  (kWh)
      prEast: "5/1/7", // month production east  (kWh)
      peak: "5/1/8", // peak output today       (W)
      strings: ["5/1/11", "5/1/12", "5/1/13", "5/1/14"], // string power (W)
      fault: "5/1/20", // underperforming panel: 0 = none, else panel number 1…40
      batSoc: "5/3/1", // battery state of charge  (%)
      batW: "5/3/2", // battery power: + charging / − discharging (W)
      grid: "5/4/1", // grid: + import / − export (W)
      ev: "5/5/1", // EV charger power          (W)
      evSoc: "5/5/2", // EV battery              (%)
    },
  });
  const NS = BMS.NAV.sections.find((s) => s.id === "energy");
  if (NS) NS.plan = E.plan; // ENERGY tab becomes active everywhere

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const v = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? null : +x; };
  const kW = (w, d = 2) => (w == null ? "–" : (w / 1000).toFixed(d));
  const A = T.accentRGB;
  const CYAN = "56,220,210";

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.textContent = `
.en, .en * { box-sizing:border-box; }
.en { position:absolute; z-index:5; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.en-stage { position:absolute; left:400px; top:120px; width:1100px; height:720px; z-index:2; }
.en-stage svg { width:100%; height:100%; overflow:visible; }
.en-panel { cursor:pointer; transition:filter .3s; }
.en-panel:hover { filter:brightness(1.35) drop-shadow(0 0 6px rgba(${CYAN},.6)); }
.en-panel.fault .glass { fill:url(#en_fault); }
.en-lbl rect { fill:rgba(10,14,26,.86); stroke:rgba(255,255,255,.14); }
.en-lbl text { fill:#e9edf5; font-size:9.5px; font-weight:600; font-family:${T.font}; }
.en-lbl.fault rect { fill:rgba(120,12,30,.9); stroke:rgba(255,90,90,.6); }
.en-wire { fill:none; stroke:rgba(${CYAN},.75); stroke-width:1.6; filter:drop-shadow(0 0 4px rgba(${CYAN},.7)); }
.en-flow { fill:none; stroke:rgba(${CYAN},1); stroke-width:2; stroke-dasharray:4 14; animation:enFlow 1.2s linear infinite; }
@keyframes enFlow { to { stroke-dashoffset:-36; } }
.en-warn { animation:enPulse 1.6s ease-in-out infinite; transform-box:fill-box; transform-origin:center; }
@keyframes enPulse { 50% { opacity:.55; } }

.en-card { padding:16px 18px; border-radius:18px; }
.en-card h4 { margin:0 0 10px; font-size:11px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.en-card h4 em { font-style:normal; padding:2px 8px; border-radius:10px; font-size:10px; letter-spacing:.06em; }
.en-big { font-size:34px; font-weight:500; color:${T.accent}; line-height:1.05; font-variant-numeric:tabular-nums; text-shadow:0 0 18px rgba(${A},.35); }
.en-big em { font-style:normal; font-size:15px; color:${T.dim}; margin-left:5px; text-shadow:none; }
.en-kv { display:flex; justify-content:space-between; margin-top:8px; font-size:13px; }
.en-kv span { color:${T.dim}; }
.en-kv b { font-weight:600; font-variant-numeric:tabular-nums; }
.en-two { display:flex; gap:14px; margin-top:12px; }
.en-two > div { flex:1; }
.en-two small { display:block; font-size:10px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.en-two b { display:block; margin-top:2px; font-size:18px; font-weight:500; font-variant-numeric:tabular-nums; }
.en-two b em { font-style:normal; font-size:11px; color:${T.dim}; margin-left:3px; }
.en-col { position:absolute; width:330px; display:flex; flex-direction:column; gap:14px; }
.en-box { position:absolute; z-index:4; padding:10px 14px; border-radius:14px; min-width:116px; }
.en-box small { display:flex; align-items:center; gap:6px; font-size:11px; font-weight:600; letter-spacing:.1em; color:${T.dim}; }
.en-box small i { width:8px; height:8px; border-radius:50%; background:rgb(${CYAN}); box-shadow:0 0 8px rgb(${CYAN}); }
.en-box b { display:block; margin-top:2px; font-size:22px; font-weight:500; font-variant-numeric:tabular-nums; }
.en-box b em { font-style:normal; font-size:12px; color:${T.dim}; margin-left:3px; }
.en-str { display:flex; align-items:center; gap:10px; margin-top:8px; font-size:12px; }
.en-str span { width:34px; color:${T.dim}; font-weight:600; }
.en-str .bar { flex:1; height:6px; border-radius:3px; background:rgba(255,255,255,.08); overflow:hidden; }
.en-str .bar div { height:100%; border-radius:3px; background:rgb(${CYAN}); box-shadow:0 0 8px rgba(${CYAN},.7); transition:width .5s; }
.en-str.bad .bar div { background:#ff5a6e; box-shadow:0 0 8px rgba(255,90,110,.7); }
.en-str b { width:60px; text-align:right; font-weight:600; font-variant-numeric:tabular-nums; }
.en-tag-bad { background:rgba(255,70,90,.18); color:#ff8a96; }
.en-tag-ok { background:rgba(${A},.14); color:${T.accent}; }
.en-pill { position:absolute; right:48px; top:96px; display:flex; align-items:center; gap:12px; padding:10px 20px 10px 14px; border-radius:30px; }
.en-pill svg { width:30px; height:30px; }
.en-pill b { display:block; font-size:18px; font-weight:600; font-variant-numeric:tabular-nums; }
.en-pill span { font-size:11px; color:${T.dim}; }
.en-bottom { position:absolute; left:470px; top:856px; width:980px; height:184px; display:flex; gap:22px; padding:18px 22px; border-radius:20px; }
.en-bottom .l { width:220px; flex:none; }
.en-bottom .l .t { display:flex; align-items:center; gap:10px; }
.en-bottom .l .t svg { width:28px; height:28px; }
.en-bottom svg.ch { flex:1; height:100%; overflow:visible; }
.en-ch text { fill:${T.dim}; font-size:10px; font-family:${T.font}; }
.en-alert { position:absolute; z-index:8; width:350px; padding:16px 18px; border-radius:16px; display:none; }
.en-alert.show { display:block; }
.en-alert h5 { margin:0; gap:10px; white-space:nowrap; font-size:15px; font-weight:600; display:flex; justify-content:space-between; align-items:center; }
.en-alert h5 em { font-style:normal; font-size:10px; padding:3px 8px; border-radius:10px; background:rgba(255,70,90,.25); color:#ffb3bb; font-weight:600; }
.en-alert p { margin:6px 0 0; font-size:12px; color:${T.dim}; line-height:1.45; }
.en-alert p b { color:${T.text}; }
.en-alert ul { margin:8px 0 0; padding:0 0 0 18px; font-size:12px; line-height:1.5; color:#cfd5e2; }
.en-alert .bms-btn { margin-top:12px; width:100%; flex:none; }
.en-alert .x { cursor:pointer; color:${T.dim}; font-size:18px; margin-left:8px; }
.en-alert.info h5 em { background:rgba(${CYAN},.18); color:rgb(${CYAN}); }
`;
    document.head.appendChild(s);
  }

  const ICON_SUN = `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="6.5" fill="#ffcf4d"/><g stroke="#ffcf4d" stroke-width="2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${16 + 10 * Math.cos(r)}" y1="${16 + 10 * Math.sin(r)}" x2="${16 + 13.5 * Math.cos(r)}" y2="${16 + 13.5 * Math.sin(r)}"/>`; }).join("")}</g></svg>`;
  const ICON_BOLT = `<svg viewBox="0 0 28 28"><rect width="28" height="28" rx="8" fill="rgba(255,190,60,.15)"/><path d="M15.5 4L8 15.5h5L11.5 24 20 12h-5.2L15.5 4Z" fill="#ffbe3c"/></svg>`;

  // -------------------------------------------------------------------
  // ISOMETRIC ARRAY geometry (stage coordinates 1100×720)
  // -------------------------------------------------------------------
  const GEO = { O: [300, 300], u: [50, -17], h: [28, 42], R: [84, 104], gap: 0.94, leg: 16 }; // origin, along a string, panel tilt, next rack
  const add = (...p) => p.reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
  const mul = (p, k) => [p[0] * k, p[1] * k];
  const P = (p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  function corners(k, i) {
    const o = add(GEO.O, mul(GEO.u, i), mul(GEO.R, k));
    const w = mul(GEO.u, GEO.gap);
    return [o, add(o, w), add(o, w, GEO.h), add(o, GEO.h)]; // top-left, top-right, bottom-right, bottom-left
  }
  // deterministic panel spread (±7 %) so values look real
  const spread = Array.from({ length: E.racks * E.perRack }, (_, n) => 0.93 + ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.14);

  function buildArray(svg) {
    const NSV = "http://www.w3.org/2000/svg";
    const g = (cls) => { const e = document.createElementNS(NSV, "g"); if (cls) e.setAttribute("class", cls); svg.appendChild(e); return e; };
    svg.insertAdjacentHTML("afterbegin", `<defs>
      <linearGradient id="en_glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b4372"/><stop offset=".45" stop-color="#16223d"/><stop offset="1" stop-color="#0b1222"/></linearGradient>
      <linearGradient id="en_fault" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff4d63"/><stop offset="1" stop-color="#7a0f22"/></linearGradient>
      <linearGradient id="en_shine" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <linearGradient id="en_box" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3d63"/><stop offset="1" stop-color="#121b30"/></linearGradient>
      <linearGradient id="en_ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${CYAN})" stop-opacity=".45"/><stop offset="1" stop-color="rgb(${CYAN})" stop-opacity="0"/></linearGradient>
    </defs>`);
    const wires = g(), racks = g(), labels = g(), inv = g();
    const panels = [];

    // racks back to front so the front ones overlap
    for (let k = 0; k < E.racks; k++) {
      // rack frame + legs
      const a = corners(k, 0)[3], b = corners(k, E.perRack - 1)[2];
      racks.insertAdjacentHTML("beforeend",
        `<path d="M${P(a)}L${P(b)}" stroke="rgba(160,180,220,.35)" stroke-width="2"/>` +
        [0, 3, 6, 9].map((i) => { const c = corners(k, i)[3]; return `<path d="M${P(c)}l0 ${GEO.leg}M${P(add(c, mul(GEO.h, -0.5)))}l0 ${GEO.leg + 17}" stroke="rgba(150,170,210,.35)" stroke-width="1.4"/>`; }).join(""));
      for (let i = 0; i < E.perRack; i++) {
        const c = corners(k, i), n = k * E.perRack + i + 1;
        const cells = [1, 2].map((t) => `M${P(add(c[0], mul(GEO.h, t / 3)))}L${P(add(c[1], mul(GEO.h, t / 3)))}`).join("") +
          [1, 2, 3, 4, 5].map((t) => `M${P(add(c[0], mul(add(c[1], mul(c[0], -1)), t / 6)))}L${P(add(c[3], mul(add(c[1], mul(c[0], -1)), t / 6)))}`).join("");
        const pg = document.createElementNS(NSV, "g");
        pg.setAttribute("class", "en-panel");
        pg.innerHTML = `<polygon class="glass" points="${c.map(P).join(" ")}" fill="url(#en_glass)" stroke="rgba(170,200,255,.45)" stroke-width=".9"/>
          <path d="${cells}" stroke="rgba(160,190,240,.16)" stroke-width=".6"/>
          <polygon points="${[c[0], c[1], add(c[1], mul(GEO.h, .35)), add(c[0], mul(GEO.h, .35))].map(P).join(" ")}" fill="url(#en_shine)"/>`;
        racks.appendChild(pg);
        const ctr = mul(add(c[0], c[2]), 0.5);
        const lb = document.createElementNS(NSV, "g");
        lb.setAttribute("class", "en-lbl");
        lb.setAttribute("transform", `translate(${ctr[0].toFixed(1)} ${(ctr[1] - 4).toFixed(1)})`);
        lb.innerHTML = `<rect x="-21" y="-8" width="42" height="15" rx="4"/><text text-anchor="middle" y="3">–</text>`;
        labels.appendChild(lb);
        panels.push({ n, k, i, g: pg, lb, ctr });
      }
    }

    // inverter (3D box) top-left
    inv.innerHTML = `<g transform="translate(60 40)">
      <polygon points="0,30 190,0 240,26 50,58" fill="#34507f"/>
      <polygon points="50,58 240,26 240,126 50,158" fill="url(#en_box)" stroke="rgba(160,190,240,.35)"/>
      <polygon points="0,30 50,58 50,158 0,130" fill="#0e1628" stroke="rgba(160,190,240,.25)"/>
      <rect x="96" y="58" width="104" height="36" rx="5" transform="skewY(-9.5)" fill="#04070d" stroke="rgba(255,255,255,.15)"/>
      <text data-inv x="104" y="70" transform="skewY(-9.5)" fill="#8af7c8" font-size="11" font-family="monospace">IN 0.00 kW</text>
      <text data-out x="104" y="86" transform="skewY(-9.5)" fill="#e9edf5" font-size="11" font-family="monospace">OUT 0.00 kW</text>
      <text x="60" y="150" transform="skewY(-9.5)" fill="rgba(255,255,255,.45)" font-size="9" letter-spacing="2">INVERTER 01</text>
      <circle cx="225" cy="45" r="3" fill="rgb(${A})"><animate attributeName="opacity" values="1;.3;1" dur="2s" repeatCount="indefinite"/></circle>
    </g>`;

    // DC lines: rack end -> MPPT box -> inverter
    const boxes = [[150, 330], [210, 470]]; // MPPT boxes (stage coords, left-top)
    const invIn = [[170, 190], [200, 186]];
    E.mppt.forEach((ks, m) => {
      ks.forEach((k) => {
        const s = corners(k, 0)[3];
        const bx = [boxes[m][0] + 120, boxes[m][1] + 28];
        const d = `M${P(s)}L${P([s[0] - 40, s[1] + 26])}L${P([bx[0] + 30, bx[1]])}L${P(bx)}`;
        wires.insertAdjacentHTML("beforeend", `<path class="en-wire" d="${d}"/><path class="en-flow" d="${d}"/>`);
      });
      const b0 = [boxes[m][0] + 20, boxes[m][1]];
      const d2 = `M${P(b0)}L${P([b0[0], invIn[m][1] + 40])}L${P(invIn[m])}`;
      wires.insertAdjacentHTML("beforeend", `<path class="en-wire" d="${d2}"/><path class="en-flow" d="${d2}"/>`);
    });
    // warning marker (moved onto the faulty panel)
    const warn = g("en-warn");
    warn.innerHTML = `<circle r="15" fill="#e8283f" filter="drop-shadow(0 0 10px rgba(255,40,60,.9))"/><path d="M0 -8L8 6H-8Z" fill="#fff"/><rect x="-1" y="-3" width="2" height="5" fill="#e8283f"/><rect x="-1" y="3" width="2" height="2" fill="#e8283f"/>`;
    warn.style.display = "none";
    return { panels, boxes, warn };
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const UI = {};
  function build() {
    const host = BMS.planEl(E.plan);
    if (!host || host.querySelector(".en-stage")) return;
    css();
    el("div", "bms-bg", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "energy" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "energy") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>SOLAR<br>ENERGY</b><span>INVERTER 01 · ${E.racks * E.perRack} PANELS</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    el("div", "bms-ui bms-clock", host);

    // stage
    const stage = el("div", "en-stage", host);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 1100 720");
    stage.appendChild(svg);
    const A1 = buildArray(svg);
    UI.panels = A1.panels;
    UI.warn = A1.warn;
    UI.svg = svg;
    UI.boxes = A1.boxes.map((b, m) => {
      const box = el("div", "en en-box bms-card", host, `<small><i></i>PV ${m + 1} · MPPT</small><b>–</b>`);
      box.style.left = 400 + b[0] + "px";
      box.style.top = 120 + b[1] + "px";
      return box;
    });

    // left column
    const L = el("div", "en en-col", host);
    Object.assign(L.style, { left: "48px", top: "260px" });
    UI.today = el("div", "bms-card en-card", L,
      `<h4>PRODUCTION TODAY</h4><div class="en-big" data-today></div>
       <div class="en-two"><div><small>PEAK OUTPUT</small><b data-peak></b></div><div><small>EFFICIENCY</small><b data-eff></b></div></div>`);
    UI.inv = el("div", "bms-card en-card", L,
      `<h4>INVERTER 01 <em class="en-tag-ok">ONLINE</em></h4>
       <div class="en-kv"><span>DC input</span><b data-in></b></div>
       <div class="en-kv"><span>AC output</span><b data-out></b></div>
       <div class="en-kv"><span>Temperature</span><b data-t></b></div>`);
    UI.str = el("div", "bms-card en-card", L, `<h4>STRINGS <em data-st></em></h4>` +
      E.ga.strings.map((_, k) => `<div class="en-str" data-k="${k}"><span>PV${k + 1}</span><div class="bar"><div></div></div><b></b></div>`).join(""));

    // right column
    UI.pill = el("div", "en en-pill bms-card", host, `${ICON_SUN}<div><b data-pv></b><span>Solar production now</span></div>`);
    const R = el("div", "en en-col", host);
    Object.assign(R.style, { left: "1542px", top: "190px" });
    UI.pr = el("div", "bms-card en-card", R, `<h4>SOLAR PR · MTD</h4><svg viewBox="0 0 290 130" style="width:100%;height:120px" data-g></svg>
      <div class="en-two"><div><small>SELF-USE</small><b data-self></b></div><div><small>SAVED</small><b data-saved></b></div></div>`);
    UI.bat = el("div", "bms-card en-card", R, `<h4>BATTERY <em data-bs></em></h4><div class="en-big" data-soc></div>
      <div class="en-str" style="margin-top:10px"><span></span><div class="bar"><div data-socbar style="background:${T.accent};box-shadow:0 0 8px rgba(${A},.6)"></div></div><b data-batw></b></div>`);
    UI.grid = el("div", "bms-card en-card", R, `<h4>HOME · GRID</h4>
       <div class="en-kv"><span>Home load</span><b data-load></b></div>
       <div class="en-kv"><span data-gl>Grid</span><b data-grid></b></div>
       <div class="en-kv"><span>EV charging</span><b data-ev></b></div>`);

    // bottom: production over the day
    UI.bottom = el("div", "en en-bottom bms-card", host, `<div class="l"><div class="t">${ICON_BOLT}<div><b data-tk style="font-size:20px;font-weight:600"></b><div style="font-size:12px;color:${T.dim}">Solar production</div></div></div>
       <div class="en-two" style="margin-top:22px"><div><small>NOW</small><b data-now></b></div><div><small>FORECAST</small><b data-fc></b></div></div></div>
       <svg class="ch en-ch" viewBox="0 0 700 150" preserveAspectRatio="none" data-ch></svg>`);

    // alert card for the faulty panel, info card for any panel
    UI.alert = el("div", "en en-alert bms-card", host);
    UI.alert.addEventListener("click", (e) => e.stopPropagation());
    host.addEventListener("click", () => UI.alert.classList.remove("show"));
    UI.panels.forEach((p) => p.g.addEventListener("click", (e) => { e.stopPropagation(); openPanel(p); }));
    UI.warn.addEventListener("click", (e) => { e.stopPropagation(); const f = UI.panels.find((p) => p.n === UI.faultN); if (f) openPanel(f); });
    UI.warn.style.cursor = "pointer";

    Object.values(E.ga).flat().forEach((ga) => BMS.listen(ga, renderSoon));
    render();
  }

  // panel power from its string (strings are measured, panels estimated with a fixed spread)
  function panelW(p) {
    const sw = v(E.ga.strings[p.k]) || 0;
    const ids = UI.panels.filter((q) => q.k === p.k);
    const f = (q) => (q.n === UI.faultN ? 0.16 : spread[q.n - 1]);
    const sum = ids.reduce((a, q) => a + f(q), 0);
    return (sw * f(p)) / sum;
  }

  function openPanel(p) {
    const w = panelW(p), exp = (v(E.ga.strings[p.k]) || 0) / E.perRack;
    const fault = p.n === UI.faultN;
    const a = UI.alert;
    a.classList.toggle("info", !fault);
    a.innerHTML = fault
      ? `<h5>Panel underperforming <span><em>ACTION REQUIRED</em><span class="x">×</span></span></h5>
         <p><b>${w.toFixed(1)} W</b> on panel ${p.n} (string PV${p.k + 1}), expected about <b>${exp.toFixed(0)} W</b>.</p>
         <ul><li>Check the panel for shade, dirt or damage</li><li>Check the connectors and the optimiser</li></ul>
         <button class="bms-btn">CREATE SERVICE TASK</button>`
      : `<h5>Panel ${p.n} <span><em>PV${p.k + 1} · ${E.rackSide[p.k].toUpperCase()}</em><span class="x">×</span></span></h5>
         <p>Output <b>${w.toFixed(1)} W</b> · ${((100 * w) / E.panelWp).toFixed(0)} % of ${E.panelWp} Wp</p>
         <p>String average <b>${exp.toFixed(1)} W</b></p>`;
    a.querySelector(".x").onclick = () => a.classList.remove("show");
    const b = a.querySelector(".bms-btn");
    if (b) b.onclick = () => { b.textContent = "TASK CREATED ✓"; b.disabled = true; };
    const sx = 400 + p.ctr[0], sy = 120 + p.ctr[1];
    a.style.left = Math.min(1500, sx + 30) + "px";
    a.style.top = Math.max(120, sy - 60) + "px";
    a.classList.add("show");
  }

  let rt = 0;
  function renderSoon() { if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 80); }

  function render() {
    const g = E.ga;
    const pv = v(g.pv), load = v(g.load), dcIn = v(g.dcIn) ?? pv, acOut = v(g.acOut) ?? pv;
    UI.faultN = v(g.fault) || 0;

    // panels
    UI.panels.forEach((p) => {
      const w = panelW(p), fault = p.n === UI.faultN;
      p.g.classList.toggle("fault", fault);
      p.lb.classList.toggle("fault", fault);
      p.lb.querySelector("text").textContent = w.toFixed(1) + " W";
      if (fault) {
        UI.warn.style.display = "";
        UI.warn.setAttribute("transform", `translate(${p.ctr[0].toFixed(1)} ${(p.ctr[1] - 34).toFixed(1)})`);
      }
    });
    if (!UI.faultN) UI.warn.style.display = "none";

    // inverter screen + MPPT boxes
    UI.svg.querySelector("[data-inv]").textContent = `IN  ${kW(dcIn)} kW`;
    UI.svg.querySelector("[data-out]").textContent = `OUT ${kW(acOut)} kW`;
    UI.boxes.forEach((b, m) => {
      const w = E.mppt[m].reduce((a, k) => a + (v(g.strings[k]) || 0), 0);
      b.querySelector("b").innerHTML = `${kW(w)}<em>kW</em>`;
    });

    // left
    UI.today.querySelector("[data-today]").innerHTML = `${(v(g.today) ?? 0).toFixed(2)}<em>kWh</em>`;
    UI.today.querySelector("[data-peak]").innerHTML = `${kW(v(g.peak), 1)}<em>kW</em>`;
    UI.today.querySelector("[data-eff]").innerHTML = `${dcIn ? ((100 * acOut) / dcIn).toFixed(1) : "–"}<em>%</em>`;
    UI.inv.querySelector("[data-in]").textContent = `${kW(dcIn)} kW`;
    UI.inv.querySelector("[data-out]").textContent = `${kW(acOut)} kW`;
    UI.inv.querySelector("[data-t]").textContent = `${(v(g.invTemp) ?? 0).toFixed(0)} °C`;
    const max = Math.max(1, ...g.strings.map((s) => v(s) || 0));
    const badK = UI.faultN ? Math.floor((UI.faultN - 1) / E.perRack) : -1;
    UI.str.querySelectorAll(".en-str").forEach((r, k) => {
      const w = v(g.strings[k]) || 0;
      r.classList.toggle("bad", k === badK);
      r.querySelector(".bar div").style.width = (100 * w) / max + "%";
      r.querySelector("b").textContent = kW(w) + " kW";
    });
    const st = UI.str.querySelector("[data-st]");
    st.className = badK >= 0 ? "en-tag-bad" : "en-tag-ok";
    st.textContent = badK >= 0 ? `PV${badK + 1} · CHECK` : "ALL OK";

    // right
    UI.pill.querySelector("[data-pv]").textContent = `${kW(pv)} kW`;
    drawPR(v(g.prWest) || 0, v(g.prEast) || 0);
    const selfUse = pv ? Math.min(100, (100 * Math.min(pv, load || 0)) / pv) : 0;
    UI.pr.querySelector("[data-self]").innerHTML = `${selfUse.toFixed(0)}<em>%</em>`;
    UI.pr.querySelector("[data-saved]").innerHTML = `€ ${(((v(g.prWest) || 0) + (v(g.prEast) || 0)) * 0.28).toFixed(0)}`;
    const soc = v(g.batSoc) ?? 0, bw = v(g.batW) ?? 0;
    UI.bat.querySelector("[data-soc]").innerHTML = `${soc.toFixed(0)}<em>%</em>`;
    UI.bat.querySelector("[data-socbar]").style.width = soc + "%";
    UI.bat.querySelector("[data-batw]").textContent = (bw >= 0 ? "+" : "−") + kW(Math.abs(bw), 1) + " kW";
    const bs = UI.bat.querySelector("[data-bs]");
    bs.className = "en-tag-ok";
    bs.textContent = bw > 50 ? "CHARGING" : bw < -50 ? "DISCHARGING" : "IDLE";
    const grid = v(g.grid) ?? 0;
    UI.grid.querySelector("[data-load]").textContent = `${kW(load)} kW`;
    UI.grid.querySelector("[data-gl]").textContent = grid < 0 ? "Grid export" : "Grid import";
    UI.grid.querySelector("[data-grid]").textContent = `${kW(Math.abs(grid))} kW`;
    UI.grid.querySelector("[data-ev]").textContent = (v(g.ev) || 0) > 50 ? `${kW(v(g.ev), 1)} kW · ${(v(g.evSoc) ?? 0).toFixed(0)} %` : "Not connected";

    // bottom chart
    UI.bottom.querySelector("[data-tk]").textContent = `${(v(g.today) ?? 0).toFixed(2)} kWh`;
    UI.bottom.querySelector("[data-now]").innerHTML = `${kW(pv, 1)}<em>kW</em>`;
    drawDay(v(g.peak) || pv || 0);
  }

  // two arcs like a gauge: west (amber) vs east (teal)
  function drawPR(w, e) {
    const svg = UI.pr.querySelector("[data-g]");
    const cx = 145, cy = 112, r = 86, tot = Math.max(1, w + e);
    const pt = (a) => [cx + r * Math.cos(Math.PI * (1 - a)), cy - r * Math.sin(Math.PI * (1 - a))];
    const arc = (a, b) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return `M${x1.toFixed(1)} ${y1.toFixed(1)}A${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
    const s = w / tot;
    svg.innerHTML = `<path d="${arc(0, 1)}" stroke="rgba(255,255,255,.08)" stroke-width="10" fill="none" stroke-linecap="round"/>
      <path d="${arc(0, Math.max(0.01, s - 0.01))}" stroke="#f2b33d" stroke-width="10" fill="none" stroke-linecap="round" style="filter:drop-shadow(0 0 6px rgba(242,179,61,.7))"/>
      <path d="${arc(Math.min(0.99, s + 0.01), 1)}" stroke="rgb(${CYAN})" stroke-width="10" fill="none" stroke-linecap="round" style="filter:drop-shadow(0 0 6px rgba(${CYAN},.7))"/>
      <text x="${cx - 46}" y="${cy - 14}" text-anchor="middle" fill="#f2b33d" font-size="28" font-family="${T.font}">${w.toFixed(0)}</text>
      <text x="${cx - 46}" y="${cy + 4}" text-anchor="middle" fill="${T.dim}" font-size="11" font-family="${T.font}">West kWh</text>
      <text x="${cx + 46}" y="${cy - 14}" text-anchor="middle" fill="rgb(${CYAN})" font-size="28" font-family="${T.font}">${e.toFixed(0)}</text>
      <text x="${cx + 46}" y="${cy + 4}" text-anchor="middle" fill="${T.dim}" font-size="11" font-family="${T.font}">East kWh</text>`;
  }

  // production over the day: bell curve scaled to today's peak; solid up to now, dashed forecast
  function drawDay(peak) {
    const svg = UI.bottom.querySelector("[data-ch]");
    const W = 700, H = 150, top = 12, bot = 128;
    const now = new Date(), hNow = now.getHours() + now.getMinutes() / 60;
    const kw = (h) => (h < 6.5 || h > 20 ? 0 : Math.max(0, Math.sin(((h - 6.5) / 13.5) * Math.PI)) ** 1.6);
    const pk = Math.max(peak, 1500) / 1000;
    const x = (h) => (h / 24) * W, y = (f) => bot - f * (bot - top);
    let done = "", rest = "";
    for (let h = 0; h <= 24; h += 0.25) (h <= hNow ? (done += `${x(h).toFixed(1)},${y(kw(h)).toFixed(1)} `) : (rest += `${x(h).toFixed(1)},${y(kw(h)).toFixed(1)} `));
    const last = done.trim().split(" ").pop() || `0,${bot}`;
    let fc = 0;
    for (let h = 0; h < 24; h += 0.25) fc += kw(h) * pk * 0.25;
    UI.bottom.querySelector("[data-fc]").innerHTML = `${fc.toFixed(1)}<em>kWh</em>`;
    const labels = [0, 4, 8, 12, 16, 20].map((h) => `<text x="${x(h) + 2}" y="${H}">${String(h).padStart(2, "0")}:00</text>`).join("");
    svg.innerHTML = `<polygon points="0,${bot} ${done}${last.split(",")[0]},${bot}" fill="url(#en_ch)"/>
      <polyline points="${done}" fill="none" stroke="rgb(${CYAN})" stroke-width="2" style="filter:drop-shadow(0 0 4px rgba(${CYAN},.8))"/>
      <polyline points="${last} ${rest}" fill="none" stroke="rgba(${CYAN},.45)" stroke-width="1.5" stroke-dasharray="4 5"/>
      <line x1="${x(hNow)}" y1="${top}" x2="${x(hNow)}" y2="${bot}" stroke="rgba(255,255,255,.25)" stroke-dasharray="2 3"/>
      <line x1="0" y1="${bot}" x2="${W}" y2="${bot}" stroke="rgba(255,255,255,.1)"/>
      <text x="${W - 2}" y="${top + 2}" text-anchor="end">${pk.toFixed(1)} kW</text>${labels}`;
    // the chart gradient lives in the stage svg defs; copy it here once
    if (!svg.querySelector("defs")) svg.insertAdjacentHTML("afterbegin", `<defs><linearGradient id="en_ch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${CYAN})" stop-opacity=".45"/><stop offset="1" stop-color="rgb(${CYAN})" stop-opacity="0"/></linearGradient></defs>`);
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
