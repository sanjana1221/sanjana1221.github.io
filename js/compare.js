// compare.js: the Compare page (compare.html).
// - Chips to pick which products to compare
// - Heatmap (D3): products x 10 heuristics, coloured by score
// - Ranking (D3): products ordered by their average score
// Uses from shared.js: COLOR, state, data, avg, sortProducts, drawMark, productHref

// HEATMAP VIEW: one row per product, one square per heuristic
function drawHeatmap(list) {
  const { heuristics } = data;
  const m = { top: 34, left: 100, right: 44 },
    cell = 44;
  const w = m.left + heuristics.length * cell + m.right;
  const h = m.top + list.length * cell + 6;
  const svg = d3.select("#heatmap").attr("viewBox", `0 0 ${w} ${h}`);
  svg.selectAll("*").remove();

  svg
    .selectAll(".col-label")
    .data(heuristics)
    .join("text")
    .attr("class", "col-label")
    .attr("x", (d, i) => m.left + i * cell + cell / 2)
    .attr("y", m.top - 12)
    .attr("text-anchor", "middle")
    .text((d) => "H" + d.id)
    .append("title")
    .text((d) => d.name);

  const row = svg
    .selectAll("g.row")
    .data(list)
    .join("g")
    .attr("class", "row")
    .attr("transform", (p, i) => `translate(0,${m.top + i * cell})`)
    .attr("tabindex", 0)
    .attr("role", "link")
    .attr("aria-label", (p) => `${p.name}, average ${avg(p).toFixed(1)} of 5. View flows`)
    .on("click", (e, p) => (location.href = productHref(p)))
    .on("keydown", (e, p) => {
      if (e.key === "Enter") {
        e.preventDefault();
        location.href = productHref(p);
      }
    });

  row
    .append("rect")
    .attr("class", "row-bg")
    .attr("x", 2)
    .attr("y", 0)
    .attr("width", w - 4)
    .attr("height", cell)
    .attr("rx", 6);
  row
    .append("text")
    .attr("class", "row-label")
    .attr("x", m.left - 10)
    .attr("y", cell / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "middle")
    .text((p) => p.name);

  const cells = row
    .selectAll("g.cell")
    .data((p) =>
      p.ratings.map((r, i) => ({
        ...r,
        name: heuristics[i].name,
        product: p.name,
      })),
    )
    .join("g")
    .attr("class", "cell");
  cells
    .append("rect")
    .attr("x", (d, i) => m.left + i * cell + 2)
    .attr("y", 3)
    .attr("width", cell - 4)
    .attr("height", cell - 6)
    .attr("rx", 4)
    .attr("fill", (d) => COLOR(d.score))
    .append("title")
    .text((d) => `${d.product}, ${d.name}: ${d.score} of 5`);
  cells
    .append("text")
    .attr("class", "cell-num")
    .attr("x", (d, i) => m.left + i * cell + cell / 2)
    .attr("y", cell / 2)
    .attr("text-anchor", "middle")
    .attr("dominant-baseline", "middle")
    .text((d) => d.score);

  row
    .append("text")
    .attr("class", "avg")
    .attr("x", m.left + heuristics.length * cell + 8)
    .attr("y", cell / 2)
    .attr("dominant-baseline", "middle")
    .text((p) => avg(p).toFixed(1));
}

// RANKING VIEW: horizontal bars of each product's average score
function drawRanking(list) {
  const rows = sortProducts(
    list,
    state.sort === "default" ? "high" : state.sort,
  );
  const cell = 40,
    left = 130,
    barMax = 360,
    w = left + barMax + 60,
    h = Math.max(rows.length, 1) * cell + 4;
  const x = d3.scaleLinear().domain([0, 5]).range([0, barMax]);
  const svg = d3.select("#ranking").attr("viewBox", `0 0 ${w} ${h}`);
  svg.selectAll("*").remove();
  const row = svg
    .selectAll("g")
    .data(rows)
    .join("g")
    .attr("transform", (p, i) => `translate(0,${i * cell})`);
  // Rank number; tied averages share a rank
  row
    .append("text")
    .attr("class", "rank")
    .attr("x", 4)
    .attr("y", cell / 2)
    .attr("dominant-baseline", "middle")
    .text((p) => 1 + rows.filter((q) => avg(q).toFixed(1) > avg(p).toFixed(1)).length);
  row
    .append("text")
    .attr("class", "row-label")
    .attr("x", left - 10)
    .attr("y", cell / 2)
    .attr("text-anchor", "end")
    .attr("dominant-baseline", "middle")
    .text((p) => p.name);
  row
    .append("rect")
    .attr("x", left)
    .attr("y", 8)
    .attr("height", cell - 16)
    .attr("rx", 4)
    .attr("fill", (p) => COLOR(avg(p)))
    .attr("width", 0)
    .transition()
    .duration(REDUCED ? 0 : 500)
    .attr("width", (p) => x(avg(p)))
    .selection()
    .append("title")
    .text((p) => `${p.name}: average ${avg(p).toFixed(1)} of 5`);
  row
    .append("text")
    .attr("class", "avg")
    .attr("x", (p) => left + x(avg(p)) + 8)
    .attr("y", cell / 2)
    .attr("dominant-baseline", "middle")
    .text((p) => avg(p).toFixed(1));
}

