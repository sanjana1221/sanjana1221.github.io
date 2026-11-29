// Score colors: 1 = red, 3 = amber, 5 = green (D3 blends between them)
const COLOR = d3
  .scaleLinear()
  .domain([1, 3, 5])
  .range(["#e4572e", "#f3b63f", "#2fa37a"]);

// App state: everything the controls can change lives here
const state = {
  view: "cards",
  kind: "All",
  type: null,
  sort: "default",
  query: "",
  selectedId: null,
  compare: [],
};
let data = null;

// 1. ASYNC LOAD: fetch returns a promise, await pauses until the file arrives
async function loadData() {
  const response = await fetch("audit.json");
  if (!response.ok)
    throw new Error("Could not load audit.json (" + response.status + ")");
  return response.json();
}

// 2. HELPERS
const avg = (p) => d3.mean(p.ratings, (r) => r.score);
const kindOf = (p) => p.kind || (/\bapp\b/i.test(p.type) ? "App" : "Website");
const weakest = (p) =>
  data.heuristics[d3.leastIndex(p.ratings, (a, b) => a.score - b.score)].name;
const SORTS = {
  default: "original order",
  high: "highest average",
  low: "lowest average",
  az: "A to Z",
};

function sortProducts(list, mode) {
  const out = [...list];
  if (mode === "high") out.sort((a, b) => avg(b) - avg(a));
  if (mode === "low") out.sort((a, b) => avg(a) - avg(b));
  if (mode === "az") out.sort((a, b) => a.name.localeCompare(b.name));
  if (mode.startsWith("h:")) {
    const k = data.heuristics.findIndex((h) => h.id === +mode.slice(2));
    out.sort(
      (a, b) => b.ratings[k].score - a.ratings[k].score || avg(b) - avg(a),
    );
  }
  return out;
}

// Products after search, filters and sort are applied
function visibleProducts() {
  const q = state.query.trim().toLowerCase();
  const filtered = data.products.filter(
    (p) =>
      (state.kind === "All" || kindOf(p) === state.kind) &&
      (!state.type || p.type === state.type) &&
      (!q || p.name.toLowerCase().includes(q)),
  );
  return sortProducts(filtered, state.sort);
}

function sortLabel() {
  if (state.sort.startsWith("h:"))
    return (
      "strongest on " +
      data.heuristics
        .find((h) => h.id === +state.sort.slice(2))
        .name.toLowerCase()
    );
  return SORTS[state.sort];
}

// 3. INDEX: the big-type browse links at the top (type, heuristics, sort)
function drawIndex() {
  const types = [...new Set(data.products.map((p) => p.type))].slice(0, 6);
  const cols = [
    {
      title: "Type",
      items: types.map((t) => ({ label: t, kind: "type", value: t })),
    },
    {
      title: "Heuristics: strongest first",
      items: data.heuristics
        .slice(0, 5)
        .map((h) => ({ label: h.name, kind: "sort", value: "h:" + h.id })),
    },
    {
      title: "More heuristics",
      items: data.heuristics
        .slice(5)
        .map((h) => ({ label: h.name, kind: "sort", value: "h:" + h.id })),
    },
    {
      title: "Sort",
      items: Object.entries(SORTS).map(([value, label]) => ({
        label: label[0].toUpperCase() + label.slice(1),
        kind: "sort",
        value,
      })),
    },
  ];
  const col = d3
    .select("#index")
    .selectAll("div.col")
    .data(cols)
    .join("div")
    .attr("class", "col");
  col.append("h2").text((c) => c.title);
  col
    .append("ul")
    .selectAll("li")
    .data((c) => c.items)
    .join("li")
    .append("button")
    .attr("class", "idx")
    .text((d) => d.label)
    .on("click", (e, d) => {
      if (d.kind === "type")
        state.type = state.type === d.value ? null : d.value;
      else state.sort = d.value;
      render();
    });
}
const isActive = (d) =>
  d.kind === "type" ? state.type === d.value : state.sort === d.value;

