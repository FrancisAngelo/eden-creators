import { admin, isAdmin, questStatus, rewardsSummary, payouts, PLATFORMS, DEMO, resetDemo, signInWithPassword, signOut } from "./api.js";
import { TIMEZONE } from "./config.js";
import { $, $$, esc, safeUrl, num, money, compact, fmtDate, fmtWhen, mountHeader, toast, REWARD_TYPES, rankLabel, rewardHeadline } from "./ui.js";

const METRICS = ["views", "likes", "comments", "shares", "saves"];
const engTotal = (list) => (list || []).reduce((a, e) => a + METRICS.reduce((x, k) => x + (Number(e[k]) || 0), 0), 0);
const TABS = [["overview", "Overview"], ["review", "Review videos"], ["quests", "Quests"], ["engagement", "Engagement"], ["payouts", "Payouts"], ["brands", "Brands"], ["creators", "Creators"], ["team", "Team"]];
let S = { tab: "overview", brands: [], quests: [], subs: [], creators: [], joins: [], editQuest: null, review: { quest: "", status: "pending", q: "" }, engQuest: "", payQuest: "" };

async function main() {
  const user = await mountHeader();
  if (!user) { loginForm(); return; }
  if (!(await isAdmin())) { $("#admin").innerHTML = `<div style="padding:80px 0;max-width:560px"><h1 style="font-size:2rem">No admin access</h1><p class="muted" style="margin-top:10px">${esc(user.email)} isn't on the admin list. Sign out and use the team login, or ask an admin to add you in the Team tab.</p><button class="btn btn-ghost" id="so" type="button" style="margin-top:16px">Sign out</button></div>`; $("#so").onclick = async () => { await signOut(); location.reload(); }; return; }
  $("#admin").innerHTML = `<nav class="a-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="false">${l}${k === "review" ? '<span class="count" id="pending-count"></span>' : ""}</button>`).join("")}</nav><div class="a-panel" id="panel"></div>
    ${DEMO ? '<p class="faint small" style="margin:-50px 0 40px">Demo data lives in this browser. <button class="btn btn-ghost btn-sm" id="reset-demo" type="button">Reset sample data</button></p>' : ""}`;
  $$(".a-tabs button").forEach((b) => b.addEventListener("click", () => show(b.dataset.tab)));
  const r = $("#reset-demo"); if (r) r.addEventListener("click", () => { resetDemo(); location.reload(); });
  await load();
  show(location.hash.slice(1) || "overview");
  window.addEventListener("hashchange", () => { if (location.hash.slice(1) !== S.tab) show(location.hash.slice(1)); });
}
function loginForm() {
  $("#admin").innerHTML = `<div style="padding:64px 0;max-width:440px">
    <h1 style="font-size:2rem">Admin</h1><p class="muted" style="margin-top:8px">Sign in with the team login.</p>
    <form class="form-card" id="pw-form" style="margin-top:20px">
      <div class="field"><label for="pw-user">Username</label><input id="pw-user" autocomplete="username" required></div>
      <div class="field"><label for="pw-pass">Password</label><input id="pw-pass" type="password" autocomplete="current-password" required></div>
      <button class="btn" type="submit" style="width:100%">Sign in</button><p class="msg" id="pw-msg" role="alert"></p>
    </form>
    <p class="faint small" style="margin-top:14px">Have your own admin email? <a href="#" data-signin data-next="admin.html">Get a sign-in link instead</a>.</p></div>`;
  $("#pw-form").onsubmit = async (e) => {
    e.preventDefault(); const msg = $("#pw-msg"), btn = $("#pw-form button");
    btn.disabled = true; msg.className = "msg"; msg.textContent = "Signing in…";
    try { await signInWithPassword($("#pw-user").value, $("#pw-pass").value); location.reload(); }
    catch (err) { msg.className = "msg err"; msg.textContent = err.message; btn.disabled = false; }
  };
}
async function load() {
  [S.brands, S.quests, S.subs, S.creators, S.joins] = await Promise.all([admin.brands(), admin.quests(), admin.submissions(), admin.creators(), admin.joins()]);
  $("#pending-count").textContent = S.subs.filter((s) => s.status === "pending").length || "";
}
function show(tab) {
  S.tab = TABS.some(([k]) => k === tab) ? tab : "overview";
  $$(".a-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  try { history.replaceState(null, "", "#" + S.tab); } catch (e) {}
  ({ overview, review, quests, engagement, payoutsTab, brands, creators, team })[S.tab === "payouts" ? "payoutsTab" : S.tab]();
}
const questName = (id) => (S.quests.find((q) => q.id === id) || {}).title || "Unknown campaign";
const qOptions = (sel, all) => (all ? `<option value="">All campaigns</option>` : "") + S.quests.map((q) => `<option value="${esc(q.id)}" ${q.id === sel ? "selected" : ""}>${esc(q.brand?.name || "")}: ${esc(q.title)}${q.published ? "" : " (draft)"}</option>`).join("");
const linksHTML = (s) => PLATFORMS.filter(([k]) => safeUrl(s[k])).map(([k, l]) => `<a href="${esc(s[k])}" target="_blank" rel="noopener">${l}</a>`).join("") || '<span class="faint">No links</span>';
function csv(rows, name) {
  const text = rows.map((r) => r.map((c) => { const v = String(c ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- Overview ---------------- */
function overview() {
  const live = S.quests.filter((q) => q.published && questStatus(q) === "live");
  const approved = S.subs.filter((s) => s.status === "approved" || s.status === "featured");
  const cash = live.reduce((a, q) => a + rewardsSummary(q.rewards).cash, 0);
  $("#panel").innerHTML = `
  <div class="tiles">
    <div class="tile"><div class="l">Live campaigns</div><div class="v">${num(live.length)}</div><div class="s">${num(S.quests.filter((q) => !q.published).length)} drafts</div></div>
    <div class="tile"><div class="l">Creators signed up</div><div class="v">${num(S.creators.length)}</div><div class="s">${num(new Set(S.joins.map((j) => j.user_id)).size)} joined a campaign</div></div>
    <div class="tile"><div class="l">Waiting for review</div><div class="v">${num(S.subs.filter((s) => s.status === "pending").length)}</div><div class="s">Open Review videos</div></div>
    <div class="tile"><div class="l">Approved videos</div><div class="v">${num(approved.length)}</div><div class="s">${num(S.subs.length)} submitted in total</div></div>
    <div class="tile"><div class="l">Total engagement</div><div class="v">${compact(approved.reduce((a, s) => a + engTotal(s.engagement), 0))}</div><div class="s">Latest numbers, approved videos</div></div>
    <div class="tile"><div class="l">Cash in live campaigns</div><div class="v">${money(cash)}</div><div class="s">Prizes, pools, and bounty caps</div></div>
  </div>
  <section class="card"><h2>Campaigns</h2><p class="hint">Engagement is the sum of the latest views, likes, comments, shares, and saves on approved videos.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Campaign</th><th>Status</th><th>Dates</th><th class="r">Joined</th><th class="r">Videos</th><th class="r">To review</th><th class="r">Engagement</th><th class="r">Cost per 1K engagement</th></tr></thead><tbody>
    ${S.quests.map((q) => {
      const subs = S.subs.filter((s) => s.quest_id === q.id), ok = subs.filter((s) => s.status === "approved" || s.status === "featured");
      const eng = ok.reduce((a, s) => a + engTotal(s.engagement), 0), c = rewardsSummary(q.rewards).cash;
      const st = q.published ? questStatus(q) : "draft";
      return `<tr><td><a href="quest.html?q=${encodeURIComponent(q.slug)}" target="_blank"><b>${esc(q.title)}</b></a><div class="faint small">${esc(q.brand?.name || "")}</div></td>
        <td><span class="status ${st === "draft" ? "ended" : st}">${{ live: "Live", soon: "Upcoming", ended: "Ended", draft: "Draft" }[st]}</span></td>
        <td class="small">${esc(fmtDate(q.start_at))} to ${esc(fmtDate(q.end_at))}</td>
        <td class="r">${num(S.joins.filter((j) => j.quest_id === q.id).length)}</td><td class="r">${num(subs.length)}</td>
        <td class="r">${num(subs.filter((s) => s.status === "pending").length)}</td><td class="r">${num(eng)}</td>
        <td class="r">${eng && c ? money(c / (eng / 1000)) : "–"}</td></tr>`;
    }).join("") || '<tr><td colspan="8" class="faint">No campaigns yet. Create one in the Campaigns tab.</td></tr>'}
    </tbody></table></div></section>`;
}

/* ---------------- Review ---------------- */
function flags(s) {
  const q = S.quests.find((x) => x.id === s.quest_id), out = [];
  if (q && s.posted_on) {
    const d0 = new Date(q.start_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE }), d1 = new Date(q.end_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    if (s.posted_on < d0 || s.posted_on > d1) out.push("Posted outside campaign dates");
    const late = new Date(s.created_at) - new Date(s.posted_on + "T23:59:59+08:00");
    if (late > 2 * 86400000) out.push(`Sent ${Math.floor(late / 86400000) + 1} days after posting`);
  }
  if (q && q.platforms?.length && !PLATFORMS.some(([k]) => s[k] && q.platforms.includes(k))) out.push("Not on a campaign platform");
  return out;
}
function review() {
  const f = S.review;
  const counts = { pending: 0, approved: 0, featured: 0, rejected: 0 };
  S.subs.filter((s) => !f.quest || s.quest_id === f.quest).forEach((s) => counts[s.status]++);
  const q = f.q.toLowerCase();
  const rows = S.subs.filter((s) => (!f.quest || s.quest_id === f.quest) && (!f.status || s.status === f.status))
    .filter((s) => !q || [s.title, s.profile?.display_name, s.profile?.email, s.profile?.handle].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (f.status === "pending" ? (a.created_at > b.created_at ? 1 : -1) : (a.created_at > b.created_at ? -1 : 1)));
  $("#panel").innerHTML = `<section class="card"><h2>Review videos</h2><p class="hint">Approved and Featured videos show on the campaign page and count toward rewards. Featured videos are pinned first.</p>
    <div class="toolbar">
      <select id="rv-quest">${qOptions(f.quest, true)}</select>
      <select id="rv-status">${[["pending", "To review"], ["approved", "Approved"], ["featured", "Featured"], ["rejected", "Rejected"], ["", "All"]].map(([v, l]) => `<option value="${v}" ${v === f.status ? "selected" : ""}>${l}${v ? ` (${counts[v]})` : ""}</option>`).join("")}</select>
      <input class="grow" id="rv-q" type="search" placeholder="Search creator, email, or title" value="${esc(f.q)}">
    </div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sent</th><th>Creator</th><th>Video</th><th>Campaign</th><th>Decision</th><th>Note to creator</th></tr></thead><tbody>
    ${rows.map((s) => `<tr data-id="${esc(s.id)}">
      <td class="small faint">${esc(fmtWhen(s.created_at))}</td>
      <td><b>${esc(s.profile?.display_name || "Creator")}</b><div class="faint small">${esc(s.profile?.email || "")}</div>${s.profile?.tiktok ? `<div class="faint small">TikTok ${esc(s.profile.tiktok)}</div>` : ""}</td>
      <td><b>${esc(s.title)}</b><div class="faint small">Posted ${esc(s.posted_on)}</div><div class="links">${linksHTML(s)}</div>${flags(s).map((x) => `<span class="flag">${esc(x)}</span>`).join("")}</td>
      <td class="small">${esc(questName(s.quest_id))}</td>
      <td><div class="seg-a">${[["approved", "Approve"], ["featured", "Feature"], ["rejected", "Reject"], ["pending", "Undo"]].map(([v, l]) => `<button type="button" data-s="${v}" aria-pressed="${s.status === v}">${l}</button>`).join("")}</div><span class="saved"></span></td>
      <td><input class="note" value="${esc(s.admin_note || "")}" placeholder="Shown if rejected"></td></tr>`).join("") || `<tr><td colspan="6" class="faint" style="padding:24px">${f.status === "pending" ? "All caught up. Nothing waiting for review." : "No videos match."}</td></tr>`}
    </tbody></table></div></section>`;
  $("#rv-quest").onchange = (e) => { f.quest = e.target.value; review(); };
  $("#rv-status").onchange = (e) => { f.status = e.target.value; review(); };
  $("#rv-q").oninput = (e) => { f.q = e.target.value; clearTimeout(review.t); review.t = setTimeout(() => { review(); const i = $("#rv-q"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $$("#panel tr[data-id]").forEach((tr) => {
    const s = S.subs.find((x) => x.id === tr.dataset.id), msg = $(".saved", tr);
    $$(".seg-a button", tr).forEach((b) => b.onclick = async () => {
      if (s.status === b.dataset.s) return;
      $$(".seg-a button", tr).forEach((x) => (x.disabled = true));
      try { await admin.review(s.id, b.dataset.s, $(".note", tr).value); s.status = b.dataset.s; msg.className = "saved"; msg.textContent = "Saved"; $("#pending-count").textContent = S.subs.filter((x) => x.status === "pending").length || ""; setTimeout(review, 500); }
      catch (e) { msg.className = "saved err"; msg.textContent = "Couldn't save"; $$(".seg-a button", tr).forEach((x) => (x.disabled = false)); }
    });
    $(".note", tr).onchange = async (e) => { try { await admin.note(s.id, e.target.value); s.admin_note = e.target.value; msg.className = "saved"; msg.textContent = "Note saved"; } catch (err) { msg.className = "saved err"; msg.textContent = "Couldn't save"; } };
  });
}

/* ---------------- Campaigns ---------------- */
const toLocal = (iso) => iso ? new Date(new Date(iso).getTime() + 8 * 3600000).toISOString().slice(0, 16) : "";
const fromLocal = (v) => v ? new Date(v + ":00+08:00").toISOString() : "";
const slugify = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
function quests() {
  const cur = S.editQuest;
  $("#panel").innerHTML = `<div class="ed-grid">
    <section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px"><h2>Campaigns</h2><button class="btn btn-sm" id="new-q" type="button">New campaign</button></div>
      <div class="q-list">${S.quests.map((q) => `<button class="q-item ${cur && cur.id === q.id ? "on" : ""}" type="button" data-id="${esc(q.id)}" style="--brand:${esc(q.brand?.color || "#86C633")}"><span class="bar"></span>
        <span><b>${esc(q.title)}</b><span class="faint small" style="display:block">${esc(q.brand?.name || "")} · ${esc(fmtDate(q.start_at))} to ${esc(fmtDate(q.end_at))}</span></span>
        <span class="small">${q.published ? `<span class="status ${questStatus(q)}">${{ live: "Live", soon: "Upcoming", ended: "Ended" }[questStatus(q)]}</span>` : '<span class="faint">Draft</span>'}</span></button>`).join("") || '<p class="faint">No campaigns yet.</p>'}</div>
    </section>
    <section class="card" id="editor">${cur ? editorHTML(cur) : '<p class="faint">Pick a campaign to edit, or make a new one.</p>'}</section>
  </div>`;
  $("#new-q").onclick = () => {
    const now = new Date(); now.setUTCHours(16, 0, 0, 0);
    S.editQuest = { id: null, brand_id: S.brands[0]?.id, title: "", slug: "", summary: "", brief: "", rules: "", hashtags: [], platforms: ["tiktok", "instagram", "facebook"], brief_url: "", start_at: now.toISOString(), end_at: new Date(now.getTime() + 28 * 86400000).toISOString(), published: false, max_videos_per_creator: 10, rewards: [] };
    quests();
  };
  $$(".q-item").forEach((b) => b.onclick = () => { const q = S.quests.find((x) => x.id === b.dataset.id); S.editQuest = JSON.parse(JSON.stringify(q)); quests(); });
  if (cur) bindEditor();
}
function rewardRow(r, i) {
  const t = r.type;
  const f = (k, label, type = "text", ph = "") => `<div class="field"><label>${label}</label><input data-k="${k}" type="${type}" value="${esc(r[k] ?? "")}" placeholder="${esc(ph)}" ${type === "number" ? 'min="0" step="any"' : ""}></div>`;
  return `<div class="rw" data-i="${i}">
    <div class="rw-head"><select data-k="type">${Object.entries(REWARD_TYPES).map(([k, l]) => `<option value="${k}" ${k === t ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span><button class="btn btn-ghost btn-sm" type="button" data-up>Move up</button> <button class="btn btn-ghost btn-sm danger" type="button" data-del>Remove</button></span></div>
    <div class="row3">
      ${f("title", t === "physical" ? "Product name" : "Label", "text", t === "physical" ? "iPhone 16, JBL Flip 6…" : "Top creator")}
      ${f("amount", { fixed_prize: "Prize (₱)", pool_share: "Pool size (₱)", bounty: "Per video (₱)", commission: "Commission (%)", physical: "Estimated value (₱)" }[t], "number")}
      ${t === "fixed_prize" || t === "physical" ? f("rank_from", "From rank", "number", "1") : t === "bounty" ? f("quantity", "Max videos paid", "number", "Leave empty for no cap") : "<div></div>"}
      ${t === "fixed_prize" || t === "physical" ? f("rank_to", "To rank", "number", "Same as From") : ""}
    </div>
    ${t === "physical" ? f("image_url", "Product photo link (optional)", "url", "https://…") : ""}
    <div class="field"><label>Extra details (optional)</label><textarea data-k="description" placeholder="Shown under the reward">${esc(r.description || "")}</textarea></div>
  </div>`;
}
function editorHTML(q) {
  return `<h2>${q.id ? "Edit campaign" : "New campaign"}</h2>
  ${q.id ? `<p class="hint"><a href="quest.html?q=${encodeURIComponent(q.slug)}" target="_blank">Open the campaign page</a></p>` : '<p class="hint">Saved as a draft until you turn on Published.</p>'}
  <form id="q-form">
    <div class="row2">
      <div class="field"><label for="q-brand">Product</label><select id="q-brand" name="brand_id">${S.brands.map((b) => `<option value="${esc(b.id)}" ${b.id === q.brand_id ? "selected" : ""}>${esc(b.name)}${b.active ? "" : " (hidden)"}</option>`).join("")}</select></div>
      <div class="field"><label for="q-max">Max videos per creator</label><input id="q-max" name="max_videos_per_creator" type="number" min="1" max="100" value="${esc(q.max_videos_per_creator)}"></div>
    </div>
    <div class="field"><label for="q-title">Title</label><input id="q-title" name="title" required maxlength="90" value="${esc(q.title)}" placeholder="Show Onnit running your day"></div>
    <div class="field"><label for="q-slug">Link name</label><input id="q-slug" name="slug" required pattern="[a-z0-9\\-]{2,60}" value="${esc(q.slug)}"><span class="hint">Used in the page link: quest.html?q=<b id="slug-preview">${esc(q.slug || "…")}</b></span></div>
    <div class="field"><label for="q-sum">One-line summary</label><input id="q-sum" name="summary" maxlength="200" value="${esc(q.summary)}"></div>
    <div class="field"><label for="q-brief">What to make (brief)</label><textarea id="q-brief" name="brief" rows="5">${esc(q.brief)}</textarea></div>
    <div class="field"><label for="q-rules">Rules (one per line)</label><textarea id="q-rules" name="rules" rows="4">${esc(q.rules)}</textarea></div>
    <div class="row2">
      <div class="field"><label for="q-start">Starts (Manila time)</label><input id="q-start" name="start_at" type="datetime-local" required value="${toLocal(q.start_at)}"></div>
      <div class="field"><label for="q-end">Ends (Manila time)</label><input id="q-end" name="end_at" type="datetime-local" required value="${toLocal(q.end_at)}"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="q-tags">Hashtags</label><input id="q-tags" name="hashtags" value="${esc((q.hashtags || []).join(" "))}" placeholder="#OnnitCreator #OnnitPH"></div>
      <div class="field"><label for="q-brief-url">Full brief link (optional)</label><input id="q-brief-url" name="brief_url" type="url" value="${esc(q.brief_url || "")}" placeholder="Canva or Google Docs link"></div>
    </div>
    <div class="field"><label for="q-cover">Cover image link (optional)</label><input id="q-cover" name="cover_url" type="url" value="${esc(q.cover_url || "")}" placeholder="Square image works best"><span class="hint">Leave empty to use the product's Eden thumbnail.</span></div>
    <div class="field"><label>Platforms</label><div class="checks">${PLATFORMS.map(([k, l]) => `<label><input type="checkbox" name="platforms" value="${k}" ${(q.platforms || []).includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
    <h3 style="margin:18px 0 6px">Rewards</h3><p class="hint">Mix any reward types. Each one shows as its own card on the campaign page.</p>
    <div id="rw-list">${(q.rewards || []).map(rewardRow).join("")}</div>
    <div class="add-rw">${Object.entries(REWARD_TYPES).map(([k, l]) => `<button class="btn btn-ghost btn-sm" type="button" data-add="${k}">Add ${l.toLowerCase()}</button>`).join("")}</div>
    <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin-top:22px;padding-top:16px;border-top:1px solid var(--line)">
      <label class="switch"><input type="checkbox" name="published" ${q.published ? "checked" : ""}> Published (visible to creators)</label>
      <button class="btn" type="submit" style="margin-left:auto">Save campaign</button>
    </div>
    <p class="msg" id="q-msg" role="status"></p>
  </form>`;
}
function collectRewards() {
  return $$("#rw-list .rw").map((el) => { const r = {}; $$("[data-k]", el).forEach((i) => (r[i.dataset.k] = i.value)); return r; });
}
function bindEditor() {
  const q = S.editQuest, form = $("#q-form");
  const title = $("#q-title"), slug = $("#q-slug");
  let slugTouched = !!q.id;
  title.oninput = () => { if (!slugTouched) { slug.value = slugify((S.brands.find((b) => b.id === $("#q-brand").value)?.slug || "") + "-" + title.value); $("#slug-preview").textContent = slug.value || "…"; } };
  slug.oninput = () => { slugTouched = true; slug.value = slugify(slug.value); $("#slug-preview").textContent = slug.value || "…"; };
  const rerender = () => { q.rewards = collectRewards(); $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); };
  function bindRewards() {
    $$("#rw-list .rw").forEach((el) => {
      const i = Number(el.dataset.i);
      $("[data-k=type]", el).onchange = rerender;
      $("[data-del]", el).onclick = () => { q.rewards = collectRewards(); q.rewards.splice(i, 1); $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); };
      $("[data-up]", el).onclick = () => { if (!i) return; q.rewards = collectRewards(); [q.rewards[i - 1], q.rewards[i]] = [q.rewards[i], q.rewards[i - 1]]; $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); };
    });
  }
  bindRewards();
  $$("[data-add]").forEach((b) => b.onclick = () => { q.rewards = collectRewards(); q.rewards.push({ type: b.dataset.add, title: "", amount: "", rank_from: b.dataset.add === "fixed_prize" || b.dataset.add === "physical" ? 1 : "", rank_to: "", quantity: "", description: "", image_url: "" }); $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const msg = $("#q-msg"), fd = new FormData(form);
    const data = { id: q.id, brand_id: fd.get("brand_id"), title: fd.get("title").trim(), slug: fd.get("slug").trim(), summary: fd.get("summary"), brief: fd.get("brief"), rules: fd.get("rules"),
      start_at: fromLocal(fd.get("start_at")), end_at: fromLocal(fd.get("end_at")), hashtags: String(fd.get("hashtags") || "").split(/[\s,]+/).filter(Boolean).map((h) => (h.startsWith("#") ? h : "#" + h)),
      brief_url: fd.get("brief_url"), cover_url: fd.get("cover_url"), platforms: fd.getAll("platforms"), published: fd.get("published") === "on", max_videos_per_creator: fd.get("max_videos_per_creator") };
    const rewards = collectRewards();
    const err = !data.title ? "Add a title." : !/^[a-z0-9-]{2,60}$/.test(data.slug) ? "The link name can only use lowercase letters, numbers, and dashes." : !data.start_at || !data.end_at || data.end_at <= data.start_at ? "The end must be after the start." : !data.platforms.length ? "Pick at least one platform." :
      S.quests.some((x) => x.slug === data.slug && x.id !== q.id) ? "Another campaign already uses that link name." :
      rewards.some((r) => r.type !== "physical" && !(Number(r.amount) > 0)) ? "Every cash or commission reward needs an amount." : rewards.some((r) => r.type === "physical" && !r.title.trim()) ? "Name each product prize." : "";
    if (err) { msg.className = "msg err"; msg.textContent = err; return; }
    const btn = $("button[type=submit]", form); btn.disabled = true; msg.className = "msg"; msg.textContent = "Saving…";
    try {
      const id = await admin.saveQuest(data, rewards);
      await load(); S.editQuest = JSON.parse(JSON.stringify(S.quests.find((x) => x.id === id))); quests(); toast("Quest saved");
    } catch (ex) { msg.className = "msg err"; msg.textContent = "Couldn't save: " + ex.message; btn.disabled = false; }
  };
}

/* ---------------- Engagement ---------------- */
function engagement() {
  if (!S.engQuest) S.engQuest = (S.quests.find((q) => q.published && questStatus(q) === "live") || S.quests[0] || {}).id || "";
  const subs = S.subs.filter((s) => s.quest_id === S.engQuest && (s.status === "approved" || s.status === "featured"));
  const rows = subs.flatMap((s) => PLATFORMS.filter(([k]) => safeUrl(s[k])).map(([k, l]) => ({ s, k, l, e: (s.engagement || []).find((e) => e.platform === k) || {} })));
  $("#panel").innerHTML = `<section class="card"><h2>Engagement</h2><p class="hint">Type the latest public numbers for each approved post. Every save adds a new check, so the history is kept and the leaderboard uses the newest one.</p>
    <div class="toolbar"><select id="eng-q">${qOptions(S.engQuest)}</select><span class="faint small">${num(subs.length)} approved videos, ${num(rows.length)} links</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Video</th><th>Platform</th>${METRICS.map((m) => `<th class="r">${m[0].toUpperCase() + m.slice(1)}</th>`).join("")}<th>Last checked</th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr data-i="${i}"><td><b>${esc(r.s.title)}</b><div class="faint small">${esc(r.s.profile?.display_name || "")}</div></td><td><a href="${esc(r.s[r.k])}" target="_blank" rel="noopener"><b>${r.l}</b></a></td>
      ${METRICS.map((m) => `<td class="r"><input class="n" data-m="${m}" inputmode="numeric" value="${r.e[m] ?? ""}" data-was="${r.e[m] ?? ""}"></td>`).join("")}<td class="small faint">${r.e.checked_at ? esc(fmtWhen(r.e.checked_at)) : "Never"}</td></tr>`).join("") || '<tr><td colspan="8" class="faint" style="padding:24px">No approved videos in this campaign yet.</td></tr>'}
    </tbody></table></div>
    ${rows.length ? '<div style="display:flex;gap:12px;align-items:center;margin-top:14px"><button class="btn" id="eng-save" type="button">Save changed numbers</button><span class="msg" id="eng-msg"></span></div>' : ""}
  </section>
  <section class="card"><h2>Paste numbers from a sheet</h2><p class="hint">One line per post: link, views, likes, comments, shares, saves. Lines are matched to approved videos by their link. Handy for Onnit's daily Engagement export.</p>
    <textarea id="eng-paste" class="input" rows="5" placeholder="https://www.tiktok.com/@juana/video/123, 12000, 900, 40, 22, 15"></textarea>
    <div style="display:flex;gap:12px;align-items:center;margin-top:10px"><button class="btn btn-ghost" id="eng-import" type="button">Import lines</button><span class="msg" id="imp-msg"></span></div>
  </section>`;
  $("#eng-q").onchange = (e) => { S.engQuest = e.target.value; engagement(); };
  const save = $("#eng-save");
  if (save) save.onclick = async () => {
    const out = [];
    $$("#panel tr[data-i]").forEach((tr) => {
      const r = rows[Number(tr.dataset.i)], ins = $$("input.n", tr);
      if (!ins.some((i) => i.value.trim() !== i.dataset.was)) return;
      const bad = ins.find((i) => i.value.trim() && !/^\d[\d,]*$/.test(i.value.trim()));
      if (bad) { bad.classList.add("invalid"); return; }
      const row = { submission_id: r.s.id, platform: r.k }; ins.forEach((i) => (row[i.dataset.m] = i.value.replace(/,/g, "").trim()));
      out.push(row);
    });
    const msg = $("#eng-msg");
    if ($("#panel .invalid")) { msg.className = "msg err"; msg.textContent = "Numbers only in the highlighted boxes."; return; }
    if (!out.length) { msg.className = "msg"; msg.textContent = "Nothing changed."; return; }
    save.disabled = true;
    try { await admin.addEngagement(out); await load(); engagement(); toast(`Saved ${out.length} check${out.length === 1 ? "" : "s"}`); } catch (e) { msg.className = "msg err"; msg.textContent = "Couldn't save: " + e.message; save.disabled = false; }
  };
  $("#eng-import").onclick = async () => {
    const msg = $("#imp-msg"), norm = (u) => String(u || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^(www|m|vm|vt)\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
    const index = new Map(); S.subs.filter((s) => s.status === "approved" || s.status === "featured").forEach((s) => PLATFORMS.forEach(([k]) => { if (s[k]) index.set(norm(s[k]), { s, k }); }));
    const out = [], missed = [];
    $("#eng-paste").value.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
      const parts = line.split(/\t|,(?=\s*[\d"]|\s*$)|\s{2,}/).map((x) => x.trim().replace(/^"|"$/g, ""));
      const hit = index.get(norm(parts[0]));
      if (!hit) { missed.push(parts[0]); return; }
      const row = { submission_id: hit.s.id, platform: hit.k, source: "import" };
      METRICS.forEach((m, i) => { const v = (parts[i + 1] || "").replace(/,/g, ""); row[m] = /^\d+$/.test(v) ? v : ""; });
      out.push(row);
    });
    if (!out.length) { msg.className = "msg err"; msg.textContent = missed.length ? "None of those links match an approved video." : "Paste at least one line."; return; }
    try { await admin.addEngagement(out); await load(); engagement(); toast(`Imported ${out.length} line${out.length === 1 ? "" : "s"}${missed.length ? `, ${missed.length} didn't match` : ""}`); }
    catch (e) { msg.className = "msg err"; msg.textContent = "Couldn't import: " + e.message; }
  };
}

/* ---------------- Payouts ---------------- */
function boardFor(questId) {
  const subs = S.subs.filter((s) => s.quest_id === questId && (s.status === "approved" || s.status === "featured"));
  const by = new Map();
  subs.forEach((s) => { const k = s.user_id; if (!by.has(k)) by.set(k, { user_id: k, profile: s.profile || {}, videos: 0, engagement: 0, views: 0 }); const t = by.get(k); t.videos++; t.engagement += engTotal(s.engagement); t.views += (s.engagement || []).reduce((a, e) => a + (Number(e.views) || 0), 0); });
  const rows = [...by.values()].sort((a, b) => b.engagement - a.engagement), total = rows.reduce((a, r) => a + r.engagement, 0);
  let rank = 0, prev = null;
  return rows.map((r, i) => { if (r.engagement !== prev) { rank = i + 1; prev = r.engagement; } return { ...r, rank, share: total ? r.engagement / total : 0 }; });
}
function payoutsTab() {
  if (!S.payQuest) S.payQuest = (S.quests.find((q) => q.published && questStatus(q) !== "soon") || S.quests[0] || {}).id || "";
  const q = S.quests.find((x) => x.id === S.payQuest);
  const board = q ? boardFor(q.id) : [];
  const pays = q ? payouts(q.rewards, board, new Map(board.map((b) => [b.user_id, b.videos]))) : new Map();
  const totalCash = [...pays.values()].reduce((a, p) => a + p.cash, 0);
  const commission = (q?.rewards || []).find((r) => r.type === "commission");
  $("#panel").innerHTML = `<section class="card"><h2>Payouts</h2><p class="hint">Calculated from approved videos and the latest engagement. Fixed and product prizes go by rank, the pool by engagement share, and bounties by approved video count (oldest first, up to the cap). Check the numbers before paying.</p>
    <div class="toolbar"><select id="pay-q">${qOptions(S.payQuest)}</select>${q ? `<span class="faint small">${q.published ? ({ live: "Still live: these are estimates", soon: "Not started", ended: "Ended: final numbers" })[questStatus(q)] : "Draft"}</span>` : ""}<span class="grow"></span><button class="btn btn-ghost btn-sm" id="pay-csv" type="button">Download CSV</button></div>
    ${q ? `<div class="tiles"><div class="tile"><div class="l">Cash to pay</div><div class="v">${money(totalCash)}</div><div class="s">Budgeted ${money(rewardsSummary(q.rewards).cash)}</div></div>
      <div class="tile"><div class="l">Product prizes</div><div class="v">${num([...pays.values()].reduce((a, p) => a + p.items.length, 0))}</div><div class="s">${esc(rewardsSummary(q.rewards).items.join(", ") || "None")}</div></div>
      <div class="tile"><div class="l">Creators earning</div><div class="v">${num([...pays.values()].filter((p) => p.cash || p.items.length).length)}</div><div class="s">of ${num(board.length)} with approved videos</div></div></div>` : ""}
    ${commission ? `<p class="flag" style="margin-bottom:12px">Referral commission (${esc(commission.amount)}%) is tracked in the product's own referral system, not here.</p>` : ""}
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th class="r">Rank</th><th>Creator</th><th>Email</th><th class="r">Videos</th><th class="r">Engagement</th><th class="r">Share</th><th class="r">Cash</th><th>Products</th></tr></thead><tbody>
    ${board.map((b) => { const p = pays.get(b.user_id) || { cash: 0, items: [] }; return `<tr><td class="r">${b.rank}</td><td><b>${esc(b.profile.display_name || "Creator")}</b></td><td class="small">${esc(b.profile.email || "")}</td><td class="r">${num(b.videos)}</td><td class="r">${num(b.engagement)}</td><td class="r">${(b.share * 100).toFixed(1)}%</td><td class="r"><b>${p.cash ? money(p.cash) : "–"}</b></td><td>${esc(p.items.join(", "))}</td></tr>`; }).join("") || '<tr><td colspan="8" class="faint" style="padding:24px">No approved videos yet.</td></tr>'}
    </tbody></table></div></section>`;
  $("#pay-q").onchange = (e) => { S.payQuest = e.target.value; payoutsTab(); };
  $("#pay-csv").onclick = () => csv([["Rank", "Creator", "Email", "Videos", "Engagement", "Share", "Cash (PHP)", "Products"], ...board.map((b) => { const p = pays.get(b.user_id) || { cash: 0, items: [] }; return [b.rank, b.profile.display_name, b.profile.email, b.videos, b.engagement, (b.share * 100).toFixed(2) + "%", p.cash, p.items.join("; ")]; })], `payouts-${q?.slug || "quest"}.csv`);
}

/* ---------------- Brands ---------------- */
function brands(edit) {
  const b = edit || null;
  $("#panel").innerHTML = `<div class="ed-grid">
    <section class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px"><h2>Brands</h2><button class="btn btn-sm" type="button" id="new-b">Add brand</button></div>
      <div class="q-list">${S.brands.map((x) => `<button class="q-item ${b && b.id === x.id ? "on" : ""}" type="button" data-id="${esc(x.id)}" style="--brand:${esc(x.color)}"><span class="bar"></span><span><b>${esc(x.name)}</b><span class="faint small" style="display:block">${esc(x.tagline)}</span></span><span class="small ${x.active ? "" : "faint"}">${x.active ? "Shown" : "Hidden"}</span></button>`).join("")}</div></section>
    <section class="card">${b ? `<h2>${b.id ? "Edit brand" : "New brand"}</h2>
      <form id="b-form" style="margin-top:12px">
        <div class="row2"><div class="field"><label>Name</label><input name="name" required value="${esc(b.name || "")}"></div><div class="field"><label>Link name</label><input name="slug" required pattern="[a-z0-9\\-]{2,40}" value="${esc(b.slug || "")}"></div></div>
        <div class="field"><label>Tagline</label><input name="tagline" maxlength="90" value="${esc(b.tagline || "")}"></div>
        <div class="field"><label>Website</label><input name="url" type="url" value="${esc(b.url || "")}"></div>
        <div class="field"><label>Logo image link (optional)</label><input name="logo_url" type="url" value="${esc(b.logo_url || "")}" placeholder="Square image works best"></div>
        <div class="row2"><div class="field"><label>Brand color</label><input name="color" type="color" value="${esc(b.color || "#86C633")}" style="height:46px;padding:4px"></div><div class="field"><label>Order</label><input name="sort" type="number" value="${esc(b.sort ?? 100)}"></div></div>
        <label class="switch"><input type="checkbox" name="active" ${b.active !== false ? "checked" : ""}> Show this brand to creators</label>
        <div style="margin-top:16px"><button class="btn" type="submit">Save brand</button></div><p class="msg" id="b-msg"></p>
      </form>` : '<p class="faint">Pick a brand to edit, or add a new one. Hidden brands don\'t show on the site, but you can still prepare campaigns for them.</p>'}</section></div>`;
  $("#new-b").onclick = () => brands({ active: true, color: "#86C633", sort: 100 });
  $$(".q-item").forEach((x) => x.onclick = () => brands(S.brands.find((y) => y.id === x.dataset.id)));
  const f = $("#b-form");
  if (f) f.onsubmit = async (e) => {
    e.preventDefault(); const fd = Object.fromEntries(new FormData(f).entries()); fd.active = !!fd.active; fd.id = b.id; fd.slug = slugify(fd.slug);
    try { await admin.saveBrand(fd); await load(); brands(S.brands.find((y) => y.slug === fd.slug)); toast("Brand saved"); } catch (ex) { $("#b-msg").className = "msg err"; $("#b-msg").textContent = "Couldn't save: " + ex.message; }
  };
}

/* ---------------- Creators ---------------- */
function creators() {
  const rows = S.creators.map((p) => ({ p, quests: S.joins.filter((j) => j.user_id === p.id).length, subs: S.subs.filter((s) => s.user_id === p.id), }));
  $("#panel").innerHTML = `<section class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2>Creators</h2><button class="btn btn-ghost btn-sm" id="cr-csv" type="button">Download CSV</button></div><p class="hint">Everyone who has signed in. Emails are only visible to admins.</p>
    <div class="toolbar"><input class="grow" id="cr-q" type="search" placeholder="Search name, email, or handle"></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Creator</th><th>Email</th><th>Socials</th><th class="r">Campaigns</th><th class="r">Videos</th><th class="r">Approved</th><th class="r">Engagement</th><th>Joined</th></tr></thead><tbody id="cr-body"></tbody></table></div></section>`;
  const draw = () => {
    const q = $("#cr-q").value.toLowerCase();
    $("#cr-body").innerHTML = rows.filter((r) => !q || [r.p.display_name, r.p.email, r.p.handle].join(" ").toLowerCase().includes(q)).map((r) => {
      const ok = r.subs.filter((s) => s.status === "approved" || s.status === "featured");
      return `<tr><td><b>${esc(r.p.display_name || "Creator")}</b>${r.p.handle ? `<div class="faint small">@${esc(r.p.handle)}</div>` : ""}</td><td class="small">${esc(r.p.email || "")}</td>
        <td class="small">${["tiktok", "instagram", "facebook", "youtube", "threads", "x"].filter((k) => r.p[k]).map((k) => `${k === "x" ? "X" : k[0].toUpperCase() + k.slice(1)}: ${esc(r.p[k])}`).join("<br>") || '<span class="faint">None</span>'}</td>
        <td class="r">${num(r.quests)}</td><td class="r">${num(r.subs.length)}</td><td class="r">${num(ok.length)}</td><td class="r">${num(ok.reduce((a, s) => a + engTotal(s.engagement), 0))}</td><td class="small faint">${r.p.created_at ? esc(fmtDate(r.p.created_at)) : ""}</td></tr>`;
    }).join("") || '<tr><td colspan="8" class="faint">No creators yet.</td></tr>';
  };
  draw(); $("#cr-q").oninput = draw;
  $("#cr-csv").onclick = () => csv([["Name", "Email", "Handle", "TikTok", "Instagram", "Facebook", "YouTube", "Threads", "X", "City", "Quests", "Videos"], ...rows.map((r) => [r.p.display_name, r.p.email, r.p.handle, r.p.tiktok, r.p.instagram, r.p.facebook, r.p.youtube, r.p.threads, r.p.x, r.p.city, r.quests, r.subs.length])], "eden-creators.csv");
}

/* ---------------- Team ---------------- */
async function team() {
  const list = await admin.admins();
  $("#panel").innerHTML = `<section class="card" style="max-width:640px"><h2>Team</h2><p class="hint">People on this list can open this admin page. They sign in with the same email link as creators.</p>
    <div class="tbl-wrap"><table class="tbl"><tbody>${list.map((a) => `<tr><td>${esc(a.email)}</td><td class="r"><button class="btn btn-ghost btn-sm danger" type="button" data-rm="${esc(a.email)}">Remove</button></td></tr>`).join("")}</tbody></table></div>
    <form id="t-form" class="toolbar" style="margin-top:14px"><input class="grow" id="t-email" type="email" placeholder="name@edenholdingsinc.com" required><button class="btn btn-sm" type="submit">Add admin</button></form><p class="msg" id="t-msg"></p></section>`;
  $("#t-form").onsubmit = async (e) => { e.preventDefault(); try { await admin.addAdmin($("#t-email").value); toast("Admin added"); team(); } catch (ex) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = ex.message; } };
  $$("[data-rm]").forEach((b) => b.onclick = async () => {
    if (list.length === 1) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = "Keep at least one admin."; return; }
    if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Confirm remove"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "Remove"; }, 3000); return; }
    try { await admin.removeAdmin(b.dataset.rm); toast("Admin removed"); team(); } catch (ex) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = ex.message; }
  });
}
main();
