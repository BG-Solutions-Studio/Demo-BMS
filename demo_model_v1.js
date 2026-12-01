"use strict";
// =====================================================================
// DEMO MODEL v1 — one source of "history" for the demo villa (stand only)
// Deterministic days of PV production, home + EV consumption, battery and grid (5-min
// steps) and room temperatures, so ENERGY and TRENDS show the same numbers.
// "Today" (the demo day, see demo_clock_v1.js) is a clear, sunny day; other days get
// seasonal sun and some clouds. On LogicMachine the same numbers come from real trends.
// API: BMS_DEMO.day(date) -> arrays per 5 min; BMS_DEMO.series(kind, from, to, res);
//      BMS_DEMO.at(kind) -> value now; BMS_DEMO.sum(kind, from, to) -> kWh
// =====================================================================
(function () {
  const M = (window.BMS_DEMO = {
    kWp: 18, peakFactor: 14.2, // clear-sky peak in June (kW)
    battery: { kWh: 13.5, charge: 1.2, discharge: 3.0, socStart: 30, socToday: 14, socMin: 10 }, // kWh, kW, %
    ev: { kW: 3.0, from: 13.5, to: 17.5 }, // EV charging today (h)
    rooms: {
      living: { base: 22.6, set: [22, 20] },
      office: { base: 23.8, set: [22.5, 21], cool: true },
      master: { base: 21.9, set: [21.5, 19.5] },
      mbath: { base: 23.4, set: [24, 22], floor: 26 },
    },
  });

  const DAY = 86400000, STEP = 300000, N = 288;
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const rnd = (n) => ((Math.sin(n * 12.9898 + 78.233) * 43758.5453) % 1 + 1) % 1; // deterministic 0..1
  const dayKey = (d) => d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
  M.today = () => midnight(new Date());
  M.isToday = (d) => midnight(d).getTime() === M.today().getTime();

  // season 0 (December) … 1 (June)
  const season = (d) => { const doy = (d - new Date(d.getFullYear(), 0, 0)) / DAY; return 0.5 + 0.5 * Math.cos((2 * Math.PI * (doy - 172)) / 365); };

  // ----- one day, 5-min steps --------------------------------------------
  const cache = {};
  M.day = (date) => {
    const d0 = midnight(date), key = dayKey(d0);
    if (cache[key]) return cache[key];
    const s = season(d0), today = M.isToday(d0), k = key;
    const rise = 7.6 - 2.3 * s, set = 15.8 + 4.6 * s;
    const clear = today ? 1 : 0.5 + 0.5 * rnd(k); // today: clear sky
    const peak = M.peakFactor * (0.15 + 0.85 * s) * clear;
    const evDay = today || rnd(k + 7) > 0.55;
    const evFrom = today ? M.ev.from : 19, evTo = today ? M.ev.to : 19 + 2.5 * rnd(k + 3), evKW = today ? M.ev.kW : 7;
    const B = M.battery;
    let soc = today ? B.socToday : B.socStart + 10 * (rnd(k + 11) - 0.5); // today: ~90 % at 16:00
    const o = { t0: d0.getTime(), n: N, pv: [], home: [], ev: [], cons: [], bat: [], soc: [], grid: [] };
    for (let i = 0; i < N; i++) {
      const h = (i + 0.5) / 12;
      const sunX = h > rise && h < set ? Math.sin((Math.PI * (h - rise)) / (set - rise)) : 0;
      const cloud = today ? 1 - 0.03 * rnd(k * 13 + i) : 1 - (1 - clear) * 0.8 * rnd(k * 7 + Math.floor(i / 6));
      const pv = Math.max(0, peak * Math.pow(sunX, 1.3) * cloud);
      const home = 0.9 + 1.3 * Math.exp(-(((h - 7.5) / 1.2) ** 2)) + 2.2 * Math.exp(-(((h - 19.5) / 2) ** 2)) + 0.5 * Math.exp(-(((h - 13) / 3) ** 2)) + 0.15 * rnd(k * 3 + i);
      const ev = evDay && h >= evFrom && h < evTo ? evKW : 0;
      const cons = home + ev, surplus = pv - cons;
      let bat = 0; // + charging / − discharging (kW)
      if (surplus > 0) bat = Math.min(surplus, B.charge, ((100 - soc) / 100) * B.kWh * 12);
      else bat = -Math.min(-surplus, B.discharge, (Math.max(0, soc - B.socMin) / 100) * B.kWh * 12);
      soc += ((bat / 12) / B.kWh) * 100;
      o.pv.push(pv); o.home.push(home); o.ev.push(ev); o.cons.push(cons); o.bat.push(bat); o.soc.push(soc);
      o.grid.push(cons + bat - pv); // + import / − export
    }
    return (cache[key] = o);
  };

  // ----- rooms -----------------------------------------------------------
  M.room = (id, kind, t) => {
    const r = M.rooms[id], d = new Date(t), h = d.getHours() + d.getMinutes() / 60, k = dayKey(d);
    const set = h >= 6 && h < 22 ? r.set[0] : r.set[1];
    const temp = r.base + 0.9 * Math.sin((2 * Math.PI * (h - 9)) / 24) + 0.6 * (rnd(k) - 0.5) + 0.12 * Math.sin(t / 1.9e6 + r.base) + 0.06 * Math.sin(t / 4.7e5);
    if (kind === "set") return set;
    if (kind === "temp") return temp;
    if (kind === "floor") return r.floor + 1.2 * Math.max(0, Math.sin((2 * Math.PI * (h - 5)) / 24));
    if (kind === "heat") return Math.max(0, Math.min(100, (set - temp) * 80));
    if (kind === "cool") return r.cool ? Math.max(0, Math.min(100, (temp - set - 0.3) * 70)) : 0;
    return null;
  };

  // value of a kind at time t (energy kinds in kW / %, rooms "room:<id>:<kind>")
  M.valueAt = (kind, t) => {
    if (kind.startsWith("room:")) { const [, id, k] = kind.split(":"); return M.room(id, k, t); }
    const d = M.day(new Date(t)), i = Math.min(N - 1, Math.floor((t - d.t0) / STEP));
    if (kind === "export") return Math.max(0, -d.grid[i]);
    if (kind === "import") return Math.max(0, d.grid[i]);
    return d[kind] ? d[kind][i] : null;
  };
  M.at = (kind) => M.valueAt(kind, Date.now());

  // kWh of a power kind between two times (past only); "self" = solar used on site
  M.sum = (kind, from, to) => {
    let s = 0;
    const end = Math.min(to, Date.now());
    for (let t = from; t < end; t += STEP) {
      const d = M.day(new Date(t)), i = Math.floor((t - d.t0) / STEP);
      const v = kind === "self" ? Math.min(d.pv[i] - Math.max(0, d.bat[i]), d.cons[i])
        : kind === "charge" ? Math.max(0, d.bat[i]) : kind === "export" ? Math.max(0, -d.grid[i])
        : kind === "import" ? Math.max(0, d.grid[i]) : d[kind][i];
      s += Math.max(0, v) / 12;
    }
    return s;
  };

  // series for charts: values per step "res" (s) from..to; average (power, %, °C) or sum
  // (energy counters, kind ending "_kwh"); future = null
  M.series = (kind, from, to, res) => {
    const out = [], now = Date.now(), energy = kind.endsWith("_kwh"), base = energy ? kind.slice(0, -4) : kind;
    const step = res * 1000, sub = Math.max(STEP, Math.min(step, step >= DAY ? 3600000 : STEP));
    for (let t = from; t < to; t += step) {
      if (t >= now) { out.push(null); continue; }
      if (energy) { out.push(M.sum(base, t, t + step)); continue; }
      let s = 0, n = 0;
      for (let u = t; u < Math.min(t + step, now); u += sub) { s += M.valueAt(base, u); n++; }
      out.push(n ? s / n : null);
    }
    return out;
  };
})();
