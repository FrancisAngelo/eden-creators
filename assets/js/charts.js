// Small SVG charts for the admin dashboard: columns over time, lines by series, horizontal bars.
// Every chart has a hover/focus tooltip; values are also listed in the tables next to the charts.

const NS = "http://www.w3.org/2000/svg";
const INK2 = "#9c9c9c", GRID = "#303030", AXIS = "#474747";
const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

// Platform colors: fixed order, validated on the #1A1A1A card surface (dark mode)
export const PLATFORM_COLORS = { tiktok: "#338ced", instagram: "#e76624", facebook: "#00a888", youtube: "#d28e05", threads: "#e24d8b", x: "#0aac23" };
export const SINGLE = "#6FAA22";

export function compactNum(n) {
  n = Number(n) || 0;
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}
// Top of the y axis: four even, round steps (counts never get fractional ticks)
function niceMax(v) {
  if (v <= 0) return 4;
  const raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
  let step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 && p >= 10 ? 2.5 : m <= 5 ? 5 : 10) * p;
  step = Math.max(1, step);
  return step * 4;
}
function tooltip(host) {
  let t = host.querySelector(".ch-tip");
  if (!t) { t = document.createElement("div"); t.className = "ch-tip"; t.setAttribute("role", "status"); host.appendChild(t); }
  return {
    show(x, y, title, rows) {
      t.replaceChildren();
      const h = document.createElement("div"); h.className = "ch-tip-t"; h.textContent = title; t.appendChild(h);
      rows.forEach((r) => {
        const row = document.createElement("div"); row.className = "ch-tip-r";
        if (r.color) { const k = document.createElement("i"); k.style.background = r.color; row.appendChild(k); }
        const v = document.createElement("b"); v.textContent = r.value; row.appendChild(v);
        if (r.name) { const s = document.createElement("span"); s.textContent = r.name; row.appendChild(s); }
        t.appendChild(row);
      });
      t.style.display = "block";
      const W = host.clientWidth, tw = t.offsetWidth;
      t.style.left = Math.max(0, Math.min(W - tw, x - tw / 2)) + "px";
      t.style.top = Math.max(0, y - t.offsetHeight - 12) + "px";
    },
    hide() { t.style.display = "none"; },
  };
}
function frame(host, height) {
  host.classList.add("ch");
  host.querySelector("svg")?.remove();
  const W = Math.max(280, host.clientWidth), H = height;
  const svg = el("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img" });
  host.prepend(svg);
  return { svg, W, H };
}
function yAxis(svg, max, L, R, T, B, W, H, fmt) {
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, y = H - B - ((H - T - B) * i) / 4;
    el("line", { x1: L, x2: W - R, y1: y, y2: y, stroke: i ? GRID : AXIS, "stroke-width": 1 }, svg);
    const tx = el("text", { x: L - 8, y: y + 4, "text-anchor": "end", fill: INK2, "font-size": 11 }, svg); tx.textContent = fmt(v);
  }
}
function xLabels(svg, labels, xAt, H, B) {
  const every = Math.max(1, Math.ceil(labels.length / 8));
  labels.forEach((l, i) => {
    if (i % every && i !== labels.length - 1) return;
    if (i === labels.length - 1 && i % every && labels.length - 1 - Math.floor((labels.length - 1) / every) * every < every / 2) return;
    const tx = el("text", { x: xAt(i), y: H - B + 18, "text-anchor": "middle", fill: INK2, "font-size": 11 }, svg); tx.textContent = l;
  });
}
function keep(host, draw) {
  draw();
  if (host._ro) host._ro.disconnect();
  let w = host.clientWidth;
  host._ro = new ResizeObserver(() => { if (Math.abs(host.clientWidth - w) > 8) { w = host.clientWidth; draw(); } });
  host._ro.observe(host);
}

/* Columns over time: one series. opts = { labels, tips, values, color, fmt, title } */
export function columnChart(host, opts) {
  keep(host, () => {
    const { svg, W, H } = frame(host, 210), L = 44, R = 8, T = 12, B = 28;
    const fmt = opts.fmt || compactNum, vals = opts.values, n = vals.length;
    const max = niceMax(Math.max(0, ...vals)), slot = (W - L - R) / Math.max(1, n), bw = Math.max(2, slot - 2);
    svg.setAttribute("aria-label", `${opts.title}: ${n} periods, highest ${fmt(Math.max(0, ...vals))}`);
    yAxis(svg, max, L, R, T, B, W, H, fmt);
    const tip = tooltip(host);
    vals.forEach((v, i) => {
      const h = ((H - T - B) * v) / max, x = L + i * slot + 1, y = H - B - h;
      if (h > 0) {
        const r = Math.min(4, bw / 2, h);
        el("path", { d: `M${x},${H - B} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - B} Z`, fill: opts.color || SINGLE, class: "ch-bar" }, svg);
      }
      const hit = el("rect", { x: L + i * slot, y: T, width: slot, height: H - T - B, fill: "transparent", tabindex: 0 }, svg);
      const on = () => { hit.setAttribute("fill", "rgba(255,255,255,0.05)"); tip.show(L + i * slot + slot / 2, Math.max(T, y), opts.tips?.[i] || opts.labels[i], [{ value: fmt(v), name: opts.unit || "" }]); };
      const off = () => { hit.setAttribute("fill", "transparent"); tip.hide(); };
      hit.addEventListener("pointerenter", on); hit.addEventListener("focus", on);
      hit.addEventListener("pointerleave", off); hit.addEventListener("blur", off);
    });
    xLabels(svg, opts.labels, (i) => L + i * slot + slot / 2, H, B);
  });
}

