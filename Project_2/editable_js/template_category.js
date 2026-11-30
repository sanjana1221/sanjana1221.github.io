/**
 * CATEGORY VIEW
 * Group the inspections by how they ended - good for a reporter comparing groups
 */

// Turns "2026-05-17T00:00:00.000" into "May 17, 2026"
function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// Missing values are written as "------" or "N/A". Show "Not listed" instead.
function orNotListed(value) {
  return value === "------" || value === "N/A" || value === undefined
    ? "Not listed"
    : value;
}

// Counts how many safety checks in one inspection were "Out of Compliance"
function countFailedChecks(inspection) {
  return Object.values(inspection).filter(
    (value) => value === "Out of Compliance",
  ).length;
}

// Same colors as the Table View, so a result looks the same everywhere
const RESULT_PILLS = {
  "Compliant - No Health Risk": "pill-good",
  "Compliance Schedule - Completed": "pill-good",
  "Non-Compliant - Violations Observed": "pill-warn",
  "Compliance Schedule - Outstanding": "pill-warn",
  "Critical Violations observed": "pill-bad",
  "Facility Closed": "pill-bad",
  "Facility Reopened": "pill-info",
  "Not listed": "pill-muted",
};

function resultPillClass(result) {
  return RESULT_PILLS[result] || "pill-muted";
}

// The data spells some places two ways ("DISTRICT HTS", "Riverdale"). Make them match.
function cleanPlace(city) {
  return orNotListed(city)
    .toUpperCase()
    .replace(/\bHTS\b/, "HEIGHTS");
}