// 4. CARDS VIEW: one card per product (tiles show its 10 scores until you add a screenshot)
function drawCards(list) {
  const ul = d3.select("#cards");
  ul.selectAll("*").remove();
  if (!list.length) {
    ul.append("li")
      .attr("class", "empty")
      .text("No products match. Clear a filter to see more.");
    return;
  }
  const li = ul.selectAll("li").data(list).join("li").attr("class", "card-li");
  const btn = li
    .append("button")
    .attr("class", "card")
    .attr(
      "aria-label",
      (p) => `${p.name}, average ${avg(p).toFixed(1)} of 5. Open notes`,
    )
    .on("click", (e, p) => openDetail(p));
  const media = btn.append("div").attr("class", "media");
  media
    .append("span")
    .attr("class", "badge")
    .style("--c", (p) => COLOR(avg(p)))
    .text((p) => avg(p).toFixed(1) + " avg");
  media
    .filter((p) => p.screenshot)
    .append("img")
    .attr("src", (p) => p.screenshot)
    .attr("alt", "");
  media
    .filter((p) => !p.screenshot)
    .append("div")
    .attr("class", "tiles")
    .selectAll("span")
    .data((p) => p.ratings)
    .join("span")
    .style("background", (r) => COLOR(r.score))
    .text((r) => r.score);
  const body = btn.append("div").attr("class", "card-body");
  body.append("strong").text((p) => p.name);
  body
    .append("span")
    .attr("class", "sub")
    .text((p) => p.type);
  body
    .append("span")
    .attr("class", "sub")
    .text((p) => "Weakest: " + weakest(p));
}

