"use strict";
// =====================================================================
// CLIMATE v28 — room climate on the floor plans (ground floor + first floor)
// v28: room thermostat roomier: icon / actual / SET 15 px lower in the ring; the status ("Heating · 50 %")
//      moved under the ring with a short horizontal bar of the output % (lab climate_gauge_lab_v2.html).
// v27: room list flame / snowflake without the blinking (full colour, like on the plan and in the popup);
//      gauge gradients get unique ids per gauge (a shared id resolved to the gradient in a hidden
//      plan, so the arc of another gauge - e.g. the POOL one - disappeared).
// v26: popup close = the same thin SVG cross as the other BMS popups (24 px box, 14 px icon);
//      the thermostat gauge is shared as BMS.climateGauge (used by TECHNICAL: pool water).
// v25: Technical tag a bit higher (humidity line was on the bottom wall).
// v24: ground floor tags of Office and Entry moved off the wall pillars.
// v23: zones with soft blurred edges and no outline (also on hover); the frost layer is masked
//      by the same soft shapes; "Living area".
// v22: ground floor climate plan 20 (p20_climate_v1.svg): living + kitchen, office, entry, WC, technical, pantry.
// v21: floor-heating gauge range 15…35 (whole number in the middle: 25, quarters 20 / 30).
// v20: gauge ticks are spread evenly over the arc (40 steps, major every 10: ends, quarters, middle), symmetric for any min/max.
// v19: SET label on the gauge is a small caption above the setpoint (not inline).
// v18: no glow on the room name (hover highlights the zone only).
// v17: no floor grid under the zones (plain floor + blurred furniture), grid stays in the corridor / stairs.
// v16: HVAC mode removed completely (groups /27 /29, Comfort / Eco / Standby band, mode chip);
//      the regulator works on the setpoint only. Frosted glass blur 1.5.
// v15: own accent (ice white, no lime), zone hover = brighter zone + soft white outline, frosted glass
//      under the zones (blurred floor + furniture), furniture dimmed again, per-room tag shift (tag).
// v14: zones keep the gradients drawn in the SVG (direction / opacity), state swaps the palette
//      (zoneStyle heat / cool); walls no longer half-transparent (the dimming hit the group holding the walls).
// v13: zones from the own climate drawing (plans_svg_v10, plan 21): layer ROOMS, shapes room_<id>,
//      above floor + interior, under the walls; tag / popup follow the drawn shape. Fallback: area boxes.
// v12: global cards (climate, floor mats, towel heaters): separate ON / OFF buttons like lighting + "n / m on" count.
//      fix: card type from "kind" in the config — the old title test /MAT/ also matched "CLIMATE",
//      so the CLIMATE setpoint / on-off went to the floor mats instead of the room regulators.
// v11: room list = flame / snowflake icons; tags: icon + arrow + target (no words), same rows in every
//      room (air, equipment icons: floor, towel, mirror, AC); per-room popup shift (pop); AC block: On / Off only.
// v10: fan speed = sliding thumb (no jump back while waiting for status); AC unit only On / Off (no Standby).
// v9: bathrooms / laundry heat only; AC unit block (bedrooms, office): running, fan Auto/1/2,
//     AC setpoint + own temperature, connection, error, OK; bathrooms: water underfloor
//     (room thermostat) + electric floor (small thermostat), mirror heating.
// v8: Comfort / Eco / Standby switch removed from the popup (HVAC band logic kept in code,
//     the room stays in Comfort unless the HVAC mode group says otherwise).
// v7: HVAC mode Comfort / Eco / Standby (band around the setpoint), bigger status line.
// v6: no − / + on the gauge (drag only), minimal knob: small white dot, actual temp = thin ring.
// v5: gauge fixed (one arc path + dasharray, no jumping radius), drag the knob, auto heat/cool
//     from setpoint vs actual, grey without icon when off, big setpoint, floor-heating gauge,
//     Apple-style toggles for every on/off (popup and floor-wide blocks).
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
    onoff: b + "/20", // regulator on/off            (write)
    act: b + "/21", // actual temperature sts      (°C)
    heat: b + "/22", // heating / cooling output    (%)
    heating: b + "/23", // valve / output active sts   (on/off)
    setW: b + "/24", // setpoint                    (write, °C)
    set: b + "/25", // setpoint sts                (°C)
    mode: b + "/26", // mode sts: 0 = heating, 1 = cooling
    reg: b + "/28", // regulator on/off sts        (on/off)
    hum: b + "/30", // humidity                    (%)
    co2: b + "/31", // CO₂                         (ppm)
  });
  const MAT = (b, n = 100) => ({
    act: `${b}/${n + 1}`, // floor temperature sts  (°C)
    heating: `${b}/${n + 3}`, // mat heating sts        (on/off)
    setW: `${b}/${n + 4}`, // floor setpoint         (write)
    set: `${b}/${n + 5}`, // floor setpoint sts     (°C)
    onoff: `${b}/${n + 7}`, // mat regulator on/off   (write)
    reg: `${b}/${n + 8}`, // mat regulator sts      (on/off)
  });
  const HEATER = (b) => ({ onoff: b + "/13", sts: b + "/14" }); // towel heater
  const MIRROR = (b) => ({ onoff: b + "/15", sts: b + "/16" }); // mirror heating (anti-fog)
  // AC unit (split / fan coil) — runs when the room regulator is cooling
  const AC = (b) => ({
    on: b + "/40", // AC running sts             (on/off)
    fanW: b + "/41", // fan speed (write)          0 = auto, 1 = speed 1, 2 = speed 2
    fan: b + "/42", // fan speed sts
    set: b + "/43", // setpoint received by the AC (°C) — same as the regulator setpoint
    act: b + "/44", // AC own temperature sensor  (°C)
    conn: b + "/45", // connection to the AC       (1 = OK)
    err: b + "/46", // internal error code        (0 = none)
  });

  // -------------------------------------------------------------------
  // CONFIG
  // area: room zone in plan SVG coordinates [x, y, w, h] (same coordinates as the
  //       lighting plan of the floor). Tag sits in the top-left corner of the zone.
  // pop: [dx, dy] popup shift in screen px from its default place (right of the tag);
  //      − dx = left, − dy = up
  // widget: optional LM widget id — opens instead of the demo popup on LM
  // mini: very small room - the tag shows name, temperature and mode only
  // heatOnly: no cooling in this room (setpoint below actual = idle)
  // water: the room regulator drives water underfloor heating (shown in the popup)
  // mat: electric floor heating (second, small thermostat) · heater: towel heater
  // mirror: mirror heating (anti-fog) · ac: AC unit, runs when the regulator is cooling
  // -------------------------------------------------------------------
  const CL = (BMS.CLIMATE = {
    STEP: 0.5,
    MIN: 5,
    MAX: 30, // setpoint buttons
    SEND_MS: 700, // write the setpoint this long after the last click
    TAG_INSET: [18, 40], // tag offset from the top-left corner of a drawn zone (shapes go under the walls)
    INTERIOR_OPACITY: 0.45, // furniture / stairs on the climate plan (1 = as drawn)
    FROST_BLUR: 1.5, // frosted glass under the zones: blur of floor + furniture (0 = off)
    ZONE_SOFT: 7, // soft zone edges: blur radius in plan px (0 = sharp edges)
    floors: {
      // ---------------- GROUND FLOOR ----------------
      20: {
        svgFrom: 10, // lighting plan of the same floor (frame / view)
        zoneStyle: { heat: "linear-gradient1", cool: "linear-gradient2" }, // palette gradients in the drawing (red / blue)
        svg: 20, // own climate drawing (p20_climate_v1.svg, zone layer room_<id> right under the walls)
        hide: ["#LAMPS"],
        globals: [
          {
            title: "CLIMATE",
            kind: "room",
            onoff: "9/0/22",
            setpoint: "9/0/32",
          },
        ],
        // KNX groups 4/11 … 4/16: demo numbering, not confirmed yet
        rooms: [
          {
            id: "living",
            name: "Living area",
            area: [915, 204, 752, 671],
            tag: [92, 0],
            ga: REG("4/11"),
            water: true,
            ac: AC("4/11"),
          },
          {
            id: "office",
            name: "Office",
            area: [197, 201, 506, 266],
            tag: [30, 0],
            ga: REG("4/12"),
            water: true,
            ac: AC("4/12"),
          },
          {
            id: "entry",
            name: "Entry",
            area: [282, 596, 225, 264],
            tag: [14, 0],
            ga: REG("4/13"),
            heatOnly: true,
            water: true,
          },
          {
            id: "wc",
            name: "WC",
            area: [509, 596, 176, 114],
            tag: [0, -20],
            mini: true,
            ga: REG("4/14"),
            heatOnly: true,
            heater: HEATER("4/14"),
          },
          {
            id: "technical",
            name: "Technical",
            area: [511, 595, 265, 277],
            ga: REG("4/15"),
            heatOnly: true,
            tag: [0, 88],
          }, // shape is an L around the WC: tag in its lower part
          {
            id: "pantry",
            name: "Pantry",
            area: [778, 596, 136, 277],
            ga: REG("4/16"),
            heatOnly: true,
          },
        ],
      },
      // ---------------- FIRST FLOOR ----------------
      21: {
        svgFrom: 11, // lighting plan of the same floor (frame / view)
        zoneStyle: { heat: "linear-gradient1", cool: "linear-gradient" }, // palette gradients in the drawing (red / blue)
        svg: 21, // own climate drawing (p21_climate_v1.svg: no lamps, layer ROOMS = zone shapes
        // room_<id>, right under the walls); without it the lighting drawing + area boxes
        hide: ["#LAMPS"], // no lamps on the climate plan
        // kind: what the card drives — "room" (regulators), "mat" (electric floors), "heater" (towel heaters)
        globals: [
          {
            title: "CLIMATE",
            kind: "room",
            onoff: "9/0/23",
            setpoint: "9/0/33",
          },
          {
            title: "FLOOR MATS",
            kind: "mat",
            onoff: "9/0/43",
            setpoint: "9/0/53",
            dflt: 27,
          }, // dflt: shown until the group has a value
          { title: "TOWEL HEATERS", kind: "heater", onoff: "9/0/63" },
        ],
        rooms: [
          // tag: [dx, dy] extra tag shift in plan px (+ = right / down), e.g. away from a wall pillar
          {
            id: "master",
            name: "Master bedroom",
            area: [1235, 230, 433, 620],
            pop: [-150, 0],
            ga: REG("4/1"),
            ac: AC("4/1"),
          },
          {
            id: "mbath",
            name: "Master bathroom",
            area: [945, 603, 277, 247],
            pop: [0, -220],
            ga: REG("4/2"),
            heatOnly: true,
            water: true,
            mat: MAT("4/2"),
            heater: HEATER("4/2"),
            mirror: MIRROR("4/2"),
          },
          {
            id: "laundry",
            name: "Laundry",
            area: [797, 603, 135, 247],
            ga: REG("4/3"),
            heatOnly: true,
          },
          {
            id: "bedroom",
            name: "Bedroom",
            area: [250, 603, 536, 247],
            tag: [34, 0],
            pop: [0, -120],
            ga: REG("4/4"),
            ac: AC("4/4"),
          },
          {
            id: "bath",
            name: "Bathroom",
            area: [556, 230, 152, 240],
            pop: [0, -200],
            ga: REG("4/5"),
            heatOnly: true,
            water: true,
            mat: MAT("4/5"),
            heater: HEATER("4/5"),
            mirror: MIRROR("4/5"),
          },
          {
            id: "office",
            name: "Office",
            area: [250, 200, 268, 388],
            tag: [34, 0],
            ga: REG("4/6"),
            ac: AC("4/6"),
          },
        ],
      },
    },
  });

  // CLIMATE section in the navigation (floors with climate plans)
  const NS = BMS.NAV.sections.find((s) => s.id === "climate");
  if (NS)
    NS.floors = [
      { id: "+1", name: "FIRST FLOOR", plan: 21 },
      { id: "0", name: "GROUND FLOOR", plan: 20 },
    ];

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
    const ox = L.x + (L.w - view[2] * s) / 2,
      oy = L.y + (L.h - view[3] * s) / 2;
    return {
      s,
      pt: (x, y) => [ox + (x - view[0]) * s, oy + (y - view[1]) * s],
    };
  }

  // -------------------------------------------------------------------
  // CSS
  // -------------------------------------------------------------------
  const HEAT = "226,16,58",
    COOL = "36,72,235"; // zone colours (RGB)
  // climate accent: soft ice white instead of the lighting lime (hover, values, "holding" icon)
  const CA = "223,232,255";
  function css() {
    const A = CA;
    const s = document.createElement("style");
    s.id = "cl-css";
    s.textContent = `
.cl-zone { cursor:pointer; transition:fill-opacity .8s; filter:var(--soft, none); }
/* v23: no outline - the edges are soft (blur filter --soft on every zone) */
.cl-zone-edge { display:none; fill:none; stroke-width:1.5; pointer-events:none; transition:stroke .6s, stroke-opacity .6s, stroke-width .35s; }
/* hover: the zone lights up (same colours, brighter) + a soft white outline */
.cl-zone.hl { filter:var(--soft, none) brightness(1.7) saturate(1.15); }
/* frosted glass: blurred copy of floor + furniture, clipped to the zones */
.cl-frost { pointer-events:none; }
/* climate values in the panel: accent of this page, not the lighting lime */
.cl-panel .bms-sum .v { color:rgb(${A}); }
.cl-panel .bms-room > h3 span:hover { color:rgb(${A}); }

/* room tag (inside the room, like gui_hotel) */
.cl-tag { position:absolute; z-index:4; font-family:${T.font}; color:${T.text}; cursor:pointer; -webkit-user-select:none; user-select:none; pointer-events:auto; }
.cl-tag .n { font-size:16px; font-weight:700; letter-spacing:.01em; white-space:nowrap; }
.cl-tag .t { margin-top:2px; font-size:34px; font-weight:600; line-height:1.05; font-variant-numeric:tabular-nums; white-space:nowrap; }
.cl-tag .t small { font-size:20px; font-weight:600; }
.cl-tag .m { margin-top:6px; font-size:13px; font-weight:400; color:#d9dce3; white-space:nowrap; }
.cl-tag .m b { font-weight:700; color:#fff; }
/* same structure in every tag: .m mode, .x air (humidity, CO2), .y equipment icons */
.cl-tag .x, .cl-tag .y { margin-top:4px; display:flex; gap:12px; font-size:12px; font-weight:500; color:#d9dce3; white-space:nowrap; }
.cl-tag .y { gap:10px; color:${T.dim}; }
.cl-tag .y span { display:inline-flex; align-items:center; gap:4px; }
.cl-tag .y svg { width:13px; height:13px; }
.cl-tag .y .on { color:#ffb070; filter:drop-shadow(0 0 3px rgba(255,120,60,.8)); }
.cl-tag .y .ac { color:#9cc4ff; filter:drop-shadow(0 0 3px rgba(120,180,255,.8)); }
.cl-tag .y .bad { color:#ff6b6b; filter:drop-shadow(0 0 3px rgba(255,70,70,.8)); }
.cl-tag .m .ar { display:inline-block; width:12px; height:12px; margin:0 3px 0 -1px; vertical-align:-1px; }
.cl-tag .m .ar svg { width:100%; height:100%; display:block; }
.cl-tag .m .ar.cool { transform:rotate(90deg); color:#bfe3ff; }
.cl-tag .m .ar.heat { color:#ffb070; }
.cl-tag .x span { display:inline-flex; align-items:center; gap:4px; }
.cl-tag .x svg { width:11px; height:11px; }
.cl-tag .x .on { color:#ffb070; }
.cl-tag.compact .n { font-size:13px; }
.cl-tag.compact .t { font-size:24px; }
.cl-tag.compact .t small { font-size:15px; }
.cl-tag.compact .m { font-size:11px; }
.cl-tag.compact .x, .cl-tag.compact .y { gap:8px; font-size:11px; }
/* mini: very small room (WC) - name, temperature and mode only; the rest is in the popup */
.cl-tag.mini .x, .cl-tag.mini .y { display:none; }

/* right panel */
.cl-panel .bms-list { gap:12px; }
.cl-glob { padding:14px 16px; }
.cl-glob h3 { display:flex; align-items:baseline; margin:0 0 10px; font-size:12px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.cl-glob h3 .cnt { margin-left:auto; letter-spacing:.04em; font-weight:500; font-variant-numeric:tabular-nums; }
.cl-glob h3 .cnt b { color:${T.text}; font-weight:600; }
.cl-glob .r { display:flex; gap:8px; align-items:center; }
.cl-glob .r + .r { margin-top:8px; }
.cl-glob .v { flex:1; text-align:center; font-size:20px; font-weight:500; font-variant-numeric:tabular-nums; }
.bms-btn.step { flex:0 0 40px; font-size:18px; letter-spacing:0; }
.cl-row { display:flex; align-items:center; gap:10px; height:34px; padding:0 12px; margin-bottom:4px; border-radius:12px; background:rgba(255,255,255,.03); border:1px solid transparent; cursor:pointer; font-size:13px; transition:border-color .2s; }
.cl-row:hover, .cl-row.hl { border-color:${T.lineStrong}; }
/* room list: flame / snowflake while working, small dim dot while idle or off */
.cl-row i { position:relative; width:16px; height:16px; flex:none; display:flex; align-items:center; justify-content:center; }
.cl-row i::after { content:""; width:6px; height:6px; border-radius:50%; background:${T.lampOff}; }
.cl-row i svg { width:16px; height:16px; display:block; }
.cl-row i.heat::after, .cl-row i.cool::after { display:none; }
.cl-row i.heat { color:#ffb070; filter:drop-shadow(0 0 5px rgba(255,120,60,.9)); }
.cl-row i.cool { color:#bfe3ff; filter:drop-shadow(0 0 5px rgba(120,180,255,.9)); }
.cl-row .nm { flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.cl-row .tv { font-weight:600; font-variant-numeric:tabular-nums; }
.cl-row .sv { width:58px; text-align:right; font-size:12px; color:${T.dim}; font-variant-numeric:tabular-nums; }

/* control popup */
.cl-pop { position:absolute; z-index:30; width:330px; padding:18px 20px; border-radius:18px; background:${T.popup || "rgba(18,22,30,.97)"}; border:1px solid ${T.glassLine}; box-shadow:${T.glassHi || "0 20px 60px rgba(0,0,0,.6)"}; -webkit-backdrop-filter:${T.glassBlur || "none"}; backdrop-filter:${T.glassBlur || "none"}; font-family:${T.font}; color:${T.text}; display:none; -webkit-user-select:none; user-select:none; }
.cl-pop.show { display:block; }
.cl-pop .hd { display:flex; justify-content:space-between; align-items:center; }
.cl-pop .hd b { font-size:16px; font-weight:700; }
.cl-pop .hd span { width:24px; height:24px; display:flex; align-items:center; justify-content:center; cursor:pointer; color:${T.dim}; }
.cl-pop .hd span svg { display:block; width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; }
.cl-pop .hd span:hover { color:${T.text}; }
/* thermostat gauge (no transitions on geometry: the knob follows the finger exactly) */
.cl-gauge { position:relative; width:270px; height:222px; margin:14px auto 17px; touch-action:none; }
.cl-gauge svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; cursor:pointer; }
.cl-gauge [data-arc] { transition:stroke .3s; }
.cl-gauge [data-knob] { cursor:grab; transition:fill .3s; }
.cl-gauge .c { position:absolute; left:0; right:0; top:65px; text-align:center; pointer-events:none; }
.cl-gauge .ic { width:30px; height:30px; margin:0 auto 2px; }
.cl-gauge .ic svg { width:100%; height:100%; display:block; }
.cl-gauge .ic.heat { color:#ff6a4d; filter:drop-shadow(0 0 10px rgba(255,90,60,.8)); }
.cl-gauge .ic.cool { color:#6fb6ff; filter:drop-shadow(0 0 10px rgba(80,150,255,.8)); }
.cl-gauge .ic.hold { color:#ffb070; filter:drop-shadow(0 0 8px rgba(255,176,112,.5)); }
.cl-gauge .a { font-size:44px; font-weight:500; line-height:1; font-variant-numeric:tabular-nums; }
.cl-gauge .a em { font-style:normal; font-size:22px; color:${T.dim}; }
.cl-gauge .s { margin-top:8px; display:flex; flex-direction:column; align-items:center; gap:1px; }
.cl-gauge .s small { font-size:9px; font-weight:600; letter-spacing:.2em; line-height:1; color:${T.dim}; opacity:.8; }
.cl-gauge .s b { font-size:24px; font-weight:700; font-variant-numeric:tabular-nums; }
.cl-gauge .s b.heat { color:#ff7a5c; } .cl-gauge .s b.cool { color:#7fb5ff; } .cl-gauge .s b.hold { color:#ffc48a; } .cl-gauge .s b.off { color:${T.dim}; }
/* v28: status under the ring + output bar */
.cl-gauge .ob { position:absolute; left:0; right:0; top:211px; display:flex; flex-direction:column; align-items:center; gap:8px; pointer-events:none; }
.cl-gauge .md { font-size:13px; font-weight:500; color:#aeb4c0; }
.cl-gauge .tr { width:110px; height:4px; border-radius:2px; background:rgba(255,255,255,.08); overflow:hidden; }
.cl-gauge .tr i { display:block; height:100%; width:0; border-radius:2px; transition:width .4s, background .3s; }
.cl-gauge .tr i.heat { background:#ff5a3c; box-shadow:0 0 6px #ff5a3c; } .cl-gauge .tr i.cool { background:#5096ff; box-shadow:0 0 6px #5096ff; }
/* segmented control: one sliding thumb under the buttons (--n buttons, --i selected) */
.cl-seg { position:relative; display:flex; margin:6px 0 4px; padding:4px; border-radius:14px; background:rgba(255,255,255,.05); border:1px solid ${T.glassLine}; }
.cl-seg .th { position:absolute; top:4px; bottom:4px; left:4px; width:calc((100% - 8px) / var(--n, 3)); border-radius:10px; background:${T.pill}; box-shadow:0 2px 10px rgba(0,0,0,.3); transform:translateX(calc(100% * var(--i, 0))); transition:transform .38s cubic-bezier(.3,.8,.25,1); pointer-events:none; }
.cl-seg button { position:relative; z-index:1; flex:1; height:34px; border:0; border-radius:10px; background:none; color:${T.dim}; font:inherit; font-size:13px; font-weight:600; cursor:pointer; transition:color .3s; }
.cl-seg button:hover { color:${T.text}; }
.cl-seg button.on { color:${T.pillText}; }
.cl-seg.dis { opacity:.45; }
/* sub-title, AC unit block */
.cl-sub { margin-top:6px; font-size:12px; font-weight:500; color:${T.dim}; }
.cl-ac .ac-st { display:flex; align-items:center; gap:10px; margin-bottom:10px; }
.cl-ac .ac-st i { width:10px; height:10px; border-radius:50%; background:#6b717c; }
.cl-ac .ac-st.run i { background:#4f8bff; box-shadow:0 0 10px #4f8bff; animation:clBlink 1.6s ease-in-out infinite; }
.cl-ac .ac-st.bad i { background:#ff4646; box-shadow:0 0 10px #ff4646; }
@keyframes clBlink { 50% { opacity:.45; } }
.cl-ac .ac-st b { flex:1; font-size:15px; font-weight:600; }
.cl-ac .ac-st em { font-style:normal; padding:3px 9px; border-radius:10px; font-size:11px; font-weight:700; letter-spacing:.08em; background:rgba(52,199,89,.18); color:#5fe08a; }
.cl-ac .ac-st.bad em { background:rgba(255,70,70,.2); color:#ff8a8a; }
.cl-ac .ac-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px 14px; }
.cl-ac .ac-grid span { display:block; font-size:11px; color:${T.dim}; }
.cl-ac .ac-grid b { font-size:15px; font-weight:600; font-variant-numeric:tabular-nums; }
.cl-ac .ac-grid b.bad { color:#ff8a8a; }
.cl-ac .ac-fan { display:flex; align-items:center; gap:12px; margin-top:12px; }
.cl-ac .ac-fan > span { font-size:14px; font-weight:500; }
.cl-ac .ac-fan .cl-seg { flex:1; margin:0; }
.cl-tag .x .ac { color:#9cc4ff; }
.cl-tag .x .bad { color:#ff8a8a; font-weight:700; }
.cl-gauge.off .a { color:${T.dim}; }
/* small gauge (floor heating) */
.cl-gauge.sm { width:200px; height:164px; margin-top:6px; margin-bottom:0; }
.cl-gauge.sm .c { top:34px; }
.cl-gauge.sm .ic { width:22px; height:22px; }
.cl-gauge.sm .a { font-size:30px; }
.cl-gauge.sm .a em { font-size:16px; }
.cl-gauge.sm .s { margin-top:4px; } .cl-gauge.sm .s b { font-size:18px; } .cl-gauge.sm .s small { font-size:8px; }
.cl-gauge.sm .ob { display:none; }
/* Apple-style toggle */
.cl-tg { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:44px; }
.cl-tg span { font-size:14px; font-weight:500; }
.cl-tg span b { font-size:12px; font-weight:600; letter-spacing:.14em; color:${T.dim}; }
.tgl { position:relative; flex:none; width:51px; height:31px; border-radius:16px; border:0; padding:0; background:rgba(120,120,128,.36); cursor:pointer; transition:background .25s; }
.tgl::after { content:""; position:absolute; top:2px; left:2px; width:27px; height:27px; border-radius:50%; background:#fff; box-shadow:0 3px 8px rgba(0,0,0,.35), 0 1px 1px rgba(0,0,0,.16); transition:transform .28s cubic-bezier(.3,.7,.4,1.1); }
.tgl.on { background:#34c759; }
.tgl.on::after { transform:translateX(20px); }
.cl-glob .cl-tg { min-height:36px; }
.cl-glob .cl-tg + .r { margin-top:10px; }
/* small mode icon in the room tag */
.cl-tag .mi { display:inline-block; width:13px; height:13px; margin-right:5px; vertical-align:-2px; }
.cl-tag .mi svg { width:100%; height:100%; display:block; }
.cl-tag .mi.heat { color:#ffb070; filter:drop-shadow(0 0 4px rgba(255,120,60,.9)); }
.cl-tag .mi.cool { color:#bfe3ff; filter:drop-shadow(0 0 4px rgba(120,180,255,.9)); }
.cl-tag .mi.hold { color:rgb(${A}); }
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
  // tag: arrow (up-right = heating to, rotated down-right = cooling to), equipment icons (12×12)
  const ICON_ARROW = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 9.5l7-7M4.5 2.5h5v5"/></svg>`;
  const ICON_FLOOR = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M3 7.5c-1-1.5 1-2.5 0-4.5M6 7.5c-1-1.5 1-2.5 0-4.5M9 7.5c-1-1.5 1-2.5 0-4.5M1.5 10h9"/></svg>`;
  const ICON_TOWEL = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M2.5 1.5v9M9.5 1.5v9M2.5 3.5h7M2.5 6h7M2.5 8.5h7"/></svg>`;
  const ICON_MIRROR = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><ellipse cx="6" cy="5.5" rx="3.4" ry="4.4"/><path d="M4.4 4.6l1.8-1.7M6 9.9v1.6"/></svg>`;
  const ICON_AC = `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><rect x="1.2" y="2" width="9.6" height="4.6" rx="1"/><path d="M3 5h6M3.5 8.4c.6.7-.6 1.5 0 2.2M6 8.4c.6.7-.6 1.5 0 2.2M8.5 8.4c.6.7-.6 1.5 0 2.2"/></svg>`;
  const ICON_POWER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3v8M7.1 6.4a7.5 7.5 0 1 0 9.8 0"/></svg>`;

  // -------------------------------------------------------------------
  // THERMOSTAT GAUGE — 240° arc. The arc is ONE fixed path; the filled part is drawn
  // with stroke-dasharray (pathLength 1000), so its radius can never change.
  // Drag the knob (or click on the arc) or use − / +. Colour follows the setpoint:
  // setpoint above actual = heating, below = cooling, equal = holding, regulator off = grey.
  // o = { min, max, step, small, heatOnly, write(v) }
  // -------------------------------------------------------------------
  const GC = { cx: 130, cy: 124, r: 92, a0: 150, a1: 390, TICKS: 40 };
  const gpt = (a, r) => [
    GC.cx + r * Math.cos((a * Math.PI) / 180),
    GC.cy + r * Math.sin((a * Math.PI) / 180),
  ];
  const FULL_ARC = (() => {
    const [x1, y1] = gpt(GC.a0, GC.r),
      [x2, y2] = gpt(GC.a1, GC.r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${GC.r} ${GC.r} 0 1 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  })();
  const KIND_COLOR = {
    heat: "#ff5a4e",
    cool: "#4f8bff",
    hold: "#ffb070",
    off: "#7a808b",
  };
  // heating below the setpoint, cooling above it (0.2 °C dead band); heatOnly rooms never cool
  const autoKind = (set, act, reg, heatOnly) => {
    if (!reg) return "off";
    if (act == null || set == null) return "hold";
    if (set - act > 0.2) return "heat";
    if (act - set > 0.2) return heatOnly ? "hold" : "cool";
    return "hold";
  };

  let gaugeSeq = 0;
  function makeGauge(o) {
    const step = o.step || 0.5;
    const clampV = (v) => Math.min(o.max, Math.max(o.min, v));
    const ang = (v) =>
      GC.a0 + ((GC.a1 - GC.a0) * (clampV(v) - o.min)) / (o.max - o.min);
    let ticks = "";
    for (let i = 0; i <= GC.TICKS; i++) {
      // evenly over the arc, not tied to round values (symmetric for any range)
      const v = o.min + ((o.max - o.min) * i) / GC.TICKS;
      const major = i % (GC.TICKS / 4) === 0,
        [x1, y1] = gpt(ang(v), GC.r + 14),
        [x2, y2] = gpt(ang(v), GC.r + (major ? 22 : 18));
      ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="rgba(255,255,255,${major ? 0.45 : 0.14})" stroke-width="${major ? 1.4 : 1}"/>`;
    }
    const lbl = (v) => {
      const [x, y] = gpt(ang(v), GC.r + 34);
      return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="11" fill="rgba(255,255,255,.45)">${v}°</text>`;
    };
    const lg = (id, a, b) =>
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="40" y1="180" x2="220" y2="40"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    // unique gradient ids per gauge: url(#id) takes the first match in the document, which may sit
    // in a hidden plan (display:none) and then paints nothing
    const gid = "clg" + ++gaugeSeq + "_";
    const w = el("div", "cl-gauge" + (o.small ? " sm" : ""));
    w.innerHTML = `<svg viewBox="0 0 260 214"><defs>${lg(gid + "heat", "#ffc46b", "#ff3b5c")}${lg(gid + "cool", "#8ae6ff", "#3a6bff")}${lg(gid + "hold", "#ffd9a0", "#ffb070")}${lg(gid + "off", "#4d535e", "#6b717c")}</defs>
        ${ticks}${lbl(o.min)}${lbl((o.min + o.max) / 2)}${lbl(o.max)}
        <path class="trk" d="${FULL_ARC}" pathLength="1000" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="14" stroke-linecap="round"/>
        <path data-arc d="${FULL_ARC}" pathLength="1000" fill="none" stroke-width="14" stroke-linecap="round" stroke-dasharray="0 1000"/>
        <circle data-act r="3.5" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.5"/>
        <circle data-knob r="6.5"/>
        </svg>
      <div class="c"><div class="ic"></div><div class="a"></div><div class="s"><small>SET</small><b></b></div></div>
      <div class="ob"><div class="md"></div><div class="tr"><i></i></div></div>
      `;
    const svg = w.querySelector("svg"),
      arc = w.querySelector("[data-arc]"),
      knob = w.querySelector("[data-knob]"),
      mk = w.querySelector("[data-act]");
    let cur = null,
      st = { reg: true },
      drag = false,
      busy = 0,
      t = 0;

    function draw() {
      const set = cur != null ? cur : o.min;
      const kind = autoKind(set, st.act, st.reg, o.heatOnly);
      const frac = (clampV(set) - o.min) / (o.max - o.min);
      arc.setAttribute(
        "stroke-dasharray",
        `${Math.max(1, frac * 1000).toFixed(1)} 1000`,
      );
      arc.setAttribute("stroke", `url(#${gid}${kind})`);
      const [kx, ky] = gpt(ang(set), GC.r);
      knob.setAttribute("cx", kx.toFixed(2));
      knob.setAttribute("cy", ky.toFixed(2));
      knob.setAttribute("fill", kind === "off" ? "#9aa0a8" : "#fff");
      knob.style.filter =
        kind === "off"
          ? "none"
          : `drop-shadow(0 0 5px ${KIND_COLOR[kind]}) drop-shadow(0 1px 2px rgba(0,0,0,.6))`;
      if (st.act != null) {
        const [mx, my] = gpt(ang(st.act), GC.r);
        mk.setAttribute("cx", mx.toFixed(2));
        mk.setAttribute("cy", my.toFixed(2));
        mk.style.display = "";
      } else mk.style.display = "none";
      const ic = w.querySelector(".ic");
      ic.innerHTML =
        kind === "heat"
          ? ICON_FLAME
          : kind === "cool"
            ? ICON_SNOW
            : kind === "hold"
              ? ICON_CHECK
              : ""; // off: no icon
      ic.className = "ic " + kind;
      w.querySelector(".a").innerHTML = `${f1(st.act)}<em>°</em>`;
      const sb = w.querySelector(".s b");
      sb.textContent = f1(set) + "°";
      sb.className = kind;
      w.querySelector(".md").textContent = o.label ? o.label(kind, st) : "";
      // v28: output bar (valve / AC %) under the status; only while heating / cooling
      const bar = w.querySelector(".tr i"), on = (kind === "heat" || kind === "cool") && st.demand;
      bar.className = kind;
      bar.style.width = (on ? Math.max(0, Math.min(100, +st.out || 0)) : 0) + "%";
      w.querySelector(".tr").style.visibility = kind === "heat" || kind === "cool" ? "" : "hidden";
      w.classList.toggle("off", kind === "off");
    }

    // pointer -> value on the arc (the gap at the bottom snaps to the nearer end)
    function valueAt(e) {
      const p = svg.createSVGPoint();
      p.x = e.clientX;
      p.y = e.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      let a = (Math.atan2(q.y - GC.cy, q.x - GC.cx) * 180) / Math.PI;
      if (a < 0) a += 360; // 0…360, 90 = bottom
      if (a < 90) a += 360; // right side below the centre -> 360…450
      if (a > GC.a1) a = GC.a1; // 30°…90° gap -> max
      if (a < GC.a0) a = a < 120 ? GC.a1 : GC.a0; // 90°…150° gap -> nearer end
      const v = o.min + ((a - GC.a0) / (GC.a1 - GC.a0)) * (o.max - o.min);
      return clampV(Math.round(v / step) * step);
    }
    function commit(v, delay) {
      cur = clampV(Math.round(v / step) * step);
      busy = Date.now() + CL.SEND_MS + 2500;
      draw();
      clearTimeout(t);
      t = setTimeout(() => o.write(cur), delay);
    }
    svg.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      drag = true;
      svg.setPointerCapture(e.pointerId);
      commit(valueAt(e), 1e9);
    });
    svg.addEventListener("pointermove", (e) => {
      if (drag) commit(valueAt(e), 1e9);
    });
    const end = (e) => {
      if (!drag) return;
      drag = false;
      commit(valueAt(e), 0);
    };
    svg.addEventListener("pointerup", end);
    svg.addEventListener("pointercancel", () => {
      drag = false;
      commit(cur, 0);
    });

    return {
      el: w,
      update(s) {
        st = s;
        if (!drag && Date.now() > busy && s.set != null) cur = s.set;
        if (cur == null) cur = s.set ?? o.min;
        draw();
      },
    };
  }

  // shared with other blocks (TECHNICAL pool water setpoint): same look everywhere
  BMS.climateGauge = makeGauge;

  // Zone gradients from the drawing: each room keeps the direction / spread of its own gradient
  // (own = gradient id on the shape), the colours (stops) come from the two palette gradients
  // named in zoneStyle { heat, cool }; idle = cool palette in grey, weaker.
  // Returns { heat, cool, idle } -> gradient ids.
  function zoneGradients(svg, defs, plan, room, own, style) {
    const byId = (id) => svg.querySelector(`#${CSS.escape(id)}`);
    const href = (n) =>
      (
        n.getAttribute("href") ||
        n.getAttributeNS("http://www.w3.org/1999/xlink", "href") ||
        ""
      ).replace(/^#/, "");
    const chain = (n) => {
      const out = [];
      for (let k = 0; n && k < 8; k++) {
        out.push(n);
        n = href(n) ? byId(href(n)) : null;
      }
      return out;
    };
    const attr = (n, a) => {
      const c = chain(n).find((g) => g.hasAttribute(a));
      return c ? c.getAttribute(a) : null;
    };
    const stops = (n) => {
      const c = chain(n).find((g) => g.querySelector("stop"));
      return c ? [...c.querySelectorAll("stop")] : [];
    };
    const base = byId(own);
    const pal = {
      heat: byId(`p${plan}_${style.heat}`),
      cool: byId(`p${plan}_${style.cool}`),
    };
    if (!base || !pal.heat || !pal.cool) return null;
    const res = {};
    ["heat", "cool", "idle"].forEach((k) => {
      const g = document.createElementNS(SVGNS, base.tagName);
      g.id = `p${plan}_zg_${room}_${k}`;
      [
        "x1",
        "y1",
        "x2",
        "y2",
        "cx",
        "cy",
        "r",
        "fx",
        "fy",
        "gradientTransform",
        "gradientUnits",
        "spreadMethod",
      ].forEach((a) => {
        const v = attr(base, a);
        if (v != null) g.setAttribute(a, v);
      });
      stops(k === "idle" ? pal.cool : pal[k]).forEach((s) => {
        const c = s.cloneNode();
        if (k === "idle") {
          c.setAttribute("stop-color", "#5a6680");
          c.setAttribute(
            "stop-opacity",
            ((+s.getAttribute("stop-opacity") || 1) * 0.35).toFixed(3),
          );
        }
        g.appendChild(c);
      });
      defs.appendChild(g);
      res[k] = g.id;
    });
    return res;
  }

  // [x, y, w, h] of a zone shape from its attributes (works while the plan is hidden);
  // rect: x/y/width/height (a 180 deg rotation about its centre keeps the box), others: point list
  function shapeBox(n) {
    if (n.tagName === "rect")
      return ["x", "y", "width", "height"].map((a) => +n.getAttribute(a) || 0);
    // v22: a path may use relative commands (v, h, c …) -> sample points along the outline
    if (n.tagName === "path" && n.getTotalLength) {
      const len = n.getTotalLength(),
        pts = [];
      for (let i = 0; i <= 200; i++)
        pts.push(n.getPointAtLength((len * i) / 200));
      const xs = pts.map((p) => p.x),
        ys = pts.map((p) => p.y);
      const x = Math.min(...xs),
        y = Math.min(...ys);
      return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
    }
    const nums = (n.getAttribute("points") || n.getAttribute("d") || "").match(
      /-?\d+(\.\d+)?/g,
    );
    if (!nums || nums.length < 4) return null;
    const xs = nums.filter((_, i) => i % 2 === 0).map(Number),
      ys = nums.filter((_, i) => i % 2).map(Number);
    const x = Math.min(...xs),
      y = Math.min(...ys);
    return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
  }

  // segmented control: move the sliding thumb to the button with data-v = v
  const FAN_PENDING_MS = 3000; // how long a clicked fan speed waits for its status
  function segSet(seg, v) {
    const btns = [...seg.querySelectorAll("button")];
    const i = Math.max(
      0,
      btns.findIndex((b) => +b.dataset.v === v),
    );
    seg.style.setProperty("--i", i);
    btns.forEach((b, k) => b.classList.toggle("on", k === i));
  }

  // Apple-style toggle row: label + switch
  function toggleRow(parent, label, onClick) {
    const r = el(
      "div",
      "cl-tg",
      parent,
      `<span>${label}</span><button class="tgl" aria-label="${label}"></button>`,
    );
    r.querySelector(".tgl").onclick = (e) => {
      e.stopPropagation();
      onClick();
    };
    return {
      set: (v) => r.querySelector(".tgl").classList.toggle("on", !!v),
      el: r,
    };
  }

  // -------------------------------------------------------------------
  // ROOM state from KNX
  // -------------------------------------------------------------------
  function roomState(r) {
    const g = r.ga;
    const st = {
      act: num(val(g.act)),
      set: num(val(g.set)),
      out: num(val(g.heat)) || 0,
      active: on(val(g.heating)),
      cool: on(val(g.mode)),
      reg: on(val(g.reg)),
      hum: num(val(g.hum)),
      co2: num(val(g.co2)),
    };
    if (r.mat)
      st.mat = {
        act: num(val(r.mat.act)),
        set: num(val(r.mat.set)),
        heating: on(val(r.mat.heating)),
        reg: on(val(r.mat.reg)),
      };
    if (r.heater) st.heater = on(val(r.heater.sts));
    if (r.mirror) st.mirror = on(val(r.mirror.sts));
    if (r.ac) {
      const conn = val(r.ac.conn) == null ? true : on(val(r.ac.conn)),
        err = num(val(r.ac.err)) || 0;
      st.ac = {
        on: on(val(r.ac.on)),
        fan: num(val(r.ac.fan)) || 0,
        set: num(val(r.ac.set)),
        act: num(val(r.ac.act)),
        conn,
        err,
        ok: conn && !err,
      };
    }
    if (r.heatOnly) st.cool = false; // no cooling in this room
    st.target = st.set;
    // demand: regulator on and the output working
    st.demand =
      st.reg && st.active && st.out > 0 ? (st.cool ? "cool" : "heat") : "";
    return st;
  }
  const modeIcon = (st) =>
    !st.reg
      ? ""
      : `<i class="mi ${st.demand || "hold"}">${!st.demand ? ICON_CHECK : st.cool ? ICON_SNOW : ICON_FLAME}</i>`;
  // short mode line for the tag: icon + arrow + target, no words (fits small rooms)
  const modeText = (st) =>
    modeIcon(st) +
    (!st.reg
      ? "Off"
      : st.demand
        ? `<i class="ar ${st.demand}">${ICON_ARROW}</i><b>${f1(st.target)}°C</b>`
        : `<b>${f1(st.set)}°C</b>`);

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
    const svgNo = (window.BMS_SVG || {})[F.svg] ? F.svg : F.svgFrom;
    const src = (window.BMS_SVG || {})[svgNo];
    if (!src) return console.warn("[CLIMATE] no svg for", svgNo);
    const L = BMS.LAYOUT.svg;
    const box = el(
      "div",
      "bms-svg",
      host,
      svgNo == plan ? src : src.split(`p${svgNo}_`).join(`p${plan}_`),
    );
    Object.assign(box.style, {
      left: L.x + "px",
      top: L.y + "px",
      width: L.w + "px",
      height: L.h + "px",
    });
    const svg = box.querySelector("svg");
    svg.setAttribute("viewBox", view.join(" "));
    (F.hide || []).forEach((h) =>
      svg
        .querySelectorAll(h.replace(/#([\w-]+)/g, `#p${plan}_$1`))
        .forEach((n) => (n.style.display = "none")),
    );
    // furniture quieter: dim the INTERIOR layer only (never its parent group, which in the
    // climate drawing also holds the walls)
    const interior = svg.querySelector(`#p${plan}_INTERIOR`);
    if (interior) interior.style.opacity = String(CL.INTERIOR_OPACITY);

    // gradients (heat / cool / idle) and the zone layer right above the floor
    const defs =
      svg.querySelector("defs") ||
      svg.insertBefore(document.createElementNS(SVGNS, "defs"), svg.firstChild);
    const grad = (id, rgb, a0, a1) =>
      `<radialGradient id="${id}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="rgb(${rgb})" stop-opacity="${a0}"/><stop offset="1" stop-color="rgb(${rgb})" stop-opacity="${a1}"/></radialGradient>`;
    defs.insertAdjacentHTML(
      "beforeend",
      grad(`p${plan}_cl_heat`, HEAT, 0.08, 0.85) +
        grad(`p${plan}_cl_cool`, COOL, 0.08, 0.85) +
        grad(`p${plan}_cl_idle`, "120,140,190", 0.02, 0.14),
    );
    // zone layer: the drawing's ROOMS layer (already under the walls), else a new layer above the floor
    let zones = svg.querySelector(`#p${plan}_ROOMS`);
    if (!zones) {
      zones = document.createElementNS(SVGNS, "g");
      const floor = svg.querySelector(`#p${plan}_FLOOR`);
      if (floor && floor.nextSibling)
        floor.parentNode.insertBefore(zones, floor.nextSibling);
      else svg.insertBefore(zones, svg.firstChild.nextSibling);
    }
    zones.classList.add("cl-zones");

    // frosted glass under the drawn zones: a blurred copy of floor + furniture, clipped to the
    // room shapes, right under the zone layer (SVG has no backdrop-filter, this is the same look)
    const shapes = [...zones.querySelectorAll(`[id^="p${plan}_room_"]`)];
    // v23: soft edges - one blur filter per plan, used by every zone (CSS var --soft) and the frost mask
    if (CL.ZONE_SOFT) {
      const sf = document.createElementNS(SVGNS, "filter");
      sf.id = `p${plan}_cl_soft`;
      [
        ["x", "-15%"],
        ["y", "-15%"],
        ["width", "130%"],
        ["height", "130%"],
      ].forEach(([a, v]) => sf.setAttribute(a, v));
      sf.innerHTML = `<feGaussianBlur stdDeviation="${CL.ZONE_SOFT}"/>`;
      defs.appendChild(sf);
    }
    if (CL.FROST_BLUR && shapes.length) {
      const NS = SVGNS,
        XL = "http://www.w3.org/1999/xlink";
      const use = (id) => {
        const u = document.createElementNS(NS, "use");
        u.setAttribute("href", "#" + id);
        u.setAttributeNS(XL, "xlink:href", "#" + id);
        return u;
      };
      const f = document.createElementNS(NS, "filter");
      f.id = `p${plan}_cl_frost`;
      ["x", "y", "width", "height"].forEach((a, i) =>
        f.setAttribute(a, ["-5%", "-5%", "110%", "110%"][i]),
      );
      f.innerHTML = `<feGaussianBlur stdDeviation="${CL.FROST_BLUR}"/>`;
      // v23: soft mask (white copies of the room shapes, blurred like the zones) instead of a hard clip
      const mask = document.createElementNS(NS, "mask");
      mask.id = `p${plan}_cl_frostmask`;
      [
        ["maskUnits", "userSpaceOnUse"],
        ["x", -2000],
        ["y", -2000],
        ["width", 6000],
        ["height", 6000],
      ].forEach(([a, v]) => mask.setAttribute(a, v));
      const mg = document.createElementNS(NS, "g");
      if (CL.ZONE_SOFT) mg.setAttribute("filter", `url(#p${plan}_cl_soft)`);
      shapes.forEach((s) => {
        const c = s.cloneNode(false);
        ["id", "class", "style", "stroke", "opacity", "fill-opacity"].forEach(
          (a) => c.removeAttribute(a),
        );
        c.setAttribute("fill", "#fff");
        mg.appendChild(c);
      });
      mask.appendChild(mg);
      defs.append(f, mask);
      const frost = document.createElementNS(NS, "g");
      frost.setAttribute("class", "cl-frost");
      frost.setAttribute("mask", `url(#${mask.id})`);
      const blurred = document.createElementNS(NS, "g");
      blurred.setAttribute("filter", `url(#${f.id})`);
      // v17: under the zones the floor is plain (its solid shapes only, no grid pattern), so the
      // grid never shows through the light end of a zone gradient; only the furniture is blurred
      const floorEl = svg.getElementById(`p${plan}_FLOOR`);
      if (floorEl)
        [...floorEl.children]
          .filter((n) => !/url\(/.test(n.getAttribute("fill") || ""))
          .forEach((n) => {
            const c = n.cloneNode(true);
            c.removeAttribute("id");
            frost.appendChild(c);
          });
      if (svg.getElementById(`p${plan}_INTERIOR`))
        blurred.appendChild(use(`p${plan}_INTERIOR`));
      frost.appendChild(blurred);
      zones.parentNode.insertBefore(frost, zones);
    }

    // right panel
    const P = BMS.LAYOUT.panel;
    const panel = el("div", "bms-ui bms-panel cl-panel", host);
    Object.assign(panel.style, {
      left: P.x + "px",
      top: P.y + "px",
      width: P.w + "px",
      height: P.h + "px",
    });
    el("div", "bms-ph", panel, `<h2>CLIMATE</h2>`);
    const sum = el(
      "div",
      "bms-card bms-sum",
      panel,
      `<div class="kpis"><div class="kpi"><small>AVG TEMP</small><div class="v" data-avg>–</div></div>` +
        `<div class="kpi"><small>HUMIDITY</small><div class="v" data-hum>–</div></div></div>`,
    );
    const list = el("div", "bms-list", panel);
    (F.globals || []).forEach((g) => buildGlobal(g, list, F));
    const roomsCard = el(
      "div",
      "bms-card bms-room",
      list,
      `<h3><span>Rooms</span></h3>`,
    );

    const pop = buildPopup(host);

    F.rooms.forEach((r) => {
      // zone: the room shape drawn in the SVG (layer ROOMS, id room_<id>) or the area box from the config
      let zone = svg.querySelector(`#p${plan}_room_${r.id}`);
      const fromSvg = !!zone;
      let zg = null; // the shape's own gradient, re-coloured per state (heat / cool / idle)
      if (zone) {
        const own = (zone.getAttribute("fill") || "").match(/url\(#([^)]+)\)/);
        if (own && F.zoneStyle)
          zg = zoneGradients(svg, defs, plan, r.id, own[1], F.zoneStyle);
        [
          "class",
          "style",
          "fill",
          "fill-opacity",
          "stroke",
          "stroke-width",
          "opacity",
        ].forEach((a) => zone.removeAttribute(a));
        r.area = shapeBox(zone) || r.area; // tag + popup follow the drawn shape
      } else {
        zone = document.createElementNS(SVGNS, "rect");
        ["x", "y", "width", "height"].forEach((k, i) =>
          zone.setAttribute(k, r.area[i]),
        );
        zones.appendChild(zone);
      }
      const [x, y, w, h] = r.area;
      zone.setAttribute("class", "cl-zone");
      if (CL.ZONE_SOFT)
        zone.style.setProperty("--soft", `url(#p${plan}_cl_soft)`);
      const edge = zone.cloneNode();
      edge.removeAttribute("id");
      edge.setAttribute("class", "cl-zone-edge");
      zone.after(edge);

      const [tx, ty] = r.tag || [0, 0];
      const [ix, iy] = (fromSvg ? CL.TAG_INSET : [14, 14]).map(
        (v, i) => v + [tx, ty][i],
      );
      const [px, py] = M.pt(x + ix, y + iy);
      const tag = el(
        "div",
        "cl-tag" + (w * M.s < 190 ? " compact" : "") + (r.mini ? " mini" : ""),
        host,
      );
      Object.assign(tag.style, {
        left: px + "px",
        top: py + "px",
        maxWidth: w * M.s - 20 + "px",
      });

      const row = el(
        "div",
        "cl-row",
        roomsCard,
        `<i></i><span class="nm">${r.name}</span><span class="tv"></span><span class="sv"></span>`,
      );
      const item = { plan, r, zone, edge, tag, row, pop, zg };
      ROOMS.push(item);

      const open = (e) => {
        e.stopPropagation();
        if (
          r.widget &&
          window.showWidgetPopup &&
          document.getElementById("widget-" + r.widget) &&
          window.$
        ) {
          return window.showWidgetPopup({
            config: { widget: r.widget, id: 0 },
            el: $(tag),
            container: $(host),
          });
        }
        pop.open(item);
      };
      [zone, tag, row].forEach((n) => n.addEventListener("click", open));
      const hl = (v) => {
        zone.classList.toggle("hl", v);
        row.classList.toggle("hl", v);
        tag.classList.toggle("hl", v);
      };
      [zone, tag, row].forEach((n) => {
        n.addEventListener("mouseenter", () => hl(true));
        n.addEventListener("mouseleave", () => hl(false));
      });

      // live updates
      const groups = [r.ga, r.mat, r.heater, r.mirror, r.ac]
        .filter(Boolean)
        .flatMap((o) => Object.values(o));
      groups.forEach((ga) => BMS.listen(ga, () => renderSoon(item)));
      render(item);
    });

    host._cl = {
      avg: sum.querySelector("[data-avg]"),
      hum: sum.querySelector("[data-hum]"),
    };
    host.addEventListener("click", () => pop.close());
    renderFloor(plan);
  }

  // ---------- global block: ON / OFF and setpoint for all rooms ----------
  // central command, not a state: separate ON and OFF buttons (like lighting ALL ON / ALL OFF);
  // the title shows how many rooms / mats / heaters of the floor are on ("4 / 6 ON")
  function buildGlobal(g, parent, F) {
    const b = el("div", "bms-card cl-glob", parent);
    // v12 fix: explicit kind (the old title test /MAT/ also matched "CLIMATE")
    const isMat = g.kind === "mat",
      isHeater = g.kind === "heater";
    b.insertAdjacentHTML(
      "beforeend",
      `<h3><span>${g.title}</span><span class="cnt"></span></h3>`,
    );
    if (g.onoff) {
      const list = F.rooms.filter((r) =>
        isMat ? r.mat : isHeater ? r.heater : true,
      );
      const cnt = b.querySelector(".cnt");
      const refresh = () => {
        const n = list.filter((r) => {
          const s = roomState(r);
          return isMat ? s.mat.reg : isHeater ? s.heater : s.reg;
        }).length;
        cnt.innerHTML = `<b>${n}</b> / ${list.length} ON`;
      };
      list.forEach((r) =>
        [r.ga.reg, r.mat && r.mat.reg, r.heater && r.heater.sts]
          .filter(Boolean)
          .forEach((ga) => BMS.listen(ga, refresh)),
      );
      refresh();
      const r = el("div", "r", b);
      el("button", "bms-btn", r, "ON").onclick = (e) => {
        e.stopPropagation();
        BMS.write(g.onoff, 1);
      };
      el("button", "bms-btn", r, "OFF").onclick = (e) => {
        e.stopPropagation();
        BMS.write(g.onoff, 0);
      };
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
    let cur = num(val(stsGa)),
      t = 0,
      busy = 0;
    if (cur == null) cur = dflt;
    const show = () => {
      out.textContent = cur.toFixed(1) + "°";
      if (onChange) onChange(cur);
    };
    show();
    if (live)
      BMS.listen(stsGa, (x) => {
        if (Date.now() > busy && num(x) != null) {
          cur = num(x);
          show();
        }
      });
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
    return {
      refresh: () => {
        const x = num(val(stsGa));
        if (x != null && Date.now() > busy) {
          cur = x;
          show();
        }
      },
    };
  }

  // ---------- room control popup (demo; on LM a widget can be used instead) ----------
  function buildPopup(host) {
    const p = el("div", "cl-pop", host);
    p.addEventListener("click", (e) => e.stopPropagation());
    let item = null,
      ui = null;
    const api = {
      open(it) {
        item = it;
        const r = it.r;
        p.innerHTML = `<div class="hd"><b>${r.name}</b><span title="Close"><svg viewBox="0 0 14 14"><path d="M2 2 L12 12 M12 2 L2 12"/></svg></span></div>`;
        p.querySelector(".hd span").onclick = () => api.close();
        ui = {};
        // room thermostat (in bathrooms it drives the water underfloor heating)
        if (r.water)
          p.insertAdjacentHTML(
            "beforeend",
            `<div class="cl-sub">Water underfloor heating</div>`,
          );
        ui.room = makeGauge({
          min: 10,
          max: 30,
          step: CL.STEP,
          heatOnly: !!r.heatOnly,
          write: (v) => BMS.write(r.ga.setW, v),
          label: (k, s) =>
            k === "off"
              ? "Regulator off"
              : k === "hold"
                ? "Holding"
                : `${k === "heat" ? "Heating" : "Cooling"}${s.demand ? ` · ${Math.round(s.out)} %` : ""}`,
        });
        p.appendChild(ui.room.el);
        ui.reg = toggleRow(p, "Regulator", () =>
          BMS.write(r.ga.onoff, roomState(r).reg ? 0 : 1),
        );
        // AC unit: runs by itself when the regulator cools; fan speed, setpoint, own sensor, health
        if (r.ac) {
          const sec = el(
            "div",
            "sec cl-ac",
            p,
            `<small>AC UNIT</small>
            <div class="ac-st"><i></i><b data-run></b></div>
            <div class="ac-grid">
              <div><span>AC setpoint</span><b data-set></b></div>
              <div><span>AC temperature</span><b data-acact></b></div>
              <div><span>Connection</span><b data-conn></b></div>
              <div><span>Error</span><b data-err></b></div>
            </div>
            <div class="ac-fan"><span>Fan</span><div class="cl-seg" style="--n:3"><i class="th"></i>${[
              ["0", "Auto"],
              ["1", "1"],
              ["2", "2"],
            ]
              .map(([v, n]) => `<button data-v="${v}">${n}</button>`)
              .join("")}</div></div>`,
          );
          sec.querySelectorAll(".cl-seg button").forEach(
            (b) =>
              (b.onclick = (e) => {
                e.stopPropagation();
                const v = +b.dataset.v;
                ui.fanPend = { v, t: Date.now() }; // optimistic: hold the new speed until the status confirms it
                segSet(sec.querySelector(".cl-seg"), v);
                BMS.write(r.ac.fanW, v);
              }),
          );
          ui.ac = sec;
        }
        // electric floor heating: the same gauge, smaller, heating only
        if (r.mat) {
          const sec = el(
            "div",
            "sec",
            p,
            `<small>ELECTRIC FLOOR HEATING</small>`,
          );
          ui.mat = makeGauge({
            min: 15,
            max: 35,
            step: CL.STEP,
            small: true,
            heatOnly: true,
            write: (v) => BMS.write(r.mat.setW, v),
            label: (k) =>
              k === "off" ? "Off" : k === "heat" ? "Heating" : "Holding",
          });
          sec.appendChild(ui.mat.el);
          ui.matT = toggleRow(sec, "Electric floor", () =>
            BMS.write(r.mat.onoff, roomState(r).mat.reg ? 0 : 1),
          );
        }
        if (r.mirror || r.heater) {
          const sec = el("div", "sec", p);
          if (r.mirror)
            ui.mir = toggleRow(sec, "Mirror heating", () =>
              BMS.write(r.mirror.onoff, roomState(r).mirror ? 0 : 1),
            );
          if (r.heater)
            ui.ht = toggleRow(sec, "Towel heater", () =>
              BMS.write(r.heater.onoff, roomState(r).heater ? 0 : 1),
            );
        }
        api.render();
        // next to the room tag, kept inside the plan
        const tl = it.tag.offsetLeft,
          tt = it.tag.offsetTop;
        p.classList.add("show");
        const w = p.offsetWidth,
          h = p.offsetHeight;
        const [dx, dy] = it.r.pop || [0, 0]; // per-room shift from the config, applied after the default fit
        const fitX = (x) => Math.max(20, Math.min(1920 - w - 20, x)),
          fitY = (y) => Math.max(100, Math.min(1080 - h - 20, y));
        p.style.left = fitX(fitX(tl + 180) + dx) + "px";
        p.style.top = fitY(fitY(tt - 10) + dy) + "px";
      },
      close() {
        item = null;
        ui = null;
        p.classList.remove("show");
      },
      render() {
        if (!item || !ui) return;
        const st = roomState(item.r);
        ui.room.update({
          act: st.act,
          set: st.set,
          reg: st.reg,
          out: st.out,
          demand: st.demand,
        });
        ui.reg.set(st.reg);
        if (ui.mat) {
          ui.mat.update({
            act: st.mat.act,
            set: st.mat.set,
            reg: st.mat.reg,
            out: st.mat.heating ? 100 : 0,
            demand: st.mat.heating ? "heat" : "",
          });
          ui.matT.set(st.mat.reg);
        }
        if (ui.ht) ui.ht.set(st.heater);
        if (ui.mir) ui.mir.set(st.mirror);
        if (ui.ac) {
          const a = st.ac,
            q = (s) => ui.ac.querySelector(s);
          q(".ac-st").className =
            "ac-st " + (!a.ok ? "bad" : a.on ? "run" : "");
          // the AC unit is only ON or OFF (it runs while the regulator cools)
          q("[data-run]").textContent = !a.conn
            ? "No connection"
            : a.err
              ? "Error"
              : a.on
                ? "On"
                : "Off";
          q("[data-set]").textContent = f1(a.set) + "°C";
          q("[data-acact]").textContent = f1(a.act) + "°C";
          q("[data-conn]").textContent = a.conn ? "OK" : "Lost";
          q("[data-conn]").className = a.conn ? "" : "bad";
          q("[data-err]").textContent = a.err
            ? `E${String(a.err).padStart(2, "0")}`
            : "None";
          q("[data-err]").className = a.err ? "bad" : "";
          // fan: keep the clicked speed while waiting for its status (no jump back on other updates)
          const pend = ui.fanPend;
          let fan = a.fan;
          if (pend && pend.v !== a.fan && Date.now() - pend.t < FAN_PENDING_MS)
            fan = pend.v;
          else ui.fanPend = null;
          segSet(ui.ac.querySelector(".cl-seg"), fan);
        }
      },
      get item() {
        return item;
      },
    };
    return api;
  }

  // ---------- render ----------
  const pending = new Set();
  let rt = 0;
  function renderSoon(item) {
    pending.add(item);
    if (!rt)
      rt = setTimeout(() => {
        rt = 0;
        pending.forEach(render);
        pending.clear();
      }, 50);
  }

  function render(item) {
    const { r, zone, edge, tag, row, pop, plan } = item;
    const st = roomState(r);
    const k = st.demand ? Math.min(1, 0.45 + st.out / 100) : 1;
    if (item.zg) {
      // gradient from the drawing: its own opacity, no extra boost
      zone.setAttribute("fill", `url(#${item.zg[st.demand || "idle"]})`);
      zone.setAttribute("fill-opacity", st.reg ? "1" : "0.5");
    } else {
      zone.setAttribute("fill", `url(#p${plan}_cl_${st.demand || "idle"})`);
      zone.setAttribute("fill-opacity", st.reg ? k.toFixed(2) : "0.5");
    }
    edge.setAttribute(
      "stroke",
      st.demand === "heat"
        ? `rgb(${HEAT})`
        : st.demand === "cool"
          ? `rgb(${COOL})`
          : "rgba(140,160,210,.35)",
    );
    edge.setAttribute("stroke-opacity", st.demand ? ".9" : ".4");

    // air: humidity, CO2
    const air = [];
    if (st.hum != null)
      air.push(`<span>${ICON_DROP}${Math.round(st.hum)}%</span>`);
    if (st.co2 != null)
      air.push(`<span>${ICON_LEAF}${Math.round(st.co2)} ppm</span>`);
    // equipment: always the same icons per room, lit when working (hover = tooltip)
    const eq = [];
    if (st.mat)
      eq.push(
        `<span class="${st.mat.heating && st.mat.reg ? "on" : ""}" title="Electric floor">${ICON_FLOOR}${f1(st.mat.act)}°</span>`,
      );
    if (r.heater)
      eq.push(
        `<span class="${st.heater ? "on" : ""}" title="Towel heater ${st.heater ? "ON" : "OFF"}">${ICON_TOWEL}</span>`,
      );
    if (r.mirror)
      eq.push(
        `<span class="${st.mirror ? "on" : ""}" title="Mirror heating ${st.mirror ? "ON" : "OFF"}">${ICON_MIRROR}</span>`,
      );
    if (st.ac)
      eq.push(
        !st.ac.ok
          ? `<span class="bad" title="AC ${st.ac.conn ? "error" : "offline"}">${ICON_AC}${st.ac.conn ? "E" + String(st.ac.err).padStart(2, "0") : "offline"}</span>`
          : `<span class="${st.ac.on ? "ac" : ""}" title="AC ${st.ac.on ? "ON" : "OFF"}">${ICON_AC}</span>`,
      );
    tag.innerHTML =
      `<div class="n">${r.name}</div><div class="t">${f1(st.act)}<small>°C</small></div><div class="m">${modeText(st)}</div>` +
      (air.length ? `<div class="x">${air.join("")}</div>` : "") +
      (eq.length ? `<div class="y">${eq.join("")}</div>` : "");

    const ri = row.querySelector("i");
    if (ri.className !== st.demand) {
      // rebuild the icon only when the mode changes (keeps the glow running)
      ri.className = st.demand;
      ri.innerHTML =
        st.demand === "heat"
          ? ICON_FLAME
          : st.demand === "cool"
            ? ICON_SNOW
            : "";
    }
    row.querySelector(".tv").textContent = f1(st.act) + "°";
    row.querySelector(".sv").textContent = st.reg
      ? "→ " + f1(st.set) + "°"
      : "OFF";
    if (pop.item === item) pop.render();
    renderFloorSoon(plan);
  }

  let ft = 0;
  function renderFloorSoon(plan) {
    if (!ft)
      ft = setTimeout(() => {
        ft = 0;
        renderFloor(plan);
      }, 80);
  }
  function renderFloor(plan) {
    const host = BMS.planEl(plan);
    if (!host || !host._cl) return;
    const list = ROOMS.filter((i) => i.plan === plan).map((i) =>
      roomState(i.r),
    );
    const avg = (k) => {
      const v = list.map((s) => s[k]).filter((x) => x != null);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const t = avg("act"),
      h = avg("hum");
    host._cl.avg.innerHTML = t == null ? "–" : `${t.toFixed(1)}<em>°C</em>`;
    host._cl.hum.innerHTML = h == null ? "–" : `${Math.round(h)}<em>%</em>`;
  }

  // -------------------------------------------------------------------
  function init() {
    css();
    Object.keys(CL.floors).forEach((p) => createFloor(+p));
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