// Stops text the person typed from being read as HTML when we show it back
function escapeHTML(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// "1 inspection" or "42 inspections"
function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

// ---------- The groups ----------

// All the inspections on the page, so the search box can filter them
let allInspections = [];

// Does this inspection match what was typed? Looks at the restaurant and the place.
function matchesSearch(inspection, query) {
  const text =
    `${inspection.name} ${inspection.city} ${cleanPlace(inspection.city)}`.toLowerCase();
  return text.includes(query);
}

// Builds every group from a list of inspections. totalCount is all the inspections
// (not just the matches), so "% of all" always means "of all 150".
function groupsHTMLFor(inspections, totalCount, isSearching) {
  // Group the inspections by their result
  const groups = {};
  inspections.forEach((inspection) => {
    const result = orNotListed(inspection.inspection_results);
    if (!groups[result]) {
      groups[result] = [];
    }
    groups[result].push(inspection);
  });

  // Biggest groups first. "Not listed" goes last: it is missing data, not a result.
  const sortedResults = Object.keys(groups).sort(
    (a, b) =>
      (a === "Not listed") - (b === "Not listed") ||
      groups[b].length - groups[a].length,
  );

  return sortedResults
    .map((result, index) => {
      const items = groups[result];

      // The second number: average failed checks per inspection in this group
      const totalFailed = items.reduce(
        (sum, inspection) => sum + countFailedChecks(inspection),
        0,
      );
      const averageFailed = (totalFailed / items.length).toFixed(1);

      // This group's share of all the inspections, for the bar and the text
      const percent = Math.round((items.length / totalCount) * 100);

      // Split this group's inspections by place (city), A to Z
      const places = {};
      items.forEach((inspection) => {
        const place = cleanPlace(inspection.city);
        if (!places[place]) {
          places[place] = [];
        }
        places[place].push(inspection);
      });

      const placesHTML = Object.keys(places)
        .sort((a, b) => a.localeCompare(b))
        .map((place) => {
          const placeItems = places[place];
          const itemsHTML = placeItems
            .map(
              (inspection) => `
                <li class="category-item">
                  <strong>${orNotListed(inspection.name)}</strong>
                  <span class="category-item-detail category-item-date">${formatDate(inspection.inspection_date)}</span>
                </li>
              `,
            )
            .join("");

          return `
            <section class="place-group">
              <h4 class="place-heading">
                ${place}
                <span class="place-count">${plural(placeItems.length, "inspection")}</span>
              </h4>
              <ul class="category-items">
                ${itemsHTML}
              </ul>
            </section>
          `;
        })
        .join("");

      // Normally only the biggest group starts open. While searching, every group
      // that has a match is open, so the matches are visible straight away.
      const startsOpen = isSearching || index === 0;

      // The tone class ("tone-good", "tone-warn"...) colors the stripe and the bar
      return `
        <details class="category-group ${resultPillClass(result).replace("pill-", "tone-")}"${startsOpen ? " open" : ""}>
          <summary class="category-summary">
            <h3 class="category-name">
              <span class="pill ${resultPillClass(result)}">${result}</span>
            </h3>
            <span class="category-stats">
              <span class="category-stat"><strong>${items.length}</strong> ${items.length === 1 ? "inspection" : "inspections"}</span>
              <span class="category-stat"><strong>${averageFailed}</strong> avg. failed checks</span>
              <span class="category-stat"><strong>${percent}%</strong> of all</span>
            </span>
            <span class="category-bar" aria-hidden="true">
              <span class="category-bar-fill" style="width: ${percent}%"></span>
            </span>
          </summary>
          <div class="category-places">
            ${placesHTML}
          </div>
        </details>
      `;
    })
    .join("");
}

// ---------- Search, and Expand all / Collapse all ----------
// script.js only swaps this view's HTML into the page, so the search box and the
// two buttons are wired up here, once, by listening on the whole document.

document.addEventListener("input", (event) => {
  if (!event.target.matches("#category-search")) return;

  const typed = event.target.value.trim();
  const matches = allInspections.filter((inspection) =>
    matchesSearch(inspection, typed.toLowerCase()),
  );

  // Only the groups are redrawn, so the search box keeps focus while you type
  document.querySelector("#category-groups").innerHTML = matches.length
    ? groupsHTMLFor(matches, allInspections.length, typed !== "")
    : `<p class="no-results">No inspections match "${escapeHTML(typed)}".</p>`;

  document.querySelector("#category-count").textContent =
    `Showing ${matches.length} of ${allInspections.length} inspections`;
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category-toggle]");
  if (!button) return;
  const shouldOpen = button.dataset.categoryToggle === "expand";
  document.querySelectorAll(".category-group").forEach((group) => {
    group.open = shouldOpen;
  });
});

// ---------- The view ----------

function showCategories(data) {
  // Requirements:
  // - Group data by one meaningful field (category, city, inspection result, etc.)
  // - Show how many records are in each group, plus one other number per group
  //   (an average, a highest, a lowest)
  // - Show items within each group
  // - Make the groups easy to compare, and visually distinct from their items

  allInspections = data;
  const resultCount = new Set(
    data.map((inspection) => orNotListed(inspection.inspection_results)),
  ).size;

  /*html*/
  return `
    <h2 class="view-title">Category View</h2>
    <p class="view-description">How inspections ended: ${plural(resultCount, "group")}, biggest first</p>

    <div class="table-toolbar">
      <div class="toolbar-fields">
        <div class="toolbar-field">
          <label for="category-search">Search for a restaurant or place</label>
          <input id="category-search" type="search" placeholder="e.g. Wingstop or Bowie" autocomplete="off">
        </div>
      </div>
      <p id="category-count" class="table-count" role="status" aria-live="polite">Showing ${data.length} of ${data.length} inspections</p>
    </div>

    <div class="category-toolbar">
      <span class="category-toolbar-label">Select a group to show or hide its inspections</span>
      <button type="button" class="category-toggle" data-category-toggle="expand">Expand all</button>
      <button type="button" class="category-toggle" data-category-toggle="collapse">Collapse all</button>
    </div>

    <div id="category-groups">
      ${groupsHTMLFor(data, data.length, false)}
    </div>
  `;
}

export default showCategories;
