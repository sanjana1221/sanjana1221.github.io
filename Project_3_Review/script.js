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
  page: 1, // current page of cards on Home
  picked: new Set(), // product ids chosen on the Compare page
  flowId: null,
};
const PAGE_SIZE = 6;
let data = null;
// Respect the user's "reduce motion" setting in JS animations too
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// 0. SITE NAVIGATION: one list builds both the laptop sidebar and the phone menu
const ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  compare:
    '<rect x="4" y="12" width="4" height="8" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><rect x="16" y="8" width="4" height="12" rx="1"/>',
  learn:
    '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c0 1.4 2.5 3 5.5 3s5.5-1.6 5.5-3V11"/><path d="M21.5 9v5"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  diy: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m8.5 10 1.5 1.5 3-3M8.5 16l1.5 1.5 3-3"/><path d="M15 10.5h1.5M15 16.5h1.5"/>',
};
const NAV = [
  { id: "home", label: "Home", href: "index.html" },
  { id: "compare", label: "Compare", href: "compare.html" },
  { id: "learn", label: "Learn", href: "learn.html" },
  { id: "diy", label: "Do it yourself", href: "diy.html" },
];
// Sits at the bottom of the sidebar, apart from the main pages
const NAV_BOTTOM = [{ id: "settings", label: "Settings", href: "settings.html" }];
const PAGE = document.body.dataset.page;

function fillNav(container) {
  const box = d3.select(container);
  box
    .append("a")
    .attr("class", "side-brand")
    .attr("href", "index.html")
    .html('<span class="logo" aria-hidden="true">✓</span>UX Audit');
  navList(box.append("nav").attr("aria-label", "Main"), NAV);
  navList(
    box.append("nav").attr("class", "nav-bottom").attr("aria-label", "Settings"),
    NAV_BOTTOM,
  );
  box.append("p").attr("class", "side-foot").text("Screens via Mobbin");
}

function navList(container, items) {
  const a = container
    .append("ul")
    .attr("class", "nav-list")
    .selectAll("li")
    .data(items)
    .join("li")
    .append("a")
    .attr("href", (d) => d.href)
    // aria-current tells screen readers (and the CSS) which page you're on
    .attr("aria-current", (d) => (d.id === PAGE ? "page" : null));
  a.append("svg")
    .attr("viewBox", "0 0 24 24")
    .attr("width", 20)
    .attr("height", 20)
    .attr("aria-hidden", "true")
    .html((d) => ICONS[d.id]);
  a.append("span").text((d) => d.label);
}

function buildNav() {
  fillNav("#sidebar");

  // Phone menu: a native <dialog> gives focus trapping, Escape and a backdrop for free
  const drawer = document.querySelector("#drawer");
  const btn = document.querySelector("#menu-btn");
  d3.select(drawer)
    .append("button")
    .attr("class", "drawer-close")
    .attr("aria-label", "Close menu")
    .text("✕")
    .on("click", () => drawer.close());
  fillNav(drawer);
  btn.addEventListener("click", () => {
    drawer.showModal();
    btn.setAttribute("aria-expanded", "true");
  });
  drawer.addEventListener("close", () => {
    btn.setAttribute("aria-expanded", "false");
    btn.focus();
  });
  drawer.addEventListener("click", (e) => {
    if (e.target === drawer) drawer.close(); // tap on the backdrop
  });
  // If the window grows to laptop size while the menu is open, close it
  matchMedia("(min-width: 1024px)").addEventListener("change", (e) => {
    if (e.matches && drawer.open) drawer.close();
  });
}

// 1. ASYNC LOAD: fetch returns a promise, await pauses until the file arrives
async function getJSON(url) {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error("Could not load " + url + " (" + response.status + ")");
  return response.json();
}

// Both files are requested at the same time; Promise.all waits for both
async function loadData() {
  const [audit, flows] = await Promise.all([
    getJSON("audit.json"),
    getJSON("flows.json"),
  ]);
  audit.flowData = flows;
  return audit;
}

