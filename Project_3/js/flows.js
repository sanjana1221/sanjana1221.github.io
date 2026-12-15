// flows.js: one product's flows page (flows.html?p=airbnb or ?p=resy).
// - The issues-by-heuristic bar chart (D3); clicking a bar jumps to those findings
// - Every flow, screen by screen, with its issues and strengths
// - The sub-sidebar listing each flow, which follows you as you scroll
// Uses from shared.js: COLOR, data (data.flowData is this product's flows file)

// FLOWS VIEW: one product's journeys, step by step, with findings
const SEV = {
  critical: { label: "Critical", color: COLOR(1) },
  major: { label: "Major", color: COLOR(2) },
  minor: { label: "Minor", color: COLOR(3) },
};
const allNotes = (fd) =>
  fd.flows.flatMap((f) => f.steps.flatMap((s) => s.notes));

let flowRows = [];
// Every finding's location (flow, step, position), used to jump from the chart to the page
const FLOC = new Map();
function indexFindings(fd) {
  FLOC.clear();
  fd.flows.forEach((f) =>
    f.steps.forEach((st, si) =>
      st.notes.forEach((n, ni) =>
        FLOC.set(n, { flow: f, si, ni, note: n, id: `f-${f.id}-${si}-${ni}` }),
      ),
    ),
  );
}

