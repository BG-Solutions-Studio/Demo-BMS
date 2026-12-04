"use strict";
// =====================================================================
// STAND v2 — start-up of the demo stand (NOT for LogicMachine)
// Fits the 1920×1080 stage to the window, boots the KNX simulator (lighting, climate,
// energy, home data), brand logo, clocks, first plan. Shared by index.html (full demo)
// and web/index.html (public version).
//   v2: window.DEMO_TABS = ["lighting", "climate", "energy"] - only these tabs / pages in the
//       public version (other pages cannot be opened, also not via #plan=N or the last plan).
//       window.DEMO_NO_HOME = true still works (all tabs except HOME).
// Load LAST, after all page scripts.
// =====================================================================
(function () {
  // brand bottom left: BG Solutions logo instead of "VILLA DEMO / BG SOLUTIONS"
  BMS.NAV.site = '<img src="img/logo_bgsolutions.svg" alt="BG Solutions">';
  BMS.NAV.brand = "";

  // public version: only the listed tabs (or everything except HOME)
  const TABS = window.DEMO_TABS;
  if (TABS) BMS.NAV.sections = BMS.NAV.sections.filter((s) => TABS.includes(s.id));
  else if (window.DEMO_NO_HOME) BMS.NAV.sections = BMS.NAV.sections.filter((s) => s.id !== "home");
  const PUBLIC = !!(TABS || window.DEMO_NO_HOME);
  // plans that may be shown (tab plan + floor plans)
  const allowed = new Set();
  BMS.NAV.sections.forEach((s) => (s.floors || [{ plan: s.plan }]).forEach((f) => f.plan && allowed.add(f.plan)));

  // fit stage
  function fit() {
    const k = Math.min(innerWidth / 1920, innerHeight / 1080);
    const s = document.getElementById("stage");
    s.style.transform = `scale(${k}) translate(-50%, -50%)`;
  }
  addEventListener("resize", fit);
  fit();

  // simulated installation: actuators + a lived-in scene
  SIM.bootLighting(BMS.LIGHTING, {
    10: { island_led: 60, island_pendant: 75, passage_spots: 45, living_spots: 35, tv_led: 70, living_floor: 1, stair: 1, entry_wall: 1 },
    11: { hall_spots: 20, master_head: 40, master_bed_l: 1 },
    12: { gate: 1, driveway: 70, pool_under: 85, pool_coping: 60, trees: 55, terrace_wall: 1, fire_pit: 80 },
  });
  // lighting power per floor (W): lights that are on + DALI standby of the ones that are off
  SIM.bootPower(BMS.LIGHTING, { 10: 0, 11: 0, 12: 0 });

  // climate: a mix of heating / cooling rooms (ground + first floor)
  SIM.bootClimate(BMS.CLIMATE, {
    20: {
      living:    { act: 21.4, set: 22.0, hum: 44, co2: 690 },
      office:    { act: 23.9, set: 22.5, cool: true, hum: 40, co2: 820, acFan: 1 },
      entry:     { act: 20.2, set: 20.0, hum: 47 },
      wc:        { act: 20.8, set: 22.0, hum: 55, heater: true },
      technical: { act: 19.1, set: 18.0, hum: 42 },
      pantry:    { act: 17.6, set: 18.0, hum: 50 },
    },
    21: {
      master:  { act: 23.6, set: 22.0, cool: true, hum: 46, co2: 640 },
      mbath:   { act: 22.1, set: 24.0, hum: 58, mat: { act: 25.4, set: 27.0 }, heater: true, mirror: true },
      laundry: { act: 20.4, set: 20.5, hum: 52 },
      bedroom: { act: 19.3, set: 21.5, hum: 41, co2: 520 },
      bath:    { act: 23.1, set: 23.0, hum: 61, mat: { act: 26.8, set: 27.0 } },
      office:  { act: 24.7, set: 22.5, cool: true, hum: 38, co2: 780, acFan: 2, acOff: -0.4 },
    },
  });

  // HOME data: climate, energy, security, gates, weather (slowly drifting values)
  const G = BMS.HOME.ga;
  Object.assign(SIM.values, {
    [G.temp]: 21.6, [G.hum]: 44, [G.pv]: 3800, [G.load]: 2600, [G.alarm]: 0, [G.armed]: 0,
    [G.gate]: 0, [G.garage]: 0, [G.outTemp]: 23, [G.wind]: 12, [G.lux]: 1800,
  });
  const drift = (ga, d, min, max, dec) => {
    const v = Math.min(max, Math.max(min, +SIM.values[ga] + (Math.random() * 2 - 1) * d));
    SIM.set(ga, +v.toFixed(dec));
  };
  // PV and home load follow the demo model (sunny 10 May) with a little live noise
  const follow = () => {
    SIM.set(G.pv, Math.round(BMS_DEMO.at("pv") * 1000 * (0.97 + Math.random() * 0.06)));
    SIM.set(G.load, Math.round(BMS_DEMO.at("home") * 1000 * (0.94 + Math.random() * 0.12)));
  };
  follow();
  setInterval(() => {
    follow();
    drift(G.temp, 0.05, 21.2, 22.0, 1);
    drift(G.wind, 1.5, 4, 22, 0);
    drift(G.lux, 60, 1200, 2400, 0);
  }, 2000);

  // energy: strings, inverter, battery, grid, EV; panel 17 (string PV2) is weak
  SIM.bootEnergy(BMS.ENERGY, { fault: 17, today: 24.6, peak: 6800, soc: 64, ev: 7400, evSoc: 52 });

  // static demo: the header clock shows a fixed demo time (DEMO_CLOCK.start) and does not tick.
  // Internal time still runs (timers, counters). The core rewrites .bms-clock every 10 s,
  // so an observer pins the fixed text back before the next paint (no flicker).
  const DC = window.DEMO_CLOCK;
  const d0 = DC ? new DC.RealDate(DC.start) : new Date();
  const CLOCK =
    d0.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) +
    "<span>" + d0.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }).toUpperCase() + "</span>";
  const pinClocks = () => document.querySelectorAll(".bms-clock").forEach((c) => { if (c.innerHTML !== CLOCK) c.innerHTML = CLOCK; });
  new MutationObserver(pinClocks).observe(document.getElementById("stage") || document.body, { childList: true, subtree: true, characterData: true });
  document.addEventListener("DOMContentLoaded", () => setTimeout(pinClocks, 50));
  document.body.addEventListener("showplan", () => setTimeout(pinClocks, 50));
  pinClocks();

  // first plan: #plan=N in the URL, else the last one shown, else HOME (public version: ENERGY)
  const first = PUBLIC ? 30 : 1;
  let start = first;
  try { start = +sessionStorage.getItem("sim-plan") || first; } catch (e) {}
  const m = location.hash.match(/plan=(\d+)/); // index.html#plan=11
  if (m) start = +m[1];
  if (!document.getElementById("plan-" + start) || (PUBLIC && !allowed.has(start))) start = first;
  showPlan(start);
})();
