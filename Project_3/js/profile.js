// profile.js: NOT LOADED YET. The Profile page currently says "Coming soon".
// This code is kept for later: your evaluations, your most-flagged heuristics,
// your saved studies and a button to clear your data.
// To switch it on: load js/profile.js in profile.html (after shared.js, before main.js),
// restore the profile markup in profile.html, remove "profile" from the
// text-only list in main.js, and add:  if (PAGE === "profile") await drawProfile();

// PROFILE: your evaluations, your patterns, saved studies, your data
const PATTERN_MIN = 3; // patterns only mean something after a few evaluations

const issueCount = (ev) => d3.sum(ev.screens, (s) => s.picked.length);
function timeAgo(t) {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return new Date(t).toLocaleDateString();
}

async function drawProfile() {
  let evals = [];
  try {
    evals = await evalsAll();
  } catch (err) {
    console.error(err);
  }
  evals.sort((a, b) => b.updated - a.updated);
  drawEvalList(evals);
  drawPatterns(evals);
  drawSavedMini();
  setupDataControls(evals);
}

function drawEvalList(evals) {
  const ul = d3.select("#evals");
  ul.selectAll("*").remove();
  if (!evals.length) {
    ul.append("li")
      .attr("class", "empty")
      .html(
        'No evaluations yet. <a href="diy.html">Start one in Do it yourself</a>. It saves automatically.',
      );
    return;
  }
  const li = ul.selectAll("li").data(evals).join("li").attr("class", "eval-item");
  const thumb = li.append("div").attr("class", "eval-thumb").attr("aria-hidden", "true");
  thumb
    .filter((ev) => ev.screens.some((s) => s.image))
    .append("img")
    .attr("src", (ev) => ev.screens.find((s) => s.image).image)
    .attr("alt", "");
  thumb
    .filter((ev) => !ev.screens.some((s) => s.image))
    .append("span")
    .text((ev) => (ev.product || "?")[0].toUpperCase());

  const info = li.append("div").attr("class", "eval-info");
  info.append("h4").text((ev) => ev.product || "Untitled evaluation");
  info
    .append("p")
    .attr("class", "sub")
    .text((ev) => ev.task || "No task written yet");
  info
    .append("p")
    .attr("class", "eval-meta")
    .text((ev) => {
      const n = ev.screens.length;
      const k = issueCount(ev);
      return (
        `${ev.template === "website" ? "Website" : "App"} · ${n} screen${n === 1 ? "" : "s"} · ` +
        `${k} heuristic${k === 1 ? "" : "s"} flagged · Edited ${timeAgo(ev.updated)}`
      );
    });

  const act = li.append("div").attr("class", "eval-actions");
  act
    .append("a")
    .attr("class", "btn primary")
    .attr("href", (ev) => `diy.html?eval=${ev.id}`)
    .html((ev) => `Continue<span class="sr-only"> ${ev.product || "untitled evaluation"}</span>`);
  act
    .append("a")
    .attr("class", "btn")
    .attr("href", (ev) => `diy.html?eval=${ev.id}&export=1`)
    .html((ev) => `Export PDF<span class="sr-only"> of ${ev.product || "untitled evaluation"}</span>`);
  act
    .append("button")
    .attr("class", "icon-btn round")
    .attr("title", "Duplicate")
    .attr("aria-label", (ev) => `Duplicate ${ev.product || "untitled evaluation"}`)
    .html(
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
    )
    .on("click", async (e, ev) => {
      const now = Date.now();
      await evalPut({
        ...ev,
        id: newEvalId(),
        product: (ev.product || "Untitled evaluation") + " (copy)",
        created: now,
        updated: now,
      });
      drawProfile();
    });
  act
    .append("button")
    .attr("class", "icon-btn round")
    .attr("title", "Delete")
    .attr("aria-label", (ev) => `Delete ${ev.product || "untitled evaluation"}`)
    .html(
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
    )
    .on("click", async (e, ev) => {
      if (!confirm(`Delete “${ev.product || "Untitled evaluation"}”? This can't be undone.`)) return;
      await evalDelete(ev.id);
      drawProfile();
    });
}