function drawFlowsHeader() {
  const fd = data.flowData;
  document.title = `${fd.product} flows · UX Audit`;
  document.querySelector("h1").textContent = `${fd.product} flows`;
  indexFindings(fd);
  const notes = allNotes(fd);
  const issues = notes.filter((n) => n.kind === "issue");
  d3.select("#flows-title").text(fd.product);
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const critical = issues.filter((n) => n.severity === "critical").length;
  const steps = d3.sum(fd.flows, (f) => f.steps.length);

  // This product's entry in audit.json gives the logo, type, category and scores
  const product = data.products.find((p) => p.flows && flowSlug(p) === FLOW_SLUG);
  if (product) {
    d3.select("#flows-logo").datum(product).call(drawMark, "avatar flows-mark");
    d3.select("#flows-lede").text(`${product.type} · ${product.category}`);
  }

  // Big numbers: what material this audit has
  const stats = [
    ["Flows", fd.flows.length],
    ["Screens", steps],
    ["Issues", issues.length, critical ? `${critical} critical` : ""],
    ["Strengths", notes.length - issues.length],
  ];
  if (product) stats.push(["Average score", d3.format(".1f")(avg(product)), "out of 5"]);
  const stat = d3.select("#flows-stats").selectAll("div").data(stats).join("div").attr("class", "stat");
  stat.append("dt").text((d) => d[0]);
  stat.append("dd").text((d) => d[1]);
  stat.filter((d) => d[2]).append("dd").attr("class", "stat-note").text((d) => d[2]);

  // Stacked bars: issues per heuristic, split by severity
  const levels = ["critical", "major", "minor"];
  const rows = data.heuristics.map((h) => {
    const mine = issues.filter((n) => n.heuristic === h.id);
    const counts = levels.map(
      (l) => mine.filter((n) => n.severity === l).length,
    );
    return { h, counts, total: d3.sum(counts) };
  });
  flowRows = rows;
  const rowH = 26, // tall enough for a 24px click target per row
    left = 40,
    barMax = 200,
    w = left + barMax + 30,
    hgt = rows.length * rowH;
  const x = d3
    .scaleLinear()
    .domain([
      0,
      Math.max(
        1,
        d3.max(rows, (r) => r.total),
      ),
    ])
    .range([0, barMax]);
  const svg = d3.select("#issue-chart").attr("viewBox", `0 0 ${w} ${hgt}`);
  svg.selectAll("*").remove();
  // Each row is a button when that heuristic has any finding (issue or strength)
  rows.forEach((r) => {
    r.found = [...FLOC.values()].filter((m) => m.note.heuristic === r.h.id);
  });
  const g = svg
    .selectAll("g")
    .data(rows)
    .join("g")
    .attr("class", (r) => "hrow" + (r.found.length ? " clickable" : ""))
    .attr("transform", (r, i) => `translate(0,${i * rowH})`)
    .attr("role", (r) => (r.found.length ? "button" : null))
    .attr("tabindex", (r) => (r.found.length ? 0 : null))
    .attr("aria-label", (r) => {
      const strengths = r.found.length - r.total;
      return (
        `H${r.h.id} ${r.h.name}: ${r.total} issue${r.total === 1 ? "" : "s"}` +
        (strengths ? `, ${strengths} strength${strengths === 1 ? "" : "s"}` : "") +
        (r.found.length ? ". Show on page" : "")
      );
    })
    .on("click", (e, r) => r.found.length && focusHeuristic(r))
    .on("keydown", (e, r) => {
      if (r.found.length && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        focusHeuristic(r);
      }
    });
  // Full-width hit area behind each row (also shows hover and selected states)
  g.append("rect")
    .attr("class", "hit")
    .attr("x", 0)
    .attr("y", 1)
    .attr("width", w)
    .attr("height", rowH - 2)
    .attr("rx", 5);
  g.append("title").text(
    (r) =>
      `H${r.h.id} ${r.h.name}: ${r.total} issue${r.total === 1 ? "" : "s"}` +
      (r.found.length ? " (click to see them)" : ""),
  );
  g.append("text")
    .attr("class", "col-label")
    .attr("x", left - 8)
    .attr("y", rowH / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "middle")
    .text((r) => "H" + r.h.id);
  g.append("rect")
    .attr("x", left)
    .attr("y", 4)
    .attr("width", barMax)
    .attr("height", rowH - 8)
    .attr("rx", 3)
    .attr("fill", "var(--tile)");
  g.each(function (r) {
    let start = 0;
    r.counts.forEach((c, k) => {
      if (!c) return;
      d3.select(this)
        .append("rect")
        .attr("x", left + x(start))
        .attr("y", 4)
        .attr("height", rowH - 8)
        .attr("fill", SEV[levels[k]].color)
        .attr("width", 0)
        .transition()
        .duration(REDUCED ? 0 : 600)
        .attr("width", x(c) - 1);
      start += c;
    });
  });
  g.append("text")
    .attr("class", "avg")
    .attr("x", (r) => left + x(r.total) + 6)
    .attr("y", rowH / 2)
    .attr("dominant-baseline", "middle")
    .text((r) => (r.total ? r.total : ""));

  // Severity key under the chart
  const key = d3
    .select(".issue-chart")
    .selectAll("div.sev-key")
    .data([0])
    .join("div")
    .attr("class", "sev-key");
  key
    .selectAll("span.key")
    .data(levels)
    .join("span")
    .attr("class", "key")
    .html((l) => `<i style="background:${SEV[l].color}"></i>${SEV[l].label}`);

  // Flow picker
  d3.select("#flow-pills")
    .selectAll("button")
    .data(fd.flows)
    .join("button")
    .text((f) => {
      const n = f.steps
        .flatMap((s) => s.notes)
        .filter((x) => x.kind === "issue").length;
      return n ? `${f.name} · ${n}` : f.name;
    })
    .on("click", (e, f) => {
      state.flowId = f.id;
      drawJourney();
    });
}

// Chart bar clicked: list where that heuristic appears and jump to the first one
function focusHeuristic(r) {
  state.focusH = r.h.id;
  d3.selectAll("#issue-chart .hrow").classed("on", (d) => d.h.id === r.h.id);
  const bar = d3.select("#h-focus").attr("hidden", null);
  bar.selectAll("*").remove();
  const head = bar.append("div").attr("class", "h-focus-head");
  head.append("strong").text(`H${r.h.id} · ${r.h.name}`);
  head
    .append("span")
    .text(`${r.found.length} finding${r.found.length === 1 ? "" : "s"}. Jump to:`);
  bar
    .append("div")
    .attr("class", "h-focus-list")
    .selectAll("button")
    .data(r.found)
    .join("button")
    .attr("class", "h-jump")
    .style("--sev", (m) =>
      m.note.kind === "strength" ? COLOR(5) : SEV[m.note.severity].color,
    )
    .text(
      (m) =>
        `${m.flow.name} · step ${m.si + 1}` +
        (m.note.kind === "strength" ? " (strength)" : ""),
    )
    .on("click", (e, m) => goToFinding(m));
  bar
    .append("button")
    .attr("class", "icon-btn h-focus-clear")
    .attr("aria-label", "Clear heuristic highlight")
    .html(
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    )
    .on("click", () => {
      state.focusH = null;
      bar.attr("hidden", true);
      d3.selectAll("#issue-chart .hrow").classed("on", false);
      drawJourney();
    });
  goToFinding(r.found[0]);
}

