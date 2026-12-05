import { listQuests, listBrands, myJoins, questStatus, rewardsSummary } from "./api.js";
import { $, $$, esc, money, num, brandDot, ticketHTML, mountHeader, openSignIn, PROJECT_THUMBS, tickCountdowns } from "./ui.js";

let QUESTS = [], JOINED = new Set(), FILTER = "live", BRAND = "";

async function main() {
  renderMosaic();
  const user = await mountHeader("quests");
  try {
    const [quests, brands, joins] = await Promise.all([listQuests(), listBrands(), myJoins()]);
    QUESTS = quests; JOINED = new Set(joins.map((j) => j.quest_id));
    renderFacts(); renderChips(brands); render(); tickCountdowns();
  } catch (err) {
    console.error(err);
    $("#quest-grid").innerHTML = '<div class="empty">Campaigns couldn\'t load. Check your connection and refresh the page.</div>';
  }
  $$(".seg button").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.f === "joined" && !user) { openSignIn("index.html#quests"); return; }
    FILTER = b.dataset.f; $$(".seg button").forEach((x) => x.setAttribute("aria-pressed", x === b)); render();
  }));
}

function renderFacts() {
  const live = QUESTS.filter((q) => questStatus(q) === "live");
  const { cash, items } = live.reduce((a, q) => { const s = rewardsSummary(q.rewards); a.cash += s.cash; a.items.push(...s.items); return a; }, { cash: 0, items: [] });
  const creators = live.reduce((a, q) => a + (q.stats?.creators || 0), 0);
  $("#hero-facts").innerHTML = live.length
    ? `<span><b>${money(cash)}</b> in live cash rewards</span>${items.length ? `<span><b>${num(items.length)}</b> product prize${items.length === 1 ? "" : "s"}</span>` : ""}<span><b>${num(live.length)}</b> live campaign${live.length === 1 ? "" : "s"}</span><span><b>${num(creators)}</b> creators joined</span>`
    : "New campaigns are on the way.";
}
function renderMosaic() {
  // three rows of Eden project thumbnails, each row repeated so the slide loops without a gap
  const rows = [0, 3, 6, 1].map((off) => { const r = PROJECT_THUMBS.slice(off).concat(PROJECT_THUMBS.slice(0, off)); return r.concat(r, r); });
  $("#mosaic").innerHTML = rows.map((r) => `<div class="mosaic-row">${r.concat(r).map((s) => `<img src="assets/img/projects/${s}.webp" alt="" width="190" height="190" decoding="async">`).join("")}</div>`).join("");
}
function renderChips(brands) {
  const used = brands.filter((b) => QUESTS.some((q) => q.brand_id === b.id));
  $("#brand-chips").innerHTML = `<button class="chip" type="button" data-b="" aria-pressed="true">All products</button>` +
    used.map((b) => `<button class="chip" type="button" data-b="${esc(b.id)}" aria-pressed="false" style="--brand:${esc(b.color)}">${brandDot(b).replace('class="brand-dot"', `class="brand-dot" style="background:${esc(b.color)}"`)}${esc(b.name)}</button>`).join("");
  $$("#brand-chips .chip").forEach((c) => c.addEventListener("click", () => { BRAND = c.dataset.b; $$("#brand-chips .chip").forEach((x) => x.setAttribute("aria-pressed", x === c)); render(); }));
}
function render() {
  const list = QUESTS
    .filter((q) => !BRAND || q.brand_id === BRAND)
    .filter((q) => FILTER === "joined" ? JOINED.has(q.id) : questStatus(q) === FILTER)
    .sort((a, b) => FILTER === "ended" ? (b.end_at > a.end_at ? 1 : -1) : FILTER === "soon" ? (a.start_at > b.start_at ? 1 : -1) : (a.end_at > b.end_at ? 1 : -1));
  const empty = {
    live: "No live campaigns for this product right now. Check Upcoming for what's next.",
    soon: "Nothing scheduled yet. New campaigns show up here before they open.",
    ended: "No ended campaigns yet.",
    joined: "You haven't joined a campaign yet. Pick one from Live to get started.",
  }[FILTER];
  $("#quest-grid").innerHTML = list.length ? list.map((q) => ticketHTML(q, { status: questStatus(q), joined: JOINED.has(q.id) })).join("")
    : `<div class="empty">${esc(empty)}${FILTER === "joined" ? '<br><button class="btn btn-sm" type="button" data-show-live>See live campaigns</button>' : ""}</div>`;
  const b = $("[data-show-live]"); if (b) b.addEventListener("click", () => $('.seg button[data-f="live"]').click());
}
main();
