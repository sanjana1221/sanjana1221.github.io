// main.js: where everything starts. Loaded last, after the page's own file.
// init() reads the page's <body data-page="..."> label (stored in PAGE, in shared.js),
// builds the sidebar, loads the JSON, then runs only this page's functions.

async function init() {
  // Every page: sidebar, phone menu and the saved count
  buildNav();
  updateSavedBadge();

  // Text-only pages need no data, so they stop here
  if (["learn", "settings", "profile"].includes(PAGE)) return;

  const status = document.querySelector("#status");
  try {
    data = await loadData(); // async/await: wait for the JSON to arrive
    status.hidden = true;

    if (PAGE === "home") {
      drawIndex();
      setupHomeControls();
      render();
    }

    if (PAGE === "saved") drawSavedPage();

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
      renderCompare();
    }

    if (PAGE === "flows") {
      drawFlowsHeader();
      drawJourney();
      // flows.html?p=resy&h=5 opens with H5 highlighted
      const hId = +new URLSearchParams(location.search).get("h");
      const hRow = flowRows.find((r) => r.h.id === hId);
      if (hRow && hRow.found.length) focusHeuristic(hRow);
    }

    if (PAGE === "diy") {
      drawStudies();
      setupDiy();
      setupEditor();
      // diy.html?eval=ID reopens a saved evaluation
      const params = new URLSearchParams(location.search);
      let opened = false;
      if (params.get("eval")) {
        try {
          opened = await loadEvaluation(params.get("eval"));
        } catch (err) {
          console.error(err);
        }
      }
      if (!opened) {
        diy.screens.push(newScreen());
        history.replaceState(null, "", "diy.html");
      }
      renderScreens();
      // diy.html?eval=ID&export=1 opens straight into the PDF export
      if (opened && params.get("export")) {
        buildReport();
        setTimeout(() => window.print(), 300);
      }
    }
  } catch (err) {
    // The JSON didn't load: say why instead of showing an empty page
    status.textContent =
      PAGE === "flows" && location.protocol !== "file:"
        ? "There are no flows for this product yet."
        : "The data did not load. Run this page from Live Server or GitHub Pages, not by double-clicking the file.";
    status.setAttribute("role", "alert");
    console.error(err);
  }
}
init();
