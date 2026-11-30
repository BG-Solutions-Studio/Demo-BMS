// trends_cards_test_v3.js - TEST: can LM draw the ENERGY-dashboard chart types from real trends?
// Three cards on plan 1, data from LM trends (same request as the LM Trends page):
//   1) 24 h, value per hour (step chart, like "Site energy today")
//   2) last 7 days, one bar per day (like "Last 7 days")
//   3) last 12 h sparkline (like the battery card)
//   v2: cards in a flex row, explicit line-height for the title (LM CSS squeezed it).
//   v3: the row uses only the VISIBLE part of the plan (LM plan is wider than the window
//       and not scaled), recalculated on window resize.
// Paste at the END of Custom JS (or into the DevTools console with plan 1 open). READ-ONLY.
(function () {
  // CONFIG ------------------------------------------------------------
  var PLAN = 1;
  var A = { id: 19, name: "Garaż" };   // main series (accent)
  var B = { id: 16, name: "Hol" };     // second series (grey)
  var MARGIN = 48;                      // px from the plan / window edges
  // -------------------------------------------------------------------
  var ACC = "#C9FF27", GREY = "#9aa6bd", CYAN = "56,220,210", DIM = "#7f8798";
  var FONT = "Montserrat, 'Montserrat Light', 'Helvetica Neue', Arial, sans-serif";

  function ymd(d) { return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() }; }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate());

  // trend -> Promise [{t, v}]  (end exclusive; v = null for no data / future)
  function trend(id, from, to, resolution) {
    var q = { dates_curr: { start: ymd(from), end: ymd(to) }, id: id };
    q.dates_prev = q.dates_curr;
    if (resolution) q.resolution = resolution;
    return new Promise(function (ok, fail) {
      $.post("/scada-vis/trends/fetch", { data: JSON.stringify(q) }).done(function (t) {
        try {
          var d = (typeof t === "string" ? JSON.parse(t) : t).current.data, step = (to - from) / d.length, now = Date.now();
          ok(d.map(function (v, i) { var tt = from.getTime() + i * step; return { t: tt, v: v == null || tt > now ? null : +v }; }));
        } catch (e) { fail(e); }
      }).fail(function (x) { fail(new Error("HTTP " + x.status)); });
    });
  }
  // 5-min points -> hourly averages
  function hourly(pts) {
    var out = [];
    for (var h = 0; h < 24; h++) {
      var s = 0, n = 0;
      pts.forEach(function (p) { if (p.v != null && new Date(p.t).getHours() === h) { s += p.v; n++; } });
      out.push(n ? s / n : null);
    }
    return out;
  }

  // ---- cards -----------------------------------------------------------
  function card(host, grow, title) {
    var c = document.createElement("div");
    c.style.cssText = "position:relative;flex:" + grow + " 1 0;min-width:0;height:380px;padding:18px 20px;line-height:1.25;border-radius:18px;box-sizing:border-box;" +
      "background:linear-gradient(150deg, rgba(70,95,150,.20), rgba(20,26,40,.55));border:1px solid rgba(140,170,235,.20);" +
      "box-shadow:inset 0 1px 0 rgba(255,255,255,.10), 0 18px 50px rgba(0,0,0,.45);color:#eef0f4;font-family:" + FONT + ";";
    c.innerHTML = "<div style='font-size:11px;font-weight:600;letter-spacing:.16em;color:" + DIM + "'>" + title + "</div><div class='v' style='margin-top:10px;font-size:34px;font-weight:300'>…</div>" +
      "<div class='s' style='font-size:12px;color:" + DIM + ";margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis'></div><svg style='display:block;width:100%;height:250px;margin-top:10px;overflow:visible;font-family:" + FONT + "'></svg>";
    host.appendChild(c);
    return c;
  }
  function err(c, e) { c.querySelector(".v").innerHTML = "<span style='color:#ff8a96;font-size:16px'>" + e.message + "</span>"; }

  // 1) 24 h per hour: A = accent area step, B = grey step
  function dayChart(c, ha, hb) {
    var W = 520, H = 250, top = 10, bot = 220, svg = c.querySelector("svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var all = ha.concat(hb).filter(function (v) { return v != null; });
    var lo = Math.floor(Math.min.apply(null, all) - 0.5), hi = Math.ceil(Math.max.apply(null, all) + 0.5);
    var x = function (h) { return (h / 24) * W; }, y = function (v) { return bot - ((v - lo) / (hi - lo)) * (bot - top); };
    var step = function (arr) {
      var p = "", parts = [];
      arr.forEach(function (v, h) { if (v == null) { if (p) parts.push(p); p = ""; return; } p += (p ? " " : "") + x(h).toFixed(1) + "," + y(v).toFixed(1) + " " + x(h + 1).toFixed(1) + "," + y(v).toFixed(1); });
      if (p) parts.push(p);
      return parts;
    };
    var pa = step(ha), pb = step(hb), s = "";
    s += "<defs><linearGradient id='tct_g' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + ACC + "' stop-opacity='.35'/><stop offset='1' stop-color='" + ACC + "' stop-opacity='0'/></linearGradient></defs>";
    s += "<line x1='0' y1='" + bot + "' x2='" + W + "' y2='" + bot + "' stroke='rgba(255,255,255,.1)'/>";
    pa.forEach(function (p) { var f = p.split(" "); s += "<polygon points='" + f[0].split(",")[0] + "," + bot + " " + p + " " + f[f.length - 1].split(",")[0] + "," + bot + "' fill='url(#tct_g)'/><polyline points='" + p + "' fill='none' stroke='" + ACC + "' stroke-width='1.8' style='filter:drop-shadow(0 0 4px rgba(201,255,39,.8))'/>"; });
    pb.forEach(function (p) { s += "<polyline points='" + p + "' fill='none' stroke='" + GREY + "' stroke-width='1.6'/>"; });
    var nowH = new Date().getHours() + new Date().getMinutes() / 60;
    s += "<line x1='" + x(nowH) + "' y1='" + top + "' x2='" + x(nowH) + "' y2='" + bot + "' stroke='rgba(255,255,255,.3)' stroke-dasharray='2 3'/>";
    [0, 6, 12, 18].forEach(function (h) { s += "<text x='" + (x(h) + 1) + "' y='" + (bot + 18) + "' fill='" + DIM + "' font-size='11'>" + (h < 10 ? "0" : "") + h + ":00</text>"; });
    s += "<text x='" + W + "' y='" + (bot + 18) + "' fill='" + DIM + "' font-size='11' text-anchor='end'>24:00</text>";
    s += "<text x='0' y='" + (top + 2) + "' fill='" + DIM + "' font-size='11'>" + hi + "°</text><text x='0' y='" + (bot - 4) + "' fill='" + DIM + "' font-size='11'>" + lo + "°</text>";
    svg.innerHTML = s;
  }

  // 2) last 7 days: A up (accent), B down (grey), today emphasised
  function weekChart(c, da, db) {
    var W = 420, H = 250, mid = 120, up = 95, dn = 85, svg = c.querySelector("svg");
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var mx = Math.max.apply(null, da.concat(db).map(function (p) { return p.v || 0; }).concat([1]));
    var s = "<line x1='0' y1='" + mid + "' x2='" + W + "' y2='" + mid + "' stroke='rgba(255,255,255,.08)'/>", stepX = W / 7;
    da.forEach(function (p, i) {
      var q = db[i] || {}, cx = (i + 0.5) * stepX, last = i === 6;
      if (p.v != null) s += "<line x1='" + cx + "' y1='" + (mid - 2) + "' x2='" + cx + "' y2='" + (mid - 2 - (p.v / mx) * up).toFixed(1) + "' stroke='" + ACC + "' stroke-width='" + (last ? 6 : 4) + "' stroke-linecap='round'" + (last ? " style='filter:drop-shadow(0 0 5px rgba(201,255,39,.8))'" : " opacity='.8'") + "/>";
      if (q.v != null) s += "<line x1='" + cx + "' y1='" + (mid + 2) + "' x2='" + cx + "' y2='" + (mid + 2 + (q.v / mx) * dn).toFixed(1) + "' stroke='" + GREY + "' stroke-width='" + (last ? 6 : 4) + "' stroke-linecap='round' opacity='" + (last ? 1 : 0.55) + "'/>";
      if (p.v == null && q.v == null) s += "<circle cx='" + cx + "' cy='" + mid + "' r='2' fill='" + DIM + "'/>";
      s += "<text x='" + cx + "' y='" + (H - 4) + "' fill='" + DIM + "' font-size='11' text-anchor='middle'>" + (last ? "TODAY" : new Date(p.t).toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase()) + "</text>";
    });
    svg.innerHTML = s;
  }

  // 3) last 12 h sparkline (cyan, battery style)
  function spark(c, pts) {
    var W = 420, H = 250, svg = c.querySelector("svg"), now = Date.now(), t0 = now - 12 * 3600000;
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    var p = pts.filter(function (q) { return q.t >= t0 && q.v != null; });
    if (!p.length) { svg.innerHTML = "<text x='0' y='20' fill='" + DIM + "'>no data in the last 12 h</text>"; return; }
    var vs = p.map(function (q) { return q.v; }), lo = Math.min.apply(null, vs) - 0.3, hi = Math.max.apply(null, vs) + 0.3;
    var line = p.map(function (q) { return (((q.t - t0) / (12 * 3600000)) * W).toFixed(1) + "," + (200 - ((q.v - lo) / (hi - lo)) * 180).toFixed(1); }).join(" ");
    svg.innerHTML = "<defs><linearGradient id='tct_s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='rgb(" + CYAN + ")' stop-opacity='.35'/><stop offset='1' stop-color='rgb(" + CYAN + ")' stop-opacity='0'/></linearGradient></defs>" +
      "<polygon points='" + line.split(" ")[0].split(",")[0] + ",210 " + line + " " + line.split(" ").pop().split(",")[0] + ",210' fill='url(#tct_s)'/>" +
      "<polyline points='" + line + "' fill='none' stroke='rgb(" + CYAN + ")' stroke-width='2' style='filter:drop-shadow(0 0 4px rgba(" + CYAN + ",.8))'/>" +
      "<text x='0' y='" + (H - 4) + "' fill='" + DIM + "' font-size='11'>−12 h</text><text x='" + W + "' y='" + (H - 4) + "' fill='" + DIM + "' font-size='11' text-anchor='end'>now</text>";
  }

  // width of the plan part that is on screen (plan may be wider than the window and scaled)
  function fitRow(host, row) {
    var r = host.getBoundingClientRect(), k = r.width / (host.offsetWidth || r.width) || 1;
    var right = Math.min(r.right, window.innerWidth || document.documentElement.clientWidth);
    var w = (right - Math.max(r.left, 0)) / k - 2 * MARGIN;
    row.style.width = Math.max(600, Math.min(w, host.offsetWidth - 2 * MARGIN)) + "px";
  }

  // ---- run -------------------------------------------------------------
  function run() {
    var host = document.getElementById("plan-" + PLAN);
    if (!host) return false;
    var old = document.getElementById("tct-wrap"); if (old) old.remove();
    var wrap = document.createElement("div");
    wrap.id = "tct-wrap";
    wrap.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;z-index:50;background:radial-gradient(ellipse 75% 65% at 50% 12%, #0c1a38 0%, #070e1f 42%, #03060c 72%, #000 100%);";
    wrap.innerHTML = "<div style='position:absolute;left:" + MARGIN + "px;top:40px;color:#eef0f4;font-family:" + FONT + "'><b style='display:block;margin:0 0 14px;font-size:54px;line-height:1.05;font-weight:800;font-style:italic'>TREND TEST</b>" +
      "<span style='display:block;line-height:1.3;font-size:12px;font-weight:600;letter-spacing:.3em;color:" + DIM + "'>REAL LM TRENDS · ID " + A.id + " " + A.name.toUpperCase() + " · ID " + B.id + " " + B.name.toUpperCase() + "</span></div>";
    host.appendChild(wrap);

    var row = document.createElement("div");
    row.style.cssText = "position:absolute;left:" + MARGIN + "px;top:180px;display:flex;gap:20px;z-index:51;";
    wrap.appendChild(row);
    fitRow(host, row);
    window.addEventListener("resize", function () { fitRow(host, row); });
    setTimeout(function () { fitRow(host, row); }, 1000); // plan may become visible / scaled later

    var c1 = card(row, 1.2, "24 h · AVERAGE PER HOUR · °C");
    var c2 = card(row, 1, "LAST 7 DAYS · DAILY AVERAGE · °C");
    var c3 = card(row, 1, "LAST 12 h · " + A.name.toUpperCase());

    var tomorrow = addDays(today, 1);
    Promise.all([trend(A.id, today, tomorrow), trend(B.id, today, tomorrow)]).then(function (r) {
      var ha = hourly(r[0]), hb = hourly(r[1]);
      var lastA = ha.filter(function (v) { return v != null; }).pop();
      c1.querySelector(".v").innerHTML = (lastA != null ? lastA.toFixed(1) : "–") + "<small style='font-size:14px;color:" + DIM + ";margin-left:6px'>°C " + A.name + "</small>";
      c1.querySelector(".s").innerHTML = "<span style='color:" + ACC + "'>■</span> " + A.name + " &nbsp; <span style='color:" + GREY + "'>■</span> " + B.name + " · " + r[0].length + " points each";
      dayChart(c1, ha, hb);
    }).catch(function (e) { err(c1, e); });

    var wFrom = addDays(today, -6);
    Promise.all([trend(A.id, wFrom, tomorrow, 86400), trend(B.id, wFrom, tomorrow, 86400)]).then(function (r) {
      var n = r[0].filter(function (p) { return p.v != null; }).length;
      c2.querySelector(".v").innerHTML = n + "<small style='font-size:14px;color:" + DIM + ";margin-left:6px'>days with data</small>";
      c2.querySelector(".s").innerHTML = "<span style='color:" + ACC + "'>▲</span> " + A.name + " &nbsp; <span style='color:" + GREY + "'>▼</span> " + B.name + " · today's average comes after midnight";
      weekChart(c2, r[0], r[1]);
    }).catch(function (e) { err(c2, e); });

    trend(A.id, addDays(today, -1), tomorrow).then(function (pts) {
      var last = pts.filter(function (p) { return p.v != null; }).pop();
      c3.querySelector(".v").innerHTML = (last ? last.v.toFixed(1) : "–") + "<small style='font-size:14px;color:" + DIM + ";margin-left:6px'>°C now</small>";
      c3.querySelector(".s").textContent = "yesterday + today, 5-min points: " + pts.length;
      spark(c3, pts);
    }).catch(function (e) { err(c3, e); });
    return true;
  }
  if (!run()) { var n = 0, t = setInterval(function () { if (run() || ++n > 120) clearInterval(t); }, 500); }
})();
