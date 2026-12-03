/* The charts and tables of the page, drawn from window.DFB (site/data/data.js, written by src/build_page.py).
   Plain SVG and DOM; no library. Names and values are set with textContent.
   After the charts of the protein page (js/charts.js there): the same forms, with the TM-score in front and the panels of RNA. */
(function () {
  "use strict";
  const D = window.DFB;
  const NS = "http://www.w3.org/2000/svg";
  const COLOUR = { "Claude Code": "#B5613C", "Gemini CLI": "#3A78B2" };
  const INK = "#000000", MUTED = "#6B7385", RULE = "#D9DDE4", SOFT = "#E9ECF0", SURFACE = "#FFFFFF";
  const DASHED = {};                                                           // the earlier models: a dashed line; the builder names them (D.time.dashed)
  ((D.time && D.time.dashed) || []).forEach(function (k) { DASHED[k] = 1; });
  const MODEL = {};
  D.models.forEach(function (m) { MODEL[m.key] = m; });
  const FOOT = D.foot || {};                                                   // the rows that carry a mark: {model key: mark}

  function svg(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function el(tag, cls, text, parent) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, attrs) {
    const t = svg("text", Object.assign({ x: x, y: y }, attrs || {}), parent);
    t.textContent = s;
    return t;
  }
  /* a number as the page prints it: the decimal number the records hold (the noise of binary fractions removed), with a half
     rounded up. The same rule as the `shown` texts of the core snapshot, the builder's text and the replay's three decimals,
     so that a value reads the same in a figure, in a table and in a sentence (a mean of 0.3555 is 0.356 everywhere). */
  function fx(v, d) {
    if (v === null || v === undefined) return "–";
    v = Number(v);
    const p = Math.pow(10, d), a = Math.round(Math.abs(v) * p * 1e6) / 1e6, q = Math.floor(a + 0.5) / p;
    return (v < 0 && q > 0 ? "-" : "") + q.toFixed(d);
  }
  function colourOf(key) { return COLOUR[MODEL[key].harness]; }

  /* one tooltip per chart: a title and rows (key stroke, name, value) */
  function tooltip(host) {
    const tip = el("div", "tip", null, host);
    return {
      show: function (px, py, title, rows) {
        tip.textContent = "";
        el("div", "t", title, tip);
        rows.forEach(function (r) {
          const row = el("div", "row" + (r.dim ? " dim" : ""), null, tip);
          if (r.colour) { const i = el("i", null, null, row); i.style.borderTopColor = r.colour; if (r.dashed) i.style.borderTopStyle = "dashed"; }
          el("span", null, r.name, row);
          el("b", null, r.value, row);
        });
        tip.style.display = "block";
        const w = tip.offsetWidth, h = tip.offsetHeight, W = host.clientWidth;
        let x = px + 14, y = py - h / 2;
        if (x + w > W) x = px - w - 14;
        if (x < 0) x = 0;
        if (y < 0) y = 0;
        tip.style.left = x + "px";
        tip.style.top = y + "px";
      },
      hide: function () { tip.style.display = "none"; }
    };
  }
  const AGAIN = [];                                                            // every chart's "draw again"
  function responsive(host, draw) {
    let last = 0;
    const go = function () { const w = host.clientWidth; if (w >= 200 && Math.abs(w - last) > 2) { last = w; draw(w); } };       // not before the layout has given it room
    if (window.ResizeObserver) new ResizeObserver(go).observe(host); else window.addEventListener("resize", go);
    go();
    const again = function () { last = 0; go(); };
    AGAIN.push(again);
    return again;
  }
  /* the charts measure their names to lay themselves out: when the page's fonts arrive after the first drawing (a served page), they are drawn again */
  if (document.fonts) {
    const all = function () { AGAIN.forEach(function (f) { f(); }); };
    if (document.fonts.ready) document.fonts.ready.then(all);
    if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", all);
  }
  function clear(host) { while (host.firstChild) host.removeChild(host.firstChild); }
  /* A chart that is the last thing in its panel of a figure: the panel cuts what hangs below the drawing, and the title of the axis
     stands 2 px above the drawing's lower edge. The drawing is this much higher, so that the title's g and brackets are whole. */
  const UNDER = 4;
  function pointer(e, host) { const b = host.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
  /* the ticks of an axis from 0 to max in equal steps, without the drift of adding a fraction many times */
  function ticks(max, step) { const out = []; for (let i = 0; i * step <= max + 1e-9; i++) out.push(Math.round(i * step * 1000) / 1000); return out; }
  function tickLabel(v, step) { return step < 1 ? v.toFixed(1) : String(Math.round(v)); }

  /* ------------------------------------------------------------------------------------------------ the leaderboard */
  const METRIC = { tm: { name: "TM-score", digits: 3, step: 0.2 }, gdt_ts: { name: "GDT_TS", digits: 1, step: 20 }, lddt: { name: "lDDT", digits: 1, step: 20 } };
  const AF3 = D.references.filter(function (r) { return r.af3; })[0];            // AlphaFold 3 at CASP16 on the same units
  function cell(key, setting, metric) {
    const c = D.main[key][setting];
    return c && c[metric] ? c[metric] : null;
  }
  function average(key, metric) {
    const a = cell(key, "closed", metric), b = cell(key, "open", metric);
    return a && b ? (a.mean + b.mean) / 2 : null;
  }
  /* one axis for a measure in every setting: up to the largest value any agent or AlphaFold 3 has, in whole steps */
  function axisMax(metric) {
    let top = AF3 ? AF3[metric] : 0;
    D.models.forEach(function (m) { ["closed", "open"].forEach(function (s) { const c = cell(m.key, s, metric); if (c) top = Math.max(top, c.mean); }); });
    const step = METRIC[metric].step;
    return Math.ceil(top * 1.04 / step - 1e-9) * step;
  }
  function leaderboard(host, state) {
    return responsive(host, function (W) {
      clear(host);
      const M = METRIC[state.metric], rows = D.models, narrow = W < 560, small = narrow ? "font-size:11.5px" : "", max = axisMax(state.metric);
      const right = narrow ? 44 : 58, top = narrow ? 32 : 30, rowH = narrow ? 24 : 30, bar = narrow ? 13 : 16, foot = narrow ? 44 : 34;
      const H = top + rows.length * rowH + foot;
      const s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Leaderboard: mean " + M.name + " of every agent" }, host);
      let left = 176;
      if (narrow) {                                              // in a panel: as much room for the names as the longest one needs, measured
        let widest = 0;
        rows.forEach(function (m) { const q = text(s, 0, -40, m.short + (FOOT[m.key] || ""), { class: "name", style: small }); widest = Math.max(widest, q.getComputedTextLength()); s.removeChild(q); });
        left = Math.ceil(widest) + 14;
      }
      const x = function (v) { return left + (W - left - right) * v / max; };
      ticks(max, M.step).forEach(function (v) {
        svg("line", { x1: x(v), x2: x(v), y1: top - 6, y2: H - foot + 4, class: v === 0 ? "axis" : "grid" }, s);
        text(s, x(v), H - foot + 20, tickLabel(v, M.step), { "text-anchor": "middle", style: small });
      });
      const avg = state.setting === "average";
      const setting = avg ? null : state.setting;
      const tip = tooltip(host);
      /* the reference: AlphaFold 3 at CASP16 on the same units (it had the databases; not shown with the average of the two settings) */
      if (AF3 && !avg) {
        const v = AF3[state.metric];
        svg("line", { x1: x(v), x2: x(v), y1: top - 8, y2: H - foot + 4, stroke: INK, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, s);
        text(s, Math.min(x(v), W - 62), top - 14, "AlphaFold 3 · " + fx(v, M.digits), { "text-anchor": "middle", class: "name", style: small });
      }
      rows.forEach(function (m, i) {
        const y = top + i * rowH + rowH / 2;
        const c = avg ? null : cell(m.key, setting, state.metric);
        const value = avg ? average(m.key, state.metric) : (c ? c.mean : null);
        text(s, left - 10, y + 4, (narrow ? m.short : m.label) + (FOOT[m.key] || ""), { "text-anchor": "end", class: "name", style: small });
        if (value === null) { text(s, left + 6, y + 4, "no finished run"); return; }
        const x1 = x(value), r = 4, x0 = x(0);
        const w = Math.max(x1 - x0, r);
        svg("path", { d: "M" + x0 + "," + (y - bar / 2) + "h" + (w - r) + "a" + r + "," + r + " 0 0 1 " + r + "," + r + "v" + (bar - 2 * r) + "a" + r + "," + r + " 0 0 1 " + (-r) + "," + r + "h" + (-(w - r)) + "z",
          fill: COLOUR[m.harness] }, s);
        /* the value stands beside the end of its bar. Where the line of AlphaFold 3 would run through its digits there, it stands
           inside the end of the bar, in white (if the bar has the room, and the ring of the closed-book value is not in that place) */
        const shown = fx(value, M.digits), beside = x1 + (narrow ? 5 : 7), o = setting === "open" ? cell(m.key, "closed", state.metric) : null;
        let inside = false;
        if (AF3 && !avg) {
          const probe = text(s, 0, -40, shown, { class: "value", style: small }), lw = probe.getComputedTextLength(), xa = x(AF3[state.metric]);
          s.removeChild(probe);
          inside = xa > beside - 5 && xa < beside + lw + 5 && x1 - x0 > lw + 18 && !(o && x(o.mean) > x1 - lw - 18);
        }
        if (inside) text(s, x1 - 6, y + 4, shown, { class: "value", "text-anchor": "end", style: small + ";fill:#FFFFFF" });
        else text(s, beside, y + 4, shown, { class: "value", style: small + ";paint-order:stroke;stroke:" + SURFACE + ";stroke-width:4px;stroke-linejoin:round" });
        if (o) svg("circle", { cx: x(o.mean), cy: y, r: 4.5, fill: SURFACE, stroke: INK, "stroke-width": 1.6 }, s);       // the same model without databases, on the same line
        const hit = svg("rect", { x: 0, y: y - rowH / 2, width: W, height: rowH, fill: "transparent", tabindex: 0 }, s);
        const show = function (e) {
          const p = e && e.clientX !== undefined ? pointer(e, host) : [x1, y];
          const line = function (name, set) {
            const q = cell(m.key, set, state.metric);
            return { name: name, value: q ? fx(q.mean, M.digits) + "  (a model for " + D.main[m.key][set].with_model + " of " + D.counts.units + ")" : "–" };
          };
          const list = [line("Closed-book", "closed"), line("Open-book", "open")];
          list.push({ name: "Average of the two", value: fx(average(m.key, state.metric), M.digits) });
          tip.show(p[0], p[1], m.label + " · " + m.harness, list);
        };
        hit.addEventListener("pointermove", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide);
        hit.addEventListener("blur", tip.hide);
      });
      text(s, x(max / 2), H - (narrow ? 8 : 0), "Mean " + M.name + (narrow ? "" : " over " + D.counts.units + " evaluation units") + (avg ? ", average of the two settings" : setting === "open" ? ", open-book" : ", closed-book"),
        { "text-anchor": "middle", style: small });
    });
  }

  function legendItem(parent, cls, colour, label) {
    const s = el("span", null, null, parent), i = el("i", cls, null, s);
    if (colour) { if (cls === "line" || cls === "dash") i.style.borderTopColor = colour; else if (cls === "ring") i.style.borderColor = colour; else i.style.background = colour; }
    s.appendChild(document.createTextNode(label));
  }
  function harnessLegend(host, extra) {
    clear(host);
    legendItem(host, "", COLOUR["Claude Code"], "Claude models (Claude Code)");
    legendItem(host, "", COLOUR["Gemini CLI"], "Gemini models (Gemini CLI)");
    (extra || []).forEach(function (x) { legendItem(host, x[0], x[1], x[2]); });
  }

  /* ------------------------------------------------------------------------------------------------ the main table */
  function pm(c, digits) {
    const td = document.createElement("td");
    td.textContent = c ? fx(c.mean, digits) : "–";
    return td;
  }
  function mainTable(host) {
    clear(host);
    const t = el("table", "data", null, host), head = el("thead", null, null, t);
    const h1 = el("tr", null, null, head);
    [["", 3, "l"], ["Closed-book", 3, "c"], ["Open-book", 3, "c"], ["Average", 1, ""]].forEach(function (g) { const th = el("th", g[2], g[0], h1); th.colSpan = g[1]; });
    const h2 = el("tr", null, null, head);
    ["Rank", "Model", "Agent harness", "TM", "GDT_TS", "lDDT", "TM", "GDT_TS", "lDDT", "TM"].forEach(function (n, i) { el("th", i === 1 || i === 2 ? "l" : "", n, h2); });
    const body = el("tbody", null, null, t);
    const best = { closed: 0, open: 0, average: 0 };
    D.models.forEach(function (m) { const r = D.main[m.key]; best.closed = Math.max(best.closed, r.closed.tm.mean); best.open = Math.max(best.open, r.open.tm.mean); best.average = Math.max(best.average, average(m.key, "tm")); });
    D.models.forEach(function (m) {
      const r = D.main[m.key], tr = el("tr", null, null, body);
      el("td", null, String(m.rank), tr);
      const name = el("td", "l", null, tr), sw = el("span", "sw", null, name);
      sw.style.background = COLOUR[m.harness];
      name.appendChild(document.createTextNode(m.label + (FOOT[m.key] ? " " + FOOT[m.key] : "")));
      el("td", "l", m.harness, tr);
      ["closed", "open"].forEach(function (s) {
        const g = pm(r[s].tm, 3);
        if (Math.abs(r[s].tm.mean - best[s]) < 1e-9) g.className = "best";
        tr.appendChild(g); tr.appendChild(pm(r[s].gdt_ts, 1)); tr.appendChild(pm(r[s].lddt, 1));
      });
      const a = el("td", Math.abs(average(m.key, "tm") - best.average) < 1e-9 ? "best" : "", fx(average(m.key, "tm"), 3), tr);
      a.title = "mean of the closed-book and the open-book TM-score";
    });
    D.references.forEach(function (x, i) {
      const tr = el("tr", "ref" + (i === 0 ? " group" : ""), null, body);
      el("td", null, "–", tr); el("td", "l", x.name, tr); el("td", "l", x.kind_text, tr);
      ["–", "–", "–", fx(x.tm, 3), fx(x.gdt_ts, 1), fx(x.lddt, 1), "–"].forEach(function (v) { el("td", null, v, tr); });
    });
    (D.floor || []).forEach(function (x, i) {
      const tr = el("tr", "ref" + (i === 0 ? " group" : ""), null, body);
      el("td", null, "–", tr); el("td", "l", x.name, tr); el("td", "l", x.kind_text, tr);
      ["–", "–", "–", fx(x.tm, 3), fx(x.gdt_ts, 1), fx(x.lddt, 1), "–"].forEach(function (v) { el("td", null, v, tr); });
    });
  }

  /* ------------------------------------------------------------------------------------------------ by template availability */
  function templateChart(host, height) {
    const T = D.template, shown = T.shown;
    return responsive(host, function (W) {
      clear(host);
      const narrow = W < 620, left = narrow ? 30 : 40, right = narrow ? 10 : 178, top = narrow ? 26 : 14, H = height || 360, bottom = narrow ? 40 : 52;
      const s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Mean TM-score by template availability" }, host);
      const y = function (v) { return top + (H - top - bottom) * (1 - v); };
      const band = (W - left - right) / T.classes.length;
      const cx = function (i) { return left + band * (i + 0.5); };
      ticks(1, 0.2).forEach(function (v) {
        svg("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === 0 ? "axis" : "grid" }, s);
        text(s, left - 8, y(v) + 4, v.toFixed(1), { "text-anchor": "end" });
      });
      T.classes.forEach(function (c, i) {
        svg("rect", { x: cx(i) - band * 0.38, y: y(1), width: band * 0.76, height: y(0) - y(1), fill: "#F1F3F6", opacity: 0.7, rx: 4 }, s);
        text(s, cx(i), H - (narrow ? 24 : 30), c.name, { "text-anchor": "middle", class: "name", style: narrow ? "font-size:11.5px" : "" });
        text(s, cx(i), H - (narrow ? 8 : 14), narrow ? "n = " + c.targets : c.targets + " targets", { "text-anchor": "middle", style: narrow ? "font-size:11.5px" : "" });
      });
      const path = function (vals) { return vals.map(function (v, i) { return (i ? "L" : "M") + cx(i) + "," + y(v); }).join(""); };
      const med = T.classes.map(function (c) { return c.median; }), af = T.classes.map(function (c) { return c.af3; });
      svg("path", { d: path(med), fill: "none", stroke: MUTED, "stroke-width": 2, "stroke-linejoin": "round" }, s);
      svg("path", { d: path(af), fill: "none", stroke: INK, "stroke-width": 2, "stroke-linejoin": "round" }, s);
      T.classes.forEach(function (c, i) {
        shown.forEach(function (m, j) {
          const dx = (j - (shown.length - 1) / 2) * Math.min(band * 0.052, 13);       // all the dots of a class stay inside its band
          svg("circle", { cx: cx(i) + dx, cy: y(T.models[m][i]), r: 5, fill: colourOf(m), stroke: SURFACE, "stroke-width": 2 }, s);
        });
        svg("circle", { cx: cx(i), cy: y(c.af3), r: 5, fill: INK, stroke: SURFACE, "stroke-width": 2 }, s);
      });
      if (!narrow) {
        const n = T.classes.length - 1;
        text(s, cx(n) + band * 0.4, y(af[n]) + 4, "AlphaFold 3", { class: "name" });
        text(s, cx(n) + band * 0.4, y(med[n]) - 2, "Agents, open-book", { class: "name" });
        text(s, cx(n) + band * 0.4, y(med[n]) + 13, "(median of " + shown.length + ")");
      }
      const tip = tooltip(host);
      T.classes.forEach(function (c, i) {
        const hit = svg("rect", { x: cx(i) - band / 2, y: top, width: band, height: H - top - bottom, fill: "transparent", tabindex: 0 }, s);
        const show = function (e) {
          const p = e && e.clientX !== undefined ? pointer(e, host) : [cx(i), 80];
          const rows = [{ name: "AlphaFold 3", value: fx(c.af3, 3), colour: INK }, { name: "Agents, median", value: fx(c.median, 3), colour: MUTED }];
          shown.slice().sort(function (a, b) { return T.models[b][i] - T.models[a][i]; }).forEach(function (m) {
            rows.push({ name: MODEL[m].label, value: fx(T.models[m][i], 3), colour: colourOf(m) });
          });
          tip.show(p[0], p[1], c.long + " · " + c.targets + " targets", rows);
        };
        hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
      });
    });
  }

  /* ------------------------------------------------------------------------------------------------ over time, every agent */
  function timeChart(host, state, height) {                     // state: "open" / "closed", or an object whose .setting says which
    const T = D.time;
    return responsive(host, function (W) {
      clear(host);
      const setting = typeof state === "string" ? state : state.setting, series = T.shown.filter(function (m) { return T[setting][m]; });
      const end = T.minutes[T.minutes.length - 1];
      const left = 30, right = 92, top = 14, H = height || 300, bottom = 52;
      let max = 0;
      series.forEach(function (m) { max = Math.max(max, Math.max.apply(null, T[setting][m])); });
      const step = max > 0.5 ? 0.2 : 0.1, top_v = Math.ceil(max / step - 1e-9) * step;
      const s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Mean TM-score over the minutes of a session, " + setting + "-book" }, host);
      const x = function (v) { return left + (W - left - right) * v / end; }, y = function (v) { return top + (H - top - bottom) * (1 - v / top_v); };
      ticks(top_v, step).forEach(function (v) { svg("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === 0 ? "axis" : "grid" }, s); text(s, left - 7, y(v) + 4, v.toFixed(1), { "text-anchor": "end" }); });
      for (let v = 0; v <= end; v += (W < 420 ? 60 : 30)) text(s, x(v), H - 30, String(v), { "text-anchor": "middle" });
      text(s, x(end / 2), H - 14, "Session time (minutes)", { "text-anchor": "middle" });
      const ends = [];
      series.forEach(function (m) {
        const v = T[setting][m];
        svg("path", { d: v.map(function (q, i) { return (i ? "L" : "M") + x(T.minutes[i]).toFixed(1) + "," + y(q).toFixed(1); }).join(""), fill: "none", stroke: colourOf(m), "stroke-width": 2,
          "stroke-linejoin": "round", "stroke-linecap": "round", "stroke-dasharray": DASHED[m] ? "5 4" : "" }, s);
        ends.push({ m: m, y: y(v[v.length - 1]), at: y(v[v.length - 1]) });
      });
      /* names at the lines' ends, moved apart where they would meet, each tied to its line by a thin leader */
      ends.sort(function (a, b) { return a.y - b.y; });
      for (let i = 1; i < ends.length; i++) if (ends[i].at - ends[i - 1].at < 13) ends[i].at = ends[i - 1].at + 13;
      const over = ends.length ? ends[ends.length - 1].at - (H - bottom) : 0;
      if (over > 0) ends.forEach(function (e) { e.at -= over; });
      for (let i = ends.length - 2; i >= 0; i--) if (ends[i + 1].at - ends[i].at < 13) ends[i].at = ends[i + 1].at - 13;
      ends.forEach(function (e) {
        svg("path", { d: "M" + (W - right + 2) + "," + e.y + "L" + (W - right + 12) + "," + e.at, stroke: RULE, "stroke-width": 1, fill: "none" }, s);
        svg("circle", { cx: W - right + 16, cy: e.at, r: 3, fill: colourOf(e.m) }, s);
        text(s, W - right + 23, e.at + 4, MODEL[e.m].short + (FOOT[e.m] || ""), { class: "name", "font-size": "11.5" });
      });
      const cross = svg("line", { y1: top, y2: H - bottom, stroke: MUTED, "stroke-width": 1, visibility: "hidden" }, s);
      const tip = tooltip(host);
      const hit = svg("rect", { x: left, y: top, width: W - left - right, height: H - top - bottom, fill: "transparent" }, s);
      hit.addEventListener("pointermove", function (e) {
        const p = pointer(e, host), minute = Math.max(0, Math.min(end, (p[0] - left) / (W - left - right) * end));
        let i = 0;
        T.minutes.forEach(function (q, k) { if (Math.abs(q - minute) < Math.abs(T.minutes[i] - minute)) i = k; });
        const xi = x(T.minutes[i]);
        cross.setAttribute("x1", xi); cross.setAttribute("x2", xi); cross.setAttribute("visibility", "visible");
        const rows = series.slice().sort(function (a, b) { return T[setting][b][i] - T[setting][a][i]; }).map(function (m) {
          return { name: MODEL[m].label, value: fx(T[setting][m][i], 3), colour: colourOf(m), dashed: !!DASHED[m] };
        });
        tip.show(xi, p[1], "After " + T.minutes[i] + " minutes", rows);
      });
      hit.addEventListener("pointerleave", function () { cross.setAttribute("visibility", "hidden"); tip.hide(); });
    });
  }

  /* ------------------------------------------------------------------------------------------------ the feedback's signals */
  function signalsChart(host) {
    const rows = D.signals.rows;
    return responsive(host, function (W) {
      clear(host);
      const narrow = W < 600, right = narrow ? 44 : 52, top = 30, rowH = 26, H = top + rows.length * rowH + 36, small = narrow ? "font-size:11.5px" : "";
      const s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "How often each feedback signal prefers the better of two models" }, host);
      const label = function (r) { return r.name.charAt(0).toUpperCase() + r.name.slice(1); };
      let left = 290;
      if (narrow) {                                              // as much room for the names as the longest one needs, measured
        let widest = 0;
        rows.forEach(function (r) { const m = text(s, 0, -40, label(r), { class: "name", style: small }); widest = Math.max(widest, m.getComputedTextLength()); s.removeChild(m); });
        left = Math.ceil(widest) + 14;
      }
      const x = function (v) { return left + (W - left - right) * v / 100; };
      [0, 25, 50, 75, 100].forEach(function (v) {
        svg("line", { x1: x(v), x2: x(v), y1: top - 4, y2: H - 32, class: v === 0 ? "axis" : "grid" }, s);
        if (!narrow || v % 50 === 0) text(s, x(v), H - 16, v + "%", { "text-anchor": "middle", style: small });
      });
      svg("line", { x1: x(50), x2: x(50), y1: top - 8, y2: H - 32, stroke: INK, "stroke-width": 1.5, "stroke-dasharray": "5 4" }, s);
      text(s, x(50), top - 14, "chance", { "text-anchor": "middle", class: "name" });
      const tip = tooltip(host);
      rows.forEach(function (r, i) {
        const y = top + i * rowH + rowH / 2;
        text(s, left - 10, y + 4, label(r), { "text-anchor": "end", class: "name", style: small });
        svg("line", { x1: x(0), x2: x(100), y1: y, y2: y, stroke: SOFT, "stroke-width": 1 }, s);
        if (r.second !== null && r.second !== undefined) svg("circle", { cx: x(r.second), cy: y, r: 4.5, fill: SURFACE, stroke: MUTED, "stroke-width": 1.6 }, s);
        if (r.share !== null && r.share !== undefined) svg("circle", { cx: x(r.share), cy: y, r: 5.5, fill: INK, stroke: SURFACE, "stroke-width": 2 }, s);
        text(s, W - right + 10, y + 4, fx(r.share, 0) + "%", { class: "value", style: small });
        const hit = svg("rect", { x: 0, y: y - rowH / 2, width: W, height: rowH, fill: "transparent", tabindex: 0 }, s);
        const show = function (e) {
          const p = e && e.clientX !== undefined ? pointer(e, host) : [x(r.share), y];
          const list = [{ name: D.signals.first_name, value: fx(r.share, 0) + "%  (" + r.pairs.toLocaleString("en-US") + " pairs)" }];
          if (r.second !== null && r.second !== undefined) list.push({ name: D.signals.second_name, value: fx(r.second, 0) + "%  (" + r.second_pairs.toLocaleString("en-US") + " pairs)" });
          tip.show(p[0], p[1], label(r), list);
        };
        hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
      });
      if (narrow) text(s, W - 6, H - 0, "Pairs in which the signal prefers the better model", { "text-anchor": "end", style: small });
      else text(s, x(50), H - 0, "Pairs in which the signal prefers the model with the higher TM-score", { "text-anchor": "middle" });
    });
  }

  /* ------------------------------------------------------------------------------------------------ what the sessions do */
  function behaviourTable(host) {
    clear(host);
    const B = D.behaviour;
    const t = el("table", "data", null, host), head = el("thead", null, null, t), h1 = el("tr", null, null, head);
    [["", 1, "l"], ["Pace", 2, "c"], ["Sessions that use (%)", B.search.length, "c"], ["Feedback", 2, "c"], ["", 1, ""]].forEach(function (g) { const th = el("th", g[2], g[0], h1); th.colSpan = g[1]; });
    const h2 = el("tr", null, null, head);
    ["Model", "Minutes to first model", "Versions of the model"].concat(B.search.map(function (q) { return q.name; }), ["Evaluator calls per session", "Sessions that use the renderer (%)", "TM-score"]).forEach(function (n, i) { el("th", i ? "" : "l", n, h2); });
    const body = el("tbody", null, null, t);
    B.rows.forEach(function (r) {
      const m = MODEL[r.model], tr = el("tr", null, null, body), td = el("td", "l", null, tr), sw = el("span", "sw", null, td);
      sw.style.background = COLOUR[m.harness]; td.appendChild(document.createTextNode(m.label));
      /* minutes: whole minutes, a half up; a median of counts over an even number of sessions can end in a half, and is shown with it; percentages are whole */
      const half = function (v) { return Number.isInteger(v * 2) && !Number.isInteger(v) ? v.toFixed(1) : fx(v, 0); };
      el("td", null, String(Math.floor(r.first + 0.5)), tr);
      el("td", null, half(r.versions), tr);
      B.search.forEach(function (q) { el("td", null, fx(r[q.key], 0), tr); });
      el("td", null, half(r.evaluator), tr);
      el("td", null, fx(r.viewer, 0), tr);
      el("td", null, fx(r.tm, 3), tr);
    });
  }

  /* ------------------------------------------------------------------------------------------------ every target */
  function shade(v) {                                           // one hue, light to dark: the warm grey of the page towards its ink; v from 0 to 1
    const a = [244, 245, 247], b = [20, 22, 26], f = Math.max(0, Math.min(1, v)), g = Math.pow(f, 1.15);
    const c = a.map(function (q, i) { return Math.round(q + (b[i] - q) * g); });
    return { bg: "rgb(" + c.join(",") + ")", fg: g > 0.52 ? "#FFFFFF" : INK };
  }
  function targetsTable(host, setting) {
    clear(host);
    const t = el("table", "heat", null, host), h = el("tr", null, null, el("thead", null, null, t));
    el("th", null, "", h);
    D.models.forEach(function (m) { const th = el("th", "rot", null, h); el("div", null, m.short, th); });
    el("th", null, "", h);
    D.target_refs.forEach(function (q) { const th = el("th", "rot", null, h); el("div", null, q.name, th); });
    const body = el("tbody", null, null, t);
    D.classes.forEach(function (k) {
      const mine = D.targets.filter(function (x) { return x["class"] === k.key; }).sort(function (a, b) { return (b.refs[D.target_refs[0].key] || 0) - (a.refs[D.target_refs[0].key] || 0) || a.target.localeCompare(b.target); });
      const tr = el("tr", null, null, body), td = el("td", "cl", k.long + " · " + mine.length + " targets", tr);
      td.colSpan = D.models.length + 2 + D.target_refs.length;
      mine.forEach(function (x) {
        const r = el("tr", null, null, body);
        const lab = el("td", "t", x.target, r);
        lab.title = x.title;
        D.models.forEach(function (m) {
          const v = x[setting][m.key], c = el("td", null, v === undefined || v === null ? "" : fx(v, 2), r);
          if (v !== undefined && v !== null) { const q = shade(v); c.style.background = q.bg; c.style.color = q.fg; c.title = m.label + " on " + x.target + ", " + setting + "-book: " + fx(v, 3); }
        });
        el("td", "sep", "", r);
        D.target_refs.forEach(function (g) {
          const v = x.refs[g.key], a = el("td", null, v === null || v === undefined ? "" : fx(v, 2), r);
          if (v !== null && v !== undefined) { const q = shade(v); a.style.background = q.bg; a.style.color = q.fg; a.title = g.title + " on " + x.target + " at CASP16: " + fx(v, 3); }
        });
      });
    });
  }

  /* ------------------------------------------------------------------------------------------------ beside the groups of CASP16 */
  const NEUTRAL = "#9AA0A6";                                      // the groups of CASP16: neither of the harnesses
  const DARK = "#5B616A";                                         // AlphaFold 3 among them: darker than the other groups
  const AGENT_COLOUR = {};
  D.field.agents.forEach(function (e) { AGENT_COLOUR[e.model] = colourOf(e.model); });
  function fieldRows(cls) {
    const F = D.field, val = function (x) { return cls === "all" ? x.tm : x.by_class[cls]; };
    const rows = F.agents.map(function (e) { return { name: e.name, value: val(e), colour: AGENT_COLOUR[e.model], agent: true, e: e }; });
    F.groups.forEach(function (g) { rows.push({ name: g.name, value: val(g), colour: g.af3 ? DARK : NEUTRAL, agent: false, e: g }); });
    return rows.sort(function (a, b) { return b.value - a.value; });
  }
  function shortName(n) { return n.replace("Claude ", "").replace("Gemini 4 ", ""); }
  /* horizontal bars, one row per method; in a panel of the four-part figure (compact) the names are short and the axis ends
     at the next whole step above the largest value of any class */
  function barPanel(host, rowsFn, axisFn, tipFn, aria, largest) {
    return responsive(host, function (W) {
      clear(host);
      const rows = rowsFn(), compact = W < 560, right = compact ? 40 : 58, top = 8, rowH = compact ? 24 : 30, bar = compact ? 13 : 16,
        max = compact ? Math.ceil((largest || 1) / 0.2 - 1e-9) * 0.2 : 1, H = top + rows.length * rowH + 36, small = compact ? "font-size:11.5px" : "";
      const s = svg("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": aria }, host);
      let left = 236;
      if (compact) {                                             // as much room for the names as the longest one needs, measured
        let widest = 0;
        rows.forEach(function (r) { const m = text(s, 0, -40, shortName(r.name), { class: "name", "font-weight": r.agent ? "700" : "400", style: small }); widest = Math.max(widest, m.getComputedTextLength()); s.removeChild(m); });
        left = Math.ceil(widest) + 14;
      }
      const x = function (v) { return left + (W - left - right) * v / max; };
      ticks(max, 0.2).forEach(function (v) { svg("line", { x1: x(v), x2: x(v), y1: top - 4, y2: H - 32, class: v === 0 ? "axis" : "grid" }, s); text(s, x(v), H - 18, v.toFixed(1), { "text-anchor": "middle", style: small }); });
      const tip = tooltip(host);
      rows.forEach(function (r, i) {
        const y = top + i * rowH + rowH / 2, x0 = x(0), w = Math.max(x(r.value) - x0, 4), q = 4;
        text(s, left - 8, y + 4, compact ? shortName(r.name) : r.name, { "text-anchor": "end", class: "name", "font-weight": r.agent ? "700" : "400", style: small });
        svg("path", { d: "M" + x0 + "," + (y - bar / 2) + "h" + (w - q) + "a" + q + "," + q + " 0 0 1 " + q + "," + q + "v" + (bar - 2 * q) + "a" + q + "," + q + " 0 0 1 " + (-q) + "," + q + "h" + (-(w - q)) + "z", fill: r.colour }, s);
        text(s, x(r.value) + 6, y + 4, fx(r.value, 3), { class: "value", style: small });
        const hit = svg("rect", { x: 0, y: y - rowH / 2, width: W, height: rowH, fill: "transparent", tabindex: 0 }, s);
        const show = function (e) { const p = e && e.clientX !== undefined ? pointer(e, host) : [x(r.value), y]; const q2 = tipFn(r); tip.show(p[0], p[1], q2[0], q2[1]); };
        hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
        hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
      });
      text(s, x(max / 2), H - 2, axisFn(), { "text-anchor": "middle", style: small });
    });
  }
  function fieldBars(host, state) {
    const F = D.field;
    return barPanel(host, function () { return fieldRows(state.cls); },
      function () { const c = F.classes.filter(function (q) { return q.key === state.cls; })[0]; return "Mean TM-score, " + (c ? c.units + " targets, " + c.axis : F.units + " targets"); },
      function (r) {
        const list = [{ name: "All " + F.units + " targets", value: fx(r.e.tm, 3) }];
        F.classes.forEach(function (c) { list.push({ name: c.long + " (" + c.units + ")", value: fx(r.e.by_class[c.key], 3) }); });
        return [r.name + (r.agent ? "" : " · " + r.e.kind_text), list];
      }, "Mean TM-score on the RNA targets of CASP16: agents and the groups of CASP16",
      Math.max.apply(null, ["all"].concat(F.classes.map(function (c) { return c.key; })).map(function (k) { return fieldRows(k)[0].value; })));   // one axis for every class
  }
  function fieldTable(host) {
    clear(host);
    const F = D.field, t = el("table", "data", null, host), h = el("tr", null, null, el("thead", null, null, t));
    el("th", "l", "Mean TM-score", h); el("th", null, "All (" + F.units + ")", h);
    F.classes.forEach(function (c) { el("th", null, c.long + " (" + c.units + ")", h); });
    const body = el("tbody", null, null, t);
    fieldRows("all").forEach(function (r) {
      const tr = el("tr", r.agent ? "" : "ref", null, body), td = el("td", "l", null, tr), sw = el("span", "sw", null, td);
      sw.style.background = r.colour; td.appendChild(document.createTextNode(r.name + (r.agent ? "" : "  (" + r.e.kind_text + ")")));
      el("td", r.agent ? "best" : "", fx(r.e.tm, 3), tr);
      F.classes.forEach(function (c) { el("td", null, fx(r.e.by_class[c.key], 3), tr); });
    });
  }
  /* target by target: the agent and AlphaFold 3 on one line each, the targets of a class together */
  function pairsChart(host, height) {
    const P = D.field.pairs;
    return responsive(host, function (W) {
      clear(host);
      const compact = W < 560, small = "font-size:11px", top = 6, bottom = 36, lines = P.rows.length + D.field.classes.length;
      const H = height || (top + lines * 15 + bottom), rowH = (H - top - bottom) / lines;
      const s = svg("svg", { viewBox: "0 0 " + W + " " + (H + UNDER), role: "img", "aria-label": "TM-score target by target: " + P.agent_name + " and " + P.other_name }, host);
      let widest = 0;
      P.rows.forEach(function (r) { const m = text(s, 0, -40, r.target, { class: "name", style: small }); widest = Math.max(widest, m.getComputedTextLength()); s.removeChild(m); });
      const left = Math.ceil(widest) + 12, right = compact ? 12 : 58;
      const x = function (v) { return left + (W - left - right) * v; };
      ticks(1, 0.2).forEach(function (v) { svg("line", { x1: x(v), x2: x(v), y1: top - 2, y2: H - 32, class: v === 0 ? "axis" : "grid" }, s); text(s, x(v), H - 18, v.toFixed(1), { "text-anchor": "middle", style: "font-size:11.5px" }); });
      const tip = tooltip(host);
      let line = 0;
      D.field.classes.forEach(function (c) {
        const mine = P.rows.filter(function (r) { return r["class"] === c.key; });
        text(s, x(1), top + line * rowH + rowH / 2 + 4, c.long + " · " + mine.length + " targets", { "text-anchor": "end", style: small });
        line += 1;
        mine.forEach(function (r) {
          const y = top + line * rowH + rowH / 2;
          line += 1;
          text(s, left - 8, y + 3.5, r.target, { "text-anchor": "end", class: "name", style: small });
          svg("line", { x1: x(Math.min(r.agent, r.other)), x2: x(Math.max(r.agent, r.other)), y1: y, y2: y, stroke: r.agent > r.other ? AGENT_COLOUR[P.agent] : DARK, "stroke-width": 2, opacity: 0.45 }, s);
          svg("circle", { cx: x(r.other), cy: y, r: 4, fill: DARK, stroke: SURFACE, "stroke-width": 1.4 }, s);
          svg("circle", { cx: x(r.agent), cy: y, r: 4, fill: AGENT_COLOUR[P.agent], stroke: SURFACE, "stroke-width": 1.4 }, s);
          const hit = svg("rect", { x: 0, y: y - rowH / 2, width: W, height: rowH, fill: "transparent", tabindex: 0 }, s);
          const show = function (e) {
            const p = e && e.clientX !== undefined ? pointer(e, host) : [x(r.agent), y];
            tip.show(p[0], p[1], r.target + " · " + r.length + " nucleotides", [
              { name: P.agent_name, value: fx(r.agent, 3), colour: AGENT_COLOUR[P.agent] }, { name: P.other_name, value: fx(r.other, 3), colour: DARK }]);
          };
          hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
          hit.addEventListener("pointerleave", tip.hide); hit.addEventListener("blur", tip.hide);
        });
      });
      text(s, x(0.5), H - 2, "TM-score of each target", { "text-anchor": "middle", style: "font-size:11.5px" });
    });
  }
  /* the score of the model each session holds at a given minute; opts: {key: which curve of an agent, levels: [{name, value, colour}], max} */
  function fieldTime(host, height, opts) {
    const F = D.field, O = opts || {}, key = O.key || "over_time", levels = O.levels || [];
    return responsive(host, function (W) {
      clear(host);
      const end = F.minutes[F.minutes.length - 1];
      const compact = W < 560, small = compact ? "font-size:11.5px" : "";
      const left = compact ? 28 : 36, right = compact ? 12 : 150, top = compact ? 8 : 12, H = height || 320, bottom = compact ? 36 : 42, max = O.max || 0.6, step = max > 0.7 ? 0.2 : 0.1;
      const s = svg("svg", { viewBox: "0 0 " + W + " " + (H + (compact ? UNDER : 0)), role: "img", "aria-label": "Mean TM-score over the minutes of a session, beside the groups of CASP16" }, host);
      const x = function (v) { return left + (W - left - right) * v / end; }, y = function (v) { return top + (H - top - bottom) * (1 - v / max); };
      ticks(max, step).forEach(function (v) { svg("line", { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === 0 ? "axis" : "grid" }, s); text(s, left - 6, y(v) + 4, v.toFixed(1), { "text-anchor": "end", style: small }); });
      for (let v = 0; v <= end; v += (compact ? 60 : 30)) text(s, x(v), H - (compact ? 18 : 24), String(v), { "text-anchor": "middle", style: small });
      text(s, x(end / 2), H - (compact ? 2 : 6), "Session time (minutes)", { "text-anchor": "middle", style: small });
      levels.forEach(function (g, i) {                           // what the groups of CASP16 reached: a level, not a curve
        svg("line", { x1: left, x2: W - right, y1: y(g.value), y2: y(g.value), stroke: g.colour || NEUTRAL, "stroke-width": i === 0 ? 2 : 1.4, "stroke-dasharray": "5 4" }, s);
      });
      if (compact) {                                             // the two upper levels are named at the left, where no curve has risen yet: the first above its line, the next below
        levels.forEach(function (g, i) {
          const label = g.name + " · " + fx(g.value, 3);
          if (i < 2) { text(s, left + 6, y(g.value) + (i === 0 ? -7 : 15), label, { style: small }); return; }
          /* a further level lies where the curves pass: its name stands below its line (else above it) over the first stretch of minutes in which no curve comes near */
          const probe = text(s, 0, -40, label, { style: small }), lw = probe.getComputedTextLength();
          s.removeChild(probe);
          const span = lw / (W - left - right) * end, high = 15 / (H - top - bottom) * max;      // the name's width in minutes, its height in units of the score
          let at = null;
          [15, -7].forEach(function (dy) {
            const lo = dy > 0 ? g.value - 1.5 * high : g.value - 0.2 * high, hi = dy > 0 ? g.value + 0.2 * high : g.value + 1.5 * high;
            for (let m = 4; !at && m + span <= end - 2; m += 2) {
              const free = F.agents.every(function (e) { return e[key].every(function (v, k) { const t = F.minutes[k]; return t < m - 4 || t > m + span + 4 || v < lo || v > hi; }); });
              if (free) at = [m, dy];
            }
          });
          if (!at) at = [4, 15];
          text(s, x(at[0]), y(g.value) + at[1], label, { style: small });
        });
      } else {
        const names = levels.map(function (g) { return { at: y(g.value), label: g.name + " · " + fx(g.value, 3) }; });
        if (names.length) names[0].at -= 6;
        for (let i = 1; i < names.length; i++) if (names[i].at - names[i - 1].at < 15) names[i].at = names[i - 1].at + 15;
        names.forEach(function (n) { text(s, W - right + 10, n.at + 4, n.label, { style: "font-size:11.5px" }); });
      }
      F.agents.forEach(function (e) {
        svg("path", { d: e[key].map(function (v, i) { return (i ? "L" : "M") + x(F.minutes[i]).toFixed(1) + "," + y(v).toFixed(1); }).join(""), fill: "none",
          stroke: AGENT_COLOUR[e.model], "stroke-width": 2, "stroke-linejoin": "round" }, s);
        const n = e[key].length - 1;
        svg("circle", { cx: x(F.minutes[n]), cy: y(e[key][n]), r: 4, fill: AGENT_COLOUR[e.model], stroke: SURFACE, "stroke-width": 2 }, s);
      });
      /* the names of the curves: in the plot's lower right, where no curve passes, each with its last value */
      const order = F.agents.slice().sort(function (a, b) { return b[key][b[key].length - 1] - a[key][a[key].length - 1]; });
      order.forEach(function (e, i) {
        const ky = y(0) - 12 - (order.length - 1 - i) * 16, n = e[key].length - 1;
        svg("line", { x1: x(end) - (compact ? 132 : 170), x2: x(end) - (compact ? 114 : 152), y1: ky - 4, y2: ky - 4, stroke: AGENT_COLOUR[e.model], "stroke-width": 2 }, s);
        text(s, x(end) - (compact ? 108 : 146), ky, shortName(e.name) + " · " + fx(e[key][n], 3), { class: "name", style: small });
      });
      const cross = svg("line", { y1: top, y2: H - bottom, stroke: MUTED, "stroke-width": 1, visibility: "hidden" }, s), tip = tooltip(host);
      const hit = svg("rect", { x: left, y: top, width: W - left - right, height: H - top - bottom, fill: "transparent" }, s);
      hit.addEventListener("pointermove", function (ev) {
        const p = pointer(ev, host), m = Math.max(0, Math.min(end, Math.round((p[0] - left) / (W - left - right) * end)));
        const i = F.minutes.indexOf(m);
        if (i < 0) return;
        cross.setAttribute("x1", x(m)); cross.setAttribute("x2", x(m)); cross.setAttribute("visibility", "visible");
        const rows = F.agents.map(function (e) { return { name: e.name, value: fx(e[key][i], 3), colour: AGENT_COLOUR[e.model] }; });
        levels.forEach(function (g) { rows.push({ name: g.name + " (CASP16)", value: fx(g.value, 3), colour: g.colour || NEUTRAL, dashed: true }); });
        tip.show(x(m), p[1], "After " + m + " minutes", rows);
      });
      hit.addEventListener("pointerleave", function () { cross.setAttribute("visibility", "hidden"); tip.hide(); });
    });
  }

  window.DFBCharts = { leaderboard: leaderboard, harnessLegend: harnessLegend, mainTable: mainTable, templateChart: templateChart, timeChart: timeChart,
    fieldBars: fieldBars, fieldTable: fieldTable, fieldTime: fieldTime, pairsChart: pairsChart, NEUTRAL: NEUTRAL, DARK: DARK, signalsChart: signalsChart,
    behaviourTable: behaviourTable, targetsTable: targetsTable, legendItem: legendItem, COLOUR: COLOUR, MODEL: MODEL };
})();
