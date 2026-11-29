"use strict";
// =====================================================================
// BG SOLUTIONS — DEMO VILLA · BMS dashboard v9
// v9: calm graphite theme: frosted glass panels, soft glow, dark walls with shadows on the plan.
// v8: no standby caption under POWER (the minimum load is simply part of the value).
// v7: DALI standby: DALI drivers draw power when the light is off (used by the simulator).
// v6: staircase = one circuit on both floors; passage spots moved to the hall;
//     panel: lights counter (no bar) + power of the floor.
// v3: kitchen island split: LED under the island + pendant above it (separate circuits).
// v4: floors share one frame (view) -> no jump when switching between floors.
// v5: floors aligned in Illustrator (same coordinates) -> identical view for both.
// Same file works as LogicMachine "Custom JS" and in the demo stand
// (index.html + sim_v1.js). Everything, including CSS, is injected here.
// v2: look of the BG Solutions GUI (img/gui): navy background, pill navigation,
//     glass cards, lime accent #C9FF27.
//
// Blocks:  THEME · NAV · LIGHTING config · CORE · UI (shell) · LIGHTING
// Edit plans, KNX groups and names in the config blocks only.
// =====================================================================
(function () {
  const BMS = (window.BMS = window.BMS || {});

  // -------------------------------------------------------------------
  // THEME — colours and fonts
  // -------------------------------------------------------------------
  // v9: calm graphite + frosted glass + soft glow (was navy in v2–v8)
  BMS.THEME = {
    // background: graphite, faint cool light from the top left, faint lime from the bottom right
    bg:
      "radial-gradient(ellipse 55% 45% at 14% 0%, rgba(170,200,190,.10), transparent 70%)," +
      "radial-gradient(ellipse 60% 50% at 88% 105%, rgba(201,255,39,.06), transparent 70%)," +
      "linear-gradient(160deg, #18191b 0%, #0e0f10 45%, #070808 100%)",
    // frosted glass for pills, cards and popups
    glass: "linear-gradient(145deg, rgba(255,255,255,.085), rgba(255,255,255,.025))",
    glassBlur: "blur(18px) saturate(140%)",
    glassLine: "rgba(255,255,255,.10)",
    glassHi: "inset 0 1px 0 rgba(255,255,255,.09), 0 18px 50px rgba(0,0,0,.45)",
    card: "linear-gradient(150deg, rgba(255,255,255,.07), rgba(255,255,255,.02))",
    cardLine: "rgba(255,255,255,.08)",
    popup: "rgba(24,26,28,.86)", // solid enough to read over the plan
    line: "rgba(255,255,255,.07)",
    lineStrong: "rgba(255,255,255,.16)",
    text: "#eceded",
    dim: "#8a8e93",
    pill: "rgba(255,255,255,.92)", // active pill
    pillText: "#0e0f10",
    accent: "#C9FF27", // lamp ON, values, active items
    accentRGB: "201,255,39",
    lampOff: "#2d2f32",
    lampOffStroke: "#4b4e53",
    alarm: "#FF5A4E",
    // plan drawing (overrides the colours in the SVG, geometry untouched)
    wall: "#0a0b0c",
    wallEdge: "rgba(255,255,255,.20)",
    floor: "#151719",
    window: "#8fc3ff",
    // climate zones
    heatRGB: "255,112,84", // warm coral
    coolRGB: "92,156,255", // soft blue
    font: "Montserrat, 'Montserrat Light', sans-serif",
  };

  // -------------------------------------------------------------------
  // NAV — all plan numbers in one place
  // floors: top to bottom as shown in the floor menu
  // -------------------------------------------------------------------
  // sections without plan/floors are shown greyed out (not built yet)
  BMS.NAV = {
    brand: "BG SOLUTIONS",
    site: "VILLA DEMO",
    sections: [
      { id: "home", title: "HOME" },
      {
        id: "lighting",
        title: "LIGHTS",
        floors: [
          { id: "+1", name: "FIRST FLOOR", plan: 11 },
          { id: "0", name: "GROUND FLOOR", plan: 10 },
          { id: "EXT", name: "GARDEN", plan: 12 },
        ],
      },
      { id: "climate", title: "CLIMATE" },
      { id: "energy", title: "ENERGY" },
      { id: "alarms", title: "ALARMS" },
    ],
  };

  // Where things sit inside the 1920×1080 LM plan
  BMS.LAYOUT = { svg: { x: 170, y: 150, w: 1320, h: 880 }, panel: { x: 1530, y: 150, w: 342, h: 890 } };

  // -------------------------------------------------------------------
  // LIGHTING — circuits per floor
  // ga: DIM(base) dimmer  -> base+0 on/off, +1 on/off sts, +3 value, +4 value sts
  //     SW(base)  switch  -> base+0 on/off, +1 on/off sts
  // lamps: ids from the plan SVG (without the p<plan>_ prefix), CSS selectors allowed
  // widget: optional LM widget id — click on the plan opens it instead of toggling
  // color: optional lamp colour when ON
  // bus: "dali" | "knx" — how the circuit is controlled. Default: dimmers = DALI,
  //      switched circuits = KNX relay. DALI drivers stay on 230 V and draw standby
  //      power when the light is off; a KNX relay cuts the lamp off completely.
  // drivers: number of DALI drivers in the circuit (default = lamps drawn on the plan)
  // -------------------------------------------------------------------
  const DIM = (base) => ga(base, true);
  const SW = (base) => ga(base, false);
  function ga(base, dim) {
    const [a, b, n] = base.split("/").map(Number);
    const g = (o) => `${a}/${b}/${n + o}`;
    return dim ? { dim: true, sw: g(0), swSts: g(1), val: g(3), valSts: g(4) } : { dim: false, sw: g(0), swSts: g(1) };
  }

  // circuits that are visible on more than one floor use the same groups
  const STAIRS = SW("1/1/20"); // staircase light: one circuit, shown on ground and first floor

  BMS.LIGHTING = {
    PENDING_MS: 3000, // optimistic UI: ignore other statuses this long after a write
    TOL: 2, // % tolerance when the status confirms the written value
    THROTTLE_MS: 250, // dimming slider write rate
    // DALI standby estimate per floor: drivers that are OFF x standby + bus PSU / gateway
    DALI: { standby: 0.3, bus: 4 }, // W per driver, W per floor with DALI (PSU + gateway)
    // view: visible part of the plan SVG [x, y, w, h]. Both floors are drawn in the same
    // coordinates (aligned on one artboard in Illustrator, stairs on top of each other),
    // so they share one view = both drawings together + 16 px margin. The house stays in
    // place when switching floors. Without view the plan is cropped to its own drawing.
    // power: group with the active power of the floor in W (energy meter), shown in the panel
    floors: {
      // ---------------- GROUND FLOOR ----------------
      10: {
        all: "9/0/2",
        power: "5/2/1",
        view: [162.67, 170.52, 1539.24, 786.38],
        rooms: [
          { name: "Entrance", circuits: [
            { id: "entry_spots", name: "Spots", ga: DIM("1/1/0"), lamps: ["#entry_spots_p0"] },
            { id: "entry_wall", name: "Wall lights", ga: SW("1/1/5"), lamps: ["#entry_wall_lights"] },
          ] },
          { name: "Hall", circuits: [
            { id: "hall_spots", name: "Spots", ga: DIM("1/1/10"), lamps: ["#Hall_p0_spots"] },
            { id: "hall_wall", name: "Wall lights", ga: SW("1/1/15"), lamps: ["#hall_wall_lisghts"] },
            { id: "passage_spots", name: "Passage spots", ga: DIM("1/1/50"), lamps: ["#living_area_spots > circle"] },
            { id: "stair", name: "Staircase", ga: STAIRS, lamps: ["#hall_stair_light1"] },
          ] },
          { name: "Office", circuits: [
            { id: "office_spots", name: "Spots", ga: DIM("1/1/25"), lamps: ["#office_p0_spots"] },
            { id: "office_shelf", name: "Shelf LED", ga: DIM("1/1/30"), lamps: ["#office_p0_shelves_led_1", "#office_p0_shelves_led_2"] },
            { id: "office_desk", name: "Desk lamp", ga: SW("1/1/35"), lamps: ["#office_p0_table_lamp"] },
            { id: "office_floor", name: "Floor lamp", ga: SW("1/1/40"), lamps: ["#office_p0_floor_lamp"] },
          ] },
          { name: "Kitchen", circuits: [
            { id: "kitchen_spots", name: "Spots", ga: DIM("1/1/45"), lamps: ["#kitchen_spots"] },
            { id: "island_led", name: "Island LED (under)", ga: DIM("1/1/55"), lamps: ["#kitchen_island_led"] },
            { id: "island_pendant", name: "Island pendant", ga: DIM("1/1/110"), lamps: ["#kitchen_island_lamp"] },
          ] },
          { name: "Living", circuits: [
            { id: "living_spots", name: "Spots", ga: DIM("1/1/60"), lamps: ["#spots3", "#spots4", "#spots5", "#spots6", "#spots7", "#spots8"] },
            { id: "tv_led", name: "TV wall LED", ga: DIM("1/1/65"), lamps: ["#tv_zone_led_1"] },
            { id: "living_floor", name: "Floor lamps", ga: SW("1/1/70"), lamps: ["#lioving_area_floor_lamp_1", "#lioving_area_floor_lamp_2"] },
          ] },
          { name: "Dining", circuits: [
            { id: "dining_spots", name: "Spots", ga: DIM("1/1/75"), lamps: ["#spots", "#spots1", "#spots2"] },
            { id: "dining_pendant", name: "Table pendant", ga: DIM("1/1/80"), lamps: ["#dining_table_lamp"] },
            { id: "dining_floor", name: "Floor lamp", ga: SW("1/1/85"), lamps: ["#dining_area_floor_lamp_2"] },
          ] },
          { name: "WC", circuits: [
            { id: "wc_spots", name: "Spots", ga: DIM("1/1/90"), lamps: ["#wc_spots"] },
            { id: "wc_mirror", name: "Mirror light", ga: SW("1/1/95"), lamps: ["#wc_led", "#wc_wall_light"] },
          ] },
          { name: "Pantry", circuits: [
            { id: "pantry", name: "Spots", ga: SW("1/1/100"), lamps: ["#spizarnia_spots"] },
          ] },
          { name: "Technical room", circuits: [
            { id: "technical", name: "Spots", ga: SW("1/1/105"), lamps: ["#pom_techniczne_spots"] },
          ] },
        ],
      },

      // ---------------- FIRST FLOOR ----------------
      11: {
        all: "9/0/1",
        power: "5/2/2",
        view: [162.67, 170.52, 1539.24, 786.38], // same as the ground floor
        rooms: [
          { name: "Hall", circuits: [
            { id: "hall_spots", name: "Spots", ga: DIM("1/2/0"), lamps: ["#Hall"] },
            { id: "hall_wall", name: "Wall lights", ga: SW("1/2/5"), lamps: ["#hall_wall_lights"] },
            { id: "stair", name: "Staircase", ga: STAIRS, lamps: ["#hall_stair_light"] }, // same circuit as ground floor
          ] },
          { name: "Master bedroom", circuits: [
            { id: "master_spots", name: "Spots", ga: DIM("1/2/15"), lamps: ["#master_spots"] },
            { id: "master_head", name: "Headboard LED", ga: DIM("1/2/20"), lamps: ["#master_bedroom_led_2"] },
            { id: "master_bed_l", name: "Bedside L", ga: SW("1/2/25"), lamps: ["#master_bed_L"] },
            { id: "master_bed_r", name: "Bedside R", ga: SW("1/2/30"), lamps: ["#master_bed_R"] },
            { id: "master_console", name: "Console LED", ga: DIM("1/2/35"), lamps: ["#master_bedroom_led_1"] },
            { id: "master_floor", name: "Floor lamp", ga: SW("1/2/40"), lamps: ["#master_bedroom_floor_lamp"] },
          ] },
          { name: "Wardrobe", circuits: [
            { id: "wardrobe_spots", name: "Spots", ga: SW("1/2/45"), lamps: ["#master_wardrobe_spots"] },
            { id: "wardrobe_led", name: "Wardrobe LED", ga: SW("1/2/50"), lamps: ["#master_wardrobe_led"] },
          ] },
          { name: "Master bathroom", circuits: [
            { id: "mbath_spots", name: "Spots", ga: DIM("1/2/55"), lamps: ["#master_bath_spots"] },
            { id: "mbath_vanity", name: "Vanity spots", ga: DIM("1/2/60"), lamps: ["#master_bathroom_shower_spots"] },
            { id: "mbath_window", name: "Window spots", ga: DIM("1/2/65"), lamps: ["#bathroom_master__spots_window"] },
            { id: "mbath_mirror", name: "Mirror LED", ga: DIM("1/2/70"), lamps: ["#master_bath_led"] },
            { id: "mbath_wall", name: "Wall light", ga: SW("1/2/75"), lamps: ["#bath_master_wall_light"] },
          ] },
          { name: "Bedroom", circuits: [
            { id: "bed_spots", name: "Spots", ga: DIM("1/2/80"), lamps: ["#bedroom_spots"] },
            { id: "bed_side", name: "Bedside lamps", ga: SW("1/2/85"), lamps: ["#bedroom_bed_l", "#bedroom_bed_r"] },
            { id: "bed_desk", name: "Desk lamp", ga: SW("1/2/90"), lamps: ["#badroom_table_lamp"] },
          ] },
          { name: "Office", circuits: [
            { id: "office_spots", name: "Spots", ga: DIM("1/2/95"), lamps: ["#office_spots"] },
            { id: "office_led", name: "Shelf LED", ga: DIM("1/2/100"), lamps: ["#office_led"] },
            { id: "office_desk", name: "Desk lamp", ga: SW("1/2/105"), lamps: ["#office_table_lamp"] },
            { id: "office_floor", name: "Floor lamp", ga: SW("1/2/110"), lamps: ["#office_floor_lamp"] },
          ] },
          { name: "Bathroom", circuits: [
            { id: "bath_spots", name: "Spots", ga: DIM("1/2/115"), lamps: ["#bathroom_spots"] },
            { id: "bath_shower", name: "Shower", ga: SW("1/2/120"), lamps: ["#bathroom_shower_spots"] },
            { id: "bath_mirror", name: "Mirror LED", ga: SW("1/2/125"), lamps: ["#bathroom_led"] },
          ] },
          { name: "Laundry", circuits: [
            { id: "laundry_spots", name: "Spots", ga: SW("1/2/130"), lamps: ["#laundry_spots"] },
            { id: "laundry_led", name: "Worktop LED", ga: SW("1/2/135"), lamps: ["#laundry_led"] },
          ] },
        ],
      },

      // ---------------- GARDEN ----------------
      12: {
        all: "9/0/5",
        power: "5/2/3",
        hide: ["#LAMPS_p0"], // interior lamps under the roof
        rooms: [
          { name: "Entrance", circuits: [
            { id: "gate", name: "Gate", ga: SW("1/3/0"), lamps: ["#gate_lights"] },
            { id: "driveway", name: "Driveway", ga: DIM("1/3/5"), lamps: ["#driveway_lights"] },
            { id: "entry_path", name: "Entry path", ga: SW("1/3/10"), lamps: ["#entry_path_lights"] },
            { id: "garage", name: "Garage", ga: SW("1/3/15"), lamps: ["#garage_lamps"] },
          ] },
          { name: "Terrace", circuits: [
            { id: "terrace_spots", name: "Spots", ga: DIM("1/3/20"), lamps: ["#terrace_spots"] },
            { id: "terrace_wall", name: "Wall lights", ga: SW("1/3/25"), lamps: ["#terrace_wall_lights"] },
          ] },
          { name: "Pool", circuits: [
            { id: "pool_under", name: "Underwater", ga: DIM("1/3/30"), lamps: ["#pool_underwater_lights"], color: "#6fd3ff" },
            { id: "pool_coping", name: "Coping LED", ga: DIM("1/3/35"), lamps: ["#pool_coping_led"], color: "#6fd3ff" },
            { id: "pool_deck", name: "Spots", ga: DIM("1/3/40"), lamps: ["#pool_deck_spots"] },
          ] },
          { name: "Garden", circuits: [
            { id: "garden_path", name: "Garden path", ga: DIM("1/3/45"), lamps: ["#garden_path_lights"] },
            { id: "stones", name: "Stepping stones", ga: SW("1/3/50"), lamps: ["#stepping_stones_lights"] },
            { id: "trees", name: "Tree uplights", ga: DIM("1/3/55"), lamps: ["#tree_uplights"] },
            { id: "fire_pit", name: "Fire pit", ga: DIM("1/3/60"), lamps: ["#fire_pit_lights"], color: "#FFB070" },
          ] },
        ],
      },
    },
  };

  // DALI or KNX for a circuit, and the standby estimate of a floor (W)
  BMS.busOf = (c) => c.bus || (c.ga.dim ? "dali" : "knx");
  BMS.lightingStandby = (plan) => {
    const F = BMS.LIGHTING.floors[plan], D = BMS.LIGHTING.DALI;
    if (!F || !D) return 0;
    let w = 0, dali = false;
    F.rooms.forEach((r) =>
      r.circuits.forEach((c) => {
        if (BMS.busOf(c) !== "dali") return;
        dali = true;
        if (!+BMS.value(c.ga.swSts)) w += (c.drivers || c._drivers || 1) * D.standby;
      })
    );
    return dali ? w + D.bus : 0;
  };

  // =====================================================================
  // CORE — helpers shared by all sections
  // =====================================================================
  const T = BMS.THEME;
  const SVGNS = "http://www.w3.org/2000/svg";

  BMS.planEl = (plan) => document.getElementById("plan-" + plan);
  BMS.go = (plan) => window.showPlan && window.showPlan(plan);
  BMS.floorOf = (plan) => {
    for (const s of BMS.NAV.sections) for (const f of s.floors || []) if (f.plan === plan) return { section: s, floor: f };
    return null;
  };

  // one grp.listen per group address, many callbacks
  const subs = {};
  BMS.listen = (addr, cb) => {
    if (!addr) return;
    if (!subs[addr]) {
      subs[addr] = [];
      window.grp.listen(addr, (obj) => subs[addr].forEach((f) => f(obj.value)));
    }
    subs[addr].push(cb);
  };
  BMS.value = (addr) => (addr ? window.grp.getvalue(addr) : undefined);
  BMS.write = (addr, v) => addr && window.grp.write(addr, v);

  function el(tag, cls, parent, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  }

  // plan SVG: string from window.BMS_SVG[plan] (demo) — inserted as the plan background
  function mountSvg(plan) {
    const host = BMS.planEl(plan);
    if (!host || host.querySelector(".bms-svg")) return host && host.querySelector(".bms-svg svg");
    const src = window.BMS_SVG && window.BMS_SVG[plan];
    if (!src) return null;
    const L = BMS.LAYOUT.svg;
    const box = el("div", "bms-svg", host, src);
    Object.assign(box.style, { left: L.x + "px", top: L.y + "px", width: L.w + "px", height: L.h + "px" });
    return box.querySelector("svg");
  }

  // ids in config -> prefixed ids in the plan SVG
  const sel = (plan, s) => s.replace(/#([\w-]+)/g, `#p${plan}_$1`);

  // scale of the LM stage (plans may be scaled to fit the screen)
  const scaleOf = (node) => node.getBoundingClientRect().width / node.offsetWidth || 1;

  // =====================================================================
  // UI — shell on every plan: section tabs, header, floor menu, clock
  // =====================================================================
  function css() {
    const s = document.createElement("style");
    s.id = "bms-css";
    s.textContent = `
.bms-ui, .bms-ui * { box-sizing: border-box; }
.bms-ui { position:absolute; font-family:${T.font}; color:${T.text}; -webkit-user-select:none; user-select:none; z-index:5; }
.bms-bg { position:absolute; inset:0; z-index:0; background:${T.bg}; pointer-events:none; }
.bms-svg { position:absolute; z-index:1; }
.bms-svg svg { width:100%; height:100%; display:block; overflow:visible; }

/* frosted glass (pills, cards) */
.bms-glass, .bms-tabs, .bms-floors, .bms-card { background:${T.glass}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; }

/* plan drawing: dark walls lifted by a soft shadow, calm floor, glowing glass lines */
.bms-svg g[id$="_walls"] *, .bms-svg g[id$="_WALLS"] * { fill:${T.wall}; stroke:${T.wallEdge}; }
.bms-svg g[id$="_walls"], .bms-svg g[id$="_WALLS"] { filter:drop-shadow(0 6px 7px rgba(0,0,0,.9)) drop-shadow(0 0 14px rgba(0,0,0,.6)); }
.bms-svg g[id$="_FLOOR"] > :first-child { fill:${T.floor}; }
.bms-svg g[id$="_windows"] *, .bms-svg g[id$="_WINDOWS"] * { stroke:${T.window}; }
.bms-svg g[id$="_windows"], .bms-svg g[id$="_WINDOWS"] { filter:drop-shadow(0 0 4px rgba(143,195,255,.55)); }

/* section navigation — glass pill bar, top centre */
.bms-tabs { left:50%; top:28px; transform:translateX(-50%); display:flex; gap:6px; padding:7px; border-radius:40px; }
.bms-tab { min-width:112px; height:42px; padding:0 26px; border-radius:21px; display:flex; align-items:center; justify-content:center; font-size:13px; font-weight:500; letter-spacing:.08em; color:${T.text}; cursor:pointer; transition:background .25s, color .25s, box-shadow .25s; }
.bms-tab:hover { background:rgba(255,255,255,.06); }
.bms-tab.on { background:${T.pill}; color:${T.pillText}; box-shadow:0 0 22px rgba(255,255,255,.18); }
.bms-tab.off { color:${T.dim}; cursor:default; opacity:.7; }
.bms-tab.off:hover { background:none; }
.bms-tab.alarm { color:${T.alarm}; }

/* big title top left, brand bottom left, clock top right — light and quiet */
.bms-title { left:48px; top:34px; }
.bms-title b { display:block; font-size:54px; line-height:1; font-weight:300; letter-spacing:.01em; text-transform:uppercase; }
.bms-title span { display:block; margin-top:14px; font-size:11px; font-weight:500; letter-spacing:.32em; color:${T.dim}; }
.bms-brand { left:48px; bottom:34px; }
.bms-brand b { display:block; font-size:18px; font-weight:500; letter-spacing:.06em; }
.bms-brand span { font-size:10px; font-weight:500; letter-spacing:.32em; color:${T.dim}; }
.bms-clock { right:48px; top:44px; text-align:right; font-size:14px; font-weight:400; letter-spacing:.08em; }
.bms-clock span { display:block; margin-top:4px; font-size:10px; font-weight:500; letter-spacing:.24em; color:${T.dim}; }

/* vertical floor menu — same glass */
.bms-floors { left:48px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; gap:6px; padding:7px; border-radius:36px; }
.bms-floor { position:relative; width:54px; height:54px; border-radius:27px; display:flex; align-items:center; justify-content:center; cursor:pointer; font-size:14px; font-weight:500; color:${T.text}; transition:background .25s, color .25s; }
.bms-floor:hover { background:rgba(255,255,255,.06); }
.bms-floor.on { background:${T.pill}; color:${T.pillText}; box-shadow:0 0 22px rgba(255,255,255,.16); }
.bms-floor i { position:absolute; right:-12px; top:-2px; min-width:19px; height:19px; padding:0 5px; border-radius:10px; background:${T.accent}; color:#101100; font-style:normal; font-size:10px; font-weight:700; line-height:19px; text-align:center; display:none; box-shadow:0 0 12px rgba(${T.accentRGB},.45); }
.bms-floor i.show { display:block; }

/* lamps on the plan */
.bms-lamp { fill:${T.lampOff} !important; stroke:${T.lampOffStroke} !important; stroke-width:.8px; transition:fill .4s, stroke .4s, opacity .4s; }
.bms-lamp.on { fill:var(--c) !important; stroke:var(--c) !important; filter:drop-shadow(0 0 3px var(--c)) drop-shadow(0 0 14px var(--c)); }
.bms-hit { fill:transparent; stroke:none; cursor:pointer; }
.bms-hit.hl { stroke:rgba(255,255,255,.55); stroke-width:1; stroke-dasharray:3 3; fill:rgba(255,255,255,.05); }

/* right column */
.bms-panel { display:flex; flex-direction:column; gap:14px; }
.bms-ph h2 { margin:0 0 14px; padding-bottom:14px; border-bottom:1px solid ${T.line}; font-size:15px; font-weight:500; letter-spacing:.24em; text-align:right; }
.bms-card { border-radius:20px; }
.bms-sum { padding:16px 20px; }
.bms-sum .kpis { display:flex; }
.bms-sum .kpi { flex:1; }
.bms-sum .kpi + .kpi { padding-left:18px; border-left:1px solid ${T.line}; }
.bms-sum small { display:block; font-size:10px; font-weight:500; letter-spacing:.2em; color:${T.dim}; }
.bms-sum .v { margin-top:4px; font-size:32px; font-weight:300; color:${T.accent}; text-shadow:0 0 18px rgba(${T.accentRGB},.35); font-variant-numeric:tabular-nums; white-space:nowrap; }
.bms-sum .v em { font-style:normal; font-size:14px; color:${T.dim}; margin-left:5px; text-shadow:none; }
.bms-all { display:flex; gap:8px; margin-top:16px; }
.bms-btn { flex:1; height:40px; border:1px solid ${T.glassLine}; border-radius:20px; background:rgba(255,255,255,.04); color:${T.text}; font:inherit; font-size:11px; font-weight:500; letter-spacing:.16em; cursor:pointer; transition:background .25s, color .25s, box-shadow .25s; }
.bms-btn:hover { background:${T.pill}; color:${T.pillText}; box-shadow:0 0 18px rgba(255,255,255,.15); }
.bms-list { flex:1; min-height:0; overflow-y:auto; display:flex; flex-direction:column; gap:12px; padding-right:4px; scrollbar-width:thin; scrollbar-color:rgba(255,255,255,.12) transparent; }
.bms-room { padding:14px 12px 8px; flex:none; }
.bms-room > h3 { margin:0 8px 8px; font-size:12px; font-weight:500; letter-spacing:.08em; color:${T.text}; display:flex; justify-content:space-between; }
.bms-room > h3 span { cursor:pointer; }
.bms-room > h3 span:hover { color:${T.accent}; }

/* circuit row: click = toggle, drag = dim (dimmers) */
.bms-row { position:relative; height:40px; margin:0 0 6px; border-radius:12px; background:rgba(255,255,255,.025); border:1px solid transparent; overflow:hidden; cursor:pointer; touch-action:none; display:flex; align-items:center; padding:0 12px; transition:border-color .25s, background .25s; }
.bms-row:hover, .bms-row.hl { border-color:${T.lineStrong}; background:rgba(255,255,255,.05); }
.bms-row .fill { position:absolute; left:0; top:0; bottom:0; width:0; background:linear-gradient(90deg, rgba(${T.accentRGB},.02), rgba(${T.accentRGB},.14)); border-right:1.5px solid rgba(${T.accentRGB},.75); box-shadow:6px 0 14px -6px rgba(${T.accentRGB},.6); transition:width .3s; pointer-events:none; }
.bms-row:not(.on) .fill { border-right:0; box-shadow:none; }
.bms-row.drag .fill { transition:none; }
.bms-row .dot { position:relative; width:7px; height:7px; border-radius:50%; background:${T.lampOff}; margin-right:12px; flex:none; transition:background .3s, box-shadow .3s; }
.bms-row.on .dot { background:var(--c); box-shadow:0 0 10px var(--c); }
.bms-row .nm { position:relative; flex:1; font-size:13px; font-weight:400; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:${T.dim}; }
.bms-row.on .nm { color:${T.text}; }
.bms-row .lv { position:relative; font-size:12px; font-weight:500; letter-spacing:.06em; color:${T.dim}; font-variant-numeric:tabular-nums; }
.bms-row.on .lv { color:${T.accent}; }
.bms-row.pending .lv { opacity:.5; }

/* tooltip over the plan */
.bms-tip { position:absolute; z-index:20; pointer-events:none; padding:10px 14px; border-radius:14px; background:${T.popup}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi}; -webkit-backdrop-filter:${T.glassBlur}; backdrop-filter:${T.glassBlur}; font-family:${T.font}; color:${T.text}; font-size:13px; font-weight:400; white-space:nowrap; transform:translate(-50%, calc(-100% - 14px)); opacity:0; transition:opacity .2s; }
.bms-tip.show { opacity:1; }
.bms-tip small { display:block; font-size:10px; font-weight:500; letter-spacing:.2em; color:${T.dim}; margin-bottom:3px; text-transform:uppercase; }
.bms-tip b { color:${T.accent}; font-weight:500; }
`;
    document.head.appendChild(s);
  }

  function shell(plan) {
    const host = BMS.planEl(plan);
    const where = BMS.floorOf(plan);
    if (!host || !where || host.querySelector(".bms-tabs")) return;
    const { section, floor } = where;

    el("div", "bms-bg", host);

    const tabs = el("div", "bms-ui bms-tabs", host);
    BMS.NAV.sections.forEach((s) => {
      const ready = !!(s.plan || s.floors);
      const t = el("div", "bms-tab" + (s === section ? " on" : "") + (ready ? "" : " off"), tabs, s.title);
      if (ready) t.onclick = () => BMS.go(s.plan || BMS.planOf(s.id, BMS.lastFloor));
      else t.title = "Coming soon";
      if (s.alarm) BMS.listen(s.alarm, (v) => t.classList.toggle("alarm", !!v));
    });

    // big title: "GROUND FLOOR" -> two lines
    const words = floor.name.split(" ");
    el("div", "bms-ui bms-title", host, `<b>${words.join("<br>")}</b><span>${section.title}</span>`);
    el("div", "bms-ui bms-brand", host, `<b>${BMS.NAV.site}</b><span>${BMS.NAV.brand}</span>`);
    el("div", "bms-ui bms-clock", host);

    if (section.floors) {
      const menu = el("div", "bms-ui bms-floors", host);
      section.floors.forEach((f) => {
        const b = el("div", "bms-floor" + (f === floor ? " on" : ""), menu, `${f.id}<i data-badge="${f.plan}"></i>`);
        b.title = f.name;
        b.onclick = () => {
          BMS.lastFloor = f.id;
          BMS.go(f.plan);
        };
      });
    }
  }

  BMS.planOf = (sectionId, floorId) => {
    const s = BMS.NAV.sections.find((x) => x.id === sectionId);
    if (!s) return null;
    if (s.plan) return s.plan;
    return (s.floors.find((f) => f.id === floorId) || s.floors[0]).plan;
  };

  function tickClock() {
    const d = new Date();
    const html =
      d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) +
      "<span>" + d.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }).toUpperCase() + "</span>";
    document.querySelectorAll(".bms-clock").forEach((c) => (c.innerHTML = html));
  }

  // =====================================================================
  // LIGHTING
  // =====================================================================
  const LG = BMS.LIGHTING;
  const circuits = []; // flat list: { plan, room, c, els, rows, st }

  function createFloor(plan) {
    const F = LG.floors[plan];
    const svg = mountSvg(plan);
    if (!F || !svg) return;
    const host = BMS.planEl(plan);
    (F.hide || []).forEach((h) => svg.querySelectorAll(sel(plan, h)).forEach((n) => (n.style.display = "none")));

    // panel
    const P = BMS.LAYOUT.panel;
    const panel = el("div", "bms-ui bms-panel", host);
    Object.assign(panel.style, { left: P.x + "px", top: P.y + "px", width: P.w + "px", height: P.h + "px" });
    el("div", "bms-ph", panel, `<h2>LIGHTING</h2>`);
    const head = el("div", "bms-card bms-sum", panel,
      `<div class="kpis"><div class="kpi"><small>LIGHTS ON</small><div class="v" data-count></div></div>` +
      (F.power ? `<div class="kpi"><small>POWER</small><div class="v" data-power>–</div></div>` : "") + `</div>`);
    if (F.power) {
      const pw = head.querySelector("[data-power]");
      const show = (v) => (pw.innerHTML = v == null || isNaN(+v) ? "–" : +v >= 1000 ? `${(+v / 1000).toFixed(2)}<em>kW</em>` : `${Math.round(+v)}<em>W</em>`);
      show(BMS.value(F.power));
      BMS.listen(F.power, show);
    }
    const all = el("div", "bms-all", head);
    el("button", "bms-btn", all, "ALL ON").onclick = () => allFloor(plan, 1);
    el("button", "bms-btn", all, "ALL OFF").onclick = () => allFloor(plan, 0);
    const list = el("div", "bms-list", panel);

    const tip = el("div", "bms-tip", host);
    const hits = document.createElementNS(SVGNS, "g");
    hits.setAttribute("class", "bms-hits");
    svg.appendChild(hits);

    F.rooms.forEach((room) => {
      const box = el("div", "bms-card bms-room", list);
      const h3 = el("h3", "", box, `<span>${room.name}</span>`);
      const rc = [];
      room.circuits.forEach((c) => {
        const els = [];
        c.lamps.forEach((s) => svg.querySelectorAll(sel(plan, s)).forEach((g) => collectShapes(g, els)));
        if (!els.length) console.warn("[BMS] no lamps for", plan, c.id, c.lamps);
        c._drivers = els.length || 1; // default number of DALI drivers = lamps on the plan
        const color = c.color || T.accent;
        els.forEach((e) => {
          e.classList.add("bms-lamp");
          e.style.setProperty("--c", color);
        });
        const row = el("div", "bms-row", box, `<div class="fill"></div><div class="dot"></div><div class="nm">${c.name}</div><div class="lv"></div>`);
        row.style.setProperty("--c", color);
        const item = { plan, room, c, els, row, hits: null, st: { on: false, level: 0, pendUntil: 0, target: null } };
        circuits.push(item);
        rc.push(item);
        bindRow(item);
        bindStatus(item);
        row.addEventListener("mouseenter", () => highlight(item, true));
        row.addEventListener("mouseleave", () => highlight(item, false));
      });
      // click on room name: whole room on/off
      h3.querySelector("span").onclick = () => {
        const v = rc.some((i) => i.st.on) ? 0 : 1;
        rc.forEach((i) => setOn(i, v));
      };
    });

    host._bms = { plan, svg, hits, tip, hitsBuilt: false, count: head.querySelector("[data-count]") };
    renderCounts();
  }

  // lamp group -> its drawable shapes
  function collectShapes(node, out) {
    if (/^(circle|rect|path|ellipse|polygon|line|polyline)$/.test(node.localName)) out.push(node);
    else node.querySelectorAll("circle,rect,path,ellipse,polygon").forEach((n) => out.push(n));
  }

  // hit zones need a visible plan (bbox), so they are built on first show
  function buildHits(host) {
    const H = host._bms;
    // plan hidden or the screen has zero size (minimised window) -> try again on next show
    if (!H || H.hitsBuilt || !host.offsetWidth || !host.getBoundingClientRect().width) return;
    const svg = H.svg;
    // visible part: fixed frame from config (floors aligned) or cropped to the drawing
    const view = LG.floors[H.plan] && LG.floors[H.plan].view;
    if (view) svg.setAttribute("viewBox", view.join(" "));
    else {
      const bb = svg.getBBox();
      const pad = 16;
      if (bb.width > 0) svg.setAttribute("viewBox", [bb.x - pad, bb.y - pad, bb.width + 2 * pad, bb.height + 2 * pad].join(" "));
    }
    const inv = svg.getScreenCTM().inverse();
    const zones = [];
    circuits.filter((i) => i.plan === H.plan).forEach((item) => {
      item.hits = [];
      item.els.forEach((e) => {
        const b = e.getBBox();
        const m = inv.multiply(e.getScreenCTM());
        const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => {
          const p = svg.createSVGPoint();
          p.x = x;
          p.y = y;
          return p.matrixTransform(m);
        });
        const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
        const pad = 9;
        const r = { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
        zones.push({ item, r });
      });
    });
    // big zones first, small ones on top
    zones.sort((a, b) => b.r.w * b.r.h - a.r.w * a.r.h).forEach(({ item, r }) => {
      const z = document.createElementNS(SVGNS, "rect");
      z.setAttribute("class", "bms-hit");
      z.setAttribute("x", r.x);
      z.setAttribute("y", r.y);
      z.setAttribute("width", r.w);
      z.setAttribute("height", r.h);
      z.setAttribute("rx", Math.min(10, r.w / 2, r.h / 2));
      z.addEventListener("mouseenter", () => {
        highlight(item, true);
        showTip(item, z);
      });
      z.addEventListener("mouseleave", () => {
        highlight(item, false);
        H.tip.classList.remove("show");
      });
      z.addEventListener("click", (e) => {
        e.stopPropagation();
        clickPlan(item, z);
        showTip(item, z);
      });
      H.hits.appendChild(z);
      item.hits.push(z);
    });
    H.hitsBuilt = true;
  }

  function highlight(item, on) {
    (item.hits || []).forEach((z) => z.classList.toggle("hl", on));
    item.row.classList.toggle("hl", on);
    if (on) item.row.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function showTip(item, zone) {
    const host = BMS.planEl(item.plan);
    const H = host._bms;
    const k = scaleOf(host);
    const hb = host.getBoundingClientRect();
    const zb = zone.getBoundingClientRect();
    H.tip.innerHTML = `<small>${item.room.name}</small>${item.c.name} · <b>${levelText(item)}</b>`;
    H.tip.style.left = (zb.left + zb.width / 2 - hb.left) / k + "px";
    H.tip.style.top = (zb.top - hb.top) / k + "px";
    H.tip.classList.add("show");
    H.tipItem = item;
  }

  function clickPlan(item, anchor) {
    if (item.c.widget && window.showWidgetPopup && document.getElementById("widget-" + item.c.widget) && window.$) {
      const host = BMS.planEl(item.plan);
      window.showWidgetPopup({ config: { widget: item.c.widget, id: 0 }, el: $(anchor), container: $(host) });
      return;
    }
    setOn(item, item.st.on ? 0 : 1);
  }

  // ---------- state & KNX ----------
  const levelText = (i) => (!i.st.on ? "OFF" : i.c.ga.dim ? Math.round(i.st.level) + "%" : "ON");

  function bindStatus(item) {
    const g = item.c.ga;
    const sOn = BMS.value(g.swSts);
    item.st.on = !!+sOn;
    if (g.dim) {
      item.st.level = +BMS.value(g.valSts) || 0;
      if (item.st.level > 0) item.st.on = true;
    }
    BMS.listen(g.swSts, (v) => status(item, { on: !!+v }));
    if (g.dim) BMS.listen(g.valSts, (v) => status(item, { level: +v || 0, on: +v > 0 }));
    render(item);
  }

  function status(item, s) {
    const st = item.st;
    if (Date.now() < st.pendUntil && st.target) {
      // still waiting for our own write — accept only the confirming status
      const t = st.target;
      const ok = (s.level == null || Math.abs(s.level - t.level) <= LG.TOL) && (s.on == null || s.on === t.on);
      if (!ok) return;
      st.pendUntil = 0;
      st.target = null;
    }
    if (s.on != null) st.on = s.on;
    if (s.level != null) st.level = s.level;
    render(item);
  }

  function optimistic(item, on, level) {
    const st = item.st;
    st.on = on;
    if (level != null) st.level = level;
    st.target = { on, level: st.level };
    st.pendUntil = Date.now() + LG.PENDING_MS;
    render(item);
  }

  function setOn(item, v) {
    const g = item.c.ga;
    if (g.dim && v && item.st.level < 1) item.st.level = 100;
    optimistic(item, !!v, g.dim ? (v ? item.st.level : 0) : null);
    if (g.dim && !v) item.st.target.level = 0;
    BMS.write(g.sw, v ? 1 : 0);
  }

  function setLevel(item, lv, final) {
    lv = Math.max(0, Math.min(100, Math.round(lv)));
    optimistic(item, lv > 0, lv);
    const now = Date.now();
    if (final || now - (item._lastW || 0) >= LG.THROTTLE_MS) {
      item._lastW = now;
      BMS.write(item.c.ga.val, lv);
    }
  }

  function allFloor(plan, v) {
    const F = LG.floors[plan];
    const list = circuits.filter((i) => i.plan === plan);
    list.forEach((i) => optimistic(i, !!v, i.c.ga.dim ? (v ? (i.st.level > 0 ? i.st.level : 100) : 0) : null));
    if (F.all) BMS.write(F.all, v);
    else list.forEach((i) => BMS.write(i.c.ga.sw, v));
  }

  // ---------- row: click toggles, horizontal drag dims ----------
  function bindRow(item) {
    const row = item.row;
    let start = null;
    row.addEventListener("pointerdown", (e) => {
      start = { x: e.clientX, drag: false };
      row.setPointerCapture(e.pointerId);
    });
    row.addEventListener("pointermove", (e) => {
      if (!start || !item.c.ga.dim) return;
      if (!start.drag && Math.abs(e.clientX - start.x) > 5) {
        start.drag = true;
        row.classList.add("drag");
      }
      if (start.drag) setLevel(item, levelAt(row, e.clientX));
    });
    const end = (e) => {
      if (!start) return;
      if (start.drag) setLevel(item, levelAt(row, e.clientX), true);
      else if (e.type === "pointerup") setOn(item, item.st.on ? 0 : 1);
      row.classList.remove("drag");
      start = null;
    };
    row.addEventListener("pointerup", end);
    row.addEventListener("pointercancel", end);
  }
  function levelAt(row, clientX) {
    const b = row.getBoundingClientRect();
    return ((clientX - b.left) / b.width) * 100;
  }

  // ---------- render ----------
  function render(item) {
    const { on, level } = item.st;
    const dim = item.c.ga.dim;
    const lv = on ? (dim ? Math.max(level, 1) : 100) : 0;
    item.els.forEach((e) => {
      e.classList.toggle("on", on);
      e.style.opacity = on ? 0.45 + 0.55 * (lv / 100) : "";
    });
    item.row.classList.toggle("on", on);
    item.row.classList.toggle("pending", Date.now() < item.st.pendUntil);
    item.row.querySelector(".fill").style.width = (on ? (dim ? lv : 100) : 0) + "%";
    item.row.querySelector(".lv").textContent = levelText(item);
    const H = BMS.planEl(item.plan) && BMS.planEl(item.plan)._bms;
    if (H && H.tipItem === item && H.tip.classList.contains("show")) H.tip.innerHTML = `<small>${item.room.name}</small>${item.c.name} · <b>${levelText(item)}</b>`;
    renderCountsSoon();
  }

  let countsTimer = 0;
  function renderCountsSoon() {
    if (!countsTimer) countsTimer = setTimeout(renderCounts, 50);
  }
  function renderCounts() {
    countsTimer = 0;
    Object.keys(LG.floors).forEach((p) => {
      const list = circuits.filter((i) => i.plan === +p);
      const n = list.filter((i) => i.st.on).length;
      const host = BMS.planEl(p);
      if (host && host._bms) {
        host._bms.count.innerHTML = `${n}<em>/ ${list.length}</em>`;
      }
      document.querySelectorAll(`[data-badge="${p}"]`).forEach((b) => {
        b.textContent = n;
        b.classList.toggle("show", n > 0);
      });
    });
  }
  // clear "pending" look when nothing confirmed in time
  setInterval(() => {
    const now = Date.now();
    circuits.forEach((i) => {
      if (i.st.pendUntil && now >= i.st.pendUntil) {
        i.st.pendUntil = 0;
        i.st.target = null;
        render(i);
      }
    });
  }, 500);

  // =====================================================================
  // INIT
  // =====================================================================
  function onShow() {
    document.querySelectorAll("[id^='plan-']").forEach((host) => host._bms && buildHits(host));
  }

  function init() {
    if (document.getElementById("bms-css")) return;
    css();
    BMS.NAV.sections.forEach((s) => (s.floors || [{ plan: s.plan }]).forEach((f) => shell(f.plan)));
    Object.keys(LG.floors).forEach((p) => createFloor(+p));
    tickClock();
    setInterval(tickClock, 10000);
    document.body.addEventListener("showplan", () => setTimeout(onShow, 0));
    if (window.jQuery) window.jQuery("body").on("showplan", () => setTimeout(onShow, 0));
    setTimeout(onShow, 0);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