// 2. HELPERS
// Product mark: the logo image if audit.json has one, otherwise the first letter
function drawMark(sel, cls) {
  const m = sel
    .append("span")
    // "logoFill": true in audit.json for square app-icon logos that should fill the box
    .attr(
      "class",
      (p) => cls + (p.logo ? " has-logo" : "") + (p.logoFill ? " fill" : ""),
    )
    .attr("aria-hidden", "true");
  m.filter((p) => p.logo)
    .append("img")
    .attr("src", (p) => p.logo)
    .attr("alt", "");
  m.filter((p) => !p.logo).text((p) => p.name[0]);
}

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
      state.page = 1;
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
  const media = btn.append("span").attr("class", "media");
  media
    .append("span")
    .attr("class", "badge")
    .style("--c", (p) => COLOR(avg(p)))
    .text((p) => avg(p).toFixed(1) + " avg");
  media
    .filter((p) => p.flows)
    .append("span")
    .attr("class", "flow-tag")
    .text("Flows inside");
  media
    .filter((p) => p.screenshot)
    .append("img")
    .attr("src", (p) => p.screenshot)
    .attr("alt", "");
  media
    .filter((p) => !p.screenshot)
    .append("span")
    .attr("class", "tiles")
    .selectAll("span")
    .data((p) => p.ratings)
    .join("span")
    .style("background", (r) => COLOR(r.score))
    .text((r) => r.score);
  // Below the tile: the logo (or first letter), name and type
  const body = btn.append("span").attr("class", "card-body");
  drawMark(body, "avatar");
  const txt = body.append("span").attr("class", "card-text");
  txt.append("strong").text((p) => p.name);
  txt
    .append("span")
    .attr("class", "sub")
    .text((p) => p.type);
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

  if (p.flows) {
    box
      .append("a")
      .attr("class", "to-flows")
      .attr("href", "flows.html")
      .text(`View ${p.name}'s full flows →`);
  }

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
  // Scores are visible at a glance; the written reasoning opens on demand
  const text = li.append("details");
  text.append("summary").text((d, i) => data.heuristics[i].name);
  text.append("p").text((d) => d.note || "Note coming soon.");
}

// 7. RANKING VIEW: horizontal bars of each product's average score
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

// 8b. FLOWS VIEW: one product's journeys, step by step, with findings
const SEV = {
  critical: { label: "Critical", color: COLOR(1) },
  major: { label: "Major", color: COLOR(2) },
  minor: { label: "Minor", color: COLOR(3) },
};
const allNotes = (fd) =>
  fd.flows.flatMap((f) => f.steps.flatMap((s) => s.notes));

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
  indexFindings(fd);
  const notes = allNotes(fd);
  const issues = notes.filter((n) => n.kind === "issue");
  d3.select("#flows-title").text(`${fd.product}: every flow, step by step`);
  d3.select("#flows-lede").text(
    `${fd.flows.length} flows, ${d3.sum(fd.flows, (f) => f.steps.length)} steps, ` +
      `${issues.length} issues (${issues.filter((n) => n.severity === "critical").length} critical) ` +
      `and ${notes.length - issues.length} strengths.`,
  );

  // Stacked bars: issues per heuristic, split by severity
  const levels = ["critical", "major", "minor"];
  const rows = data.heuristics.map((h) => {
    const mine = issues.filter((n) => n.heuristic === h.id);
    const counts = levels.map(
      (l) => mine.filter((n) => n.severity === l).length,
    );
    return { h, counts, total: d3.sum(counts) };
  });
  const rowH = 22,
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
  d3.select("#flow-summary").text(flow.summary || "");

  const ol = d3.select("#journey");
  ol.selectAll("*").remove();
  const li = ol
    .selectAll("li")
    .data(flow.steps)
    .join("li")
    .attr("class", "step");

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

  // Right: number, title, branch, findings
  const body = li.append("div").attr("class", "step-body");
  const head = body.append("div").attr("class", "step-head");
  head
    .append("span")
    .attr("class", "step-num")
    .attr("aria-hidden", "true")
    .text((s, i) => i + 1);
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
}

