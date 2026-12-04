"use strict";
// =====================================================================
// HOME v3 — X-ray overview of the villa (prototype)
// v3: facade drawing moved to home/img (the Illustrator sources now live outside the repo).
// Photo of the house -> scan line -> X-ray of the same view (house_view_from_gate SVG)
// with live callouts (lights, solar, climate, security, garage) and summary cards.
// v2: total lights counts each circuit once (staircase is shown on two floors).
// Needs bms_demo_v8.js loaded first (BMS core, THEME, NAV, LIGHTING config).
// Loaded after bms_demo_v8.js, before DOMContentLoaded.
// =====================================================================
(function () {
  const BMS = window.BMS;
  const T = BMS.THEME;

  // -------------------------------------------------------------------
  // CONFIG
  // -------------------------------------------------------------------
  const HOME = (BMS.HOME = {
    plan: 1,
    svg: "home/img/house_view_from_gate_v3.svg", // facade drawing (geometry from Illustrator)
    photo: "home/img/house_photo_v1.jpg", // render made from the same drawing
    stage: { x: 326, y: 190, k: 0.66 }, // 1920x1080 drawing scaled into the page
    scanMs: 2400,
    // KNX groups (demo values come from the simulator)
    ga: {
      temp: "3/1/1", hum: "3/1/2", // indoor average
      pv: "5/1/1", load: "5/1/2", // W
      alarm: "40/1/5", armed: "8/1/1",
      gate: "6/1/1", garage: "6/1/2", // 0 closed, 1 open
      outTemp: "7/1/1", wind: "7/1/2", lux: "7/1/3",
    },
    // floors of the facade: wall ids / window position -> plan
    floors: { upper: 11, ground: 10 },
    // callouts: at = point on the drawing (svg coords), dir = leader up/down, len = px
    callouts: [
      { id: "lights", title: "LIGHTS", at: [775, 400], dir: "up", len: 210, go: 11 },
      { id: "solar", title: "SOLAR", at: [1420, 425], dir: "up", len: 250 },
      { id: "climate", title: "CLIMATE", at: [270, 660], dir: "down", len: 270 },
      { id: "security", title: "SECURITY", at: [535, 690], dir: "down", len: 250 },
      { id: "garage", title: "GARAGE", at: [1030, 700], dir: "down", len: 250 },
    ],
  });

  const NAV_HOME = BMS.NAV.sections.find((s) => s.id === "home");
  if (NAV_HOME) NAV_HOME.plan = HOME.plan; // HOME tab becomes active everywhere

  // -------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------
  const el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const S = HOME.stage;
  const toPage = ([x, y]) => [S.x + S.k * x, S.y + S.k * y];
  const fmt = (v, d = 0) => (v == null || isNaN(v) ? "–" : (+v).toFixed(d));
  const kW = (w) => fmt((+w || 0) / 1000, 1);

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  function css() {
    const A = T.accentRGB;
    const s = document.createElement("style");
    s.id = "home-css";
    s.textContent = `
.hm-stage { position:absolute; width:1920px; height:1080px; transform-origin:0 0; z-index:2; }
.hm-photo, .hm-xray { position:absolute; inset:0; }
.hm-photo img { width:100%; height:100%; display:block; object-fit:fill; filter:brightness(.8) saturate(.85) contrast(1.05);
  -webkit-mask-image: radial-gradient(ellipse 58% 56% at 52% 58%, #000 35%, transparent 80%);
          mask-image: radial-gradient(ellipse 58% 56% at 52% 58%, #000 35%, transparent 80%); }
.hm-xray svg { width:100%; height:100%; display:block; overflow:visible; }
.hm-scan { position:absolute; top:6%; bottom:6%; width:2px; margin-left:-1px; z-index:3; pointer-events:none;
  background:linear-gradient(180deg, transparent, rgba(${A},1) 15%, rgba(${A},1) 85%, transparent);
  box-shadow:0 0 18px 4px rgba(${A},.55), 0 0 60px 10px rgba(${A},.18); opacity:0; }
.hm-scan.run { opacity:1; }

/* x-ray drawing */
.xr-hide { display:none; }
.xr-wall { fill:rgba(90,140,255,.05); stroke:rgba(150,190,255,.55); stroke-width:1.2; stroke-linejoin:round; transition:fill .3s, stroke .3s; }
.xr-edge { fill:none; stroke:rgba(150,190,255,.35); stroke-width:1; }
.xr-glass { fill:rgba(60,120,255,.10); stroke:rgba(150,190,255,.6); stroke-width:1; transition:fill .6s, filter .6s; }
.xr-glass.lit { fill:rgba(${A},var(--lit,.3)); stroke:rgba(${A},.9); filter:drop-shadow(0 0 10px rgba(${A},.55)); }
.xr-mull { stroke:rgba(150,190,255,.45); stroke-width:1; }
.xr-door { fill:rgba(90,140,255,.10); stroke:rgba(150,190,255,.7); stroke-width:1.2; transition:transform .9s ease, opacity .9s; }
.xr-door-line { stroke:rgba(150,190,255,.35); stroke-width:1; fill:none; transition:opacity .9s; }
.xr-house { filter:drop-shadow(0 0 6px rgba(110,160,255,.35)); }
.xr-floor { cursor:pointer; }
.xr-floor:hover .xr-wall, .xr-floor.hl .xr-wall { fill:rgba(${A},.07); stroke:rgba(${A},.85); }
.xr-ground-grid { stroke:rgba(110,150,230,.12); stroke-width:1; }
.garage-open .xr-door { opacity:.15; }
.garage-open .xr-door-line { opacity:0; }

/* callouts */
.hm-lines { position:absolute; inset:0; z-index:4; pointer-events:none; overflow:visible; }
.hm-lines line { stroke:rgba(238,240,244,.7); stroke-width:1; }
.hm-lines circle.dot { fill:${T.accent}; }
.hm-lines circle.ring { fill:none; stroke:${T.accent}; stroke-width:1; animation:hmPulse 2.4s ease-out infinite; transform-box:fill-box; transform-origin:center; }
@keyframes hmPulse { 0% { transform:scale(.6); opacity:.9; } 100% { transform:scale(2.6); opacity:0; } }
.hm-call, .hm-col { font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; }
.hm-call { position:absolute; z-index:5; padding-left:10px; cursor:default; white-space:nowrap; }
.hm-call.go { cursor:pointer; }
.hm-call small { display:block; font-size:12px; font-weight:600; letter-spacing:.2em; color:${T.dim}; }
.hm-call .v { font-size:30px; font-weight:600; line-height:1.1; color:${T.text}; }
.hm-call .v em { font-style:normal; font-size:15px; font-weight:500; color:${T.dim}; margin-left:6px; }
.hm-call .s { font-size:12px; font-weight:500; color:${T.dim}; margin-top:2px; }
.hm-call.go:hover .v { color:${T.accent}; }
.hm-call.go small::after { content:" →"; color:${T.accent}; }
.hm-call.alarm .v { color:${T.alarm}; }

/* side cards */
.hm-col { position:absolute; z-index:5; width:330px; display:flex; flex-direction:column; gap:14px; }
.hm-col h2 { margin:0; padding-bottom:12px; border-bottom:1px solid ${T.lineStrong}; font-size:15px; font-weight:700; letter-spacing:.14em; }
.hm-card { padding:18px 20px; }
.hm-card small { display:block; font-size:11px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.hm-card .big { margin-top:4px; font-size:40px; font-weight:500; color:${T.accent}; font-variant-numeric:tabular-nums; }
.hm-card .big em { font-style:normal; font-size:17px; color:${T.dim}; margin-left:6px; }
.hm-kv { display:flex; justify-content:space-between; margin-top:10px; font-size:13px; font-weight:500; }
.hm-kv span { color:${T.dim}; }
.hm-stat { display:flex; align-items:center; gap:12px; font-size:14px; font-weight:600; letter-spacing:.06em; }
.hm-stat i { width:10px; height:10px; border-radius:50%; background:${T.accent}; box-shadow:0 0 10px rgba(${A},.8); }
.hm-stat.alarm i { background:${T.alarm}; box-shadow:0 0 10px ${T.alarm}; }
.hm-stat.alarm { color:${T.alarm}; }
.hm-spark { width:100%; height:54px; margin-top:8px; display:block; }
.hm-floor { display:flex; align-items:center; gap:12px; padding:10px 4px; cursor:pointer; border-radius:10px; }
.hm-floor:hover { background:rgba(255,255,255,.04); }
.hm-floor b { width:44px; font-size:14px; font-weight:600; }
.hm-floor .bar { flex:1; height:6px; border-radius:3px; background:rgba(255,255,255,.08); overflow:hidden; }
.hm-floor .bar div { height:100%; width:0; background:${T.accent}; box-shadow:0 0 8px rgba(${A},.7); transition:width .4s; }
.hm-floor span { width:56px; text-align:right; font-size:12px; font-weight:600; color:${T.dim}; font-variant-numeric:tabular-nums; }

/* photo / x-ray switch */
.hm-mode { left:50%; bottom:34px; transform:translateX(-50%); }
.hm-mode .bms-tab { min-width:120px; height:40px; font-size:13px; }
.hm-mode.bms-tabs { top:auto; }
`;
    document.head.appendChild(s);
  }

  // -------------------------------------------------------------------
  // X-RAY: inline the facade SVG and restyle it (geometry untouched)
  // -------------------------------------------------------------------
  // Illustrator classes in house_view_from_gate_v3.svg -> role
  const ROLE = {
    st18: "hide", st17: "hide", st2: "hide", st0: "hide", st1: "hide", // sky, lawn, drive, path
    st16: "glass", st14: "mull", st15: "door", st9: "door-line", st4: "door", st12: "door-line",
    st11: "edge", st13: "edge",
  };

  async function buildXray(box) {
    let txt;
    try {
      txt = await (await fetch(HOME.svg)).text();
    } catch (e) {
      console.warn("[HOME] svg not loaded", e);
      return;
    }
    txt = txt.replace(/<\?xml[^>]*>/, "").replace(/<style>[\s\S]*?<\/style>/, "");
    box.innerHTML = txt;
    const svg = box.querySelector("svg");
    svg.removeAttribute("id");
    const house = svg.querySelector("#Layer_11") || svg;
    house.classList.add("xr-house");

    // ground grid under the house (perspective lines towards the vanishing point)
    const NS = "http://www.w3.org/2000/svg";
    const grid = document.createElementNS(NS, "g");
    for (let i = -10; i <= 14; i++) {
      const l = document.createElementNS(NS, "line");
      l.setAttribute("class", "xr-ground-grid");
      l.setAttribute("x1", 960 + i * 160);
      l.setAttribute("y1", 1080);
      l.setAttribute("x2", 960 + i * 22);
      l.setAttribute("y2", 760);
      grid.appendChild(l);
    }
    for (const y of [800, 850, 920, 1010]) {
      const l = document.createElementNS(NS, "line");
      l.setAttribute("class", "xr-ground-grid");
      l.setAttribute("x1", -200);
      l.setAttribute("x2", 2120);
      l.setAttribute("y1", y);
      l.setAttribute("y2", y);
      grid.appendChild(l);
    }
    svg.insertBefore(grid, svg.firstChild);

    const up = document.createElementNS(NS, "g");
    const gnd = document.createElementNS(NS, "g");
    up.setAttribute("class", "xr-floor");
    gnd.setAttribute("class", "xr-floor");
    up.dataset.plan = HOME.floors.upper;
    gnd.dataset.plan = HOME.floors.ground;

    const items = [...svg.querySelectorAll("polygon, polyline, line, rect, path")].filter((n) => !grid.contains(n));
    items.forEach((n) => {
      const cls = n.getAttribute("class") || "";
      const role = ROLE[cls] || "wall";
      n.removeAttribute("class");
      n.classList.add("xr-" + role);
      if (role === "hide") return;
      // which floor: walls by id, the rest by position (upper floor sits above y≈555 left of the garage)
      const id = n.id || (n.parentNode && n.parentNode.id) || "";
      const cy = centreY(n), cx = centreX(n);
      const isUp = /^upper/.test(id) || (!/^(ground|garage|soffit|entrance)/.test(id) && cy < 552 && cx < 1330);
      if (role === "glass") n.dataset.floor = isUp ? "upper" : cx > 1600 ? "garage" : "ground";
      if (role === "door" || role === "door-line") {
        if (cx > 700 && cx < 1360 && cy > 560) n.classList.add("garage-part");
      }
      if (role === "hide") return;
      (isUp ? up : gnd).appendChild(n);
    });
    house.appendChild(gnd);
    house.appendChild(up);
    [up, gnd].forEach((g) => {
      g.addEventListener("click", () => BMS.go(+g.dataset.plan));
      g.addEventListener("mouseenter", () => g.classList.add("hl"));
      g.addEventListener("mouseleave", () => g.classList.remove("hl"));
      const t = document.createElementNS(NS, "title");
      t.textContent = g === up ? "First floor — open lighting plan" : "Ground floor — open lighting plan";
      g.appendChild(t);
    });
    HOME._svg = svg;
    paintLights();
  }

  function pts(n) {
    if (n.points && n.points.length) return [...n.points].map((p) => [p.x, p.y]);
    if (n.localName === "line") return [[+n.getAttribute("x1"), +n.getAttribute("y1")], [+n.getAttribute("x2"), +n.getAttribute("y2")]];
    if (n.localName === "rect") return [[+n.getAttribute("x") || 0, +n.getAttribute("y") || 0]];
    return [[0, 0]];
  }
  const centreY = (n) => { const p = pts(n); return p.reduce((a, q) => a + q[1], 0) / p.length; };
  const centreX = (n) => { const p = pts(n); return p.reduce((a, q) => a + q[0], 0) / p.length; };

  // -------------------------------------------------------------------
  // LIVE DATA
  // -------------------------------------------------------------------
  const lights = {}; // plan -> { on, total }
  const lightsAll = { on: 0, total: 0 }; // whole house, each circuit (group) once
  function lightsCount() {
    const seen = {};
    lightsAll.on = lightsAll.total = 0;
    Object.keys(BMS.LIGHTING.floors).forEach((p) => {
      let on = 0, total = 0;
      BMS.LIGHTING.floors[p].rooms.forEach((r) =>
        r.circuits.forEach((c) => {
          total++;
          const v = c.ga.dim ? +BMS.value(c.ga.valSts) > 0 || !!+BMS.value(c.ga.swSts) : !!+BMS.value(c.ga.swSts);
          if (v) on++;
          if (!seen[c.ga.sw]) {
            seen[c.ga.sw] = 1;
            lightsAll.total++;
            if (v) lightsAll.on++;
          }
        })
      );
      lights[p] = { on, total };
    });
  }

  function paintLights() {
    if (!HOME._svg) return;
    const frac = (p) => (lights[p] ? lights[p].on / lights[p].total : 0);
    const level = { upper: frac(HOME.floors.upper), ground: frac(HOME.floors.ground), garage: 0 };
    // garage light lives in the garden plan (circuit "garage")
    const gc = findCircuit(12, "garage");
    if (gc && +BMS.value(gc.ga.swSts)) level.garage = 1;
    HOME._svg.querySelectorAll(".xr-glass").forEach((g) => {
      const f = level[g.dataset.floor] || 0;
      g.classList.toggle("lit", f > 0);
      g.style.setProperty("--lit", (0.12 + 0.45 * f).toFixed(2));
    });
  }

  function findCircuit(plan, id) {
    const F = BMS.LIGHTING.floors[plan];
    if (!F) return null;
    for (const r of F.rooms) for (const c of r.circuits) if (c.id === id) return c;
    return null;
  }

  // -------------------------------------------------------------------
  // PAGE
  // -------------------------------------------------------------------
  const UI = {};

  function build() {
    const host = BMS.planEl(HOME.plan);
    if (!host || host.querySelector(".hm-stage")) return;
    css();
    el("div", "bms-bg", host);

    // tabs (same look as the other pages)
    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s.id === "home" ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready && s.id !== "home") t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
      if (!ready) t.title = "Coming soon";
    });
    el("div", "bms-ui bms-title", host, `<b>VILLA<br>DEMO</b><span>HOME · OVERVIEW</span>`);
    el("div", "bms-ui bms-clock", host);

    // stage: photo + x-ray + scan line
    const stage = el("div", "hm-stage", host);
    stage.style.left = S.x + "px";
    stage.style.top = S.y + "px";
    stage.style.transform = `scale(${S.k})`;
    const photo = el("div", "hm-photo", stage, `<img src="${HOME.photo}" alt="">`);
    const xray = el("div", "hm-xray", stage);
    const scan = el("div", "hm-scan", stage);
    UI.photo = photo;
    UI.xray = xray;
    UI.scan = scan;
    UI.stage = stage;
    buildXray(xray);
    setScan(0); // start as photo

    // callouts
    const NS = "http://www.w3.org/2000/svg";
    const lines = document.createElementNS(NS, "svg");
    lines.setAttribute("class", "hm-lines");
    lines.setAttribute("viewBox", "0 0 1920 1080");
    lines.setAttribute("width", "1920");
    lines.setAttribute("height", "1080");
    host.appendChild(lines);
    UI.calls = {};
    HOME.callouts.forEach((c) => {
      const [x, y] = toPage(c.at);
      const y2 = c.dir === "up" ? y - c.len : y + c.len;
      lines.insertAdjacentHTML("beforeend",
        `<line x1="${x}" y1="${y}" x2="${x}" y2="${y2}"/><circle class="ring" cx="${x}" cy="${y}" r="7"/><circle class="dot" cx="${x}" cy="${y}" r="3.5"/>`);
      const box = el("div", "hm-call" + (c.go ? " go" : ""), host, `<small>${c.title}</small><div class="v"></div><div class="s"></div>`);
      box.style.left = x + "px";
      if (c.dir === "up") box.style.top = y2 + "px";
      else box.style.top = y2 - 62 + "px";
      if (c.go) box.onclick = () => BMS.go(c.go);
      UI.calls[c.id] = box;
    });
    UI.lines = lines;

    // left column: status + energy
    const left = el("div", "hm-col", host);
    Object.assign(left.style, { left: "48px", top: "300px" });
    el("h2", "", left, "STATUS");
    UI.status = el("div", "bms-card hm-card", left);
    el("h2", "", left, "ENERGY").style.marginTop = "10px";
    UI.energy = el("div", "bms-card hm-card", left,
      `<small>LIVE SOLAR YIELD</small><div class="big" data-pv></div>
       <svg class="hm-spark" viewBox="0 0 300 54" preserveAspectRatio="none"><polyline data-spark fill="none" stroke="${T.accent}" stroke-width="2"/></svg>
       <div class="hm-kv"><span>Home load</span><b data-load></b></div>
       <div class="hm-kv"><span>Grid</span><b data-grid></b></div>`);

    // right column: lights per floor + weather
    const right = el("div", "hm-col", host);
    Object.assign(right.style, { left: "1542px", top: "300px" });
    el("h2", "", right, "LIGHTING").style.textAlign = "right";
    UI.lights = el("div", "bms-card hm-card", right, `<small>LIGHTS ON</small><div class="big" data-lt></div>`);
    UI.floorRows = {};
    BMS.NAV.sections.find((s) => s.id === "lighting").floors.forEach((f) => {
      const r = el("div", "hm-floor", UI.lights, `<b>${f.id}</b><div class="bar"><div></div></div><span></span>`);
      r.title = f.name;
      r.onclick = () => BMS.go(f.plan);
      UI.floorRows[f.plan] = r;
    });
    el("h2", "", right, "ENVIRONMENT").style.cssText = "margin-top:10px;text-align:right";
    UI.weather = el("div", "bms-card hm-card", right,
      `<small>OUTDOOR</small><div class="big" data-out></div>
       <div class="hm-kv"><span>Wind</span><b data-wind></b></div>
       <div class="hm-kv"><span>Light</span><b data-lux></b></div>
       <div class="hm-kv"><span>Indoor</span><b data-in></b></div>`);

    // photo / x-ray switch
    const mode = el("div", "bms-ui bms-tabs hm-mode", host);
    UI.btnPhoto = el("div", "bms-tab", mode, "PHOTO");
    UI.btnXray = el("div", "bms-tab on", mode, "X-RAY");
    UI.btnPhoto.onclick = () => scanTo(0);
    UI.btnXray.onclick = () => scanTo(100);
    setScan(scanPos); // button state

    subscribe();
    render();
  }

  // ---------- scan transition ----------
  let scanPos = 0, scanAnim = 0;
  function setScan(p) {
    scanPos = p;
    UI.photo.style.clipPath = `inset(0 0 0 ${p}%)`;
    UI.xray.style.clipPath = `inset(0 ${100 - p}% 0 0)`;
    UI.scan.style.left = p + "%";
    UI.btnPhoto && UI.btnPhoto.classList.toggle("on", p < 50);
    UI.btnXray && UI.btnXray.classList.toggle("on", p >= 50);
  }
  function scanTo(target) {
    cancelAnimationFrame(scanAnim);
    const from = scanPos, t0 = performance.now();
    const dur = (HOME.scanMs * Math.abs(target - from)) / 100;
    if (!dur) return;
    UI.scan.classList.add("run");
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease in-out
      setScan(from + (target - from) * e);
      if (k < 1) scanAnim = requestAnimationFrame(step);
      else UI.scan.classList.remove("run");
    };
    scanAnim = requestAnimationFrame(step);
  }

  // ---------- data -> UI ----------
  const pvHist = [];
  function subscribe() {
    const G = HOME.ga;
    Object.values(G).forEach((a) => BMS.listen(a, () => render()));
    BMS.listen(G.pv, (v) => {
      pvHist.push(+v || 0);
      if (pvHist.length > 40) pvHist.shift();
    });
    // every light status
    Object.values(BMS.LIGHTING.floors).forEach((F) =>
      F.rooms.forEach((r) =>
        r.circuits.forEach((c) => {
          BMS.listen(c.ga.swSts, renderSoon);
          if (c.ga.dim) BMS.listen(c.ga.valSts, renderSoon);
        })
      )
    );
  }
  let rt = 0;
  function renderSoon() {
    if (!rt) rt = setTimeout(() => { rt = 0; render(); }, 60);
  }

  function render() {
    const G = HOME.ga, v = BMS.value;
    lightsCount();
    paintLights();
    const L = lightsAll;
    const alarm = !!+v(G.alarm), armed = !!+v(G.armed);
    const gateOpen = !!+v(G.gate), garageOpen = !!+v(G.garage);
    const pv = +v(G.pv) || 0, load = +v(G.load) || 0;

    // callouts
    const C = UI.calls;
    const up = lights[HOME.floors.upper] || { on: 0, total: 0 };
    C.lights.querySelector(".v").innerHTML = `${L.on}<em>/ ${L.total} on</em>`;
    C.lights.querySelector(".s").textContent = `First floor ${up.on} · Ground ${(lights[HOME.floors.ground] || {}).on || 0}`;
    C.solar.querySelector(".v").innerHTML = `${kW(pv)}<em>kW</em>`;
    C.solar.querySelector(".s").textContent = pv > load ? `Exporting ${kW(pv - load)} kW` : `Importing ${kW(load - pv)} kW`;
    C.climate.querySelector(".v").innerHTML = `${fmt(v(G.temp), 1)}<em>°C</em>`;
    C.climate.querySelector(".s").textContent = `Humidity ${fmt(v(G.hum))} %`;
    C.security.querySelector(".v").innerHTML = alarm ? "ALARM" : armed ? "Armed" : "Disarmed";
    C.security.querySelector(".s").textContent = `Gate ${gateOpen ? "open" : "closed"} · 9 cameras`;
    C.security.classList.toggle("alarm", alarm);
    C.garage.querySelector(".v").innerHTML = garageOpen ? "Open" : "Closed";
    C.garage.querySelector(".s").textContent = "Click to " + (garageOpen ? "close" : "open");
    C.garage.classList.add("go");
    C.garage.onclick = () => BMS.write(G.garage, garageOpen ? 0 : 1);
    UI.stage.classList.toggle("garage-open", garageOpen);

    // status card
    UI.status.innerHTML = alarm
      ? `<div class="hm-stat alarm"><i></i>ACTIVE ALARM</div><div class="hm-kv"><span>Check alarms page</span><b></b></div>`
      : `<div class="hm-stat"><i></i>ALL SYSTEMS NORMAL</div>
         <div class="hm-kv"><span>Alarm system</span><b>${armed ? "Armed" : "Disarmed"}</b></div>
         <div class="hm-kv"><span>Entrance gate</span><b>${gateOpen ? "Open" : "Closed"}</b></div>
         <div class="hm-kv"><span>Garage door</span><b>${garageOpen ? "Open" : "Closed"}</b></div>`;

    // energy
    const E = UI.energy;
    E.querySelector("[data-pv]").innerHTML = `${kW(pv)}<em>kW</em>`;
    E.querySelector("[data-load]").textContent = `${kW(load)} kW`;
    E.querySelector("[data-grid]").textContent = (pv >= load ? "+" : "−") + `${kW(Math.abs(pv - load))} kW`;
    if (pvHist.length > 1) {
      const max = Math.max(...pvHist, 1), n = pvHist.length;
      E.querySelector("[data-spark]").setAttribute("points",
        pvHist.map((p, i) => `${(i / (n - 1)) * 300},${50 - (p / max) * 44}`).join(" "));
    }

    // lights card
    UI.lights.querySelector("[data-lt]").innerHTML = `${L.on}<em>/ ${L.total}</em>`;
    Object.keys(UI.floorRows).forEach((p) => {
      const r = UI.floorRows[p], x = lights[p] || { on: 0, total: 1 };
      r.querySelector(".bar div").style.width = (100 * x.on) / x.total + "%";
      r.querySelector("span").textContent = `${x.on} / ${x.total}`;
    });

    // weather
    const W = UI.weather;
    W.querySelector("[data-out]").innerHTML = `${fmt(v(G.outTemp), 1)}<em>°C</em>`;
    W.querySelector("[data-wind]").textContent = `${fmt(v(G.wind))} km/h`;
    W.querySelector("[data-lux]").textContent = `${fmt(v(G.lux))} lx`;
    W.querySelector("[data-in]").textContent = `${fmt(v(G.temp), 1)} °C · ${fmt(v(G.hum))} %`;
  }

  // ---------- start ----------
  function onShow() {
    const host = BMS.planEl(HOME.plan);
    if (host && host.offsetWidth && !HOME._played) {
      HOME._played = true;
      setTimeout(() => scanTo(100), 700); // photo first, then the scan reveals the x-ray
    }
  }
  function init() {
    build();
    document.body.addEventListener("showplan", () => setTimeout(onShow, 0));
    if (window.jQuery) window.jQuery("body").on("showplan", () => setTimeout(onShow, 0));
    setTimeout(onShow, 0);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
