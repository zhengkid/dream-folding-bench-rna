/* Wires the page: the controls of the charts, the tables behind them, and the replay of the two sessions. */
(function () {
  "use strict";
  const C = window.DFBCharts, D = window.DFB;
  const $ = function (id) { return document.getElementById(id); };
  function segmented(id, onChange) {
    const host = $(id);
    host.addEventListener("click", function (e) {
      const b = e.target.closest("button");
      if (!b) return;
      host.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      onChange(b.getAttribute("data-v"));
    });
  }
  function toggle(button, table, build) {
    let built = false;
    $(button).addEventListener("click", function () {
      const t = $(table), hidden = t.classList.toggle("hidden");
      if (!hidden && !built) { build(t); built = true; }
      $(button).textContent = hidden ? "Show the table" : "Hide the table";
    });
  }

  /* ---- leaderboard */
  const lb = { setting: "open", metric: "tm" };
  let redraw = C.leaderboard($("lb-chart"), lb);
  const legend = function () {
    const extra = [];
    if (lb.setting === "open") extra.push(["ring", "#000000", "the same model, closed-book (a)"]);
    if (lb.setting !== "average") extra.push(["dash", "#000000", "AlphaFold 3 at CASP16 (a)"]);
    C.harnessLegend($("lb-legend"), extra);
  };
  legend();
  segmented("lb-setting", function (v) { lb.setting = v; redraw(); legend(); });
  segmented("lb-metric", function (v) { lb.metric = v; redraw(); });
  C.mainTable($("lb-table"));

  /* ---- beside the groups of CASP16 */
  (function () {
    const F = D.field, cmp = { cls: "all" };
    const again = C.fieldBars($("cmp-chart"), cmp);
    const heading = $("cmp-a-title");                                            // the panel's heading says what the chosen targets show (the builder's three headings)
    segmented("cmp-class", function (v) { cmp.cls = v; again(); if (heading && F.titles && F.titles[v]) heading.lastChild.nodeValue = F.titles[v]; });
    toggle("cmp-toggle", "cmp-table", C.fieldTable);
    F.agents.forEach(function (e) { C.legendItem($("cmp-legend"), "", C.COLOUR[C.MODEL[e.model].harness], e.name + " (agent)"); });
    C.legendItem($("cmp-legend"), "", C.DARK, "AlphaFold 3 server at CASP16");
    C.legendItem($("cmp-legend"), "", C.NEUTRAL, "other groups of CASP16");
    const h = 8 + (F.agents.length + F.groups.length) * 24 + 36;                 // as high as the bars beside it
    C.pairsChart($("cmp-pairs"), h);
    if (F.minutes && $("cmp-time")) {
      const h2 = Math.round(h * 0.78);
      C.fieldTime($("cmp-time"), h2, { key: "over_time", max: F.time_max, levels: F.levels });
      C.fieldTime($("cmp-time-rel"), h2, { key: "over_time_rel", max: F.time_max_rel, levels: F.levels_rel });
    }
  })();

  /* ---- all agents: one figure of three panels (the leaderboard, by template availability, the third panel) and its key */
  C.templateChart($("tpl-chart"), 32 + D.models.length * 24 + 44);          // as high as the leaderboard panel beside it
  (function () {
    const h = $("c16-legend");
    C.legendItem(h, "line", "#000000", "AlphaFold 3 at CASP16 (b)");
    C.legendItem(h, "line", "#6B7385", "median of the agents (b)");
    if (D.third === "signals") {
      C.signalsChart($("third-chart"));
      C.legendItem(h, "dot", "#000000", D.signals.first_key + " (c)");
      if (D.signals.second_key) C.legendItem(h, "ring", "#6B7385", D.signals.second_key + " (c)");
    } else if (D.third === "time") {
      C.timeChart($("third-chart"), "open", 32 + D.models.length * 24 + 44);
      C.legendItem(h, "dash", "#6B7385", "an earlier model (c)");
    } else {
      const p = document.createElement("p"); p.className = "note"; p.textContent = "This panel is to come."; $("third-chart").appendChild(p);
    }
  })();

  /* ---- what the sessions do; every target */
  if (D.behaviour && $("beh-table")) C.behaviourTable($("beh-table"));
  C.targetsTable($("tg-table"), "open");
  segmented("tg-setting", function (v) { C.targetsTable($("tg-table"), v); });

  /* ---- the task text */
  if (D.task_text && $("task-text")) {
    $("task-text").textContent = D.task_text;
    $("task-closed").textContent = D.task_closed_note;
  }

  /* ---- the citation: a button that copies it */
  $("cite-copy").addEventListener("click", function () {
    const text = $("cite-text").textContent, b = $("cite-copy");
    const done = function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () {});
    else { const r = document.createRange(); r.selectNodeContents($("cite-text")); const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); }
  });

  /* ---- what the replayed session used: the programs the benchmark provides, and the programs the agent wrote itself */
  function used(data) {
    const host = $("demo-used"), make = function (tag, cls, text, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent.appendChild(e); return e; };
    host.textContent = "";
    if (!data.calls) { host.classList.add("hidden"); return; }
    host.classList.remove("hidden");
    make("h4", null, "What the agent used in this session", host);
    const row = make("div", "row", null, host);
    make("span", "lab", "Provided by the benchmark:", row);
    D.replay_tools.forEach(function (k) {
      if (!(k[0] in data.calls)) return;
      const n = data.calls[k[0]], chip = make("span", "chip" + (n ? "" : " zero"), null, row);
      make("b", null, k[1], chip); chip.appendChild(document.createTextNode(n ? " · " + n + (n === 1 ? " call" : " calls") : " · not used"));
    });
    if (!data.programs) return;
    const lines = data.programs.reduce(function (a, p) { return a + p.lines; }, 0);
    const p = make("p", null, null, host);
    make("b", null, "Written by the agent itself: " + data.programs.length + " Python programs, " + lines.toLocaleString("en-US") + " lines.", p);
    p.appendChild(document.createTextNode(" No structure predictor and no RNA modelling program is installed in the session; these programs are the agent's method."));
    const det = make("details", null, null, host);
    make("summary", null, "The " + data.programs.length + " programs the session left in its workspace", det);
    const list = make("div", "row", null, det);
    list.style.marginTop = "10px";
    data.programs.forEach(function (q) { const chip = make("span", "chip own", null, list); chip.textContent = q.name.replace(/^work\//, "") + " · " + q.lines; chip.title = q.name + ": " + q.lines + " lines"; });
  }

  /* ---- the replay */
  if (D.replays && D.replays.length && window.DFB_REPLAY && window.DFBReplayView && $("demo-replay")) {
    let current = null;
    const show = function (target) {
      if (current) current.pause();
      used(window.DFB_REPLAY[target]);
      current = window.DFBReplayView($("demo-replay"), window.DFB_REPLAY[target], {});
      const pre = $("demo-report").querySelector("pre");
      pre.textContent = window.DFB_REPLAY[target].final_report || "";
    };
    show(D.replays[0].target);
    segmented("demo-target", function (v) { show(v); current.play(); });
    /* the replay starts by itself the first time it comes into view */
    if (window.IntersectionObserver) {
      let started = false;
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting && !started) { started = true; current.play(); } });
      }, { threshold: 0.5 }).observe($("demo-replay"));
    }
  }

  /* a link to something inside a folded block opens the block first */
  function openFor(hash) {
    if (!hash || hash.length < 2) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!target) return;
    let d = target.tagName === "DETAILS" ? target : target.closest("details");
    let opened = false;
    while (d) { if (!d.open) { d.open = true; opened = true; } d = d.parentElement ? d.parentElement.closest("details") : null; }
    if (opened) target.scrollIntoView();
  }
  window.addEventListener("hashchange", function () { openFor(location.hash); });
  openFor(location.hash);
})();
