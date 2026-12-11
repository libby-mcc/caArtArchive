// ---------- Config ----------
const IMAGE_BASE = "images/";
const SIZE = 90; // width of every artwork, in pixels

const TYPE_LABELS = {
  "military/government": "Military / government",
  corporate: "Corporate",
  "university-science": "University, science",
  "university-art": "University, art",
  independent: "Independent",
};

const D = window.ATLAS_DATA;
const known = (v) => v && v !== "unknown" && v !== "illegible";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const titleOf = (e) =>
  !e.title || e.title === "unknown" ? "Untitled" : e.title;

// Archives shown in the person panel, in display order
const ARCHIVES = [
  ["vam", "V&A"],
  ["compart", "compArt"],
  ["ragnar_digital", "Ragnar Digital"],
  ["dam", "Digital Art Museum"],
];

// Styles for the person view (kept here so index.html doesn't need changes)
document.head.insertAdjacentHTML(
  "beforeend",
  `<style>
  .focus .entity.on { pointer-events: auto; }
  .entity.person { cursor: pointer; }
  #panel .archive { display: flex; justify-content: space-between; gap: 12px;
    padding: 4px 0; border-bottom: 1px solid #eef0f3; margin: 0; }
  #panel .archive .absent { color: #687082; }
  #panel .summary { margin-top: 8px; }
</style>`,
);

// ---------- Build graph: artworks + people + institutions + equipment ----------
const person = Object.fromEntries(D.people.map((p) => [p.person_id, p]));
const instInfo = Object.fromEntries(
  (D.institutions || []).map((i) => [i.institution, i]),
);

const nodes = [],
  links = [],
  byId = {};
function node(id, type, label, extra) {
  if (!byId[id]) {
    byId[id] = { id, type, label, ...extra };
    nodes.push(byId[id]);
  }
  return byId[id];
}

D.entries.forEach((e) => {
  node(e.entry_id, "work", titleOf(e), { e });
  // institutions: already standardized by make_data.py (one entry can have several)
  (e.institutions || []).forEach((name) =>
    links.push({
      source: e.entry_id,
      target: node("inst:" + name, "institution", name).id,
    }),
  );
  // equipment: standardized machine names from the equipment_std column
  (e.equipment_list || []).forEach((q) =>
    links.push({
      source: e.entry_id,
      target: node("equip:" + q, "equipment", q).id,
    }),
  );
});
D.credits.forEach((c) => {
  if (!c.person_id) return;
  const p = node(
    "person:" + c.person_id,
    "person",
    (person[c.person_id] || c).name,
    { pid: c.person_id },
  );
  links.push({ source: c.entry_id, target: p.id, role: c.role_printed });
});

// neighbours lookup
const nbrs = {};
links.forEach((l) => {
  (nbrs[l.source] = nbrs[l.source] || []).push(l.target);
  (nbrs[l.target] = nbrs[l.target] || []).push(l.source);
});

// size people / institutions / equipment by how many works they connect to
const degree = (id) => (nbrs[id] || []).length;
const maxDegree = d3.max(nodes, (n) => (n.type === "work" ? 0 : degree(n.id)));
const radius = d3.scaleSqrt().domain([1, maxDegree]).range([2, 5]);
const edgeWidth = d3.scaleLinear().domain([1, maxDegree]).range([0.45, 2]);
const dotOpacity = d3.scaleLinear().domain([1, maxDegree]).range([0.25, 1]);

// a person with archive checks done and nothing found anywhere
const unrecorded = (d) => {
  const p = d.type === "person" && person[d.pid];
  return !!p && p.checked && p.archive_total === 0;
};

// ---------- Placeholder drawing (seeded by entry ID) ----------
function placeholderPath(id) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = 1 + (h % 5),
    b = 2 + ((h >> 3) % 5),
    ph = (h % 100) / 30;
  let d = "";
  for (let i = 0; i <= 400; i++) {
    const t = (i / 400) * Math.PI * 2;
    d +=
      (i ? "L" : "M") +
      (SIZE / 2 + SIZE * 0.4 * Math.sin(a * t + ph)).toFixed(1) +
      " " +
      (SIZE / 2 + SIZE * 0.4 * Math.sin(b * t)).toFixed(1);
  }
  return d;
}

// ---------- Draw ----------
const svg = d3.select("#canvas");
const root = svg.append("g");
svg.call(
  d3
    .zoom()
    .scaleExtent([0.3, 4])
    .on("zoom", (ev) => root.attr("transform", ev.transform)),
);

const linkSel = root
  .append("g")
  .selectAll("line")
  .data(links)
  .join("line")
  .attr("class", "link")
  .style("stroke-width", (l) => edgeWidth(degree(l.target)));

const entitySel = root
  .append("g")
  .selectAll("g")
  .data(nodes.filter((n) => n.type !== "work"))
  .join("g")
  .attr("class", (d) => "entity " + d.type)
  .on("click", (ev, d) => {
    if (d.type !== "person") return;
    ev.stopPropagation();
    selectPerson(d.pid);
  });
