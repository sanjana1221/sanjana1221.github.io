// shared.js: code every page needs. Loaded first, before the page's own file.
// - Colours, app state and constants
// - The sidebar and phone menu
// - Saved case studies (localStorage) and saved evaluations (IndexedDB)
// - Loading the JSON data (async/await)
// - Product helpers and the product cards (used by Home and Saved)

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
  page: 1, // current page of cards on Home
  picked: new Set(), // product ids chosen on the Compare page
  flowId: null,
};
const PAGE_SIZE = 6;
let data = null;
// Respect the user's "reduce motion" setting in JS animations too
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// SITE NAVIGATION: one list builds both the laptop sidebar and the phone menu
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
// "soon": planned for later, so it isn't a link: it shows a "Coming soon" pill instead
const NAV_BOTTOM = [{ id: "settings", label: "Settings", soon: true }];
const SOON_TEXT = "Coming soon · Not part of this project";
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
  const li = container
    .append("ul")
    .attr("class", "nav-list")
    .selectAll("li")
    .data(items)
    .join("li");
  // Real pages are links; "soon" items are a plain focusable label with a pill
  const a = li
    .filter((d) => !d.soon)
    .append("a")
    .attr("href", (d) => d.href)
    // aria-current tells screen readers (and the CSS) which page you're on
    .attr("aria-current", (d) => (d.id === PAGE ? "page" : null));
  const soon = li
    .filter((d) => d.soon)
    .append("span")
    .attr("class", "nav-soon soon")
    .attr("tabindex", 0)
    .attr("aria-label", (d) => `${d.label}: ${SOON_TEXT}`);
  for (const item of [a, soon]) {
    item
      .append("svg")
      .attr("viewBox", "0 0 24 24")
      .attr("width", 20)
      .attr("height", 20)
      .attr("aria-hidden", "true")
      .html((d) => ICONS[d.id]);
    item.append("span").attr("aria-hidden", (d) => (d.soon ? "true" : null)).text((d) => d.label);
  }
  soon.append("span").attr("class", "soon-tip").attr("aria-hidden", "true").text(SOON_TEXT);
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

// SAVED CASE STUDIES: remembered in this browser (localStorage), Airbnb and Resy saved by default
const SAVED_KEY = "uxaudit-saved";
const DEFAULT_SAVED = [1, 7]; // Airbnb, Resy
function getSaved() {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    return new Set(raw ? JSON.parse(raw) : DEFAULT_SAVED);
  } catch {
    return new Set(DEFAULT_SAVED); // storage blocked (e.g. private mode): fall back
  }
}
function setSaved(set) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify([...set]));
  } catch {
    /* storage unavailable: the change lasts until the page reloads */
  }
}
let saved = getSaved();
function toggleSaved(id) {
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  setSaved(saved);
  updateSavedBadge();
}
// Small count on the bookmark icon in the header
function updateSavedBadge() {
  const n = saved.size;
  document.querySelectorAll(".saved-link").forEach((a) => {
    a.setAttribute("aria-label", `Saved case studies, ${n} saved`);
    const c = a.querySelector(".saved-count");
    c.textContent = n || "";
    c.hidden = n === 0;
  });
}

// MY EVALUATIONS: stored on this device in IndexedDB, wrapped in promises for async/await
let dbPromise = null;
function openDB() {
  if (!dbPromise)
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open("uxaudit", 1);
      req.onupgradeneeded = () =>
        req.result.createObjectStore("evals", { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  return dbPromise;
}
async function evalStore(mode, action) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("evals", mode);
    const req = action(tx.objectStore("evals"));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}
const evalsAll = () => evalStore("readonly", (st) => st.getAll());
const evalGet = (id) => evalStore("readonly", (st) => st.get(id));
const evalPut = (rec) => evalStore("readwrite", (st) => st.put(rec));
const evalDelete = (id) => evalStore("readwrite", (st) => st.delete(id));
const evalClearAll = () => evalStore("readwrite", (st) => st.clear());
const newEvalId = () =>
  "ev-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// LOADING THE DATA (async/await): fetch returns a promise, await pauses until the file arrives
async function getJSON(url) {
  // "no-cache" makes the browser check for a newer copy every time, so data updates show up right away
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok)
    throw new Error("Could not load " + url + " (" + response.status + ")");
  return response.json();
}

