"use strict";
// =====================================================================
// CHART ANIM v1 — charts "grow in" when a plan is shown (app-like intro)
// Marks used by the pages:
//   <svg data-anim="wipe">  line / area chart revealed left to right
//   <svg data-anim="bars">  bars grow from the base line: elements with class "up" (grow up)
//                           or "dn" (grow down), staggered left to right
//   <path data-anim="arc">  gauge arc drawn from its start
//   .e2-bar .fi             scale bar fill grows from 0
// BMS_ANIM.run(root) animates everything marked inside root; it also runs by itself on
// every "showplan" for the visible plan. Works on the demo stand and on LM (Custom JS).
// =====================================================================
(function () {
  const CFG = { ms: 1800, stagger: 110, ease: "cubic-bezier(.2,.8,.2,1)" }; // ~2.5× slower than first try

  const s = document.createElement("style");
  s.textContent = `
@keyframes chWipe { from { clip-path:inset(-20px 100% -20px -20px); } to { clip-path:inset(-20px -20px -20px -20px); } }
.anim-wipe { animation: chWipe ${CFG.ms}ms ${CFG.ease} both; }
@keyframes chGrow { from { transform:scaleY(0); } to { transform:scaleY(1); } }
.anim-bars .up, .anim-bars .dn { transform-box:fill-box; animation: chGrow ${CFG.ms * 0.8}ms ${CFG.ease} both; }
.anim-bars .up { transform-origin:50% 100%; }
.anim-bars .dn { transform-origin:50% 0%; }`;
  document.head.appendChild(s);

  function restart(el, cls, ms) {
    el.classList.remove(cls);
    void el.getBoundingClientRect(); // restart the CSS animation
    el.classList.add(cls);
    clearTimeout(el._animT);
    el._animT = setTimeout(() => el.classList.remove(cls), ms + 100);
  }

  function run(root) {
    if (!root) return;
    root.querySelectorAll('svg[data-anim="wipe"]').forEach((svg) => restart(svg, "anim-wipe", CFG.ms));
    root.querySelectorAll('svg[data-anim="bars"]').forEach((svg) => {
      const n = {};
      svg.querySelectorAll(".up, .dn").forEach((b) => { // same column = same delay
        const k = b.classList.contains("up") ? "u" : "d";
        n[k] = (n[k] || 0) + 1;
        b.style.animationDelay = (n[k] - 1) * CFG.stagger + "ms";
      });
      restart(svg, "anim-bars", CFG.ms + 7 * CFG.stagger);
    });
    root.querySelectorAll('[data-anim="arc"]').forEach((p) => {
      if (!p.getTotalLength) return;
      const L = p.getTotalLength();
      p.style.strokeDasharray = L;
      const a = p.animate([{ strokeDashoffset: L }, { strokeDashoffset: 0 }], { duration: CFG.ms + 200, easing: CFG.ease });
      a.onfinish = () => { p.style.strokeDasharray = ""; };
    });
    root.querySelectorAll(".e2-bar .fi").forEach((f) => {
      const w = f.style.width || "0%";
      f.animate([{ width: "0%" }, { width: w }], { duration: CFG.ms + 100, easing: CFG.ease });
    });
  }
  window.BMS_ANIM = { run, CFG };

  const visiblePlan = (id) => document.getElementById("plan-" + id) ||
    [...document.querySelectorAll('[id^="plan-"]')].find((p) => getComputedStyle(p).display !== "none");
  const onShow = (id) => setTimeout(() => run(visiblePlan(id)), 20);
  const start = () => {
    document.body.addEventListener("showplan", (e) => onShow(e.detail)); // demo stand
    if (window.jQuery) window.jQuery("body").on("showplan", (e, id) => onShow(id)); // LogicMachine
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