// filled dot = found in at least one archive; hollow ring = found in none
entitySel
  .append("circle")
  .attr("r", (d) => radius(degree(d.id)))
  .attr("fill", (d) => (unrecorded(d) ? "#fff" : "#0d2697")) // same blue as the links
  .attr("fill-opacity", (d) => (unrecorded(d) ? 1 : dotOpacity(degree(d.id))))
  .attr("stroke", (d) => (unrecorded(d) ? "#0d2697" : "none"))
  .attr("stroke-width", 1.2);
entitySel
  .append("text")
  .attr("x", (d) => radius(degree(d.id)) + 4)
  .attr("y", 4)
  .text((d) => d.label);

const workSel = root
  .append("g")
  .selectAll("g")
  .data(nodes.filter((n) => n.type === "work"))
  .join("g")
  .attr("class", "work")
  .on("click", (ev, d) => {
    ev.stopPropagation();
    select(d.id);
  });
workSel
  .append("rect")
  .attr("width", SIZE)
  .attr("height", SIZE)
  .attr("fill", "#f5f6f8");
function drawPlaceholder(g) {
  g.insert("path", ".frame")
    .attr("d", (d) => placeholderPath(d.id))
    .attr("fill", "none")
    .attr("stroke", "#1c2333")
    .attr("stroke-width", 0.6);
}
if (IMAGE_BASE) {
  workSel
    .append("image")
    .attr("width", SIZE)
    .attr("height", SIZE)
    .attr("preserveAspectRatio", "xMidYMid meet")
    .attr("href", (d) => IMAGE_BASE + d.e.image_file)
    .on("error", function () {
      // image file missing: show the generated drawing instead of an empty square
      const g = d3.select(this.parentNode);
      d3.select(this).remove();
      drawPlaceholder(g);
    });
} else {
  drawPlaceholder(workSel);
}
workSel
  .append("rect")
  .attr("class", "frame")
  .attr("x", -4)
  .attr("y", -4)
  .attr("width", SIZE + 8)
  .attr("height", SIZE + 8);

// ---------- Floating layout ----------
const sim = d3
  .forceSimulation(nodes)
  .force(
    "link",
    d3
      .forceLink(links)
      .id((d) => d.id)
      .distance((l) => (degree(l.target.id) === 1 ? 60 : 150))
      .strength((l) => (degree(l.target.id) === 1 ? 0.6 : 0.01)),
  )
  .force(
    "charge", // repulsion force
    d3.forceManyBody().strength((d) => (d.type === "work" ? -300 : -80)),
  )
  .force(
    // collision radius
    "collide",
    d3.forceCollide((d) =>
      d.type === "work" ? SIZE * 1.0 : radius(degree(d.id)) + 15,
    ),
  )
  .force("x", d3.forceX(() => innerWidth / 2).strength(0.03))
  .force("y", d3.forceY(() => innerHeight / 2).strength(0.03))
  .alphaTarget(0.01) // keeps a very gentle drift
  .on("tick", () => {
    linkSel
      .attr("x1", (l) => cx(l.source))
      .attr("y1", (l) => cy(l.source))
      .attr("x2", (l) => cx(l.target))
      .attr("y2", (l) => cy(l.target));
    entitySel.attr("transform", (d) => `translate(${d.x},${d.y})`);
    workSel.attr(
      "transform",
      (d) => `translate(${d.x - SIZE / 2},${d.y - SIZE / 2})`,
    );
  });
const cx = (n) => n.x,
  cy = (n) => n.y;

workSel.call(
  d3
    .drag()
    .on("start", (ev, d) => {
      sim.alphaTarget(0.2).restart();
      d.fx = d.x;
      d.fy = d.y;
    })
    .on("drag", (ev, d) => {
      d.fx = ev.x;
      d.fy = ev.y;
    })
    .on("end", (ev, d) => {
      sim.alphaTarget(0.01);
      d.fx = d.fy = null;
    }),
);

// ---------- Shared helpers ----------
const panel = document.getElementById("panel");

function highlight(entityIds, workIds, selectedWork) {
  root.classed("focus", true);
  workSel
    .classed("on", (n) => workIds.has(n.id))
    .classed("selected", (n) => n.id === selectedWork);
  entitySel.classed("on", (n) => entityIds.includes(n.id));
  linkSel.classed(
    "on",
    (l) => entityIds.includes(l.target.id) && workIds.has(l.source.id),
  );
}

// a person's name as a button that opens their panel
const personBtn = (pid, name) =>
  `<button class="link-btn" data-person="${esc(pid)}">${esc(name)}</button>`;

function wirePanel() {
  panel
    .querySelectorAll("[data-id]")
    .forEach((b) => (b.onclick = () => select(b.dataset.id)));
  panel
    .querySelectorAll("[data-person]")
    .forEach((b) => (b.onclick = () => selectPerson(b.dataset.person)));
  panel.classList.add("open");
  panel.scrollTop = 0;
}

