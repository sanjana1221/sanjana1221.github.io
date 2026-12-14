// saved.js: the Saved page (saved.html).
// Shows the products you saved, with a tab for each category.
// Uses from shared.js: saved (the list of saved ids), drawCards

// Saved page: category pills (built from what's saved, with counts), then the cards
let savedCat = "All";
function drawSavedPage() {
  const all = data.products.filter((p) => saved.has(p.id));
  const cats = [...new Set(all.map((p) => p.category))].sort();
  if (savedCat !== "All" && !cats.includes(savedCat)) savedCat = "All";
  const pills = [
    { label: "All", n: all.length },
    ...cats.map((c) => ({ label: c, n: all.filter((p) => p.category === c).length })),
  ];
  d3.select("#cat-filter")
    .attr("hidden", all.length ? null : true)
    .selectAll("button")
    .data(pills, (d) => d.label)
    .join("button")
    .attr("aria-pressed", (d) => d.label === savedCat)
    .text((d) => d.label)
    .on("click", (e, d) => {
      savedCat = d.label;
      drawSavedPage();
    });

  const list = savedCat === "All" ? all : all.filter((p) => p.category === savedCat);
  drawCards(list);
  document.querySelector("#cat-count").textContent =
    `Showing ${list.length} saved ${list.length === 1 ? "study" : "studies"}` +
    (savedCat === "All" ? "" : ` in ${savedCat}`);
  if (!all.length) {
    d3.select("#cards").selectAll("*").remove();
    d3.select("#cards")
      .append("li")
      .attr("class", "empty")
      .html(
        'Nothing saved yet. Go to <a href="index.html">Home</a>, open a product and press Save.',
      );
  }
}
