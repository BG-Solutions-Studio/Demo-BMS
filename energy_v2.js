"use strict";
// =====================================================================
// ENERGY v2 — solar dashboard, "product shot" layout
// Top: rendered PV array (transparent image) as a hero, solar-now chip and a battery
// card with a state-of-charge trend floating over it.
// Bottom: card grid — home power and sources + last 7 days, production, consumption,
// alerts, CO2 saved, EV battery, site energy today with a 24 h production/consumption chart.
// Needs bms_demo_v10.js loaded first (BMS core, THEME, NAV). Replaces energy_v1.js (same plan).
// Day / week histories are DEMO estimates (curves scaled to the live values); on LM map
// real counters to groups and replace est*() below.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const E = (BMS.ENERGY = {
    plan: 30,
    title: "SOLAR<br>ENERGY",
    subtitle: "PV PLANT · 40 PANELS · 18 kWp",
    kWp: 18, // installed peak power (scale of the production bar)
    loadMax: 15, // kW, scale of the consumption bar
    co2PerKWh: 0.38, // kg CO2 avoided per kWh of solar
    hero: {
      img: "energy/img/solar_array_v1.webp", // transparent PNG/WebP of the array
      left: 330, top: -10, width: 1260, // position on the 1920×1080 plan
      clipBottom: 31, // % cut from the bottom of the image (stray rail pixels)
    },
    ga: {
      pv: "5/1/1", // PV power total            (W)
      load: "5/1/2", // home consumption        (W)
      today: "5/1/3", // production today       (kWh)
      peak: "5/1/8", // peak output today       (W)
      invTemp: "5/1/9", // inverter temperature (°C)
      fault: "5/1/20", // underperforming panel: 0 = none, else panel number
      strings: ["5/1/11", "5/1/12", "5/1/13", "5/1/14"], // string power (W)
      batSoc: "5/3/1", // battery state of charge (%)
      batW: "5/3/2", // battery: + charging / − discharging (W)
      grid: "5/4/1", // grid: + import / − export (W)
      ev: "5/5/1", // EV charger power (W)
      evSoc: "5/5/2", // EV battery (%)
    },
    perString: 10, // panels per string (fault number -> string)
    invTempWarn: 60, // °C
    batLow: 15, // %
  });
  const NS = BMS.NAV.sections.find((s) => s.id === "energy");
  if (NS) NS.plan = E.plan;

  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const v = (ga) => { const x = BMS.value(ga); return x == null || x === "" || isNaN(+x) ? null : +x; };
  const f = (x, d = 2) => (x == null || isNaN(x) ? "–" : x.toFixed(d));
  const A = T.accentRGB;
  const GRID_C = "#9aa6bd"; // grid / consumption colour
  const BAT_C = "56,220,210"; // battery colour (rgb)

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const s = document.createElement("style");
    s.textContent = `
.e2, .e2 * { box-sizing:border-box; }
.e2 { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.e2-glow { position:absolute; left:0; right:0; top:0; height:640px; z-index:1; pointer-events:none;
  background:radial-gradient(ellipse 38% 34% at 50% 44%, rgba(120,150,220,.16), rgba(60,90,160,.05) 55%, transparent 75%); }
.e2-hero { z-index:2; pointer-events:none; }
.e2-hero img { display:block; width:100%; filter:drop-shadow(0 40px 50px rgba(0,0,0,.7)) contrast(1.05); }
.e2-shadow { position:absolute; z-index:1; left:560px; top:470px; width:800px; height:60px; border-radius:50%;
  background:radial-gradient(ellipse at center, rgba(0,0,0,.75), transparent 70%); pointer-events:none; }

.e2-chip { z-index:4; display:flex; align-items:center; gap:12px; padding:10px 18px 10px 12px; border-radius:30px; }
.e2-chip svg { width:30px; height:30px; flex:none; }
.e2-chip b { display:block; font-size:18px; font-weight:600; font-variant-numeric:tabular-nums; }
.e2-chip span { font-size:11px; color:${T.dim}; letter-spacing:.04em; }
.e2-chip .live { width:8px; height:8px; border-radius:50%; background:${T.accent}; box-shadow:0 0 10px rgba(${A},.9); animation:e2Blink 2s infinite; }
.e2-chip.bad .live { background:${T.alarm}; box-shadow:0 0 10px ${T.alarm}; }
@keyframes e2Blink { 50% { opacity:.3; } }

.e2-bat { z-index:4; width:300px; padding:16px 18px 12px; border-radius:18px; }
.e2-bat h4, .e2-c h4 { margin:0; font-size:11px; font-weight:600; letter-spacing:.16em; color:${T.dim}; display:flex; justify-content:space-between; align-items:center; }
.e2-bat h4 em, .e2-c h4 em { font-style:normal; padding:2px 8px; border-radius:10px; font-size:10px; letter-spacing:.06em; background:rgba(${A},.14); color:${T.accent}; }
.e2-bat h4 em.bad, .e2-c h4 em.bad { background:rgba(255,70,90,.18); color:#ff8a96; }
.e2-bat .n { margin-top:6px; font-size:40px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.e2-bat .n small { font-size:15px; color:${T.dim}; margin-left:4px; }
.e2-bat svg { display:block; width:100%; height:64px; margin-top:4px; overflow:visible; }
.e2-bat .ft { display:flex; justify-content:space-between; font-size:11px; color:${T.dim}; margin-top:2px; }

.e2-grid { left:48px; right:48px; top:596px; height:400px; z-index:5; display:grid; gap:14px;
  grid-template-columns:1fr 1.12fr 1.12fr 1fr; grid-template-rows:1fr 1fr; }
.e2-c { position:relative; padding:18px 20px; border-radius:18px; overflow:hidden; display:flex; flex-direction:column; }
.e2-c.tall { grid-row:span 2; }
.e2-pair { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.e2-big { margin-top:10px; font-size:52px; font-weight:300; line-height:1; letter-spacing:-.01em; font-variant-numeric:tabular-nums; }
.e2-big small { font-size:16px; color:${T.dim}; margin-left:6px; letter-spacing:0; }
.e2-mid { margin-top:10px; font-size:34px; font-weight:300; line-height:1; font-variant-numeric:tabular-nums; }
.e2-mid small { font-size:13px; color:${T.dim}; margin-left:5px; }
.e2-rows { margin-top:14px; }
.e2-row { display:flex; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid ${T.line}; font-size:13px; }
.e2-row i { width:7px; height:7px; border-radius:50%; flex:none; }
.e2-row span { flex:1; color:#c9cfdb; }
.e2-row b { font-weight:600; font-variant-numeric:tabular-nums; }
.e2-row b small { font-weight:500; color:${T.dim}; margin-left:3px; font-size:11px; }
.e2-c svg.ch { display:block; width:100%; flex:1; min-height:0; overflow:visible; margin-top:10px; }
.e2-c svg text { fill:${T.dim}; font-size:10px; font-family:${T.font}; }
.e2-two { display:flex; justify-content:space-between; align-items:baseline; margin-top:10px; }
.e2-two div { font-size:30px; font-weight:300; font-variant-numeric:tabular-nums; }
.e2-two small { font-size:11px; color:${T.dim}; margin-left:5px; letter-spacing:.06em; }
.e2-meta { margin-top:auto; display:flex; gap:22px; font-size:11px; color:${T.dim}; letter-spacing:.06em; }
.e2-meta b { color:${T.text}; font-weight:600; margin-left:4px; font-variant-numeric:tabular-nums; }

.e2-alist { margin-top:8px; display:flex; flex-direction:column; gap:6px; font-size:12px; }
.e2-alist div { display:flex; align-items:center; gap:8px; color:#d6dbe6; }
.e2-alist div i { width:7px; height:7px; border-radius:50%; background:${T.alarm}; box-shadow:0 0 8px ${T.alarm}; flex:none; }
.e2-alist div.ok i { background:${T.accent}; box-shadow:0 0 8px rgba(${A},.8); }
.e2-sys { margin-top:auto; display:flex; gap:8px; }
.e2-sys div { flex:1; padding:7px 10px; border-radius:10px; background:rgba(255,255,255,.04); border:1px solid ${T.line}; font-size:10px; font-weight:600; letter-spacing:.12em; color:${T.dim}; display:flex; align-items:center; gap:7px; }
.e2-sys div i { width:6px; height:6px; border-radius:50%; background:${T.accent}; }
.e2-sys div.bad { border-color:rgba(255,70,90,.4); color:#ff9aa5; }
.e2-sys div.bad i { background:${T.alarm}; box-shadow:0 0 6px ${T.alarm}; }
.e2-c.small { align-items:center; text-align:center; }
.e2-c.small h4 { width:100%; }
.e2-c.small .sub { font-size:11px; color:${T.dim}; margin-top:6px; letter-spacing:.04em; }
.e2-c.small svg { width:150px; height:84px; margin-top:auto; overflow:visible; }
`;
    document.head.appendChild(s);
  }

  const ICON_SUN = `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="6.5" fill="${T.accent}"/><g stroke="${T.accent}" stroke-width="2" stroke-linecap="round">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => { const r = (a * Math.PI) / 180; return `<line x1="${(16 + 10 * Math.cos(r)).toFixed(1)}" y1="${(16 + 10 * Math.sin(r)).toFixed(1)}" x2="${(16 + 13.5 * Math.cos(r)).toFixed(1)}" y2="${(16 + 13.5 * Math.sin(r)).toFixed(1)}"/>`; }).join("")}</g></svg>`;

  // -------------------------------------------------------------------
  // DEMO estimates (day profiles, week history)
  // -------------------------------------------------------------------
  const sun = (h) => (h < 6.5 || h > 20 ? 0 : Math.max(0, Math.sin(((h - 6.5) / 13.5) * Math.PI)) ** 1.6); // 0…1
  const use = (h) => 0.55 + 1.3 * Math.exp(-(((h - 7.5) / 1.2) ** 2)) + 2.2 * Math.exp(-(((h - 19.5) / 2) ** 2)) + 0.5 * Math.exp(-(((h - 13) / 3) ** 2)); // kW
  const hNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const integ = (fn, a, b) => { let s = 0; for (let h = a; h < b; h += 0.05) s += fn(h) * 0.05; return s; };

  // energy today: production scaled so its integral up to now = today counter
  function estToday(todayKWh, peakW) {
    const now = hNow();
    const shape = integ(sun, 0, now);
    const k = shape > 0.05 ? todayKWh / shape : Math.max(peakW, 1500) / 1000; // kW at full sun
    const prod = (h) => k * sun(h);
    const prodNow = integ(prod, 0, now);
    const consNow = integ(use, 0, now);
    const self = integ((h) => Math.min(prod(h), use(h)), 0, now);
    return { k, prod, prodNow, consNow, self };
  }
  // last 7 days (deterministic pseudo history around today)
  function estWeek(todayKWh) {
    const base = Math.max(todayKWh, 30);
    const day = new Date();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(day); d.setDate(day.getDate() - 6 + i);
      const r = ((Math.sin((d.getDate() + 3) * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const p = i === 6 ? todayKWh : base * (0.55 + 0.6 * r);
      const c = 26 + 12 * (((Math.sin(d.getDate() * 78.233) * 12345.678) % 1 + 1) % 1);
      return { d, p, c };
    });
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const UI = {};
  const socHist = []; // battery SOC samples [{t, soc}]

  function build() {
    const host = BMS.planEl(E.plan);
    if (!host || host.querySelector(".e2-hero")) return;
    css();
    el("div", "bms-bg", host);
    el("div", "e2-glow", host);
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "energy" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "energy") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
    });
    el("div", "bms-ui bms-title", host, `<b>${E.title}</b><span>${E.subtitle}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    el("div", "bms-ui bms-clock", host);

    // hero
    const H = E.hero;
    el("div", "e2-shadow", host);
    const hero = el("div", "e2 e2-hero", host, `<img src="${H.img}" alt="">`);
    Object.assign(hero.style, { left: H.left + "px", top: H.top + "px", width: H.width + "px", clipPath: `inset(0 0 ${H.clipBottom}% 0)` });
    UI.chip = el("div", "e2 e2-chip bms-card", host, `${ICON_SUN}<div><b data-pv></b><span data-pvs></span></div><i class="live"></i>`);
    Object.assign(UI.chip.style, { left: "250px", top: "340px" });
    UI.bat = el("div", "e2 e2-bat bms-card", host,
      `<h4>BATTERY <em data-bs></em></h4><div class="n" data-soc></div><svg viewBox="0 0 264 64" preserveAspectRatio="none" data-sp></svg>
       <div class="ft"><span>−12 h</span><span data-bw></span><span>now</span></div>`);
    Object.assign(UI.bat.style, { left: "1450px", top: "150px" });

    // cards
    const G = el("div", "e2 e2-grid", host);
    UI.power = el("div", "bms-card e2-c tall", G,
      `<h4>SITE POWER · kW</h4><div class="e2-big" data-load></div>
       <div class="e2-meta" style="margin-top:8px" data-use></div>
       <div class="e2-rows">
         <div class="e2-row"><i style="background:${T.accent}"></i><span>Solar</span><b data-s1></b></div>
         <div class="e2-row"><i style="background:${GRID_C}"></i><span>Grid</span><b data-s2></b></div>
         <div class="e2-row"><i style="background:rgb(${BAT_C})"></i><span>Battery</span><b data-s3></b></div>
       </div>
       <svg class="ch" viewBox="0 0 360 150" preserveAspectRatio="none" data-wk></svg>`);
    UI.prod = el("div", "bms-card e2-c", G,
      `<h4>PRODUCTION · kW <em data-pl></em></h4><div class="e2-mid" data-p></div>
       <svg class="ch" viewBox="0 0 400 46" preserveAspectRatio="none" data-pb></svg>
       <div class="e2-meta"><span>TODAY<b data-pt></b></span><span>PEAK<b data-pk></b></span></div>`);
    UI.cons = el("div", "bms-card e2-c", G,
      `<h4>CONSUMPTION · kW <em data-cl></em></h4><div class="e2-mid" data-c></div>
       <svg class="ch" viewBox="0 0 400 46" preserveAspectRatio="none" data-cb></svg>
       <div class="e2-meta"><span data-gl>GRID</span><span>EV<b data-ev></b></span></div>`);
    UI.site = el("div", "bms-card e2-c tall", G,
      `<h4>SITE ENERGY TODAY · kWh</h4>
       <div class="e2-two"><div data-ep></div><div data-ec></div></div>
       <div class="e2-rows">
         <div class="e2-row"><i style="background:${T.accent}"></i><span>Solar → home</span><b data-r1></b></div>
         <div class="e2-row"><i style="background:rgb(${BAT_C})"></i><span>Solar → battery · grid</span><b data-r2></b></div>
         <div class="e2-row"><i style="background:${GRID_C}"></i><span>Grid → home</span><b data-r3></b></div>
       </div>
       <svg class="ch" viewBox="0 0 360 150" preserveAspectRatio="none" data-day></svg>`);
    UI.alerts = el("div", "bms-card e2-c", G,
      `<h4>ALERTS <em data-ac></em></h4><div class="e2-alist" data-al></div>
       <div class="e2-sys"><div data-sy="inv"><i></i>INVERTER</div><div data-sy="str"><i></i>STRINGS</div><div data-sy="bat"><i></i>BATTERY</div></div>`);
    const pair = el("div", "e2-pair", G);
    UI.co2 = el("div", "bms-card e2-c small", pair, `<h4>CO₂</h4><div class="sub">Emissions saved today</div><svg viewBox="0 0 150 84" data-g></svg>`);
    UI.evc = el("div", "bms-card e2-c small", pair, `<h4>EV</h4><div class="sub" data-evs></div><svg viewBox="0 0 150 84" data-g></svg>`);

    Object.values(E.ga).flat().forEach((ga) => BMS.listen(ga, renderSoon));
    render();
    setInterval(render, 60000); // day chart "now" line, histories
  }

  let rt = 0;
  function renderSoon() { if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 120); }

  // ----- small drawing helpers ---------------------------------------
  // horizontal scale bar (reference style): thin track, thick fill, marker with label
  function scaleBar(svg, val, max, color, marks) {
    const W = 400, y = 26, x = (k) => (Math.max(0, Math.min(1, k / max)) * W).toFixed(1);
    svg.innerHTML = `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="rgba(255,255,255,.14)" stroke-width="1"/>
      <line x1="0" y1="${y}" x2="${x(val)}" y2="${y}" stroke="${color}" stroke-width="4" stroke-linecap="round" style="filter:drop-shadow(0 0 5px ${color})"/>
      ${marks.map((m) => `<line x1="${x(m)}" y1="${y - 14}" x2="${x(m)}" y2="${y + 4}" stroke="rgba(255,255,255,.22)"/>`).join("")}
      <text x="0" y="${y + 18}">0</text>${marks.map((m) => `<text x="${x(m)}" y="${y + 18}" text-anchor="middle">${m}</text>`).join("")}
      <text x="${W}" y="${y + 18}" text-anchor="end">${max}</text>`;
  }
  // semicircle gauge with value in the middle
  function gauge(svg, k, txt, color) {
    const cx = 75, cy = 76, r = 62, pt = (a) => [cx - r * Math.cos(Math.PI * a), cy - r * Math.sin(Math.PI * a)];
    const arc = (a) => { const [x, y] = pt(a); return `M${cx - r} ${cy}A${r} ${r} 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`; };
    k = Math.max(0.001, Math.min(1, k));
    svg.innerHTML = `<path d="${arc(1)}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="6"/>
      <path d="${arc(k)}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round" style="filter:drop-shadow(0 0 5px ${color})"/>
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" style="fill:${T.text};font-size:26px;font-weight:300">${txt}</text>`;
  }

  // ----- render -------------------------------------------------------
  function render() {
    const g = E.ga;
    const pv = (v(g.pv) || 0) / 1000, load = (v(g.load) || 0) / 1000, grid = (v(g.grid) || 0) / 1000;
    const batW = (v(g.batW) || 0) / 1000, soc = v(g.batSoc) ?? 0, ev = (v(g.ev) || 0) / 1000, evSoc = v(g.evSoc) ?? 0;
    const today = v(g.today) || 0, peak = v(g.peak) || 0, fault = v(g.fault) || 0, invT = v(g.invTemp) || 0;

    // hero
    UI.chip.querySelector("[data-pv]").textContent = `${f(pv)} kW`;
    UI.chip.querySelector("[data-pvs]").textContent = `Solar now · ${((100 * pv) / E.kWp).toFixed(0)} % of ${E.kWp} kWp`;
    UI.chip.classList.toggle("bad", !!fault);
    const now = Date.now();
    if (!socHist.length) for (let i = 48; i > 0; i--) { const h = hNow() - i / 4; socHist.push({ t: now - i * 900000, soc: Math.max(5, Math.min(100, soc - 30 * sun(h) * 0.5 + 18 * Math.sin(h / 3))) }); }
    if (now - socHist[socHist.length - 1].t > 60000) { socHist.push({ t: now, soc }); while (socHist.length > 60) socHist.shift(); }
    const pts = socHist.concat([{ t: now, soc }]);
    const t0 = now - 12 * 3600000;
    const sp = pts.filter((p) => p.t >= t0).map((p) => `${(((p.t - t0) / (12 * 3600000)) * 264).toFixed(1)},${(60 - (p.soc / 100) * 56).toFixed(1)}`).join(" ");
    UI.bat.querySelector("[data-sp]").innerHTML = `<defs><linearGradient id="e2_sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(${BAT_C})" stop-opacity=".35"/><stop offset="1" stop-color="rgb(${BAT_C})" stop-opacity="0"/></linearGradient></defs>
      <polygon points="0,64 ${sp} 264,64" fill="url(#e2_sp)"/><polyline points="${sp}" fill="none" stroke="rgb(${BAT_C})" stroke-width="1.6" style="filter:drop-shadow(0 0 4px rgba(${BAT_C},.8))"/>`;
    UI.bat.querySelector("[data-soc]").innerHTML = `${soc.toFixed(0)}<small>%</small>`;
    const bs = UI.bat.querySelector("[data-bs]");
    bs.textContent = batW > 0.05 ? "CHARGING" : batW < -0.05 ? "DISCHARGING" : "IDLE";
    bs.className = soc < E.batLow ? "bad" : "";
    UI.bat.querySelector("[data-bw]").textContent = `${batW >= 0 ? "+" : "−"}${f(Math.abs(batW), 1)} kW`;

    // site power (home + EV + battery charging) and where it comes from
    const fromGrid = Math.max(grid, 0), fromBat = Math.max(-batW, 0);
    const fromSolar = Math.max(0, pv - Math.max(-grid, 0) - Math.max(batW, 0)); // solar used on site
    UI.power.querySelector("[data-load]").innerHTML = `${f(fromSolar + fromGrid + fromBat)}<small>kW</small>`;
    UI.power.querySelector("[data-use]").innerHTML = `HOME<b>${f(load)} kW</b>&nbsp;&nbsp; EV<b>${ev > 0.05 ? f(ev, 1) + " kW" : "–"}</b>`;
    UI.power.querySelector("[data-s1]").textContent = f(fromSolar);
    UI.power.querySelector("[data-s2]").textContent = f(fromGrid);
    UI.power.querySelector("[data-s3]").textContent = f(fromBat);
    drawWeek(estWeek(today));

    // production / consumption
    UI.prod.querySelector("[data-p]").innerHTML = `${f(pv)}<small>kW</small>`;
    const pl = pv / E.kWp, plE = UI.prod.querySelector("[data-pl]");
    plE.textContent = pl < 0.15 ? "LOW" : pl < 0.6 ? "NORMAL" : "HIGH";
    scaleBar(UI.prod.querySelector("[data-pb]"), pv, E.kWp, T.accent, [E.kWp / 2]);
    UI.prod.querySelector("[data-pt]").textContent = `${f(today)} kWh`;
    UI.prod.querySelector("[data-pk]").textContent = `${f(peak / 1000, 1)} kW`;
    UI.cons.querySelector("[data-c]").innerHTML = `${f(load)}<small>kW</small>`;
    const cl = UI.cons.querySelector("[data-cl]");
    cl.textContent = load > E.loadMax * 0.7 ? "HIGH" : "NORMAL";
    cl.className = load > E.loadMax * 0.7 ? "bad" : "";
    scaleBar(UI.cons.querySelector("[data-cb]"), load, E.loadMax, GRID_C, [E.loadMax / 2]);
    UI.cons.querySelector("[data-gl]").innerHTML = `${grid < 0 ? "GRID EXPORT" : "GRID IMPORT"}<b>${f(Math.abs(grid))} kW</b>`;
    UI.cons.querySelector("[data-ev]").textContent = ev > 0.05 ? `${f(ev, 1)} kW` : "–";

    // site energy today
    const D = estToday(today, peak);
    UI.site.querySelector("[data-ep]").innerHTML = `${f(today)}<small>PRODUCED</small>`;
    UI.site.querySelector("[data-ec]").innerHTML = `${f(D.consNow)}<small>CONSUMED</small>`;
    const selfK = D.prodNow > 0 ? D.self * (today / D.prodNow) : 0;
    UI.site.querySelector("[data-r1]").textContent = f(selfK);
    UI.site.querySelector("[data-r2]").textContent = f(Math.max(0, today - selfK));
    UI.site.querySelector("[data-r3]").textContent = f(Math.max(0, D.consNow - selfK));
    drawDay(D);

    // alerts
    const list = [];
    if (fault) list.push(`Panel ${fault} underperforming · PV${Math.floor((fault - 1) / E.perString) + 1}`);
    if (invT > E.invTempWarn) list.push(`Inverter temperature ${invT.toFixed(0)} °C`);
    if (soc < E.batLow) list.push(`Battery low · ${soc.toFixed(0)} %`);
    const ac = UI.alerts.querySelector("[data-ac]");
    ac.textContent = list.length ? `${list.length} ACTIVE` : "ALL OK";
    ac.className = list.length ? "bad" : "";
    UI.alerts.querySelector("[data-al]").innerHTML = list.length
      ? list.map((t) => `<div><i></i>${t}</div>`).join("")
      : `<div class="ok"><i></i>All systems running normally</div>`;
    UI.alerts.querySelector('[data-sy="inv"]').classList.toggle("bad", invT > E.invTempWarn);
    UI.alerts.querySelector('[data-sy="str"]').classList.toggle("bad", !!fault);
    UI.alerts.querySelector('[data-sy="bat"]').classList.toggle("bad", soc < E.batLow);

    // CO2 + EV
    const co2 = today * E.co2PerKWh;
    gauge(UI.co2.querySelector("[data-g]"), co2 / (E.kWp * 5 * E.co2PerKWh), co2.toFixed(0) + " kg", T.accent);
    UI.evc.querySelector("[data-evs]").textContent = ev > 0.05 ? `Charging · ${f(ev, 1)} kW` : "Not charging";
    gauge(UI.evc.querySelector("[data-g]"), evSoc / 100, evSoc.toFixed(0) + " %", `rgb(${BAT_C})`);
  }

  // last 7 days: production up (accent), consumption down (grey)
  function drawWeek(W) {
    const svg = UI.power.querySelector("[data-wk]");
    const w = 360, mid = 70, hUp = 52, hDn = 44, max = Math.max(...W.map((d) => Math.max(d.p, d.c)), 1);
    const step = w / 7;
    const bars = W.map((d, i) => {
      const x = (i + 0.5) * step, up = (d.p / max) * hUp, dn = (d.c / max) * hDn, last = i === 6;
      return `<line x1="${x}" y1="${mid - 2}" x2="${x}" y2="${(mid - 2 - up).toFixed(1)}" stroke="${T.accent}" stroke-width="${last ? 5 : 3}" stroke-linecap="round" ${last ? `style="filter:drop-shadow(0 0 5px rgba(${A},.8))"` : `opacity=".75"`}/>
        <line x1="${x}" y1="${mid + 2}" x2="${x}" y2="${(mid + 2 + dn).toFixed(1)}" stroke="${GRID_C}" stroke-width="${last ? 5 : 3}" stroke-linecap="round" opacity="${last ? 1 : 0.55}"/>
        <text x="${x}" y="142" text-anchor="middle">${last ? "TODAY" : d.d.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase()}</text>`;
    }).join("");
    svg.innerHTML = `<text x="0" y="10">LAST 7 DAYS · kWh</text><line x1="0" y1="${mid}" x2="${w}" y2="${mid}" stroke="rgba(255,255,255,.08)"/>${bars}`;
  }

  // 24 h: production (accent area) and consumption (grey step), past solid, future dashed
  function drawDay(D) {
    const svg = UI.site.querySelector("[data-day]");
    const W = 360, top = 18, bot = 124, now = hNow();
    const hrs = Array.from({ length: 24 }, (_, h) => ({ h, p: integ(D.prod, h, h + 1), c: integ(use, h, h + 1) }));
    const max = Math.max(...hrs.map((x) => Math.max(x.p, x.c)), 1);
    const x = (h) => (h / 24) * W, y = (k) => bot - (k / max) * (bot - top);
    const step = (key, from, to) => hrs.filter((r) => r.h + 1 > from && r.h < to).map((r) => `${x(Math.max(r.h, from)).toFixed(1)},${y(r[key]).toFixed(1)} ${x(Math.min(r.h + 1, to)).toFixed(1)},${y(r[key]).toFixed(1)}`).join(" ");
    const pPast = step("p", 0, now), pFut = step("p", now, 24), cPast = step("c", 0, now), cFut = step("c", now, 24);
    const lastX =(s) => (s.trim().split(" ").pop() || "0,0").split(",")[0];
    svg.innerHTML = `<defs><linearGradient id="e2_day" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${T.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${T.accent}" stop-opacity="0"/></linearGradient></defs>
      <text x="0" y="8">24 h · kWh per hour</text>
      <line x1="0" y1="${bot}" x2="${W}" y2="${bot}" stroke="rgba(255,255,255,.1)"/>
      ${pPast ? `<polygon points="${x(0)},${bot} ${pPast} ${lastX(pPast)},${bot}" fill="url(#e2_day)"/><polyline points="${pPast}" fill="none" stroke="${T.accent}" stroke-width="1.8" style="filter:drop-shadow(0 0 4px rgba(${A},.8))"/>` : ""}
      ${pFut ? `<polyline points="${pFut}" fill="none" stroke="rgba(${A},.45)" stroke-width="1.2" stroke-dasharray="3 4"/>` : ""}
      ${cPast ? `<polyline points="${cPast}" fill="none" stroke="${GRID_C}" stroke-width="1.6"/>` : ""}
      ${cFut ? `<polyline points="${cFut}" fill="none" stroke="${GRID_C}" stroke-opacity=".45" stroke-width="1.2" stroke-dasharray="3 4"/>` : ""}
      <line x1="${x(now).toFixed(1)}" y1="${top}" x2="${x(now).toFixed(1)}" y2="${bot}" stroke="rgba(255,255,255,.3)" stroke-dasharray="2 3"/>
      ${[0, 6, 12, 18].map((h) => `<text x="${x(h) + 1}" y="${bot + 16}">${String(h).padStart(2, "0")}:00</text>`).join("")}
      <text x="${W}" y="${bot + 16}" text-anchor="end">24:00</text>`;
  }

  function init() { build(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