// ---------- Select a work ----------
function select(id) {
  const d = byId[id],
    e = d.e;
  const entities = nbrs[id] || []; // people / institution / equipment of this work
  const works = new Set([id]);
  entities.forEach((n) => (nbrs[n] || []).forEach((w) => works.add(w))); // works sharing them
  highlight(entities, works, id);

  // side panel
  const groups = entities.map((n) => ({
    node: byId[n],
    others: (nbrs[n] || []).filter((w) => w !== id).map((w) => byId[w]),
  }));
  const credits = D.credits.filter((c) => c.entry_id === id);
  const insts = e.institutions || [];

  panel.innerHTML = `
    <h2><strong>${esc(titleOf(e))}</strong></h2>
    <p>${credits.length ? `<strong>${credits.map((c) => personBtn(c.person_id, (person[c.person_id] || c).name)).join(", ")}</strong>` : `<strong class="muted">No person credited</strong>`} ${esc(e.year)}</p>
    ${e.cover === "yes" ? `<p class="muted"> Cover Art</p>` : ""}    
    ${known(e.caption) ? `<p class="caption">“${esc(e.caption)} (pg. ${esc(e.page)}).”</p>` : `<p class="muted">Page ${esc(e.page)}</p>`}
    <h3>Institution</h3><p>${insts.length ? insts.map((i) => esc(i) + (instInfo[i] && known(instInfo[i].type) ? ` <span class="inst-type">(${esc(TYPE_LABELS[instInfo[i].type] || instInfo[i].type)})</span>` : "")).join("<br>") : '<span class="muted">Not stated</span>'}</p>    <h3>Equipment</h3><p>${known(e.equipment) ? esc(e.equipment) : '<span class="muted">Not stated</span>'}</p>
    <h3>Connected works</h3>
    ${
      groups
        .filter((g) => g.others.length)
        .map(
          (g) => `
      <p><strong>${g.node.type === "person" ? personBtn(g.node.pid, g.node.label) : esc(g.node.label)}</strong><br>
      ${g.others.map((o) => `<button class="link-btn" data-id="${o.id}">${esc(o.label)}, ${esc(o.e.year)}</button>`).join("<br>")}</p>`,
        )
        .join("") ||
      `<p class="muted">No shared people, institutions, or equipment</p>`
    }
  `;
  wirePanel();
}

// ---------- Select a person ----------
function selectPerson(pid) {
  const p = person[pid];
  const nodeId = "person:" + pid;
  if (!p || !byId[nodeId]) return;
  const workIds = new Set(nbrs[nodeId] || []);
  highlight([nodeId], workIds, null);

  const credits = D.credits.filter((c) => c.person_id === pid);
  const works = [...workIds]
    .map((w) => byId[w].e)
    .sort((a, b) => a.year - b.year);
  const years = [...new Set(works.map((w) => w.year))].sort();
  const roles = [...new Set(credits.map((c) => c.role).filter(known))];
  const variants = known(p.name_variants) ? p.name_variants : "";

  const archiveRow = (label, value) =>
    `<p class="archive"><span>${label}</span>${value}</p>`;
  const recordCell = (n) =>
    n === null || n === undefined
      ? '<span class="absent">Not checked</span>'
      : n > 0
        ? `<span>${n} ${n === 1 ? "record" : "records"}</span>`
        : '<span class="absent">Not found</span>';
  const yesNo = (found) =>
    found ? "<span>Yes</span>" : '<span class="absent">Not found</span>';

  const summary = !p.checked
    ? "Archive checks not done yet."
    : p.archive_total === 0
      ? "Not found in any of the four archives checked."
      : `Found in ${p.archives_found} of 4 archives (${p.archive_total} records in total).`;

  panel.innerHTML = `
    <h2><strong>${esc(p.name)}</strong></h2>
    ${variants ? `<p class="muted">Also printed as ${esc(variants)}</p>` : ""}
    <h3>In Computers and Automation</h3>
    <p>${works.length} ${works.length === 1 ? "work" : "works"}, ${years.join(", ")}</p>
    ${roles.length ? `<h3 class="muted">Credited</h3>` : ""}
    <p>${works.map((w) => `<button class="link-btn" data-id="${w.entry_id}">${esc(titleOf(w))}, ${esc(w.year)}</button>`).join("<br>")}</p>
    <h3>In today's archives</h3>
    ${ARCHIVES.map(([key, label]) => archiveRow(label, recordCell(p.records?.[key]))).join("")}
    ${archiveRow("Wikipedia", yesNo(p.wikipedia === "yes"))}
    ${archiveRow("Wikidata", yesNo(!!p.wikidata))}
    <p class="summary muted">${summary}</p>
  `;
  wirePanel();
}

function clear() {
  root.classed("focus", false);
  workSel.classed("on selected", false);
  entitySel.classed("on", false);
  linkSel.classed("on", false);
  panel.classList.remove("open");
}

svg.on("click", clear);
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") clear();
});
