"use strict";
// =====================================================================
// DEMO CLOCK v1 — demo stand only (NOT for LogicMachine)
// The demo always starts on a sunny spring afternoon: DEMO_START below. Time then runs
// normally from that moment. Done by shifting the browser clock (Date / Date.now), so the
// header clock, energy charts, trends and the simulator all see the same demo time.
// Load this file FIRST, before every other script.
// =====================================================================
(function () {
  const DEMO_START = new Date(2026, 4, 10, 16, 20, 0); // 10 May 2026, 16:20 local time

  const RealDate = window.Date;
  const offset = DEMO_START.getTime() - RealDate.now();

  // Date with the demo offset; with arguments it behaves like the normal Date
  function DemoDate(...a) {
    if (!(this instanceof DemoDate)) return new RealDate(RealDate.now() + offset).toString();
    return a.length ? new RealDate(...a) : new RealDate(RealDate.now() + offset);
  }
  DemoDate.prototype = RealDate.prototype;
  DemoDate.now = () => RealDate.now() + offset;
  DemoDate.parse = RealDate.parse;
  DemoDate.UTC = RealDate.UTC;
  window.Date = DemoDate;
  window.DEMO_CLOCK = { start: DEMO_START, offset, RealDate };
})();