// 9. HOME: cards for the current page, plus pagination
function render() {
  const list = visibleProducts();
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * PAGE_SIZE;
  drawCards(list.slice(start, start + PAGE_SIZE));
  drawPager("#pager-bottom", pages);
  d3.selectAll(".idx").attr("aria-pressed", (d) => isActive(d));
  document.querySelector("#count").textContent =
    `${list.length} of ${data.products.length} products, sorted by ${sortLabel()}` +
    (pages > 1 ? `, page ${state.page} of ${pages}` : "");
  const filtered =
    state.kind !== "All" ||
    state.type ||
    state.query ||
    state.sort !== "default";
  document.querySelector("#clear").hidden = !filtered;
  // A dot on the filter button shows a type or sort is active, even when the panel is closed
  document
    .querySelector("#filter-btn")
    .classList.toggle("has-filters", !!state.type || state.sort !== "default");
}

function goToPage(n) {
  state.page = n;
  render();
  document.querySelector("#cards").scrollIntoView({
    behavior: REDUCED ? "auto" : "smooth",
    block: "start",
  });
}

// Prev · 1 · 2 · Next. Hidden when everything fits on one page.
function drawPager(sel, pages) {
  const nav = d3.select(sel);
  nav.selectAll("*").remove();
  nav.attr("hidden", pages > 1 ? null : true);
  if (pages < 2) return;
  const items = [
    { label: "‹", aria: "Previous page", to: state.page - 1, off: state.page === 1 },
    ...d3.range(1, pages + 1).map((n) => ({
      label: n,
      aria: `Page ${n}`,
      to: n,
      current: n === state.page,
    })),
    { label: "›", aria: "Next page", to: state.page + 1, off: state.page === pages },
  ];
  nav
    .selectAll("button")
    .data(items)
    .join("button")
    .attr("class", (d) => (typeof d.label === "number" ? "pg num" : "pg arrow"))
    .attr("aria-label", (d) => d.aria)
    .attr("aria-current", (d) => (d.current ? "page" : null))
    .property("disabled", (d) => !!d.off)
    .text((d) => d.label)
    .on("click", (e, d) => goToPage(d.to));
}

// 9b. COMPARE PAGE: pick any products, see them as a heatmap or ranking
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

// 10. CONTROLS: view tabs, Websites/Apps pills, search, clear, dialog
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

function setupHomeControls() {
  // Filter button opens and closes the Type / Heuristics / Sort panel
  const filterBtn = document.querySelector("#filter-btn");
  const panel = document.querySelector("#index");
  filterBtn.addEventListener("click", () => {
    const open = panel.hidden;
    panel.hidden = !open;
    filterBtn.setAttribute("aria-expanded", open);
  });

  const pills = [...document.querySelectorAll(".pills button")];
  pills.forEach((b) =>
    b.addEventListener("click", () => {
      state.kind = b.dataset.kind;
      state.page = 1;
      pills.forEach((x) => x.setAttribute("aria-pressed", x === b));
      render();
    }),
  );

  const search = document.querySelector("#search");
  search.addEventListener("input", () => {
    state.query = search.value;
    state.page = 1;
    render();
  });

  document.querySelector("#clear").addEventListener("click", () => {
    Object.assign(state, {
      kind: "All",
      type: null,
      sort: "default",
      query: "",
    });
    state.page = 1;
    search.value = "";
    pills.forEach((x) =>
      x.setAttribute("aria-pressed", x.dataset.kind === "All"),
    );
    render();
  });
}

function setupDialog() {
  const dlg = document.querySelector("#dialog");
  document.querySelector("#close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) dlg.close();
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

// 12. DO IT YOURSELF: a template to run your own evaluation, screen by screen
const diy = {
  template: "app", // "app" (phone frame) or "website" (browser frame)
  product: "",
  task: "",
  screens: [],
  nextId: 1,
  dirty: false, // becomes true after the first real activity; unlocks Export
};
const ICON = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const svgIcon = (name, size = 18) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>`;

function newScreen() {
  return {
    id: diy.nextId++,
    name: "",
    base: null, // the uploaded image
    markup: null, // the drawing layer, kept separately so it can be edited again
    image: null, // base + markup combined, used for display and export
    picked: new Set(), // heuristic ids chosen for this screen
    notes: {}, // heuristic id -> text
    summary: "",
  };
}

function markDirty() {
  if (diy.dirty) return;
  diy.dirty = true;
  document.querySelector("#export-pdf").disabled = false;
  document.querySelector("#export-hint").textContent =
    "Ready to export. In the print window, choose “Save as PDF”.";
}

// Row of cards linking to the studies on this site
function drawStudies() {
  const a = d3
    .select("#studies")
    .selectAll("li")
    .data(data.products)
    .join("li")
    .append("a")
    .attr("class", "study-card")
    .attr("href", (p) => (p.flows ? "flows.html" : `index.html#p-${p.id}`));
  drawMark(a, "mini-avatar");
  const t = a.append("span").attr("class", "study-text");
  t.append("strong").text((p) => p.name);
  t.append("span")
    .attr("class", "sub")
    .text((p) => (p.flows ? "Full flow study" : `${avg(p).toFixed(1)} of 5`));
}

// Read an uploaded file, shrinking very large images so the page stays fast
const loadImg = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
async function readImage(file) {
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  const img = await loadImg(url);
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9);
}
async function addImage(s, file) {
  if (!file || !file.type.startsWith("image/")) return;
  s.base = await readImage(file);
  s.markup = null;
  s.image = s.base;
  markDirty();
  renderScreens();
}

