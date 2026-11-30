/**
 * TABLE VIEW
 * Scan, search and filter every inspection - good for a health inspector planning visits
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

// ---------- Pill colors (used in the table rows) ----------

// Which colored pill goes with each inspection result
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

// 0 failed checks is green, 1-2 is amber, 3 or more is red
function failedPillClass(count) {
  if (count === 0) return "pill-good";
  if (count <= 2) return "pill-warn";
  return "pill-bad";
}

// ---------- One table row ----------

function rowHTML(inspection) {
  const result = orNotListed(inspection.inspection_results);
  const failed = countFailedChecks(inspection);
  return `
    <tr>
      <td class="cell-name">${orNotListed(inspection.name)}</td>
      <td>${orNotListed(inspection.category)}</td>
      <td>${orNotListed(inspection.address_line_1)}, ${orNotListed(inspection.city)}</td>
      <td class="cell-date">${formatDate(inspection.inspection_date)}</td>
      <td><span class="pill ${resultPillClass(result)}">${result}</span></td>
      <td class="cell-number"><span class="pill ${failedPillClass(failed)}">${failed}</span></td>
    </tr>
  `;
}

// ---------- Filtering ----------
// script.js only swaps this view's HTML into the page, so the filter controls
// are wired up here, once, by listening on the whole document.

let allInspections = [];
const filters = { search: "", type: "all", results: new Set() };

function matchesFilters(inspection) {
  const text =
    `${inspection.name} ${inspection.address_line_1} ${inspection.city}`.toLowerCase();
  const matchesSearch = text.includes(filters.search.toLowerCase());
  const matchesType =
    filters.type === "all" || orNotListed(inspection.category) === filters.type;
  const matchesResult =
    filters.results.size === 0 ||
    filters.results.has(orNotListed(inspection.inspection_results));
  return matchesSearch && matchesType && matchesResult;
}

function hasActiveFilters() {
  return (
    filters.search.trim() !== "" ||
    filters.type !== "all" ||
    filters.results.size > 0
  );
}

// Redraw only the rows, the count and the chips, so the search box keeps focus
function applyFilters() {
  const tbody = document.querySelector("#table-body");
  if (!tbody) return; // the table view isn't on the page

  const shown = allInspections.filter(matchesFilters);
  tbody.innerHTML = shown.length
    ? shown.map(rowHTML).join("")
    : `<tr><td colspan="6" class="no-results">No inspections match these filters.</td></tr>`;

  document.querySelector("#table-count").textContent =
    `Showing ${shown.length} of ${allInspections.length} inspections`;

  // "All" is lit when no result is picked; otherwise each picked chip is lit
  document.querySelectorAll(".result-chip").forEach((chip) => {
    const isAll = chip.dataset.result === "all";
    const isActive = isAll
      ? filters.results.size === 0
      : filters.results.has(chip.dataset.result);
    chip.classList.toggle("active", isActive);
    chip.setAttribute("aria-pressed", String(isActive));
  });

  // The clear button only shows while a filter is applied
  document.querySelector("#table-clear").hidden = !hasActiveFilters();
}

document.addEventListener("input", (event) => {
  if (event.target.matches("#table-search")) {
    filters.search = event.target.value;
    applyFilters();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.matches("#table-type")) {
    filters.type = event.target.value;
    applyFilters();
  }
});

document.addEventListener("click", (event) => {
  const chip = event.target.closest(".result-chip");
  if (chip) {
    const result = chip.dataset.result;
    if (result === "all") {
      filters.results.clear();
    } else if (filters.results.has(result)) {
      filters.results.delete(result); // click again to turn it off
    } else {
      filters.results.add(result); // pick as many as you like
    }
    applyFilters();
    return;
  }

  if (event.target.closest("#table-clear")) {
    filters.search = "";
    filters.type = "all";
    filters.results.clear();
    document.querySelector("#table-search").value = "";
    document.querySelector("#table-type").value = "all";
    applyFilters();
    // The button just disappeared, so put the cursor back in the search box
    document.querySelector("#table-search").focus();
  }
});

// ---------- The view ----------

function showTable(data) {
  allInspections = data;
  filters.search = "";
  filters.type = "all";
  filters.results.clear();

  // Count the inspections for each result, for the filter chips
  const resultCounts = {};
  data.forEach((inspection) => {
    const result = orNotListed(inspection.inspection_results);
    resultCounts[result] = (resultCounts[result] || 0) + 1;
  });
  const resultsByCount = Object.keys(resultCounts).sort(
    (a, b) => resultCounts[b] - resultCounts[a],
  );

  // The chips at the top are neutral on purpose: the colors belong to the table
  const chipsHTML = [
    `<button type="button" class="result-chip active" data-result="all" aria-pressed="true">All (${data.length})</button>`,
    ...resultsByCount.map(
      (result) =>
        `<button type="button" class="result-chip" data-result="${result}" aria-pressed="false">${result} (${resultCounts[result]})</button>`,
    ),
  ].join("");

  // Every type of business, A to Z, for the dropdown
  const types = [...new Set(data.map((i) => orNotListed(i.category)))].sort();
  const typeOptions = types
    .map((type) => `<option value="${type}">${type}</option>`)
    .join("");

  return `
    <h2 class="view-title">Table View</h2>
    <p class="view-description">Search and filter every inspection to find what you need</p>

    <div class="table-toolbar">
      <div class="toolbar-fields">
        <div class="toolbar-field">
          <label for="table-search">Search name or address</label>
          <input id="table-search" type="search" placeholder="e.g. Wingstop or Laurel" autocomplete="off">
        </div>
        <div class="toolbar-field">
          <label for="table-type">Type of business</label>
          <select id="table-type">
            <option value="all">All types</option>
            ${typeOptions}
          </select>
        </div>
      </div>
      <div class="toolbar-field">
        <span id="chip-label" class="toolbar-label">Inspection result <span class="toolbar-hint">(pick one or more)</span></span>
        <div class="chip-row" role="group" aria-labelledby="chip-label">
          ${chipsHTML}
          <button type="button" id="table-clear" class="clear-button" hidden>
            <svg class="clear-icon" aria-hidden="true" viewBox="0 0 14 14" fill="none">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
            </svg>
            Clear filters
          </button>
        </div>
      </div>
      <p id="table-count" class="table-count" role="status" aria-live="polite">Showing ${data.length} of ${data.length} inspections</p>
    </div>

    <div class="table-scroll">
      <table class="inspection-table">
        <caption>Food safety inspections in Prince George's County</caption>
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Type</th>
            <th scope="col">Address</th>
            <th scope="col">Inspected</th>
            <th scope="col">Result</th>
            <th scope="col">Failed checks</th>
          </tr>
        </thead>
        <tbody id="table-body">
          ${data.map(rowHTML).join("")}
        </tbody>
      </table>
    </div>
  `;
}

export default showTable;
