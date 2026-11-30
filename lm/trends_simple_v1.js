// trends_simple_v1.js - SIMPLE TEST: one LM trend as a line chart on plan 1.
// Paste at the END of Custom JS (or into the DevTools console while plan 1 is open).
// READ-ONLY: reads trend data with the same request the LM Trends page uses.
(function () {
  // CONFIG ------------------------------------------------------------
  var PLAN = 1;       // LM plan number
  var TREND_ID = 19;  // trend ID (19 = Garaz / Temp. aktualna)
  var TITLE = "Garaż · Temp. aktualna";
  // -------------------------------------------------------------------

  function ymd(d) { return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }; }

  function draw(box, values) {
    var W = 900, H = 360, L = 50, R = 20, T = 20, B = 30;
    var now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var step = 86400000 / Math.max(1, values.length);
    var pts = [];
    values.forEach(function (v, i) { var t = day0 + i * step; if (v != null && t <= now.getTime()) pts.push([t, +v]); });
    if (!pts.length) { box.innerHTML += "<p>No data for today.</p>"; return; }
    var vs = pts.map(function (p) { return p[1]; });
    var lo = Math.floor(Math.min.apply(null, vs) - 0.5), hi = Math.ceil(Math.max.apply(null, vs) + 0.5);
    var x = function (t) { return L + ((t - day0) / 86400000) * (W - L - R); };
    var y = function (v) { return H - B - ((v - lo) / (hi - lo)) * (H - T - B); };
    var s = "";
    for (var v = lo; v <= hi; v++) s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="rgba(255,255,255,.08)"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '°</text>';
    for (var h = 0; h <= 24; h += 3) s += '<text x="' + x(day0 + h * 3600000) + '" y="' + (H - 8) + '" text-anchor="middle">' + (h < 10 ? "0" : "") + h + ':00</text>';
    s += '<polyline fill="none" stroke="#C9FF27" stroke-width="2" points="' + pts.map(function (p) { return x(p[0]).toFixed(1) + "," + y(p[1]).toFixed(1); }).join(" ") + '"/>';
    box.innerHTML += '<svg viewBox="0 0 ' + W + " " + H + '" style="width:' + W + "px;height:" + H + 'px;font:11px Montserrat,sans-serif;fill:#8a93a6">' + s + "</svg>" +
      "<p>Points: " + pts.length + " · last: <b>" + vs[vs.length - 1] + " °C</b> · min " + Math.min.apply(null, vs) + " · max " + Math.max.apply(null, vs) + "</p>";
  }

  function run() {
    var host = document.getElementById("plan-" + PLAN);
    if (!host) return false;
    var old = document.getElementById("trs-box");
    if (old) old.remove();
    var box = document.createElement("div");
    box.id = "trs-box";
    box.style.cssText = "position:absolute;left:60px;top:60px;z-index:999;padding:20px 24px;border-radius:16px;background:rgba(10,16,30,.92);color:#eef0f4;font:14px Montserrat,sans-serif;";
    box.innerHTML = "<b style='font-size:18px'>" + TITLE + "</b> <span style='color:#8a93a6'>(trend ID " + TREND_ID + ", today)</span>";
    host.appendChild(box);

    var today = new Date(), tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    var dates = { start: ymd(today), end: ymd(tomorrow) };
    var data = JSON.stringify({ dates_curr: dates, id: TREND_ID, dates_prev: dates });
    $.post("/scada-vis/trends/fetch", { data: data })
      .done(function (resp) {
        try {
          var j = typeof resp === "string" ? JSON.parse(resp) : resp;
          draw(box, j.current.data);
        } catch (e) { box.innerHTML += "<p style='color:#ff6b6b'>Answer is not trend data: " + e.message + "</p>"; }
      })
      .fail(function (x) { box.innerHTML += "<p style='color:#ff6b6b'>Request failed: HTTP " + x.status + "</p>"; });
    return true;
  }

  // Custom JS runs before plans exist: wait for the plan container (max 30 s)
  if (!run()) { var n = 0, t = setInterval(function () { if (run() || ++n > 60) clearInterval(t); }, 500); }
})();