function goToFinding(m) {
  state.flowId = m.flow.id;
  drawJourney();
  d3.selectAll(".h-jump").attr("aria-current", (d) => (d === m ? "true" : null));
  const el = document.getElementById(m.id);
  el.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "center" });
  el.focus({ preventScroll: true }); // screen readers land on the finding too
  el.classList.remove("flash");
  void el.offsetWidth; // restart the flash animation
  el.classList.add("flash");
}

function drawJourney() {
  const fd = data.flowData;
  if (!state.flowId) state.flowId = fd.flows[0].id;
  const flow = fd.flows.find((f) => f.id === state.flowId);
  d3.selectAll("#flow-pills button").attr(
    "aria-pressed",
    (f) => f.id === flow.id,
  );

  const ol = d3.select("#journey");
  ol.selectAll("*").remove();
  // Desktop screenshots are wide, so they sit above the findings instead of beside them
  ol.classed("wide", fd.device === "desktop");
  const li = ol
    .selectAll("li")
    .data(flow.steps)
    .join("li")
    .attr("class", "step")
    .attr("id", (s, i) => `step-${flow.id}-${i + 1}`);

  // Left: phone-shaped screenshot slot
  const phone = li.append("div").attr("class", "phone");
  phone
    .filter((s) => s.screenshot)
    .append("img")
    .attr("src", (s) => s.screenshot)
    .attr("alt", (s) => `${fd.product}: ${s.title}`);
  phone
    .filter((s) => !s.screenshot)
    .append("span")
    .attr("class", "phone-empty")
    .text("Screenshot coming soon");

  // Right: title, branch, findings (the step number is only read out to screen readers)
  const body = li.append("div").attr("class", "step-body");
  const head = body.append("div").attr("class", "step-head");
  head
    .append("h3")
    .text((s, i) => s.title)
    .append("span")
    .attr("class", "sr-only")
    .text((s, i) => `, step ${i + 1} of ${flow.steps.length}`);
  body
    .filter((s) => s.branch)
    .append("p")
    .attr("class", "branch")
    .text((s) => s.branch);
  body
    .filter((s) => !s.notes.length)
    .append("p")
    .attr("class", "no-notes")
    .text("No issues found at this step.");

  const card = body
    .append("ul")
    .attr("class", "findings")
    .selectAll("li")
    .data((s) => s.notes)
    .join("li")
    .attr("class", (n) => "finding " + n.kind)
    .attr("id", (n) => FLOC.get(n).id)
    .attr("tabindex", -1)
    .classed("hl", (n) => n.heuristic === state.focusH)
    .style("--sev", (n) =>
      n.kind === "strength" ? COLOR(5) : SEV[n.severity].color,
    );
  const tags = card.append("div").attr("class", "tags");
  tags
    .append("span")
    .attr("class", "sev")
    .text((n) => (n.kind === "strength" ? "Strength" : SEV[n.severity].label));
  tags
    .append("span")
    .attr("class", "htag")
    .text((n) => {
      const h = data.heuristics.find((x) => x.id === n.heuristic);
      return `H${h.id} ${h.name}`;
    });
  card.append("p").text((n) => n.note);

  drawFlowNav(flow);
}

