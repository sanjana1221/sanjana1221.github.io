// diy.js: the Do it yourself page (diy.html).
// - Screens: upload a screenshot, tag heuristics H1-H10, write notes
// - Autosave to this device (IndexedDB helpers are in shared.js)
// - Markup editor: pen, colours, eraser and undo on a <canvas>
// - Export PDF: builds a printable report, then opens the print window

// DO IT YOURSELF: a template to run your own evaluation, screen by screen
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
  if (!diy.dirty) {
    diy.dirty = true;
    document.querySelector("#export-pdf").disabled = false;
    document.querySelector("#export-hint").textContent =
      "Ready to export. In the print window, choose “Save as PDF”.";
  }
  scheduleSave();
}

// Autosave: wait until typing pauses, then save the whole evaluation on this device
let saveTimer = null;
let saving = false;
function scheduleSave() {
  if (!diy.dirty) return;
  clearTimeout(saveTimer);
  setSaveStatus("Saving…");
  saveTimer = setTimeout(saveEvaluation, 700);
}
function diyRecord() {
  return {
    id: diy.evalId,
    created: diy.created,
    updated: Date.now(),
    product: diy.product,
    task: diy.task,
    template: diy.template,
    screens: diy.screens.map((s) => ({
      name: s.name,
      base: s.base,
      markup: s.markup,
      image: s.image,
      picked: [...s.picked],
      notes: s.notes,
      summary: s.summary,
    })),
  };
}
async function saveEvaluation() {
  saveTimer = null;
  if (!diy.evalId) {
    diy.evalId = newEvalId();
    diy.created = Date.now();
    // Put the id in the address, so a refresh reopens this evaluation
    history.replaceState(null, "", `diy.html?eval=${diy.evalId}`);
  }
  saving = true;
  try {
    await evalPut(diyRecord());
    const t = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setSaveStatus(`Saved on this device at ${t}`);
  } catch (err) {
    console.error(err);
    setSaveStatus("Couldn't save on this device. Export a PDF to keep your work.", true);
  } finally {
    saving = false;
  }
}
function setSaveStatus(text, error = false) {
  const el = document.querySelector("#save-status");
  el.textContent = text;
  el.classList.toggle("error", error);
}

// Open a saved evaluation (diy.html?eval=ID)
async function loadEvaluation(id) {
  const rec = await evalGet(id);
  if (!rec) return false;
  diy.evalId = rec.id;
  diy.created = rec.created;
  diy.product = rec.product || "";
  diy.task = rec.task || "";
  diy.template = rec.template || "app";
  diy.screens = rec.screens.map((x) => ({
    ...newScreen(),
    ...x,
    picked: new Set(x.picked),
    notes: { ...x.notes },
  }));
  document.querySelector("#diy-product").value = diy.product;
  document.querySelector("#diy-task").value = diy.task;
  document
    .querySelectorAll(".tpl")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.template === diy.template));
  diy.dirty = true;
  document.querySelector("#export-pdf").disabled = false;
  document.querySelector("#export-hint").textContent =
    "Ready to export. In the print window, choose “Save as PDF”.";
  setSaveStatus("Saved on this device");
  return true;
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
    .attr("href", productHref);
  drawMark(a, "mini-avatar");
  const t = a.append("span").attr("class", "study-text");
  t.append("strong").text((p) => p.name);
  t.append("span")
    .attr("class", "sub")
    .text((p) => p.category);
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
          markDirty();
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
    markDirty();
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
      scheduleSave(); // only saves once the evaluation has content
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
  // Work saves automatically; only warn if a save hasn't finished yet
  window.addEventListener("beforeunload", (e) => {
    if (saveTimer || saving) e.preventDefault();
  });
}