// How often you flag each heuristic, across every screen of every evaluation
function drawPatterns(evals) {
  const used = evals.filter((ev) => issueCount(ev) > 0);
  const lede = d3.select("#pat-lede");
  const ol = d3.select("#patterns");
  ol.selectAll("*").remove();
  lede.selectAll("*").remove();
  if (used.length < PATTERN_MIN) {
    lede.text(
      `Complete ${PATTERN_MIN} evaluations to see which heuristics you flag most and which you might be overlooking. ` +
        `You have ${used.length} so far.`,
    );
    ol.attr("hidden", true);
    return;
  }
  ol.attr("hidden", null);
  const rows = data.heuristics.map((h) => ({
    h,
    n: d3.sum(used, (ev) => ev.screens.filter((s) => s.picked.includes(h.id)).length),
  }));
  const max = d3.max(rows, (r) => r.n);
  const top = rows.filter((r) => r.n === max);
  const never = rows.filter((r) => r.n === 0);
  lede
    .append("span")
    .text(`Across ${used.length} evaluations, you flag `);
  lede.append("strong").text(top.map((r) => `H${r.h.id} ${r.h.name}`).join(" and "));
  lede.append("span").text(" most often.");
  if (never.length)
    lede
      .append("span")
      .text(
        ` You haven't flagged ${never.map((r) => "H" + r.h.id).join(", ")} yet: worth checking for next time.`,
      );

  const x = d3.scaleLinear().domain([0, Math.max(1, max)]).range([0, 100]);
  const a = ol
    .selectAll("li")
    .data(rows)
    .join("li")
    .append("a")
    .attr("class", (r) => "pat-row" + (r.n === max ? " top" : "") + (r.n === 0 ? " zero" : ""))
    .attr("href", (r) => `learn.html#h${r.h.id}`)
    .attr(
      "aria-label",
      (r) => `H${r.h.id} ${r.h.name}: flagged ${r.n} time${r.n === 1 ? "" : "s"}. Learn about it`,
    );
  a.append("span").attr("class", "pat-label").text((r) => `H${r.h.id} ${r.h.name}`);
  a.append("span")
    .attr("class", "pat-track")
    .append("span")
    .attr("class", "pat-bar")
    .style("width", "0%")
    .transition()
    .duration(REDUCED ? 0 : 500)
    .style("width", (r) => x(r.n) + "%");
  a.append("span").attr("class", "pat-n").text((r) => r.n);
}

function drawSavedMini() {
  const list = data.products.filter((p) => saved.has(p.id));
  const ul = d3.select("#saved-mini");
  ul.selectAll("*").remove();
  if (!list.length) {
    ul.append("li").attr("class", "empty").html('Nothing saved yet. <a href="index.html">Browse products</a>.');
    return;
  }
  const a = ul
    .selectAll("li")
    .data(list)
    .join("li")
    .append("a")
    .attr("class", "study-card")
    .attr("href", productHref);
  drawMark(a, "mini-avatar");
  const t = a.append("span").attr("class", "study-text");
  t.append("strong").text((p) => p.name);
  t.append("span").attr("class", "sub").text((p) => p.category);
}

let dataControlsReady = false;
function setupDataControls() {
  if (dataControlsReady) return;
  dataControlsReady = true;
  document.querySelector("#dl-data").addEventListener("click", async () => {
    const evals = await evalsAll();
    const blob = new Blob(
      [JSON.stringify({ exported: new Date().toISOString(), saved: [...saved], evaluations: evals }, null, 2)],
      { type: "application/json" },
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ux-audit-my-data.json";
    a.click();
    URL.revokeObjectURL(a.href);
  });
  document.querySelector("#clear-data").addEventListener("click", async () => {
    if (!confirm("Delete all your evaluations and saved studies from this device? This can't be undone.")) return;
    await evalClearAll();
    saved = new Set();
    setSaved(saved);
    updateSavedBadge();
    drawProfile();
  });
}