function renderScreens() {
  const ol = d3.select("#screens");
  ol.selectAll("*").remove();
  const n = diy.screens.length;
  diy.screens.forEach((s, i) => {
    const li = ol.append("li").attr("class", "step diy-step");

    // Left: the screenshot frame
    const frame = li
      .append("div")
      .attr("class", "phone frame" + (diy.template === "website" ? " web" : ""));
    const file = frame
      .append("input")
      .attr("type", "file")
      .attr("accept", "image/*")
      .attr("class", "sr-only")
      .attr("tabindex", -1)
      .attr("aria-hidden", "true")
      .on("change", (e) => addImage(s, e.target.files[0]));
    const pick = () => file.node().click();
    // Drag a screenshot onto the frame as another way in
    frame
      .on("dragover", (e) => {
        e.preventDefault();
        frame.classed("drop", true);
      })
      .on("dragleave", () => frame.classed("drop", false))
      .on("drop", (e) => {
        e.preventDefault();
        frame.classed("drop", false);
        addImage(s, e.dataTransfer.files[0]);
      });
    if (s.image) {
      frame
        .append("img")
        .attr("src", s.image)
        .attr("alt", `Screenshot for screen ${i + 1}${s.name ? ": " + s.name : ""}`);
      const act = frame.append("div").attr("class", "frame-actions");
      act
        .append("button")
        .attr("class", "icon-btn round")
        .attr("aria-label", `Mark up screenshot for screen ${i + 1}`)
        .attr("title", "Mark up")
        .html(svgIcon("pen"))
        .on("click", () => openEditor(s, i));
      act
        .append("button")
        .attr("class", "icon-btn round")
        .attr("aria-label", `Replace screenshot for screen ${i + 1}`)
        .attr("title", "Replace")
        .html(svgIcon("swap"))
        .on("click", pick);
    } else {
      frame
        .append("button")
        .attr("class", "add-shot")
        .attr("aria-label", `Add a screenshot for screen ${i + 1}`)
        .html(`<span class="plus">${svgIcon("plus", 26)}</span><span>Add screenshot</span>`)
        .on("click", pick);
    }

    // Right: title, heuristic boxes, entries, notes
    const body = li.append("div").attr("class", "step-body");
    const head = body.append("div").attr("class", "step-head");
    head.append("span").attr("class", "step-num").attr("aria-hidden", "true").text(i + 1);
    head.append("h3").text(`Screen ${i + 1}`);
    if (n > 1)
      head
        .append("button")
        .attr("class", "icon-btn remove-screen")
        .attr("aria-label", `Remove screen ${i + 1}`)
        .attr("title", "Remove screen")
        .html(svgIcon("trash"))
        .on("click", () => {
          if (!confirm(`Remove screen ${i + 1} and everything on it?`)) return;
          diy.screens = diy.screens.filter((x) => x !== s);
          renderScreens();
        });

    const nameLbl = body.append("label").attr("class", "screen-name");
    nameLbl.append("span").attr("class", "sr-only").text(`Name of screen ${i + 1}`);
    nameLbl
      .append("input")
      .attr("type", "text")
      .attr("placeholder", "What is this screen? e.g. Payment page")
      .property("value", s.name)
      .on("input", (e) => {
        s.name = e.target.value;
        markDirty();
      });

    body
      .append("p")
      .attr("class", "diy-label")
      .attr("id", `hl-${s.id}`)
      .text("Pick the heuristics this screen breaks (or does well):");
    const boxes = body
      .append("div")
      .attr("class", "h-boxes")
      .attr("role", "group")
      .attr("aria-labelledby", `hl-${s.id}`);
    const box = boxes
      .selectAll("button")
      .data(data.heuristics)
      .join("button")
      .attr("class", "h-box")
      .attr("id", (h) => `hb-${s.id}-${h.id}`)
      .attr("aria-pressed", (h) => s.picked.has(h.id))
      .attr("aria-label", (h) => `H${h.id} ${h.name}`)
      .on("click", (e, h) => toggleHeuristic(s, h));
    box.append("span").attr("aria-hidden", "true").text((h) => "H" + h.id);
    box.append("span").attr("class", "h-tip").attr("aria-hidden", "true").text((h) => h.name);

    // One entry per chosen heuristic, in heuristic order
    const chosen = data.heuristics.filter((h) => s.picked.has(h.id));
    const entry = body
      .append("div")
      .attr("class", "h-entries")
      .selectAll("div")
      .data(chosen)
      .join("div")
      .attr("class", "h-entry");
    const eh = entry.append("div").attr("class", "h-entry-head");
    eh.append("h4").attr("id", (h) => `eh-${s.id}-${h.id}`).text((h) => `H${h.id} · ${h.name}`);
    eh.append("button")
      .attr("class", "icon-btn")
      .attr("aria-label", (h) => `Remove H${h.id} ${h.name} from screen ${i + 1}`)
      .html(svgIcon("x", 16))
      .on("click", (e, h) => toggleHeuristic(s, h));
    entry
      .append("textarea")
      .attr("id", (h) => `note-${s.id}-${h.id}`)
      .attr("rows", 4)
      .attr("aria-labelledby", (h) => `eh-${s.id}-${h.id}`)
      .attr("placeholder", "What's the issue (or what works well)? How would you fix it?")
      .property("value", (h) => s.notes[h.id] || "")
      .on("input", (e, h) => {
        s.notes[h.id] = e.target.value;
        markDirty();
      });

    const sum = body.append("label").attr("class", "summary");
    sum.append("span").text("Notes for this screen");
    sum
      .append("textarea")
      .attr("rows", 8)
      .attr("placeholder", "Write your overall observations for this screen…")
      .property("value", s.summary)
      .on("input", (e) => {
        s.summary = e.target.value;
        markDirty();
      });
  });
}