// Sub-sidebar: every flow by name, each with a chevron to show or hide its steps.
// Clicking a step scrolls to it, and the list follows along as you scroll.
let stepSpy = null;
const navOpen = new Set(); // flows whose step lists are expanded
let navFlow = null; // the flow the sub-sidebar last showed as current
function goToStep(flowId, i) {
  if (state.flowId !== flowId) {
    state.flowId = flowId;
    drawJourney();
  }
  const target = document.getElementById(`step-${flowId}-${i}`);
  target.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
  const h = target.querySelector("h3");
  h.setAttribute("tabindex", -1);
  h.focus({ preventScroll: true });
}
function drawFlowNav(flow) {
  const fd = data.flowData;
  // Open a flow's steps automatically when you switch to it (you can still close it)
  if (navFlow !== flow.id) navOpen.add(flow.id);
  navFlow = flow.id;
  const issuesIn = (f) =>
    f.steps.flatMap((s) => s.notes).filter((x) => x.kind === "issue").length;
  const nav = d3.select("#flow-nav");
  nav.selectAll("*").remove();
  nav.append("p").attr("class", "fn-title").text(`${fd.product} flows`);
  const li = nav
    .append("ul")
    .attr("class", "fn-list")
    .selectAll("li")
    .data(fd.flows)
    .join("li");
  const row = li.append("div").attr("class", "fn-row");

  // Chevron: expand or collapse this flow's steps
  row
    .append("button")
    .attr("class", "fn-toggle")
    .attr("aria-expanded", (f) => navOpen.has(f.id))
    .attr("aria-controls", (f) => `fn-steps-${f.id}`)
    .attr("aria-label", (f) => `${navOpen.has(f.id) ? "Hide" : "Show"} steps for ${f.name}`)
    .html(
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    )
    .on("click", (e, f) => {
      if (navOpen.has(f.id)) navOpen.delete(f.id);
      else navOpen.add(f.id);
      drawFlowNav(flow);
      document
        .querySelector(`.fn-toggle[aria-controls="fn-steps-${f.id}"]`)
        .focus();
    });

  // Flow name: opens that flow
  const a = row
    .append("a")
    .attr("class", "fn-flow")
    .attr("href", (f) => `#step-${f.id}-1`)
    .attr("aria-current", (f) => (f.id === flow.id ? "true" : null))
    .on("click", (e, f) => {
      e.preventDefault();
      state.flowId = f.id;
      drawJourney();
      document.querySelector(".flows-main").scrollIntoView({
        behavior: REDUCED ? "auto" : "smooth",
      });
    });
  a.append("span").text((f) => f.name);
  a.append("span")
    .attr("class", "fn-n")
    .text((f) => issuesIn(f) || "")
    .attr("aria-label", (f) =>
      issuesIn(f) ? `${issuesIn(f)} issue${issuesIn(f) === 1 ? "" : "s"}` : null,
    );

  // Steps, for every expanded flow
  const steps = li
    .filter((f) => navOpen.has(f.id))
    .append("ol")
    .attr("class", "fn-steps")
    .attr("id", (f) => `fn-steps-${f.id}`)
    .selectAll("li")
    .data((f) => f.steps.map((s, i) => ({ s, i: i + 1, f })))
    .join("li")
    .append("a")
    .attr("class", "fn-step")
    .attr("href", (d) => `#step-${d.f.id}-${d.i}`)
    .on("click", (e, d) => {
      e.preventDefault();
      goToStep(d.f.id, d.i);
    });
  steps.append("span").attr("class", "fn-num").text((d) => d.i);
  steps.append("span").text((d) => d.s.title);
  steps
    .filter((d) => d.s.notes.some((n) => n.kind === "issue"))
    .append("span")
    .attr("class", "fn-dot")
    .attr("title", "Has issues")
    .append("span")
    .attr("class", "sr-only")
    .text(" (has issues)");

  // Highlight the step currently on screen
  if (stepSpy) stepSpy.disconnect();
  stepSpy = new IntersectionObserver(
    (entries) => {
      entries
        .filter((en) => en.isIntersecting)
        .forEach((en) => {
          d3.selectAll(".fn-step").attr("aria-current", function () {
            return this.getAttribute("href") === "#" + en.target.id ? "step" : null;
          });
        });
    },
    { rootMargin: "-30% 0px -60% 0px" },
  );
  document.querySelectorAll("#journey .step").forEach((el) => stepSpy.observe(el));
}
