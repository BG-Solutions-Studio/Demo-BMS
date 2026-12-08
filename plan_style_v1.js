// =====================================================================
// PLAN STYLE v1 — one muted "draft" look for the plan drawings, so the eye goes to
// what is live on top (lamps, cameras, gates, irrigation zones).
//   house  (LIGHTING ground / first floor): the CLIMATE look — drawing as is, furniture at 45 %,
//          walls near-black with a light outline, blue windows
//   garden (LIGHTING garden, SECURITY, IRRIGATION — the same garden drawing):
//          ghost lines; pool water, trees and the small shrubs stay in colour,
//          house seen from above (solid roof, PV panels as thin lines), optional green lawn
// Text in the plan drawings (ROOF, POOL, GATES …) cannot be selected.
// CSS only (injected), nothing in the SVG changes. Load after bms_demo_v12.js.
// Ids below are without the p<plan>_ prefix.
// =====================================================================
(function () {
  "use strict";
  const BMS = (window.BMS = window.BMS || {});

  const PS = (BMS.PLAN_STYLE = {
    // live things drawn on the plans: never restyled (with everything inside them)
    overlays: [".bms-lamp", ".bms-hit", ".sc-cam", ".sc-leaf", ".ir-z", ".ir-pin", ".ir-sn", ".cl-zones", ".cl-frost", ".cl-zone-edge"],
    // house floors = the CLIMATE look (as drawn in p20 / p21): floor + furniture as drawn,
    // furniture at 45 %, walls near-black with a light outline, windows blue
    house: {
      plans: {
        10: { walls: ["walls"], windows: ["windows"], interior: ["INTERIOR1"] },
        11: { walls: ["WALLS"], windows: ["WINDOWS"], interior: ["INTERIOR"] },
      },
      wall: "#0c0f18", wallLine: "#a9aeb6", wallLineWidth: 1, // walls (CLIMATE gets the same fill below)
      window: "#3fa9ff", windowWidth: 3, // = CLIMATE windows
      interiorOpacity: 0.45, // = CLIMATE INTERIOR_OPACITY
      // CLIMATE plans: own drawing, only the wall fill is set here (same as LIGHTING)
      wallFillOnly: { 20: ["walls"], 21: ["WALLS"] },
      // align the drawings: p10 (LIGHTING) and p20 (CLIMATE) are separate files, drawn a few units off
      // from the first floor (p11 / p21). Shift in SVG units (x, y), measured on the same wall corner.
      align: { 10: [3.6, -1.5], 20: [0.6, 0.5] },
    },

    garden: {
      // 12 = LIGHTING garden, 60 = SECURITY, 72 = IRRIGATION (all reuse the drawing of plan 12)
      plans: {
        12: {},
        60: { hideSel: [".sc-dim"] }, // lamps are not shown on SECURITY
        72: { hideSel: [".ir-dim"] }, // … nor on IRRIGATION
      },
      line: "#9aa3b5", lineOpacity: 0.2, lineWidth: 0.5, fillOpacity: 0.02, // = lab variant G2
      keep: ["pool", "pool ~ path", "trees *", "shrubs *", "planting_beds *"], // stay in colour (pool water + ripples, trees, small shrubs)
      keepDim: {}, // opacity of kept layers that should be calmer, e.g. { trees: 0.8 }
      // wooden decks (terrace around the house, deck around the pool): ghost lines with a light wood tint
      deck: { ids: ["terrace_deck", "pool_area"], skip: ["pool", "pool ~ path"], color: "#c9a06a", line: 0.3, fill: 0.07 },
      lawn: null, // e.g. { id: "lawn", color: "#3f8f55", opacity: 0.1 } = faint green lawn (off: as G2)
      // house from above: roof outline, PV panels and roof units as thin lines (a bit stronger than the ghost)
      roof: null, // e.g. { id: "roof_outline", fill: "#323a49", line: 0.35 } = solid roof; off: roof = ghost outline (as G2)
      pv: { id: "pv_panels", fill: "#323a49", fillOpacity: 0, line: 0.45 }, // panels = thin lines on the roof
      roofUnits: { id: "hvac", line: 0.45 },
      hide: ["LAMPS_p0", "FLOOR", "walls", "windows"], // under the roof: not visible from above
      interior: { id: "INTERIOR", keep: ["terrace_deck"] }, // furniture hidden, the terrace deck stays (ghost, like the pool deck)
    },
  });

  const SHAPES = ":is(path,rect,circle,polygon,polyline,line,ellipse,text,tspan)";
  const notOverlay = `:not(:is(${PS.overlays.map((o) => `${o}, ${o} *`).join(", ")}))`;
  const svgOf = (p) => `#plan-${p} .bms-svg svg`;
  const id = (p, x) => `#p${p}_${x}`;
  const list = (p, arr, tail = "") => arr.map((x) => `${svgOf(p)} ${id(p, x)}${tail}`).join(", ");

  const css = [`/* plan text is part of the drawing: not selectable */
.bms-svg, .bms-svg svg { -webkit-user-select:none; user-select:none; }`];

  // ----- house floors (CLIMATE look) -----
  const H = PS.house;
  Object.entries(H.plans).forEach(([p, L]) => {
    const ex = notOverlay;
    css.push(`
${list(p, L.walls, ` ${SHAPES}${ex}`)} { fill:${H.wall} !important; fill-opacity:1 !important; stroke:${H.wallLine} !important; stroke-opacity:1 !important; stroke-width:${H.wallLineWidth}px !important; }
${list(p, L.windows, ` ${SHAPES}${ex}`)} { stroke:${H.window} !important; stroke-opacity:1 !important; stroke-width:${H.windowWidth}px !important; }
${list(p, L.interior)} { opacity:${H.interiorOpacity}; }`);
  });

  Object.entries(H.wallFillOnly || {}).forEach(([p, w]) => css.push(`${list(p, w, ` ${SHAPES}${notOverlay}`)} { fill:${H.wall} !important; }`));

  // shift = SVG units x plan scale (layout width / view width), on the box holding the drawing
  const view = (BMS.LIGHTING && BMS.LIGHTING.floors[10] && BMS.LIGHTING.floors[10].view) || [0, 0, 1539.24, 786.38];
  const k = ((BMS.LAYOUT && BMS.LAYOUT.svg && BMS.LAYOUT.svg.w) || 1320) / view[2];
  Object.entries(H.align || {}).forEach(([p, [x, y]]) => css.push(`#plan-${p} .bms-svg { transform:translate(${(x * k).toFixed(2)}px, ${(y * k).toFixed(2)}px); }`));

  // ----- garden drawing -----
  const G = PS.garden;
  Object.entries(G.plans).forEach(([p, L]) => {
    const keep = [...G.keep, ...(G.deck ? G.deck.ids.map((d) => `${d} *`) : []), ...(G.lawn ? [G.lawn.id] : []), ...(G.roof ? [G.roof.id] : []), `${G.pv.id} *`, `${G.roofUnits.id} *`].map((k) => id(p, k));
    const all = `${svgOf(p)} ${SHAPES}${notOverlay}:not(:is(${keep.join(", ")}))`;
    const S = svgOf(p);
    css.push(`
${all} { stroke:${G.line} !important; stroke-opacity:${G.lineOpacity} !important; stroke-width:${G.lineWidth}px !important; filter:none !important; }
${all}:not([fill="none"]) { fill:${G.line} !important; fill-opacity:${G.fillOpacity} !important; }
${G.deck ? `${G.deck.ids.map((d) => `${S} ${id(p, d)} ${SHAPES}${G.deck.skip.map((x) => `:not(${id(p, x)})`).join("")}${notOverlay}`).join(", ")} { stroke:${G.deck.color} !important; stroke-opacity:${G.deck.line} !important; stroke-width:${G.lineWidth}px !important; filter:none !important; }` : ""}
${G.deck ? `${G.deck.ids.map((d) => `${S} ${id(p, d)} ${SHAPES}${G.deck.skip.map((x) => `:not(${id(p, x)})`).join("")}${notOverlay}:not([fill="none"])`).join(", ")} { fill:${G.deck.color} !important; fill-opacity:${G.deck.fill} !important; }` : ""}
${Object.entries(G.keepDim || {}).map(([k, o]) => `${S} ${id(p, k)} { opacity:${o}; }`).join(" ")}
${G.lawn ? `${S} ${id(p, G.lawn.id)} { fill:${G.lawn.color} !important; fill-opacity:${G.lawn.opacity} !important; stroke:none !important; }` : ""}
${G.roof ? `${S} ${id(p, G.roof.id)} { fill:${G.roof.fill} !important; fill-opacity:1 !important; stroke:${G.line} !important; stroke-opacity:${G.roof.line} !important; stroke-width:${G.lineWidth}px !important; }` : ""}
${S} ${id(p, G.pv.id)} ${SHAPES} { stroke:${G.line} !important; stroke-opacity:${G.pv.line} !important; stroke-width:${G.lineWidth}px !important; filter:none !important; }
${S} ${id(p, G.pv.id)} ${SHAPES}:not([fill="none"]) { fill:${G.pv.fill} !important; fill-opacity:${G.pv.fillOpacity} !important; }
${S} ${id(p, G.roofUnits.id)} ${SHAPES} { stroke:${G.line} !important; stroke-opacity:${G.roofUnits.line} !important; stroke-width:${G.lineWidth}px !important; filter:none !important; }
${S} ${id(p, G.roofUnits.id)} ${SHAPES}:not([fill="none"]) { fill:${G.line} !important; fill-opacity:${G.fillOpacity} !important; }
${[list(p, G.hide), `${S} ${id(p, G.interior.id)} > ${G.interior.keep.map((k) => `:not(${id(p, k)})`).join("")}`, ...(L.hideSel || []).map((s) => `${S} ${s}`)].filter(Boolean).join(", ")} { display:none !important; }`);
  });

  const st = document.createElement("style");
  st.id = "bms-plan-style";
  st.textContent = css.join("\n");
  (document.head || document.documentElement).appendChild(st);
})();
