// home.js: the Home page (index.html).
// - Filters: Websites / Apps pills, search, and the filter panel (type, heuristic, sort)
// - The product cards for the current page, plus page numbers at the bottom
// Uses from shared.js: state, data, sortProducts, drawCards, SORTS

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

// INDEX: the big-type browse links at the top (type, heuristics, sort)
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

// HOME: cards for the current page, plus pagination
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