// 5. HEATMAP VIEW: one row per product, one square per heuristic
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
    .attr("role", "button")
    .attr(
      "aria-label",
      (p) => `${p.name}, average ${avg(p).toFixed(1)} of 5. Show notes`,
    )
    .on("click", (e, p) => openDetail(p))
    .on("keydown", (e, p) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetail(p);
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

// 6. DETAIL DIALOG: screenshot with problem pins, then the note for each heuristic
function select(p) {
  state.selectedId = p.id;
  d3.selectAll("#heatmap .row").classed("is-selected", (d) => d.id === p.id);
  renderDetail(p);
}

function openDetail(p) {
  select(p);
  const dlg = document.querySelector("#dialog");
  if (!dlg.open) dlg.showModal();
}

function renderDetail(p) {
  const box = d3.select("#detail");
  box.selectAll("*").remove();
  if (!p) {
    box
      .append("p")
      .attr("class", "meta")
      .text("No products match this filter.");
    return;
  }
  box.append("h2").text(p.name);
  box
    .append("p")
    .attr("class", "meta")
    .text(`${kindOf(p)}, ${p.type}. Average score ${avg(p).toFixed(1)} of 5`);

  if (p.screenshot) {
    const shot = box.append("figure").attr("class", "shot");
    const wrap = shot.append("div").attr("class", "shot-wrap");
    wrap
      .append("img")
      .attr("src", p.screenshot)
      .attr("alt", p.screenshotAlt || `${p.name} checkout screen`);
    wrap
      .selectAll(".pin")
      .data(p.ratings.map((r, i) => ({ ...r, i })).filter((r) => r.pin))
      .join("span")
      .attr("class", "pin")
      .style("left", (d) => d.pin.x + "%")
      .style("top", (d) => d.pin.y + "%")
      .style("background", (d) => COLOR(d.score))
      .attr("title", (d) => data.heuristics[d.i].name)
      .text((d) => "H" + data.heuristics[d.i].id);
    shot.append("figcaption").text(p.screenshotCaption || "");
  }

  const li = box
    .append("ul")
    .attr("class", "notes")
    .selectAll("li")
    .data(p.ratings)
    .join("li");
  li.append("span")
    .attr("class", "chip")
    .style("background", (d) => COLOR(d.score))
    .text((d) => d.score);
  const text = li.append("div");
  text.append("strong").text((d, i) => data.heuristics[i].name);
  text.append("p").text((d) => d.note || "Add your note here.");
}

// 7. RANKING VIEW: horizontal bars of each product's average score
function drawRanking(list) {
  const rows = sortProducts(
    list,
    state.sort === "default" ? "high" : state.sort,
  );
  const cell = 40,
    left = 110,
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
    .attr("width", (p) => x(avg(p)))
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

// 8. COMPARE VIEW: two products side by side, heuristic by heuristic
function drawCompare(list) {
  const box = d3.select("#compare");
  box.selectAll("*").remove();
  if (list.length < 2) {
    box
      .append("p")
      .attr("class", "meta")
      .text("Choose a filter with at least two products to compare.");
    return;
  }
  const ids = state.compare.filter((id) => list.some((p) => p.id === id));
  while (ids.length < 2) ids.push(list.find((p) => !ids.includes(p.id)).id);
  state.compare = ids.slice(0, 2);

  const pickers = box.append("div").attr("class", "pickers");
  state.compare.forEach((id, slot) => {
    const sel = pickers
      .append("select")
      .attr("aria-label", `Product ${slot + 1}`)
      .on("change", (e) => {
        state.compare[slot] = +e.target.value;
        drawCompare(list);
      });
    sel
      .selectAll("option")
      .data(list)
      .join("option")
      .attr("value", (p) => p.id)
      .property("selected", (p) => p.id === id)
      .text((p) => `${p.name} (${avg(p).toFixed(1)})`);
  });

  const pair = state.compare.map((id) => list.find((p) => p.id === id));
  const rows = box
    .append("div")
    .selectAll("div")
    .data(data.heuristics)
    .join("div")
    .attr("class", "cmp-row");
  rows.append("h3").text((h) => h.name);
  const cols = rows.append("div").attr("class", "cmp-cols");
  pair.forEach((p) => {
    const col = cols.append("div").attr("class", "cmp-col");
    col
      .append("span")
      .attr("class", "chip")
      .style("background", (h, i) => COLOR(p.ratings[i].score))
      .text((h, i) => p.ratings[i].score);
    col.append("p").text((h, i) => p.ratings[i].note || "Add your note here.");
  });
}

// 9. REDRAW everything that depends on search, filters and sort
function render() {
  const list = visibleProducts();
  if (!list.some((p) => p.id === state.selectedId))
    state.selectedId = list.length ? list[0].id : null;
  drawCards(list);
  drawHeatmap(list);
  drawRanking(list);
  drawCompare(list);
  const current = list.find((p) => p.id === state.selectedId);
  d3.selectAll("#heatmap .row").classed(
    "is-selected",
    (d) => current && d.id === current.id,
  );
  renderDetail(current);
  d3.selectAll(".idx").attr("aria-pressed", (d) => isActive(d));
  document.querySelector("#count").textContent =
    `${list.length} of ${data.products.length} products, sorted by ${sortLabel()}`;
  const filtered =
    state.kind !== "All" ||
    state.type ||
    state.query ||
    state.sort !== "default";
  document.querySelector("#clear").hidden = !filtered;
}

// 10. CONTROLS: view tabs, Websites/Apps pills, search, clear, dialog
function setupControls() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  function showView(name) {
    state.view = name;
    tabs.forEach((t) => {
      const on = t.dataset.view === name;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      document.getElementById("view-" + t.dataset.view).hidden = !on;
    });
  }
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

  const pills = [...document.querySelectorAll(".pills button")];
  pills.forEach((b) =>
    b.addEventListener("click", () => {
      state.kind = b.dataset.kind;
      pills.forEach((x) => x.setAttribute("aria-pressed", x === b));
      render();
    }),
  );

  const search = document.querySelector("#search");
  search.addEventListener("input", () => {
    state.query = search.value;
    render();
  });

  document.querySelector("#clear").addEventListener("click", () => {
    Object.assign(state, {
      kind: "All",
      type: null,
      sort: "default",
      query: "",
    });
    search.value = "";
    pills.forEach((x) =>
      x.setAttribute("aria-pressed", x.dataset.kind === "All"),
    );
    render();
  });

  const dlg = document.querySelector("#dialog");
  document.querySelector("#close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
  });
}

// 11. START: wait for the data, then draw the page
async function init() {
  const status = document.querySelector("#status");
  try {
    data = await loadData();
    status.hidden = true;
    document.querySelector("#notice").hidden = !(data.meta && data.meta.sample);
    document.querySelector("#meta").textContent =
      `${data.products.length} products, ${data.heuristics.length} heuristics`;
    drawIndex();
    setupControls();
    render();
  } catch (err) {
    status.textContent =
      "The data did not load. Run this page from Live Server or GitHub Pages, not by double-clicking the file.";
    status.setAttribute("role", "alert");
    console.error(err);
  }
}
init();
