function orNotListed(value) {
  return value === "------" || value === "N/A" || value === undefined
    ? "Not listed"
    : value;
}
function countBy(data, field) {
  const counts = {};
  data.forEach((item) => {
    const key = orNotListed(item[field]);
    counts[key] = (counts[key] || 0) + 1;
  });
  return counts;
}

function largest(counts) {
  return Object.keys(counts).reduce((best, label) =>
    counts[label] > counts[best] ? label : best,
  );
}

// The labels sorted from the biggest count to the smallest, so both charts and
// both tables read the same way (the Category View is ordered like this too)
function sortedLabels(counts) {
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
}

function percent(count, total) {
  return Math.round((count / total) * 100);
}

function plural(count, word) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function escapeHTML(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// The same colors the Table View and Category View use for each result,
// so a color means the same thing in all three views.
// Color is never the only clue: every slice is also named in the legend and the table.
const RESULT_COLORS = {
  "Compliant - No Health Risk": "#3a9d6e",
  "Compliance Schedule - Completed": "#7cc3a0",
  "Non-Compliant - Violations Observed": "#d99a2b",
  "Compliance Schedule - Outstanding": "#f0c36a",
  "Critical Violations observed": "#d9535f",
  "Facility Closed": "#a63341",
  "Facility Reopened": "#4a8ad8",
  "Not listed": "#9aa5b4",
};

function colorForResult(label) {
  return RESULT_COLORS[label] || "#9aa5b4";
}

// A data table with the same numbers as a chart, for people who can't see
// the chart (or who just prefer exact numbers)
function dataTableHTML(counts, labels, total, firstColumn, summaryText, kind) {
  const rows = labels
    .map(
      (label) => `
          <tr>
            <th scope="row"><button type="button" class="chart-pick" data-kind="${kind}" data-key="${escapeHTML(label)}" aria-pressed="false">${escapeHTML(label)}</button></th>
            <td>${counts[label]}</td>
            <td>${percent(counts[label], total)}%</td>
          </tr>`,
    )
    .join("");

  /*html*/
  return `
        <details class="chart-data">
          <summary>${summaryText}</summary>
          <table class="chart-table">
            <caption class="visually-hidden">${firstColumn} and their number of inspections</caption>
            <thead>
              <tr>
                <th scope="col">${firstColumn}</th>
                <th scope="col">Inspections</th>
                <th scope="col">Share</th>
              </tr>
            </thead>
            <tbody>${rows}
            </tbody>
          </table>
        </details>`;
}

const STATUS_DEFAULT =
  "Nothing highlighted. Hover over a bar or a slice to see how the two charts connect.";

function showCharts(data) {
  // The text alternative for each chart, worked out from the data
  const typeCounts = countBy(data, "category");
  const topType = largest(typeCounts);
  const typeLabels = sortedLabels(typeCounts);
  const resultCounts = countBy(data, "inspection_results");
  const topResult = largest(resultCounts);
  const resultLabels = sortedLabels(resultCounts);
  const total = data.length;

  const typeSummary = `${topType} had the most inspections: ${typeCounts[topType]} of ${total}.`;
  const resultSummary = `The most common inspection result was "${topResult}": ${resultCounts[topResult]} of ${total} inspections.`;

  // Our own legend (a grid, so the 8 results sit in 2 rows instead of wrapping into 5)
  const legendHTML = resultLabels
    .map(
      (label) => `
                            <li class="chart-legend-item" data-key="${escapeHTML(label)}">
                                <span class="chart-legend-swatch" style="background: ${colorForResult(label)}"></span>
                                <span class="chart-legend-name">${escapeHTML(label)}</span>
                                <span class="chart-legend-number">${resultCounts[label]} (${percent(resultCounts[label], total)}%)</span>
                            </li>`,
    )
    .join("");

  // The bar chart gets taller with each type of business, so every label stays readable
  const barHeight = typeLabels.length * 30 + 90;

  /*html*/
  return `
                <h2 class="view-title"> Charts View</h2>
                <p class="view-description">Patterns in the data at a glance</p>

                <dl class="chart-facts">
                    <div class="chart-fact">
                        <dt>Inspections</dt>
                        <dd>${total}</dd>
                    </div>
                    <div class="chart-fact">
                        <dt>Types of business</dt>
                        <dd>${typeLabels.length}</dd>
                    </div>
                    <div class="chart-fact">
                        <dt>Most common result</dt>
                        <dd>${escapeHTML(topResult)}</dd>
                    </div>
                </dl>

                <p class="chart-intro">
                    Both charts count the same ${total} inspections. The first shows <strong>where</strong>
                    they happened (type of business). The second shows <strong>how they ended</strong> (result).
                    Result colors match the Table and Category views.
                    <strong>Hover over (or tap) a bar or a slice</strong> to light up the matching part of the other chart.
                    Click to keep it highlighted.
                </p>

                <div class="chart-status-box">
                    <p class="chart-status" id="chart-status">${STATUS_DEFAULT}</p>
                    <button type="button" class="chart-clear" id="chart-clear" hidden>Clear highlight</button>
                </div>
                <p class="visually-hidden" id="chart-announce" aria-live="polite"></p>

                <div class="charts-grid">
                    <figure class="chart-figure">
                        <div class="chart-box" style="height: ${barHeight}px">
                            <canvas id="chart-one" role="img" aria-label="Bar chart. ${escapeHTML(typeSummary)} The numbers are in the table below the chart." aria-describedby="chart-one-summary"></canvas>
                        </div>
                        <figcaption class="chart-summary" id="chart-one-summary">${escapeHTML(typeSummary)}</figcaption>
                        ${dataTableHTML(typeCounts, typeLabels, total, "Type of business", "See these numbers as a table", "type")}
                    </figure>
                    <figure class="chart-figure">
                        <div class="chart-box chart-box-pie">
                            <canvas id="chart-two" role="img" aria-label="Pie chart. ${escapeHTML(resultSummary)} The numbers are in the table below the chart." aria-describedby="chart-two-summary"></canvas>
                        </div>
                        <ul class="chart-legend" aria-label="Inspection results: number and share">${legendHTML}
                        </ul>
                        <figcaption class="chart-summary" id="chart-two-summary">${escapeHTML(resultSummary)}</figcaption>
                        ${dataTableHTML(resultCounts, resultLabels, total, "Inspection result", "See these numbers as a table", "result")}
                    </figure>
                </div>
            `;
}

// "#d99a2b" -> "rgba(217,154,43,0.25)": a faded version of a color
function fade(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function drawCharts(data) {
  // Chart.js is loaded by a <script> tag in index.html. If it didn't load, say so instead of breaking.
  if (typeof Chart === "undefined") {
    document.querySelector(".charts-grid").innerHTML =
      '<p class="error">Chart.js did not load, so the charts can\'t be drawn. Check the &lt;script&gt; tag in index.html.</p>';
    return;
  }

  const total = data.length;

  // Easier to read: bigger text, dark grey instead of light grey
  Chart.defaults.font.size = 14;
  Chart.defaults.color = "#374151";

  // People who ask their device for less motion get charts that don't animate
  const reduceMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const typeCounts = countBy(data, "category");
  const typeLabels = sortedLabels(typeCounts);
  const resultCounts = countBy(data, "inspection_results");
  const resultNames = sortedLabels(resultCounts);

  // How the two charts relate: for each type of business, how many inspections had each result
  const cross = {};
  typeLabels.forEach((type) => (cross[type] = {}));
  data.forEach((item) => {
    const type = orNotListed(item.category);
    const result = orNotListed(item.inspection_results);
    cross[type][result] = (cross[type][result] || 0) + 1;
  });

  // Highlight state. "hover" is temporary; "pinned" stays until it is clicked again.
  // A selection looks like { kind: "type" or "result", key: "Restaurant" }.
  const state = { hover: null, pinned: null };
  let barChart;
  let pieChart;
  const BAR_BLUE = "#4a8ad8";
  const BAR_FADED = "#d3e0f2";
  const BAR_SELECTED = "#1d4f91";

  function currentSelection() {
    return state.hover || state.pinned;
  }

  // The text that explains what is highlighted
  function statusFor(sel) {
    if (!sel) return STATUS_DEFAULT;
    if (sel.kind === "result") {
      const n = resultCounts[sel.key];
      const types = typeLabels.filter((t) => cross[t][sel.key]).length;
      return `"${sel.key}": ${plural(n, "inspection")} (${percent(n, total)}% of all), spread over ${plural(types, "type")} of business. In the bar chart, the dark part of each bar is how many of that type had this result.`;
    }
    const parts = resultNames
      .filter((r) => cross[sel.key][r])
      .map((r) => `${r} ${cross[sel.key][r]}`);
    return `${sel.key}: ${plural(typeCounts[sel.key], "inspection")}. Results: ${parts.join(", ")}. In the pie chart, the slices that pulled out are the results this type had.`;
  }

  // Redraw both charts and the text for the current selection
  function render() {
    const sel = currentSelection();

    // Bars: a dark part (the highlighted inspections) stacked with a light part (the rest)
    const dark = typeLabels.map(() => 0);
    let darkColor = BAR_SELECTED;
    if (sel && sel.kind === "result") {
      typeLabels.forEach((t, i) => (dark[i] = cross[t][sel.key] || 0));
      darkColor = colorForResult(sel.key);
    } else if (sel && sel.kind === "type") {
      typeLabels.forEach((t, i) => {
        if (t === sel.key) dark[i] = typeCounts[t];
      });
    }
    barChart.data.datasets[0].data = dark;
    barChart.data.datasets[0].backgroundColor = darkColor;
    barChart.data.datasets[1].data = typeLabels.map(
      (t, i) => typeCounts[t] - dark[i],
    );
    barChart.data.datasets[1].backgroundColor = sel ? BAR_FADED : BAR_BLUE;

    // Pie: related slices keep their color and pull out; the others fade
    const related = resultNames.map((r) => {
      if (!sel) return true;
      if (sel.kind === "result") return r === sel.key;
      return Boolean(cross[sel.key][r]);
    });
    const pie = pieChart.data.datasets[0];
    pie.backgroundColor = resultNames.map((r, i) =>
      related[i] ? colorForResult(r) : fade(colorForResult(r), 0.2),
    );
    pie.offset = related.map((isRelated) => (sel && isRelated ? 14 : 0));

    document.querySelectorAll(".chart-legend-item").forEach((item) => {
      const i = resultNames.indexOf(item.dataset.key);
      item.classList.toggle("is-faded", !related[i]);
    });

    barChart.update("none");
    pieChart.update("none");

    document.querySelector("#chart-status").textContent = statusFor(sel);
    document.querySelector("#chart-clear").hidden = !state.pinned;
    document.querySelectorAll(".chart-pick").forEach((button) => {
      const isPinned =
        state.pinned &&
        state.pinned.kind === button.dataset.kind &&
        state.pinned.key === button.dataset.key;
      button.setAttribute("aria-pressed", isPinned ? "true" : "false");
    });
  }

  function sameSelection(a, b) {
    return (a && a.kind) === (b && b.kind) && (a && a.key) === (b && b.key);
  }

  function setHover(sel) {
    if (sameSelection(sel, state.hover)) return;
    state.hover = sel;
    render();
  }

  // Click a bar, a slice or a table button: keep it highlighted. Click again to let go.
  function togglePinned(sel) {
    state.pinned = sameSelection(sel, state.pinned) ? null : sel;
    render();
    // One calm message for screen readers, only when something is kept or cleared
    document.querySelector("#chart-announce").textContent = state.pinned
      ? statusFor(state.pinned)
      : "Highlight cleared.";
  }

  // The pointer turns into a hand over anything you can click
  function handCursor(event, elements) {
    if (event.native && event.native.target) {
      event.native.target.style.cursor = elements.length
        ? "pointer"
        : "default";
    }
  }

  // Chart 1: inspections by type of business (bar chart)
  // Horizontal bars, biggest first: 23 long names don't fit under vertical bars
  barChart = new Chart(document.querySelector("#chart-one"), {
    type: "bar",
    data: {
      labels: typeLabels,
      datasets: [
        // Dark part: the highlighted inspections (empty until something is highlighted)
        {
          label: "Highlighted",
          data: typeLabels.map(() => 0),
          backgroundColor: BAR_SELECTED,
        },
        // The rest of each bar: all the inspections of that type
        {
          label: "Number of inspections",
          data: typeLabels.map((t) => typeCounts[t]),
          backgroundColor: BAR_BLUE,
          borderRadius: 4,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : undefined,
      // Hovering anywhere along a row counts as hovering that bar
      interaction: { mode: "index", axis: "y", intersect: false },
      onHover: (event, elements, chart) => {
        handCursor(event, elements);
        setHover(
          elements.length
            ? { kind: "type", key: typeLabels[elements[0].index] }
            : null,
        );
      },
      onClick: (event, elements) => {
        if (elements.length) {
          togglePinned({ kind: "type", key: typeLabels[elements[0].index] });
        }
      },
      plugins: {
        title: {
          display: true,
          text: "Inspections by type of business",
          font: { size: 16 },
        },
        legend: { display: false },
        tooltip: {
          // Skip empty pieces of a bar
          filter: (item) => item.parsed.x > 0,
          callbacks: {
            label: (context) => {
              const n = context.parsed.x;
              const sel = currentSelection();
              if (sel && sel.kind === "result") {
                return context.datasetIndex === 0
                  ? `${sel.key}: ${n}`
                  : `Other results: ${n}`;
              }
              return `${plural(n, "inspection")} (${percent(n, total)}% of all)`;
            },
          },
        },
      },
      scales: {
        x: {
          stacked: true,
          title: { display: true, text: "Inspections" },
          beginAtZero: true,
          ticks: { precision: 0 },
        },
        y: {
          stacked: true,
          title: { display: true, text: "Type of business" },
        },
      },
    },
  });

  // Chart 2: how the inspections ended (pie chart)
  const resultNumbers = resultNames.map((label) => resultCounts[label]);
  pieChart = new Chart(document.querySelector("#chart-two"), {
    type: "pie",
    data: {
      labels: resultNames,
      datasets: [
        {
          label: "Inspections",
          data: resultNumbers,
          backgroundColor: resultNames.map(colorForResult),
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: reduceMotion ? false : undefined,
      // Room around the pie, so a slice that pulls out isn't cut off
      layout: { padding: 16 },
      onHover: (event, elements) => {
        handCursor(event, elements);
        setHover(
          elements.length
            ? { kind: "result", key: resultNames[elements[0].index] }
            : null,
        );
      },
      onClick: (event, elements) => {
        if (elements.length) {
          togglePinned({ kind: "result", key: resultNames[elements[0].index] });
        }
      },
      plugins: {
        title: {
          display: true,
          text: "Inspection results",
          font: { size: 16 },
        },
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => resultNames[items[0].dataIndex],
            label: (context) => {
              const lines = [
                `${plural(context.parsed, "inspection")} (${percent(context.parsed, total)}% of all)`,
              ];
              const sel = currentSelection();
              if (sel && sel.kind === "type") {
                const here =
                  cross[sel.key][resultNames[context.dataIndex]] || 0;
                lines.push(`${here} of them at: ${sel.key}`);
              }
              return lines;
            },
          },
        },
      },
    },
  });

  // Keyboard and screen reader route: the buttons in the data tables do the same thing as a click
  document.querySelectorAll(".chart-pick").forEach((button) => {
    button.addEventListener("click", () => {
      togglePinned({ kind: button.dataset.kind, key: button.dataset.key });
    });
  });
  document.querySelector("#chart-clear").addEventListener("click", () => {
    togglePinned(state.pinned);
  });
}

export { showCharts, drawCharts };
