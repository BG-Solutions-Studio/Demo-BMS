"use strict";
// =====================================================================
// TRANSITION v1 — quick fade + soft blur when the visualization switches plans
// Works on the demo stand and on LogicMachine (Custom JS): listens to the "showplan"
// event on <body> and animates the plan container #plan-<id> that became visible.
// CONFIG: duration (ms) and blur (px) below.
// =====================================================================
(function () {
  const CFG = { ms: 220, blur: 6 };

  const s = document.createElement("style");
  s.textContent = `
@keyframes bmsPlanIn { from { opacity:0; filter:blur(${CFG.blur}px); } to { opacity:1; filter:blur(0); } }
.bms-plan-in { animation: bmsPlanIn ${CFG.ms}ms ease-out both; }`;
  document.head.appendChild(s);

  // the visible plan: the id from the event if given, else the first displayed .plan / [id^=plan-]
  function animate(id) {
    let el = id != null ? document.getElementById("plan-" + id) : null;
    if (!el) el = [...document.querySelectorAll('[id^="plan-"]')].find((p) => p.offsetParent !== null || getComputedStyle(p).display !== "none");
    if (!el) return;
    el.classList.remove("bms-plan-in");
    void el.offsetWidth; // restart the animation
    el.classList.add("bms-plan-in");
    clearTimeout(el._bmsT);
    el._bmsT = setTimeout(() => el.classList.remove("bms-plan-in"), CFG.ms + 50); // no filter left on the plan
  }

  const start = () => {
    document.body.addEventListener("showplan", (e) => animate(e.detail)); // demo stand (CustomEvent)
    if (window.jQuery) window.jQuery("body").on("showplan", (e, id) => animate(id)); // LogicMachine (jQuery event)
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start);
})();
