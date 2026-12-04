"use strict";
// =====================================================================
// sim_v11.js — LogicMachine + KNX simulator for the demo stand (NOT for LM).
// v11: dimmer switched ON (on/off group or a central) goes to 80 % (actuator "switch-on value"),
//      not to the last level (SIM.onLevel).
// v10: no HVAC mode (the regulator follows the setpoint only).
// v9: global climate cards use the explicit "kind" field (the old /MAT/ title test also matched "CLIMATE").
// v8: heat-only rooms, AC units (run while cooling, fan speed, own sensor, connection / error), mirror heating.
// v7: climate HVAC mode (comfort / standby / eco band), 100 % output at 2 °C difference.
// v6: climate auto changeover — heating / cooling follows setpoint vs actual.
// v5: energy — PV strings, weak panel, inverter, battery, grid, EV charger.
// v4: climate — room regulators (heating / cooling), floor mats, towel heaters, sensors.
// v3: floor power includes DALI standby (drivers of lights that are off + bus PSU).
// v2: one actuator channel per group (circuits shown on two floors share it),
//     floor power meters calculated from the lights that are on.
// Provides grp.getvalue / grp.listen / grp.write, showPlan, showWidgetPopup
// and "devices" that answer like real actuators (status after a short delay).
// =====================================================================
(function () {
  const values = {};
  const listeners = {};
  const devices = {}; // write address -> handler(value)

  function emit(ga, value) {
    values[ga] = value;
    (listeners[ga] || []).forEach((cb) => {
      try {
        cb({ dst: ga, value });
      } catch (e) {
        console.error(e);
      }
    });
    if (SIM.log) SIM.log(ga, value);
  }
  const later = (fn) => setTimeout(fn, 120 + Math.random() * 280); // bus + actuator delay

  window.grp = {
    getvalue: (ga) => values[ga],
    listen: (ga, cb) => (listeners[ga] = listeners[ga] || []).push(cb),
    write: (ga, value) => {
      emit(ga, value); // the telegram itself
      if (devices[ga]) devices[ga](value);
    },
  };

  window.showPlan = function (id) {
    document.querySelectorAll(".plan").forEach((p) => (p.style.display = p.id === "plan-" + id ? "block" : "none"));
    window.currentPlanId = id;
    document.body.dispatchEvent(new CustomEvent("showplan", { detail: id }));
    try {
      sessionStorage.setItem("sim-plan", id);
    } catch (e) {}
  };

  window.showWidgetPopup = function (o) {
    alert("LM widget " + o.config.widget + " (simulated)");
  };

  const SIM = (window.SIM = {
    values,
    set: emit,

    onLevel: 80, // % a dimmer goes to when switched ON
    // dimmer / switch actuator channel built from a BMS circuit ga object
    // (the same group on two floors -> the same channel)
    _chan: {},
    addLight(g) {
      if (SIM._chan[g.sw]) return SIM._chan[g.sw];
      let last = 100; // kept for setLast(), ON uses SIM.onLevel
      const apply = (on) => {
        emit(g.swSts, on ? 1 : 0);
        if (g.dim) emit(g.valSts, on ? SIM.onLevel : 0);
      };
      devices[g.sw] = (v) => later(() => apply(!!+v));
      if (g.dim)
        devices[g.val] = (v) =>
          later(() => {
            v = Math.max(0, Math.min(100, +v));
            if (v > 0) last = v;
            emit(g.valSts, v);
            emit(g.swSts, v > 0 ? 1 : 0);
          });
      values[g.swSts] = 0;
      if (g.dim) values[g.valSts] = 0;
      return (SIM._chan[g.sw] = { apply, setLast: (v) => (last = v) });
    },

    // central function: one group switches many channels
    addCentral(ga, channels) {
      devices[ga] = (v) => later(() => channels.forEach((ch) => ch.apply(!!+v)));
    },

    // build devices from the BMS lighting config; preset = { plan: { circuitId: level } }
    bootLighting(LG, preset) {
      Object.keys(LG.floors).forEach((plan) => {
        const F = LG.floors[plan];
        const chans = [];
        F.rooms.forEach((r) =>
          r.circuits.forEach((c) => {
            const ch = SIM.addLight(c.ga);
            chans.push(ch);
            const lv = preset && preset[plan] && preset[plan][c.id];
            if (lv) {
              values[c.ga.swSts] = 1;
              if (c.ga.dim) {
                values[c.ga.valSts] = lv;
                ch.setLast(lv);
              }
            }
          })
        );
        if (F.all) SIM.addCentral(F.all, chans);
      });
    },

    // floor power meters (W): base load + lights that are on (dimmers scaled by level)
    // base = { plan: W }, watts = W per circuit at 100 % (dimmer / switch)
    bootPower(LG, base, watts = { dim: 45, sw: 20 }) {
      const calc = () =>
        Object.keys(LG.floors).forEach((plan) => {
          const F = LG.floors[plan];
          if (!F.power) return;
          let w = (base[plan] || 0) * (0.95 + Math.random() * 0.1);
          F.rooms.forEach((r) =>
            r.circuits.forEach((c) => {
              if (!+values[c.ga.swSts]) return;
              w += c.ga.dim ? (watts.dim * (+values[c.ga.valSts] || 0)) / 100 : watts.sw;
            })
          );
          // DALI drivers of lights that are off still draw standby power (+ bus PSU)
          if (window.BMS && BMS.lightingStandby) w += BMS.lightingStandby(+plan);
          emit(F.power, Math.round(w));
        });
      calc();
      setInterval(calc, 2000);
      // react quickly when lights change
      let t = 0;
      const soon = () => { if (!t) t = setTimeout(() => { t = 0; calc(); }, 400); };
      Object.values(LG.floors).forEach((F) => F.rooms.forEach((r) => r.circuits.forEach((c) => {
        (listeners[c.ga.swSts] = listeners[c.ga.swSts] || []).push(soon);
        if (c.ga.dim) (listeners[c.ga.valSts] = listeners[c.ga.valSts] || []).push(soon);
      })));
    },

    // ---------------------------------------------------------------
    // CLIMATE: room regulators (heating / cooling), floor mats, towel heaters,
    // humidity / CO₂ sensors and the floor-wide global groups.
    // preset = { plan: { roomId: { act, set, cool, reg, hum, co2, mat: {act, set, reg}, heater } } }
    // ---------------------------------------------------------------
    bootClimate(CL, preset = {}) {
      const rooms = [];
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const r1 = (v) => Math.round(v * 10) / 10;
      Object.keys(CL.floors).forEach((plan) => {
        const F = CL.floors[plan];
        F.rooms.forEach((r) => {
          const p = (preset[plan] || {})[r.id] || {};
          const g = r.ga;
          const s = {
            r, act: p.act ?? 21, set: p.set ?? 21.5, cool: !!p.cool, reg: p.reg !== false,
            hum: p.hum ?? 45, co2: p.co2, mat: r.mat ? { act: 25, set: 27, reg: true, ...(p.mat || {}) } : null, heater: !!p.heater,
          };
          rooms.push(s);
          Object.assign(values, { [g.act]: s.act, [g.set]: s.set, [g.mode]: s.cool ? 1 : 0, [g.reg]: s.reg ? 1 : 0, [g.heat]: 0, [g.heating]: 0, [g.hum]: s.hum });
          if (s.co2 != null) values[g.co2] = s.co2;
          devices[g.onoff] = (v) => later(() => { s.reg = !!+v; emit(g.reg, s.reg ? 1 : 0); tick(s); });
          devices[g.setW] = (v) => later(() => { s.set = clamp(+v, 5, 30); emit(g.set, s.set); tick(s); });
          if (s.mat) {
            const m = r.mat;
            Object.assign(values, { [m.act]: s.mat.act, [m.set]: s.mat.set, [m.reg]: s.mat.reg ? 1 : 0, [m.heating]: 0 });
            devices[m.onoff] = (v) => later(() => { s.mat.reg = !!+v; emit(m.reg, s.mat.reg ? 1 : 0); tick(s); });
            devices[m.setW] = (v) => later(() => { s.mat.set = clamp(+v, 5, 35); emit(m.set, s.mat.set); tick(s); });
          }
          if (r.mirror) {
            s.mirror = !!p.mirror;
            values[r.mirror.sts] = s.mirror ? 1 : 0;
            devices[r.mirror.onoff] = (v) => later(() => { s.mirror = !!+v; emit(r.mirror.sts, s.mirror ? 1 : 0); });
          }
          if (r.ac) {
            s.ac = { fan: p.acFan || 0, conn: p.acConn ?? 1, err: p.acErr || 0, off: p.acOff ?? 0.3 };
            Object.assign(values, { [r.ac.fan]: s.ac.fan, [r.ac.conn]: s.ac.conn, [r.ac.err]: s.ac.err, [r.ac.on]: 0, [r.ac.set]: s.set });
            devices[r.ac.fanW] = (v) => later(() => { s.ac.fan = +v || 0; emit(r.ac.fan, s.ac.fan); });
          }
          if (r.heater) {
            values[r.heater.sts] = s.heater ? 1 : 0;
            devices[r.heater.onoff] = (v) => later(() => { s.heater = !!+v; emit(r.heater.sts, s.heater ? 1 : 0); });
          }
        });
        // floor-wide groups: on/off and setpoint for every room / mat / heater
        const mine = rooms.filter((s) => F.rooms.includes(s.r));
        (F.globals || []).forEach((gl) => {
          const isMat = gl.kind === "mat", isHeater = gl.kind === "heater"; // v9: explicit kind ("CLIMATE" contains "MAT")
          if (gl.onoff) devices[gl.onoff] = (v) => later(() => mine.forEach((s) => {
            if (isHeater) { if (s.r.heater) { s.heater = !!+v; emit(s.r.heater.sts, s.heater ? 1 : 0); } }
            else if (isMat) { if (s.mat) { s.mat.reg = !!+v; emit(s.r.mat.reg, s.mat.reg ? 1 : 0); } }
            else { s.reg = !!+v; emit(s.r.ga.reg, s.reg ? 1 : 0); }
            tick(s);
          }));
          if (gl.setpoint) devices[gl.setpoint] = (v) => later(() => mine.forEach((s) => {
            if (isMat) { if (s.mat) { s.mat.set = +v; emit(s.r.mat.set, s.mat.set); } }
            else { s.set = +v; emit(s.r.ga.set, s.set); }
            tick(s);
          }));
        });
      });

      // slow room physics: the regulator drives the output, temperature follows
      function tick(s, slow) {
        const g = s.r.ga;
        // auto changeover: setpoint above actual = heating, below = cooling (0.2 °C dead band)
        if (s.reg && s.set - s.act > 0.2) s.cool = false;
        else if (s.reg && !s.r.heatOnly && s.act - s.set > 0.2) s.cool = true;
        if (s.r.heatOnly) s.cool = false; // heating only (bathrooms, laundry): above setpoint = idle
        emit(g.mode, s.cool ? 1 : 0);
        let out = 0;
        if (s.reg) {
          const target = s.set;
          const d = s.cool ? s.act - target : target - s.act; // > 0 = demand
          out = d > 0.15 ? clamp(Math.round(d * 50), 12, 100) : 0; // 100 % at 2 °C difference
          if (slow) s.act += (s.cool ? -1 : 1) * (out / 100) * 0.06 + (Math.random() - 0.5) * 0.02;
        } else if (slow) {
          s.act += ((s.cool ? 25.5 : 18.5) - s.act) * 0.01; // drifts to outside conditions
        }
        s.act = r1(s.act);
        emit(g.act, s.act);
        emit(g.heat, out);
        emit(g.heating, out > 0 ? 1 : 0);
        // AC unit: runs while the room cools; setpoint = regulator setpoint, own sensor a bit off
        if (s.ac) {
          const a = s.r.ac;
          emit(a.on, s.ac.conn && !s.ac.err && s.reg && s.cool && out > 0 ? 1 : 0);
          emit(a.set, s.set);
          emit(a.act, r1(s.act + s.ac.off));
          emit(a.conn, s.ac.conn ? 1 : 0);
          emit(a.err, s.ac.err);
        }
        if (slow) {
          s.hum = clamp(s.hum + (Math.random() - 0.5) * 0.8, 30, 70);
          emit(g.hum, Math.round(s.hum));
          if (s.co2 != null) { s.co2 = clamp(s.co2 + (Math.random() - 0.5) * 20, 420, 1100); emit(g.co2, Math.round(s.co2)); }
        }
        if (s.mat) {
          const m = s.r.mat;
          const heat = s.mat.reg && s.mat.act < s.mat.set - 0.3;
          if (slow) s.mat.act = r1(s.mat.act + (heat ? 0.15 : s.mat.reg ? 0 : -0.08) + (Math.random() - 0.5) * 0.04);
          emit(m.act, s.mat.act);
          emit(m.heating, heat ? 1 : 0);
        }
      }
      rooms.forEach((s) => tick(s));
      setInterval(() => rooms.forEach((s) => tick(s, true)), 2500);
    },

    // ---------------------------------------------------------------
    // ENERGY: PV strings from the total PV power (ga.pv, already simulated), one weak
    // panel, inverter, battery, grid and EV charger.
    // o = { fault: panel number, today, peak, soc, ev, evSoc, prWest, prEast }
    // ---------------------------------------------------------------
    bootEnergy(E, o = {}) {
      const g = E.ga;
      const share = [0.27, 0.26, 0.24, 0.23]; // west racks see a bit more evening sun
      const s = { today: o.today ?? 24.6, peak: o.peak ?? 6800, soc: o.soc ?? 64, ev: o.ev ?? 7400, evSoc: o.evSoc ?? 52 };
      Object.assign(values, { [g.fault]: o.fault ?? 0, [g.prWest]: o.prWest ?? 875, [g.prEast]: o.prEast ?? 458, [g.invTemp]: 38 });
      const tick = (dt) => {
        const pv = +values[g.pv] || 0, load = +values[g.load] || 0;
        const faultK = values[g.fault] ? Math.floor((values[g.fault] - 1) / E.perRack) : -1;
        g.strings.forEach((ga, k) => {
          let w = pv * share[k] * (0.97 + Math.random() * 0.06);
          if (k === faultK) w *= 0.92; // the weak panel pulls its string down
          emit(ga, Math.round(w));
        });
        emit(g.dcIn, Math.round(pv * 1.012));
        emit(g.acOut, Math.round(pv));
        s.today += (pv / 1000) * (dt / 3600);
        s.peak = Math.max(s.peak, pv);
        emit(g.today, Math.round(s.today * 100) / 100);
        emit(g.peak, Math.round(s.peak));
        // battery takes the surplus (max 3.5 kW) until full; evening -> discharges
        const ev = s.evSoc < 100 ? s.ev : 0;
        const surplus = pv - load - ev;
        let bat = surplus > 0 ? Math.min(surplus, 3500) : Math.max(surplus, -3000);
        if (s.soc >= 100 && bat > 0) bat = 0;
        if (s.soc <= 10 && bat < 0) bat = 0;
        s.soc = Math.max(0, Math.min(100, s.soc + (bat / 13500) * (dt / 3600) * 100 * 30)); // ×30: visible in a demo
        s.evSoc = Math.min(100, s.evSoc + (ev / 60000) * (dt / 3600) * 100 * 30);
        emit(g.batW, Math.round(bat));
        emit(g.batSoc, Math.round(s.soc));
        emit(g.ev, Math.round(ev));
        emit(g.evSoc, Math.round(s.evSoc));
        emit(g.grid, Math.round(load + ev + bat - pv)); // + import / − export
        emit(g.invTemp, Math.round(30 + pv / 600 + Math.random()));
      };
      tick(0);
      setInterval(() => tick(2), 2000);
    },
  });
})();