/* Lines by series over time. opts = { labels, tips, series: [{ name, color, values }], fmt, title } */
export function lineChart(host, opts) {
  keep(host, () => {
    const { svg, W, H } = frame(host, 250), L = 48, R = 12, T = 12, B = 28;
    const fmt = opts.fmt || compactNum, n = opts.labels.length;
    const max = niceMax(Math.max(0, ...opts.series.flatMap((s) => s.values)));
    const xAt = (i) => (n <= 1 ? (L + W - R) / 2 : L + ((W - L - R) * i) / (n - 1)), yAt = (v) => H - B - ((H - T - B) * v) / max;
    svg.setAttribute("aria-label", `${opts.title}: ${opts.series.map((s) => s.name).join(", ")}`);
    yAxis(svg, max, L, R, T, B, W, H, fmt);
    opts.series.forEach((s) => {
      if (n === 1) { el("circle", { cx: xAt(0), cy: yAt(s.values[0]), r: 4, fill: s.color, stroke: "#1A1A1A", "stroke-width": 2 }, svg); return; }
      el("path", { d: s.values.map((v, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(" "), fill: "none", stroke: s.color, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
    });
    xLabels(svg, opts.labels, xAt, H, B);
    const cross = el("line", { y1: T, y2: H - B, stroke: "#8a8a8a", "stroke-width": 1, visibility: "hidden" }, svg);
    const dots = opts.series.map((s) => el("circle", { r: 4, fill: s.color, stroke: "#1A1A1A", "stroke-width": 2, visibility: "hidden" }, svg));
    const hit = el("rect", { x: L, y: T, width: W - L - R, height: H - T - B, fill: "transparent", tabindex: 0 }, svg);
    const tip = tooltip(host);
    let cur = n - 1;
    const show = (i) => {
      cur = i; const x = xAt(i);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
      dots.forEach((d, k) => { d.setAttribute("cx", x); d.setAttribute("cy", yAt(opts.series[k].values[i])); d.setAttribute("visibility", "visible"); });
      const rows = opts.series.map((s) => ({ color: s.color, value: fmt(s.values[i]), name: s.name, v: s.values[i] })).sort((a, b) => b.v - a.v);
      tip.show(x, T + 8, opts.tips?.[i] || opts.labels[i], rows);
    };
    const hide = () => { cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("visibility", "hidden")); tip.hide(); };
    hit.addEventListener("pointermove", (e) => { const r = svg.getBoundingClientRect(), px = e.clientX - r.left; show(n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))))); });
    hit.addEventListener("pointerleave", hide); hit.addEventListener("blur", hide);
    hit.addEventListener("focus", () => show(cur));
    hit.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") { show(Math.max(0, cur - 1)); e.preventDefault(); } if (e.key === "ArrowRight") { show(Math.min(n - 1, cur + 1)); e.preventDefault(); } });
  });
}

/* Horizontal bars, one per category. opts = { items: [{ name, color, value, detail }], fmt, title } */
export function barList(host, opts) {
  host.classList.add("ch-bars");
  const fmt = opts.fmt || compactNum, max = Math.max(1, ...opts.items.map((i) => i.value));
  host.replaceChildren();
  host.setAttribute("role", "list");
  host.setAttribute("aria-label", opts.title);
  const tip = tooltip(host);
  opts.items.forEach((it) => {
    const row = document.createElement("div"); row.className = "chb-row"; row.setAttribute("role", "listitem"); row.tabIndex = 0;
    const name = document.createElement("span"); name.className = "chb-name"; name.textContent = it.name;
    const track = document.createElement("span"); track.className = "chb-track";
    const bar = document.createElement("span"); bar.className = "chb-bar"; bar.style.width = (it.value ? Math.max(1, (it.value / max) * 100) : 0) + "%"; bar.style.background = it.color;
    track.appendChild(bar);
    const val = document.createElement("b"); val.className = "chb-val"; val.textContent = fmt(it.value);
    row.append(name, track, val);
    const on = () => { const r = row.getBoundingClientRect(), h = host.getBoundingClientRect(); tip.show(r.left - h.left + r.width / 2, r.top - h.top, it.name, [{ color: it.color, value: fmt(it.value), name: opts.unit || "" }, ...(it.detail || []).map((d) => ({ value: d.value, name: d.name }))]); };
    const off = () => tip.hide();
    row.addEventListener("pointerenter", on); row.addEventListener("focus", on);
    row.addEventListener("pointerleave", off); row.addEventListener("blur", off);
    host.appendChild(row);
  });
  host.appendChild(host.querySelector(".ch-tip"));
}