// Which product's flows the flows page shows: flows.html?p=airbnb loads flows-airbnb.json
const FLOW_SLUG =
  new URLSearchParams(location.search).get("p")?.toLowerCase().replace(/[^a-z0-9-]/g, "") ||
  "resy";
const flowSlug = (p) => p.flows.replace(/^flows-/, "").replace(/\.json$/, "");
const flowsHref = (p) => `flows.html?p=${flowSlug(p)}`;
// Every product opens its flows page (products without flows yet show a friendly message there)
const productHref = (p) =>
  p.flows ? flowsHref(p) : `flows.html?p=${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

// The audit and (on the flows page) that product's flows are requested at the
// same time; Promise.all waits for both
async function loadData() {
  const [audit, flows] = await Promise.all([
    getJSON("audit.json"),
    PAGE === "flows" ? getJSON(`flows-${FLOW_SLUG}.json`) : null,
  ]);
  audit.flowData = flows;
  return audit;
}

// PRODUCT HELPERS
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

// PRODUCT CARDS: one card per product, used on Home and Saved
function drawCards(list) {
  const ul = d3.select("#cards");
  ul.selectAll("*").remove();
  if (!list.length) {
    ul.append("li")
      .attr("class", "empty")
      .text("No products match. Clear a filter to see more.");
    return;
  }
  // Score pill in the top-left corner; the dot uses the same colours as the heatmap.
  // Normally it shows the average. When the cards are sorted by one heuristic,
  // it shows that heuristic's score instead, so you can see why the order changed.
  const k = state.sort.startsWith("h:")
    ? data.heuristics.findIndex((h) => h.id === +state.sort.slice(2))
    : -1;
  const pill = (p) =>
    k < 0
      ? { score: avg(p), text: `${d3.format(".1f")(avg(p))} / 5 avg` }
      : {
          score: p.ratings[k].score,
          text: `H${data.heuristics[k].id} score: ${p.ratings[k].score} / 5`,
        };
  const li = ul.selectAll("li").data(list).join("li").attr("class", "card-li");
  // The whole card links to the product's flows page
  const btn = li
    .append("a")
    .attr("class", "card")
    .attr("href", productHref)
    .attr(
      "aria-label",
      (p) =>
        k < 0
          ? `${p.name}, ${p.type}, average score ${d3.format(".1f")(avg(p))} out of 5. View flows`
          : `${p.name}, ${p.type}, ${data.heuristics[k].name} score ${p.ratings[k].score} out of 5. View flows`,
    );
  const media = btn.append("span").attr("class", "media");
  media
    .filter((p) => p.screenshot)
    .append("img")
    .attr("src", (p) => p.screenshot)
    .attr("alt", "")
    // "device": "desktop" in audit.json for wide website screenshots
    .classed("wide", (p) => p.device === "desktop");
  media
    .filter((p) => !p.screenshot)
    .append("span")
    .attr("class", "media-empty")
    .text("Screenshot coming soon");
  // The score pill described above
  media
    .append("span")
    .attr("class", "badge")
    .style("--c", (p) => COLOR(pill(p).score))
    .text((p) => pill(p).text);
  // Below the tile: the logo (or first letter), name and type
  const body = btn.append("span").attr("class", "card-body");
  drawMark(body, "avatar");
  const txt = body.append("span").attr("class", "card-text");
  txt.append("strong").text((p) => p.name);
  txt
    .append("span")
    .attr("class", "sub")
    .text((p) => p.type);

  // Save icon on the right of the name area. It's a separate button
  // (a button can't sit inside the card button), positioned over the card.
  li.append("button")
    .attr("class", "card-save")
    .on("click", (e, p) => {
      toggleSaved(p.id);
      if (PAGE === "saved") drawSavedPage();
      else paintCardSaves();
    });
  paintCardSaves();
}

const BOOKMARK = (on) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`;
function paintCardSaves() {
  d3.selectAll(".card-save")
    .attr("aria-pressed", (p) => saved.has(p.id))
    .attr("aria-label", (p) =>
      saved.has(p.id) ? `Remove ${p.name} from saved` : `Save ${p.name}`,
    )
    .attr("title", (p) => (saved.has(p.id) ? "Saved" : "Save"))
    .html((p) => BOOKMARK(saved.has(p.id)));
}