// Colour key above the views, and H1–H10 names under the heatmap
function drawLegend() {
  const keys = [
    { s: 1, label: "1–2 weak" },
    { s: 3, label: "3 mixed" },
    { s: 5, label: "4–5 strong" },
  ];
  const lg = d3.select("#legend");
  lg.append("span").text("Score colours:");
  const k = lg
    .selectAll("span.key")
    .data(keys)
    .join("span")
    .attr("class", "key");
  k.append("span")
    .attr("class", "sw")
    .style("background", (d) => COLOR(d.s));
  k.append("span").text((d) => d.label);

  const li = d3
    .select("#hkey")
    .selectAll("li")
    .data(data.heuristics)
    .join("li");
  li.append("b").text((h) => "H" + h.id);
  li.append("span").text((h) => h.name);
}

// COMPARE PAGE: pick any products, see them as a heatmap or ranking
function drawChips() {
  const chip = d3
    .select("#chips")
    .selectAll("button")
    .data(data.products)
    .join("button")
    .attr("class", "chip-btn")
    .on("click", (e, p) => {
      if (state.picked.has(p.id)) state.picked.delete(p.id);
      else state.picked.add(p.id);
      renderCompare();
    });
  chip.selectAll("*").remove();
  drawMark(chip, "mini-avatar");
  chip.append("span").text((p) => p.name);
  chip
    .append("span")
    .attr("class", "chip-avg")
    .text((p) => avg(p).toFixed(1));
}

function renderCompare() {
  d3.selectAll("#chips button").attr("aria-pressed", (p) =>
    state.picked.has(p.id),
  );
  const list = data.products.filter((p) => state.picked.has(p.id));
  const verdict = d3.select("#verdict");
  verdict.selectAll("*").remove();
  const empty = list.length < 2;
  d3.select("#view-heatmap").classed("is-empty", empty);
  d3.select("#view-ranking").classed("is-empty", empty);
  if (empty) {
    verdict.text("Pick at least two products to compare them.");
    drawHeatmap([]);
    drawRanking([]);
    return;
  }
  // Most heuristically compliant = highest average across the 10 heuristics
  const top = d3.max(list, avg).toFixed(1);
  const leaders = list.filter((p) => avg(p).toFixed(1) === top);
  if (leaders.length === list.length) {
    verdict.text(`Your ${list.length} picks are tied, each averaging ${top} of 5.`);
    drawHeatmap(sortProducts(list, "high"));
    drawRanking(list);
    return;
  }
  verdict.text(`Of your ${list.length} picks, `);
  verdict.append("strong").text(leaders.map((p) => p.name).join(" and "));
  verdict
    .append("span")
    .text(
      ` ${leaders.length > 1 ? "are" : "is"} the most heuristically compliant, averaging ${top} of 5.`,
    );
  drawHeatmap(sortProducts(list, "high"));
  drawRanking(list);
}

// VIEW TABS: Heatmap / Ranking, with arrow-key support
function showView(name) {
  state.view = name;
  document.querySelectorAll('[role="tab"]').forEach((t) => {
    const on = t.dataset.view === name;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    document.getElementById("view-" + t.dataset.view).hidden = !on;
  });
}

function setupTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  tabs.forEach((t) =>
    t.addEventListener("click", () => showView(t.dataset.view)),
  );
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    const i = tabs.findIndex((t) => t.dataset.view === state.view);
    const next =
      e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (next !== null) {
      const t = tabs[(next + tabs.length) % tabs.length];
      t.focus();
      showView(t.dataset.view);
    }
  });
}

function setupCompareControls() {
  document.querySelector("#pick-all").addEventListener("click", () => {
    data.products.forEach((p) => state.picked.add(p.id));
    renderCompare();
  });
  document.querySelector("#pick-none").addEventListener("click", () => {
    state.picked.clear();
    renderCompare();
  });
}