function toggleHeuristic(s, h) {
  if (s.picked.has(h.id)) {
    const text = (s.notes[h.id] || "").trim();
    if (text && !confirm(`Remove H${h.id} ${h.name} and its notes?`)) return;
    s.picked.delete(h.id);
    delete s.notes[h.id];
    renderScreens();
    document.querySelector(`#hb-${s.id}-${h.id}`).focus();
  } else {
    s.picked.add(h.id);
    markDirty();
    renderScreens();
    document.querySelector(`#note-${s.id}-${h.id}`).focus(); // start typing straight away
  }
}

// Markup editor: draws on a separate layer above the screenshot
const ed = {
  screen: null,
  tool: "pen",
  color: "#e4572e",
  size: 6,
  undo: [],
  drawing: false,
  last: null,
  changed: false,
};
const SWATCHES = [
  { name: "Red", c: "#e4572e" },
  { name: "Orange", c: "#f08a24" },
  { name: "Yellow", c: "#f3c623" },
  { name: "Green", c: "#2fa37a" },
  { name: "Blue", c: "#2f5bff" },
  { name: "Black", c: "#111113" },
];

async function openEditor(s, i) {
  ed.screen = s;
  ed.undo = [];
  ed.changed = false;
  const base = document.querySelector("#ed-base");
  const draw = document.querySelector("#ed-draw");
  const img = await loadImg(s.base);
  [base, draw].forEach((c) => {
    c.width = img.width;
    c.height = img.height;
  });
  base.getContext("2d").drawImage(img, 0, 0);
  const ctx = draw.getContext("2d");
  ctx.clearRect(0, 0, draw.width, draw.height);
  if (s.markup) ctx.drawImage(await loadImg(s.markup), 0, 0);
  document.querySelector("#ed-title").textContent = `Mark up screen ${i + 1}`;
  updateUndo();
  document.querySelector("#editor").showModal();
}

