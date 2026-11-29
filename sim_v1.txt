"use strict";
// =====================================================================
// sim_v1.js — LogicMachine + KNX simulator for the demo stand (NOT for LM).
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

    // dimmer / switch actuator channel built from a BMS circuit ga object
    addLight(g) {
      let last = 100;
      const apply = (on) => {
        emit(g.swSts, on ? 1 : 0);
        if (g.dim) emit(g.valSts, on ? last : 0);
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
      return { apply, setLast: (v) => (last = v) };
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
  });
})();