function updateUndo() {
  document.querySelector("#ed-undo").disabled = ed.undo.length === 0;
}
function snapshot() {
  const draw = document.querySelector("#ed-draw");
  ed.undo.push(draw.getContext("2d").getImageData(0, 0, draw.width, draw.height));
  if (ed.undo.length > 30) ed.undo.shift();
  ed.changed = true;
  updateUndo();
}
function setTool(tool) {
  ed.tool = tool;
  d3.selectAll(".ed-btn[data-tool]").attr("aria-pressed", function () {
    return this.dataset.tool === tool;
  });
}
function setColor(c) {
  ed.color = c;
  setTool("pen");
  d3.selectAll("#swatches button.swatch").attr("aria-pressed", (d) => d.c === c);
  d3.select("#swatches .custom").classed("on", !SWATCHES.some((d) => d.c === c));
}

function setupEditor() {
  const dlg = document.querySelector("#editor");
  const draw = document.querySelector("#ed-draw");
  const ctx = draw.getContext("2d");

  // Colour swatches plus a custom colour picker
  const sw = d3.select("#swatches");
  sw.selectAll("button")
    .data(SWATCHES)
    .join("button")
    .attr("class", "swatch")
    .attr("aria-label", (d) => d.name)
    .attr("aria-pressed", (d) => d.c === ed.color)
    .style("--sw", (d) => d.c)
    .on("click", (e, d) => setColor(d.c));
  const custom = sw.append("label").attr("class", "swatch custom").attr("title", "Custom colour");
  custom.append("span").attr("class", "sr-only").text("Custom colour");
  custom
    .append("input")
    .attr("type", "color")
    .property("value", "#8e44ad")
    .on("input", (e) => setColor(e.target.value));

  d3.selectAll(".ed-btn[data-tool]").on("click", function () {
    setTool(this.dataset.tool);
  });
  document.querySelector("#ed-size").addEventListener("input", (e) => {
    ed.size = +e.target.value;
  });

  // Drawing with mouse, pen or touch (pointer events cover all three)
  const pos = (e) => {
    const r = draw.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * draw.width) / r.width,
      y: ((e.clientY - r.top) * draw.height) / r.height,
      k: draw.width / r.width, // so line width looks the same at any zoom
    };
  };
  const stroke = (a, b) => {
    ctx.globalCompositeOperation =
      ed.tool === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = ed.color;
    ctx.lineWidth = (ed.tool === "eraser" ? ed.size * 3 : ed.size) * b.k;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };
  draw.addEventListener("pointerdown", (e) => {
    snapshot();
    ed.drawing = true;
    draw.setPointerCapture(e.pointerId);
    ed.last = pos(e);
    stroke(ed.last, ed.last);
  });
  draw.addEventListener("pointermove", (e) => {
    if (!ed.drawing) return;
    const p = pos(e);
    stroke(ed.last, p);
    ed.last = p;
  });
  const end = () => (ed.drawing = false);
  draw.addEventListener("pointerup", end);
  draw.addEventListener("pointercancel", end);

  const undo = () => {
    if (!ed.undo.length) return;
    ctx.putImageData(ed.undo.pop(), 0, 0);
    updateUndo();
  };
  document.querySelector("#ed-undo").addEventListener("click", undo);
  dlg.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo();
    }
  });
  document.querySelector("#ed-clear").addEventListener("click", () => {
    snapshot();
    ctx.clearRect(0, 0, draw.width, draw.height);
  });

  const leave = () => {
    if (ed.changed && !confirm("Discard your markup changes?")) return;
    dlg.close();
  };
  document.querySelector("#ed-cancel").addEventListener("click", leave);
  document.querySelector("#ed-close").addEventListener("click", leave);
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault(); // Escape asks before throwing work away
    leave();
  });

  // Save: keep the drawing layer, and combine it with the screenshot for display
  document.querySelector("#ed-save").addEventListener("click", () => {
    const s = ed.screen;
    const base = document.querySelector("#ed-base");
    s.markup = draw.toDataURL("image/png");
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const cc = c.getContext("2d");
    cc.drawImage(base, 0, 0);
    cc.drawImage(draw, 0, 0);
    s.image = c.toDataURL("image/jpeg", 0.9);
    dlg.close();
    markDirty();
    renderScreens();
  });
}

// PDF export: build a clean printable report, then open the print window ("Save as PDF")
function buildReport() {
  const r = d3.select("#print-report");
  r.selectAll("*").remove();
  r.append("h1").text(`Heuristic evaluation${diy.product ? ": " + diy.product : ""}`);
  const meta = [
    diy.task && `Task: ${diy.task}`,
    `Template: ${diy.template === "app" ? "App" : "Website"}`,
    `Date: ${new Date().toLocaleDateString()}`,
  ].filter(Boolean);
  r.append("p").attr("class", "pr-meta").text(meta.join("  ·  "));
  diy.screens.forEach((s, i) => {
    const sec = r.append("section").attr("class", "pr-screen");
    sec.append("h2").text(`Screen ${i + 1}${s.name ? ": " + s.name : ""}`);
    if (s.image) sec.append("img").attr("src", s.image).attr("alt", "");
    data.heuristics
      .filter((h) => s.picked.has(h.id))
      .forEach((h) => {
        sec.append("h3").text(`H${h.id} · ${h.name}`);
        sec.append("p").text(s.notes[h.id] || "No notes written.");
      });
    if (s.summary.trim()) {
      sec.append("h3").text("Notes for this screen");
      sec.append("p").text(s.summary);
    }
  });
  r.append("p")
    .attr("class", "pr-foot")
    .text("Made with UX Audit. Heuristics by Jakob Nielsen, Nielsen Norman Group.");
}

function setupDiy() {
  const tpl = [...document.querySelectorAll(".tpl")];
  tpl.forEach((b) =>
    b.addEventListener("click", () => {
      diy.template = b.dataset.template;
      tpl.forEach((x) => x.setAttribute("aria-pressed", x === b));
      renderScreens();
    }),
  );
  ["product", "task"].forEach((k) =>
    document.querySelector(`#diy-${k}`).addEventListener("input", (e) => {
      diy[k] = e.target.value;
      markDirty();
    }),
  );
  document.querySelector("#add-screen").addEventListener("click", () => {
    diy.screens.push(newScreen());
    markDirty();
    renderScreens();
    document.querySelector(".diy-step:last-child .add-shot").focus();
  });
  document.querySelector("#export-pdf").addEventListener("click", () => {
    buildReport();
    window.print();
  });
  // Nothing is saved on the server, so warn before leaving with work on the page
  window.addEventListener("beforeunload", (e) => {
    if (diy.dirty) e.preventDefault();
  });
  diy.screens.push(newScreen());
}

// 11. START: build the navigation, then load only what this page needs
async function init() {
  buildNav();
  if (["learn", "settings"].includes(PAGE)) return; // text-only pages, no data needed
  const status = document.querySelector("#status");
  try {
    data = await loadData();
    status.hidden = true;
    if (PAGE === "home") {
      drawLegend();
      drawIndex();
      setupHomeControls();
      setupDialog();
      render();
      // Links like index.html#p-3 (from Do it yourself) open that product's notes
      const m = location.hash.match(/^#p-(\d+)$/);
      const linked = m && data.products.find((p) => p.id === +m[1]);
      if (linked) openDetail(linked);
    }
    if (PAGE === "diy") {
      drawStudies();
      setupDiy();
      setupEditor();
      renderScreens();
    }
    if (PAGE === "compare") {
      state.view = "heatmap";
      drawLegend();
      // Start with the top three so the page never opens empty
      sortProducts(data.products, "high")
        .slice(0, 3)
        .forEach((p) => state.picked.add(p.id));
      drawChips();
      setupCompareControls();
      setupTabs();
      setupDialog();
      renderCompare();
    }
    if (PAGE === "flows") {
      drawFlowsHeader();
      drawJourney();
    }
  } catch (err) {
    status.textContent =
      "The data did not load. Run this page from Live Server or GitHub Pages, not by double-clicking the file.";
    status.setAttribute("role", "alert");
    console.error(err);
  }
}
init();
