import { admin, isAdmin, adminListed, mfaState, mfaEnroll, mfaVerify, questChat, normHandle, normLink, SOCIALS, questStatus, rewardsSummary, payouts, PLATFORMS, DEMO, resetDemo, signInWithPassword, signOut } from "./api.js?v=s2";
import { TIMEZONE } from "./config.js?v=s2";
import { columnChart, lineChart, barList, compactNum, PLATFORM_COLORS, SINGLE } from "./charts.js?v=s2";
import { $, $$, esc, safeUrl, num, money, compact, fmtDate, fmtWhen, mountHeader, toast, REWARD_TYPES, rankLabel, rewardHeadline } from "./ui.js?v=s2";

const METRICS = ["views", "likes", "comments", "shares", "saves"];
// Numbers that don't look like real engagement (bought likes, pods, bots)
function oddEng(list) {
  const out = new Set();
  (list || []).forEach((e) => {
    const v = Number(e.views) || 0, l = Number(e.likes) || 0, c = Number(e.comments) || 0, sh = Number(e.shares) || 0;
    if (v >= 500 && l / v > 0.35) out.add("Likes unusually high for the views");
    if (v >= 500 && c / v > 0.08) out.add("Comments unusually high for the views");
    if (v >= 500 && sh / v > 0.2) out.add("Shares unusually high for the views");
    if (v >= 5000 && l === 0) out.add("Many views but no likes");
  });
  return [...out];
}
const engTotal = (list) => (list || []).reduce((a, e) => a + METRICS.reduce((x, k) => x + (Number(e[k]) || 0), 0), 0);
const TABS = [["overview", "Overview"], ["insights", "What's working"], ["review", "Review videos"], ["import", "Import posts"], ["quests", "Campaigns"], ["engagement", "Engagement"], ["traffic", "Traffic"], ["signups", "Sign-ups"], ["payouts", "Payouts"], ["brands", "Brands"], ["creators", "Creators"], ["team", "Team"]];
let S = { tab: "overview", brands: [], quests: [], subs: [], creators: [], joins: [], links: [], editQuest: null, review: { quest: "", status: "pending", q: "", ads: false }, engQuest: "", payQuest: "", sigQuest: "", ov: { period: "week", quest: "", brand: "", metric: "engagement" }, events: null };
const linkRow = (questId, userId) => S.links.find((l) => l.quest_id === questId && l.user_id === userId) || { clicks: 0, signups: 0, purchases: 0, ref_code: "" };
const questSignups = (questId) => S.links.filter((l) => l.quest_id === questId).reduce((a, l) => a + Number(l.signups || 0), 0);

async function main() {
  const user = await mountHeader();
  if (!user) { loginForm(); return; }
  if (!DEMO && (await adminListed())) { const st = await mfaState(); if (st.level !== "aal2") { mfaScreen(user, st); return; } }
  if (!(await isAdmin())) { $("#admin").innerHTML = `<div style="padding:80px 0;max-width:560px"><h1 style="font-size:2rem">No admin access</h1><p class="muted" style="margin-top:10px">${esc(user.email)} isn't on the admin list. Sign out and use the team login, or ask an admin to add you in the Team tab.</p><button class="btn btn-ghost" id="so" type="button" style="margin-top:16px">Sign out</button></div>`; $("#so").onclick = async () => { await signOut(); location.reload(); }; return; }
  $("#admin").innerHTML = `<nav class="a-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="false">${l}${k === "review" ? '<span class="count" id="pending-count"></span>' : ""}</button>`).join("")}</nav><div class="a-panel" id="panel"></div>
    ${DEMO ? '<p class="faint small" style="margin:-50px 0 40px">Demo data lives in this browser. <button class="btn btn-ghost btn-sm" id="reset-demo" type="button">Reset sample data</button></p>' : ""}`;
  $$(".a-tabs button").forEach((b) => b.addEventListener("click", () => show(b.dataset.tab)));
  const r = $("#reset-demo"); if (r) r.addEventListener("click", () => { resetDemo(); location.reload(); });
  await load();
  show(location.hash.slice(1) || "overview");
  window.addEventListener("hashchange", () => { if (location.hash.slice(1) !== S.tab) show(location.hash.slice(1)); });
}
function mfaScreen(user, st) {
  const enrolling = !(st.verified || []).length;
  const box = $("#admin");
  const codeForm = (label) => `<form class="form-card" id="mfa-form" style="margin-top:18px">
      <div class="field"><label for="mfa-code">${label}</label><input id="mfa-code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7" required placeholder="123456" style="font-size:1.4rem;letter-spacing:.2em"></div>
      <button class="btn" type="submit" style="width:100%">${enrolling ? "Turn on two-step login" : "Verify"}</button><p class="msg" id="mfa-msg" role="alert"></p></form>`;
  const head = `<div style="padding:56px 0;max-width:480px"><h1 style="font-size:2rem">Two-step login</h1>`;
  const foot = `<p class="faint small" style="margin-top:14px">Signed in as ${esc(user.email)}. <a href="#" id="mfa-out">Sign out</a></p></div>`;
  const bind = (factorId) => {
    $("#mfa-out").onclick = async (e) => { e.preventDefault(); await signOut(); location.reload(); };
    $("#mfa-code").focus();
    $("#mfa-form").onsubmit = async (e) => {
      e.preventDefault(); const msg = $("#mfa-msg"), btn = $("#mfa-form button");
      btn.disabled = true; msg.className = "msg"; msg.textContent = "Checking…";
      try { await mfaVerify(factorId, $("#mfa-code").value); location.reload(); }
      catch (err) { msg.className = "msg err"; msg.textContent = err.message; btn.disabled = false; $("#mfa-code").select(); }
    };
  };
  if (!enrolling) {
    box.innerHTML = head + `<p class="muted" style="margin-top:8px">Open your authenticator app and enter the 6-digit code for Grove Creators.</p>` + codeForm("6-digit code") + foot;
    bind(st.verified[0].id); return;
  }
  box.innerHTML = head + `<p class="muted" style="margin-top:8px">Admins need a second step to sign in. Set it up once, takes a minute.</p><p class="muted small" style="margin-top:10px">Loading…</p>` + foot;
  mfaEnroll().then(({ factorId, qr, secret }) => {
    box.innerHTML = head + `<ol class="mfa-steps">
        <li>Install an authenticator app on your phone, like Google Authenticator, Microsoft Authenticator, or 1Password.</li>
        <li>In the app, add an account and scan this code.<div class="mfa-qr"><img src="${esc(qr)}" alt="QR code to add Grove Creators to your authenticator app" width="180" height="180"></div>
          Can't scan? Enter this key instead: <code class="mfa-secret">${esc(secret.replace(/(.{4})/g, "$1 ").trim())}</code></li>
        <li>Type the 6-digit code the app shows.</li></ol>` + codeForm("6-digit code from the app") + foot;
    bind(factorId);
  }).catch((err) => { box.innerHTML = head + `<p class="msg err" style="margin-top:12px">${esc(err.message)}</p>` + foot; $("#mfa-out").onclick = async (e) => { e.preventDefault(); await signOut(); location.reload(); }; });
}
function loginForm() {
  $("#admin").innerHTML = `<div style="padding:64px 0;max-width:440px">
    <h1 style="font-size:2rem">Admin</h1><p class="muted" style="margin-top:8px">Sign in with your team email and password.</p>
    <form class="form-card" id="pw-form" style="margin-top:20px">
      <div class="field"><label for="pw-user">Email</label><input id="pw-user" type="email" autocomplete="username" required></div>
      <div class="field"><label for="pw-pass">Password</label><input id="pw-pass" type="password" autocomplete="current-password" required></div>
      <button class="btn" type="submit" style="width:100%">Sign in</button><p class="msg" id="pw-msg" role="alert"></p>
    </form>
    <p class="faint small" style="margin-top:14px">Have your own admin email? <a href="#" data-signin data-next="admin.html">Sign in with your email instead</a>.</p></div>`;
  $("#pw-form").onsubmit = async (e) => {
    e.preventDefault(); const msg = $("#pw-msg"), btn = $("#pw-form button");
    btn.disabled = true; msg.className = "msg"; msg.textContent = "Signing in…";
    try { await signInWithPassword($("#pw-user").value, $("#pw-pass").value); location.reload(); }
    catch (err) { msg.className = "msg err"; msg.textContent = err.message; btn.disabled = false; }
  };
}
async function load() {
  S.events = null;
  [S.brands, S.quests, S.subs, S.creators, S.joins, S.links] = await Promise.all([admin.brands(), admin.quests(), admin.submissions(), admin.creators(), admin.joins(), admin.linkStats().catch(() => [])]);
  $("#pending-count").textContent = S.subs.filter((s) => s.status === "pending").length || "";
}
function show(tab) {
  S.tab = TABS.some(([k]) => k === tab) ? tab : "overview";
  $$(".a-tabs button").forEach((b) => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  try { history.replaceState(null, "", "#" + S.tab); } catch (e) {}
  ({ overview, insights, review, import: importTab, quests, engagement, traffic, signups, payoutsTab, brands, creators, team })[S.tab === "payouts" ? "payoutsTab" : S.tab]();
}
const questName = (id) => (S.quests.find((q) => q.id === id) || {}).title || "Unknown campaign";
const qOptions = (sel, all) => (all ? `<option value="">All campaigns</option>` : "") + S.quests.map((q) => `<option value="${esc(q.id)}" ${q.id === sel ? "selected" : ""}>${esc(q.brand?.name || "")}: ${esc(q.title)}${q.published ? "" : " (draft)"}</option>`).join("");
const linksHTML = (s) => PLATFORMS.filter(([k]) => safeUrl(s[k])).map(([k, l]) => `<a href="${esc(s[k])}" target="_blank" rel="noopener">${l}</a>`).join("") || '<span class="faint">No links</span>';
function csv(rows, name) {
  const text = rows.map((r) => r.map((c) => { const v = String(c ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- Overview ---------------- */
/* Time ranges in Philippine time (UTC+8, no daylight saving) */
const HOUR = 3600000, DAY = 86400000, PH = 8 * HOUR;
const phMidnight = (t) => Math.floor((t + PH) / DAY) * DAY - PH;
const PERIODS = [["today", "Today"], ["week", "Week"], ["month", "Month"], ["all", "All"]];
function periodRange(period) {
  const now = Date.now(), today = phMidnight(now);
  if (period === "today") return { start: today, end: today + DAY, step: HOUR };
  if (period === "week") return { start: today - 6 * DAY, end: today + DAY, step: DAY };
  if (period === "month") return { start: today - 29 * DAY, end: today + DAY, step: DAY };
  const times = [...S.subs.map((x) => +new Date(x.created_at)), ...S.joins.map((x) => +new Date(x.joined_at)), ...(S.events || []).map((e) => e[0] * 1000)].filter((t) => t > 0);
  const first = phMidnight(times.length ? Math.min(...times) : today - 29 * DAY);
  const days = Math.round((today + DAY - first) / DAY);
  return days > 92 ? { start: first, end: today + DAY, step: 7 * DAY } : { start: first, end: today + DAY, step: DAY };
}
function buckets(r) {
  const out = [];
  for (let t = r.start; t < r.end; t += r.step) {
    const d = new Date(t + PH);
    const label = r.step === HOUR ? `${d.getUTCHours() % 12 || 12}${d.getUTCHours() < 12 ? "am" : "pm"}` : d.toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });
    const tip = r.step === HOUR ? `${label}–${(d.getUTCHours() + 1) % 12 || 12}${d.getUTCHours() + 1 < 12 || d.getUTCHours() + 1 === 24 ? "am" : "pm"}` : r.step === DAY ? d.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : `Week of ${label}`;
    out.push({ t, label, tip });
  }
  return out;
}
const bucketOf = (r, t) => (t < r.start || t >= r.end ? -1 : Math.floor((t - r.start) / r.step));
const latestByPlatform = (list) => { const m = new Map(); (list || []).forEach((e) => { const k = e.platform || "other", c = m.get(k); if (!c || new Date(e.checked_at || 0) >= new Date(c.checked_at || 0)) m.set(k, e); }); return [...m.values()]; };
const OV_METRICS = [["engagement", "Engagement"], ["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["shares", "Shares"], ["saves", "Saves"]];
const metricOf = (e, m) => (m === "engagement" ? METRICS.reduce((a, k) => a + (Number(e[k]) || 0), 0) : Number(e[m]) || 0);

// One filter row shared by Overview and What's working
function filterBarHTML(periodName) {
  const f = S.ov;
  return `<div class="toolbar ov-bar">
    <div class="seg-a" role="group" aria-label="Time range">${PERIODS.map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${f.period === k}">${l}</button>`).join("")}</div>
    <select id="ov-brand" aria-label="Brand"><option value="">All brands</option>${S.brands.map((b) => `<option value="${esc(b.id)}" ${f.brand === b.id ? "selected" : ""}>${esc(b.name)}</option>`).join("")}</select>
    <select id="ov-q" aria-label="Campaign"><option value="">All campaigns</option>${S.quests.filter((q) => !f.brand || q.brand_id === f.brand).map((q) => `<option value="${esc(q.id)}" ${f.quest === q.id ? "selected" : ""}>${esc(q.title)}</option>`).join("")}</select>
    <span class="grow"></span><span class="faint small">Showing ${esc(periodName)} · Philippine time</span>
  </div>`;
}
function bindFilterBar(rerender) {
  const f = S.ov;
  $$(".ov-bar [data-p]").forEach((b) => (b.onclick = () => { f.period = b.dataset.p; rerender(); }));
  $("#ov-brand").onchange = (e) => { f.brand = e.target.value; if (f.quest && f.brand && S.quests.find((q) => q.id === f.quest)?.brand_id !== f.brand) f.quest = ""; rerender(); };
  $("#ov-q").onchange = (e) => { f.quest = e.target.value; rerender(); };
}
const PERIOD_NAMES = { today: "today", week: "the last 7 days", month: "the last 30 days", all: "all time" };
const pct = (a, b, d = 1) => (b ? ((a / b) * 100).toFixed(d) + "%" : "–");

/* ---------------- What's working ---------------- */
async function insights() {
  if (!S.events) { $("#panel").innerHTML = '<div class="empty">Loading…</div>'; try { S.events = await admin.linkEvents(null); } catch (e) { console.error(e); S.events = []; } }
  const f = S.ov, r = periodRange(f.period);
  const inQ = (qid) => { const q = S.quests.find((x) => x.id === qid); return q && (!f.quest || q.id === f.quest) && (!f.brand || q.brand_id === f.brand); };
  const inR = (t) => { t = +new Date(t); return t >= r.start && t < r.end; };
  const ok = S.subs.filter((x) => (x.status === "approved" || x.status === "featured") && inQ(x.quest_id) && inR(x.created_at));
  const ev = (S.events || []).filter((e) => inQ(e[1]) && inR(e[0] * 1000));
  const vEng = (x) => latestByPlatform(x.engagement).reduce((a, e) => a + metricOf(e, "engagement"), 0);
  const vViews = (x) => latestByPlatform(x.engagement).reduce((a, e) => a + (Number(e.views) || 0), 0);

  // platforms
  const P = new Map(PLATFORMS.map(([k, l]) => [k, { key: k, name: l, videos: 0, eng: 0, views: 0, opens: 0, signups: 0 }]));
  ok.forEach((x) => { PLATFORMS.forEach(([k]) => { if (x[k]) P.get(k).videos++; }); latestByPlatform(x.engagement).forEach((e) => { const p = P.get(e.platform); if (p) { p.eng += metricOf(e, "engagement"); p.views += Number(e.views) || 0; } }); });
  let mainOpens = 0, mainSign = 0;
  ev.forEach((e) => { const p = P.get(e[2]); if (p) { p.opens += e[3]; p.signups += e[4]; } else { mainOpens += e[3]; mainSign += e[4]; } });
  const plats = PLATFORMS.map(([k]) => P.get(k)).filter((p) => p.videos || p.eng || p.opens);
  // weekdays (by posting day)
  const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], wd = WD.map(() => ({ n: 0, eng: 0 }));
  ok.forEach((x) => { if (!x.posted_on) return; const d = (new Date(x.posted_on + "T00:00:00Z").getUTCDay() + 6) % 7; wd[d].n++; wd[d].eng += vEng(x); });
  // campaigns
  const camps = S.quests.filter((q) => inQ(q.id)).map((q) => {
    const v = ok.filter((x) => x.quest_id === q.id), e = ev.filter((x) => x[1] === q.id), cash = rewardsSummary(q.rewards).cash;
    const o = e.reduce((a, x) => a + x[3], 0), sg = e.reduce((a, x) => a + x[4], 0);
    return { q, videos: v.length, eng: v.reduce((a, x) => a + vEng(x), 0), opens: o, signups: sg, cash };
  }).filter((c) => c.videos || c.opens);
  // creators (videos in range; link numbers all time)
  const byC = new Map();
  ok.forEach((x) => { if (!byC.has(x.user_id)) byC.set(x.user_id, { p: x.profile || {}, videos: 0, eng: 0 }); const c = byC.get(x.user_id); c.videos++; c.eng += vEng(x); });
  S.links.filter((l) => inQ(l.quest_id)).forEach((l) => { const c = byC.get(l.user_id); if (c) { c.opens = (c.opens || 0) + Number(l.clicks || 0); c.signups = (c.signups || 0) + Number(l.signups || 0); } });
  const creators = [...byC.values()].sort((a, b) => (b.signups || 0) - (a.signups || 0) || b.eng - a.eng).slice(0, 10);
  const top = [...ok].map((x) => ({ x, eng: vEng(x), views: vViews(x) })).sort((a, b) => b.eng - a.eng).slice(0, 10);

  // takeaways
  const tk = [];
  const bestP = plats.filter((p) => p.videos).sort((a, b) => b.eng / b.videos - a.eng / a.videos)[0];
  if (bestP) tk.push(`<b>${esc(bestP.name)}</b> gets the most engagement per video (${compactNum(bestP.eng / bestP.videos)} on average).`);
  const convP = plats.filter((p) => p.opens >= 30).sort((a, b) => b.signups / b.opens - a.signups / a.opens)[0];
  if (convP) tk.push(`Link opens from <b>${esc(convP.name)}</b> turn into sign-ups most often (${pct(convP.signups, convP.opens)}).`);
  const bestD = wd.map((d, i) => ({ ...d, i })).filter((d) => d.n >= 2).sort((a, b) => b.eng / b.n - a.eng / a.n)[0];
  if (bestD) tk.push(`Videos posted on <b>${WD[bestD.i]}</b> do best (${compactNum(bestD.eng / bestD.n)} engagement per video).`);
  const bestC = camps.filter((c) => c.videos).sort((a, b) => b.signups / b.videos - a.signups / a.videos)[0];
  if (bestC && bestC.signups) tk.push(`<b>${esc(bestC.q.title)}</b> brings the most sign-ups per video (${(bestC.signups / bestC.videos).toFixed(1)}).`);

  $("#panel").innerHTML = `${filterBarHTML(PERIOD_NAMES[f.period])}
  <section class="card"><h2>What's working</h2><p class="hint">Approved videos sent in this range, and link opens and sign-ups in this range.</p>
    ${tk.length ? `<ul class="takeaways">${tk.map((t) => `<li>${t}</li>`).join("")}</ul>` : '<p class="faint">Not enough approved videos in this range yet. Try a longer range.</p>'}</section>
  <div class="ch-grid two">
    <section class="card"><h2>Engagement per video, by platform</h2><p class="hint">Average latest engagement on each approved video.</p><div id="in-plat"></div></section>
    <section class="card"><h2>Best day to post</h2><p class="hint">Average engagement per video, by the day it was posted.</p><div class="chart" id="in-day"></div></section>
  </div>
  <section class="card"><h2>Platforms compared</h2><p class="hint">Interaction rate = likes, comments, shares, and saves as a share of views. Sign-ups come from platform links creators shared.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Platform</th><th class="r">Videos</th><th class="r">Engagement per video</th><th class="r">Interaction rate</th><th class="r">Link opens</th><th class="r">Sign-ups</th><th class="r">Sign-up rate</th></tr></thead><tbody>
    ${plats.map((p) => `<tr><td><span class="lg-key" style="background:${PLATFORM_COLORS[p.key]}"></span>${esc(p.name)}</td><td class="r">${num(p.videos)}</td><td class="r">${p.videos ? num(Math.round(p.eng / p.videos)) : "–"}</td><td class="r">${pct(p.eng - p.views, p.views)}</td><td class="r">${num(p.opens)}</td><td class="r">${num(p.signups)}</td><td class="r">${pct(p.signups, p.opens)}</td></tr>`).join("")}
    ${mainOpens || mainSign ? `<tr><td><span class="lg-key" style="background:#8a8a8a"></span>Main link (no platform)</td><td class="r">–</td><td class="r">–</td><td class="r">–</td><td class="r">${num(mainOpens)}</td><td class="r">${num(mainSign)}</td><td class="r">${pct(mainSign, mainOpens)}</td></tr>` : ""}
    ${plats.length || mainOpens ? "" : '<tr><td colspan="7" class="faint">No data in this range.</td></tr>'}
    </tbody></table></div></section>
  <section class="card"><h2>Top videos</h2><p class="hint">Highest engagement in this range. Use these as examples in your next brief.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Video</th><th>Creator</th><th>Campaign</th><th>On</th><th class="r">Views</th><th class="r">Interaction rate</th><th class="r">Engagement</th></tr></thead><tbody>
    ${top.map(({ x, eng, views }) => { const q = S.quests.find((y) => y.id === x.quest_id) || {}; const on = PLATFORMS.filter(([k]) => x[k]); return `<tr><td><b>${esc(x.title || "Untitled")}</b>${x.status === "featured" ? ' <span class="pill featured">Featured</span>' : ""}${x.ad_permission ? ' <span class="pill approved">Ad OK</span>' : ""}</td><td class="small">${esc(x.profile?.display_name || "Creator")}</td><td class="small">${esc(q.title || "")}</td><td class="small">${on.map(([k, l]) => `<a href="${esc(safeUrl(x[k]))}" target="_blank" rel="noopener">${esc(l)}</a>`).join(" ")}</td><td class="r">${num(views)}</td><td class="r">${pct(eng - views, views)}</td><td class="r"><b>${num(eng)}</b></td></tr>`; }).join("") || '<tr><td colspan="7" class="faint">No approved videos in this range.</td></tr>'}
    </tbody></table></div></section>
  <section class="card"><h2>Campaigns compared</h2><p class="hint">Sign-ups per approved video, and cost per sign-up from the full cash budget.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Campaign</th><th class="r">Videos</th><th class="r">Engagement per video</th><th class="r">Sign-ups</th><th class="r">Per video</th><th class="r">Cost per sign-up</th></tr></thead><tbody>
      ${camps.sort((a, b) => b.signups - a.signups).map((c) => `<tr><td><b>${esc(c.q.title)}</b><div class="faint small">${esc(c.q.brand?.name || "")}</div></td><td class="r">${num(c.videos)}</td><td class="r">${c.videos ? num(Math.round(c.eng / c.videos)) : "–"}</td><td class="r">${num(c.signups)}</td><td class="r">${c.videos ? (c.signups / c.videos).toFixed(1) : "–"}</td><td class="r">${c.signups && c.cash ? money(c.cash / c.signups) : "–"}</td></tr>`).join("") || '<tr><td colspan="6" class="faint">No campaigns with activity in this range.</td></tr>'}
      </tbody></table></div></section>
  <section class="card"><h2>Top creators</h2><p class="hint">Videos and engagement in this range; link opens and sign-ups are all-time.</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Creator</th><th class="r">Videos</th><th class="r">Engagement</th><th class="r">Sign-ups</th><th class="r">Sign-up rate</th></tr></thead><tbody>
      ${creators.map((c) => `<tr><td><b>${esc(c.p.display_name || "Creator")}</b><div class="faint small">${esc(c.p.handle ? "@" + c.p.handle : c.p.email || "")}</div></td><td class="r">${num(c.videos)}</td><td class="r">${num(c.eng)}</td><td class="r">${num(c.signups || 0)}</td><td class="r">${pct(c.signups || 0, c.opens || 0)}</td></tr>`).join("") || '<tr><td colspan="5" class="faint">No approved videos in this range.</td></tr>'}
      </tbody></table></div></section>`;
  const pi = plats.filter((p) => p.videos).map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], value: Math.round(p.eng / p.videos), detail: [{ value: num(p.videos), name: "videos" }, { value: pct(p.eng - p.views, p.views), name: "interaction rate" }] })).sort((a, b) => b.value - a.value);
  if (pi.length) barList($("#in-plat"), { title: "Engagement per video by platform", unit: "per video", items: pi }); else $("#in-plat").innerHTML = '<p class="faint">No approved videos in this range.</p>';
  columnChart($("#in-day"), { title: "Average engagement per video by posting day", labels: WD, tips: wd.map((d, i) => `${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][i]} · ${d.n} video${d.n === 1 ? "" : "s"}`), values: wd.map((d) => (d.n ? Math.round(d.eng / d.n) : 0)), color: SINGLE, unit: "per video" });
  bindFilterBar(insights);
}

async function overview() {
  if (!S.events) { $("#panel").innerHTML = '<div class="empty">Loading…</div>'; try { S.events = await admin.linkEvents(null); } catch (e) { console.error(e); S.events = []; } }
  const f = S.ov, r = periodRange(f.period), B = buckets(r);
  const inQ = (qid) => { const q = S.quests.find((x) => x.id === qid); return q && (!f.quest || q.id === f.quest) && (!f.brand || q.brand_id === f.brand); };
  const inR = (t) => { t = +new Date(t); return t >= r.start && t < r.end; };
  const subs = S.subs.filter((x) => inQ(x.quest_id) && inR(x.created_at));
  const ok = subs.filter((x) => x.status === "approved" || x.status === "featured");
  const joins = S.joins.filter((x) => inQ(x.quest_id) && inR(x.joined_at));
  const ev = (S.events || []).filter((e) => inQ(e[1]) && inR(e[0] * 1000));
  const opens = ev.reduce((a, e) => a + e[3], 0), signups = ev.reduce((a, e) => a + e[4], 0), buys = ev.reduce((a, e) => a + e[5], 0);
  const pending = S.subs.filter((x) => x.status === "pending" && inQ(x.quest_id)).length;
  // per-bucket series
  const z = () => B.map(() => 0), sSign = z(), sOpen = z(), sVid = z();
  ev.forEach((e) => { const b = bucketOf(r, e[0] * 1000); if (b >= 0) { sOpen[b] += e[3]; sSign[b] += e[4]; } });
  subs.forEach((x) => { const b = bucketOf(r, +new Date(x.created_at)); if (b >= 0) sVid[b]++; });
  // social: latest numbers per platform on approved videos sent in this period
  const plat = new Map(PLATFORMS.map(([k, l]) => [k, { key: k, name: l, videos: 0, views: 0, likes: 0, comments: 0, shares: 0, saves: 0, engagement: 0, series: z() }]));
  ok.forEach((x) => {
    const b = bucketOf(r, +new Date(x.created_at));
    PLATFORMS.forEach(([k]) => { if (x[k]) plat.get(k).videos++; });
    latestByPlatform(x.engagement).forEach((e) => {
      const p = plat.get(e.platform); if (!p) return;
      METRICS.forEach((m) => (p[m] += Number(e[m]) || 0)); p.engagement += metricOf(e, "engagement");
      if (b >= 0) p.series[b] += metricOf(e, f.metric);
    });
  });
  const P = [...plat.values()], active = P.filter((p) => p.videos || p.engagement), mLabel = OV_METRICS.find(([k]) => k === f.metric)[1];
  const periodName = { today: "today", week: "the last 7 days", month: "the last 30 days", all: "all time" }[f.period];
  const live = S.quests.filter((q) => q.published && questStatus(q) === "live" && inQ(q.id));
  const cash = live.reduce((a, q) => a + rewardsSummary(q.rewards).cash, 0);

  $("#panel").innerHTML = `
  ${filterBarHTML(periodName)}
  <div class="tiles">
    <div class="tile"><div class="l">Sign-ups</div><div class="v">${num(signups)}</div><div class="s">${opens ? ((signups / opens) * 100).toFixed(1) + "% of link opens" : "No link opens yet"}</div></div>
    <div class="tile"><div class="l">Link opens</div><div class="v">${num(opens)}</div><div class="s">${num(buys)} purchases</div></div>
    <div class="tile"><div class="l">Videos submitted</div><div class="v">${num(subs.length)}</div><div class="s">${num(ok.length)} approved</div></div>
    <div class="tile"><div class="l">Engagement</div><div class="v">${compact(P.reduce((a, p) => a + p.engagement, 0))}</div><div class="s">On approved videos sent in this range</div></div>
    <div class="tile"><div class="l">Creators joined</div><div class="v">${num(joins.length)}</div><div class="s">${num(new Set(joins.map((j) => j.user_id)).size)} different creators</div></div>
    <div class="tile"><div class="l">Waiting for review</div><div class="v">${num(pending)}</div><div class="s">Right now, any date</div></div>
    <div class="tile"><div class="l">Cash in live campaigns</div><div class="v">${money(cash)}</div><div class="s">${num(live.length)} live campaigns</div></div>
  </div>
  <div class="ch-grid">
    <section class="card"><h2>Sign-ups</h2><p class="hint">From creator links, per ${r.step === HOUR ? "hour" : r.step === DAY ? "day" : "week"}.</p><div class="chart" id="ch-sign"></div></section>
    <section class="card"><h2>Link opens</h2><p class="hint">People who opened a creator link.</p><div class="chart" id="ch-open"></div></section>
    <section class="card"><h2>Videos submitted</h2><p class="hint">All statuses, by the time they were sent.</p><div class="chart" id="ch-vid"></div></section>
  </div>
  <section class="card"><div class="ov-head"><div><h2>Social platforms</h2><p class="hint">Latest numbers on approved videos sent in this range, by platform.</p></div>
    <select id="ov-metric" aria-label="Measure">${OV_METRICS.map(([k, l]) => `<option value="${k}" ${f.metric === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    ${active.length ? `<div class="soc-grid"><div><h3 class="soc-t">${esc(mLabel)} by platform</h3><div id="ch-plat"></div></div>
      <div><h3 class="soc-t">${esc(mLabel)} over time</h3><div class="legend" id="soc-legend"></div><div class="chart" id="ch-plat-t"></div></div></div>
    <div class="tbl-wrap" style="margin-top:14px"><table class="tbl"><thead><tr><th>Platform</th><th class="r">Videos</th><th class="r">Views</th><th class="r">Likes</th><th class="r">Comments</th><th class="r">Shares</th><th class="r">Saves</th><th class="r">Engagement</th></tr></thead><tbody>
      ${active.sort((a, b) => b.engagement - a.engagement).map((p) => `<tr><td><span class="lg-key" style="background:${PLATFORM_COLORS[p.key]}"></span>${esc(p.name)}</td><td class="r">${num(p.videos)}</td><td class="r">${num(p.views)}</td><td class="r">${num(p.likes)}</td><td class="r">${num(p.comments)}</td><td class="r">${num(p.shares)}</td><td class="r">${num(p.saves)}</td><td class="r"><b>${num(p.engagement)}</b></td></tr>`).join("")}
    </tbody></table></div>` : '<div class="empty">No approved videos with engagement numbers in this range yet.</div>'}
  </section>
  <section class="card"><h2>Campaigns</h2><p class="hint">All-time numbers. Engagement is the sum of the latest views, likes, comments, shares, and saves on approved videos. Cost per sign-up uses the campaign's full cash budget.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Campaign</th><th>Status</th><th>Dates</th><th class="r">Joined</th><th class="r">Videos</th><th class="r">To review</th><th class="r">Engagement</th><th class="r">Sign-ups</th><th class="r">Cost per sign-up</th></tr></thead><tbody>
    ${S.quests.filter((q) => inQ(q.id)).map((q) => {
      const qs = S.subs.filter((x) => x.quest_id === q.id), qok = qs.filter((x) => x.status === "approved" || x.status === "featured");
      const eng = qok.reduce((a, x) => a + engTotal(latestByPlatform(x.engagement)), 0), c = rewardsSummary(q.rewards).cash;
      const st = q.published ? questStatus(q) : "draft";
      return `<tr><td><a href="quest.html?q=${encodeURIComponent(q.slug)}" target="_blank"><b>${esc(q.title)}</b></a><div class="faint small">${esc(q.brand?.name || "")}</div></td>
        <td><span class="status ${st === "draft" ? "ended" : st}">${{ live: "Live", soon: "Upcoming", ended: "Ended", draft: "Draft" }[st]}</span></td>
        <td class="small">${esc(fmtDate(q.start_at))} to ${esc(fmtDate(q.end_at))}</td>
        <td class="r">${num(S.joins.filter((j) => j.quest_id === q.id).length)}</td><td class="r">${num(qs.length)}</td>
        <td class="r">${num(qs.filter((x) => x.status === "pending").length)}</td><td class="r">${num(eng)}</td>
        <td class="r">${num(questSignups(q.id))}</td><td class="r">${questSignups(q.id) && c ? money(c / questSignups(q.id)) : "–"}</td></tr>`;
    }).join("") || '<tr><td colspan="9" class="faint">No campaigns match these filters.</td></tr>'}
    </tbody></table></div></section>`;

  const labels = B.map((b) => b.label), tips = B.map((b) => b.tip);
  columnChart($("#ch-sign"), { title: "Sign-ups", labels, tips, values: sSign, color: SINGLE, unit: "sign-ups" });
  columnChart($("#ch-open"), { title: "Link opens", labels, tips, values: sOpen, color: SINGLE, unit: "link opens" });
  columnChart($("#ch-vid"), { title: "Videos submitted", labels, tips, values: sVid, color: SINGLE, unit: "videos" });
  if (active.length) {
    const shown = PLATFORMS.map(([k]) => plat.get(k)).filter((p) => p.videos || p.engagement); // fixed platform order keeps colors stable
    barList($("#ch-plat"), { title: `${mLabel} by platform`, unit: mLabel.toLowerCase(), items: shown.map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], value: f.metric === "engagement" ? p.engagement : p[f.metric], detail: [{ value: num(p.videos), name: "videos" }] })).sort((a, b) => b.value - a.value) });
    $("#soc-legend").innerHTML = shown.map((p) => `<span><i style="background:${PLATFORM_COLORS[p.key]}"></i>${esc(p.name)}</span>`).join("");
    lineChart($("#ch-plat-t"), { title: `${mLabel} over time by platform`, labels, tips, series: shown.map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], values: p.series })) });
  }
  bindFilterBar(overview);
  $("#ov-metric").onchange = (e) => { f.metric = e.target.value; overview(); };
}

/* ---------------- Review ---------------- */
/* Which account posted it, when the link shows it (TikTok, Threads, YouTube, X; Instagram/Facebook links often don't) */
function linkHandle(k, url) {
  try {
    const u = new URL(url), seg = u.pathname.split("/").filter(Boolean);
    if (k === "tiktok" || k === "threads" || k === "youtube") { const h = seg.find((x) => x.startsWith("@")); return h ? normHandle(h) : null; }
    if (k === "x") return seg[1] === "status" ? normHandle(seg[0]) : null;
    if (k === "instagram") return seg.length >= 3 && ["reel", "p", "tv"].includes(seg[1]) ? normHandle(seg[0]) : null;
    return null;
  } catch (e) { return null; }
}
function ownerCheck(s) {
  const out = [];
  const ch = s.profile?.socials_updated_at; if (ch && Date.now() - new Date(ch) < 14 * 86400000 && new Date(ch) > new Date(s.created_at || 0) - 14 * 86400000) out.push({ ok: false, t: `Changed their social accounts ${fmtDate(ch)}` });
  PLATFORMS.forEach(([k, l]) => {
    if (!s[k]) return;
    const h = linkHandle(k, s[k]); if (!h) return;
    const mine = normHandle(s.profile?.[k] || "");
    out.push(mine && mine === h ? { ok: true, t: `${l}: posted by @${h}, matches profile` } : { ok: false, t: `${l}: posted by @${h}, profile has ${mine ? "@" + mine : "no " + l}` });
  });
  return out;
}
function flags(s) {
  const q = S.quests.find((x) => x.id === s.quest_id), out = [];
  if (q && s.posted_on) {
    const d0 = new Date(q.start_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE }), d1 = new Date(q.end_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
    if (s.posted_on < d0 || s.posted_on > d1) out.push("Posted outside campaign dates");
    const late = new Date(s.created_at) - new Date(s.posted_on + "T23:59:59+08:00");
    if (late > 2 * 86400000) out.push(`Sent ${Math.floor(late / 86400000) + 1} days after posting`);
  }
  if (q && q.platforms?.length && !PLATFORMS.some(([k]) => s[k] && q.platforms.includes(k))) out.push("Not on a campaign platform");
  out.push(...oddEng(s.engagement));
  return out;
}
function review() {
  const f = S.review;
  const counts = { pending: 0, approved: 0, featured: 0, rejected: 0 };
  S.subs.filter((s) => !f.quest || s.quest_id === f.quest).forEach((s) => counts[s.status]++);
  const q = f.q.toLowerCase();
  const rows = S.subs.filter((s) => (!f.quest || s.quest_id === f.quest) && (!f.status || s.status === f.status))
    .filter((s) => !f.ads || s.ad_permission)
    .filter((s) => !q || [s.title, s.profile?.display_name, s.profile?.email, s.profile?.handle].join(" ").toLowerCase().includes(q))
    .sort((a, b) => (f.status === "pending" ? (a.created_at > b.created_at ? 1 : -1) : (a.created_at > b.created_at ? -1 : 1)));
  $("#panel").innerHTML = `<section class="card"><h2>Review videos</h2><p class="hint">Approved and Featured videos show on the campaign page and count toward rewards. Featured videos are pinned first. Reject low-effort videos and anything with flagged engagement until you've checked the post yourself.</p>
    <div class="toolbar">
      <select id="rv-quest">${qOptions(f.quest, true)}</select>
      <datalist id="reject-reasons">${["Missing the campaign hashtag or tag in the caption", "Not posted from an account in your profile", "Post is private or was deleted", "Doesn't show the product on screen as the brief asks", "Shows another brand or a claim the product doesn't support", "Same as a video you already submitted", "Posted outside the campaign dates", "Not a link to a single post"].map((x) => `<option value="${esc(x)}">`).join("")}</datalist><select id="rv-status">${[["pending", "To review"], ["approved", "Approved"], ["featured", "Featured"], ["rejected", "Rejected"], ["", "All"]].map(([v, l]) => `<option value="${v}" ${v === f.status ? "selected" : ""}>${l}${v ? ` (${counts[v]})` : ""}</option>`).join("")}</select>
      <input class="grow" id="rv-q" type="search" placeholder="Search creator, email, or title" value="${esc(f.q)}">
      <label class="switch small"><input type="checkbox" id="rv-ads" ${f.ads ? "checked" : ""}> Ad-ready only</label>
    </div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Sent</th><th>Creator</th><th>Video</th><th>Campaign</th><th>Decision</th><th>Note to creator</th></tr></thead><tbody>
    ${rows.map((s) => `<tr data-id="${esc(s.id)}">
      <td class="small faint">${esc(fmtWhen(s.created_at))}</td>
      <td><b>${esc(s.profile?.display_name || "Creator")}</b><div class="faint small">${esc(s.profile?.email || "")}</div>${SOCIALS.filter(([k]) => s.profile?.[k]).map(([k, l]) => `<div class="faint small">${esc(l)} ${esc(s.profile[k])}</div>`).join("")}</td>
      <td><b>${esc(s.title)}</b><div class="faint small">Posted ${esc(s.posted_on)}</div><div class="links">${linksHTML(s)}</div>${s.ad_permission ? '<span class="pill approved" style="margin:6px 6px 0 0">OK to run as ad</span>' : ""}${ownerCheck(s).map((x) => `<span class="${x.ok ? "pill approved" : "flag"}" style="margin:6px 6px 0 0">${esc(x.t)}</span>`).join("")}${ownerCheck(s).length ? "" : '<div class="faint small" style="margin-top:6px">Open the link to check it\'s from their account.</div>'}${flags(s).map((x) => `<span class="flag">${esc(x)}</span>`).join("")}</td>
      <td class="small">${esc(questName(s.quest_id))}</td>
      <td><div class="seg-a">${[["approved", "Approve"], ["featured", "Feature"], ["rejected", "Reject"], ["pending", "Undo"]].map(([v, l]) => `<button type="button" data-s="${v}" aria-pressed="${s.status === v}">${l}</button>`).join("")}</div><span class="saved"></span></td>
      <td><input class="note" list="reject-reasons" value="${esc(s.admin_note || "")}" placeholder="Reason, needed to reject"></td></tr>`).join("") || `<tr><td colspan="6" class="faint" style="padding:24px">${f.status === "pending" ? "All caught up. Nothing waiting for review." : "No videos match."}</td></tr>`}
    </tbody></table></div></section>`;
  $("#rv-quest").onchange = (e) => { f.quest = e.target.value; review(); };
  $("#rv-status").onchange = (e) => { f.status = e.target.value; review(); };
  $("#rv-ads").onchange = (e) => { f.ads = e.target.checked; review(); };
  $("#rv-q").oninput = (e) => { f.q = e.target.value; clearTimeout(review.t); review.t = setTimeout(() => { review(); const i = $("#rv-q"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  $$("#panel tr[data-id]").forEach((tr) => {
    const s = S.subs.find((x) => x.id === tr.dataset.id), msg = $(".saved", tr);
    $$(".seg-a button", tr).forEach((b) => b.onclick = async () => {
      if (s.status === b.dataset.s) return;
      // a rejection always tells the creator why
      if (b.dataset.s === "rejected" && !$(".note", tr).value.trim()) { msg.className = "saved err"; msg.textContent = "Pick or type a reason first"; $(".note", tr).focus(); return; }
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
  // group chat links live in their own locked table: load them into the editor once
  if (cur && cur.id && !cur._chat) { cur._chat = true; questChat(cur.id).then((c) => { cur.details = { ...(cur.details || {}), ...(c || {}) }; if (S.editQuest === cur) quests(); }).catch(() => {}); }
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
    S.editQuest = { id: null, brand_id: S.brands[0]?.id, title: "", slug: "", summary: "", brief: "", rules: "", hashtags: [], platforms: ["tiktok", "instagram", "facebook"], brief_url: "", start_at: now.toISOString(), end_at: new Date(now.getTime() + 28 * 86400000).toISOString(), published: false, max_videos_per_creator: 10, details: {}, rewards: [{ type: "bounty", title: "Per approved video", amount: 100, quantity: "", description: "" }] };
    quests();
  };
  $$(".q-item").forEach((b) => b.onclick = () => { const q = S.quests.find((x) => x.id === b.dataset.id); S.editQuest = JSON.parse(JSON.stringify(q)); quests(); });
  if (cur) bindEditor();
}
function rewardRow(r, i) {
  const t = r.type;
  const f = (k, label, type = "text", ph = "") => `<div class="field"><label>${label}</label><input data-k="${k}" type="${type}" value="${esc(r[k] ?? "")}" placeholder="${esc(ph)}" ${type === "number" ? 'min="0" step="any"' : ""}></div>`;
  return `<div class="rw" data-i="${i}">
    <div class="rw-head"><select data-k="type">${Object.entries(REWARD_TYPES).filter(([k]) => k !== "bounty").map(([k, l]) => `<option value="${k}" ${k === t ? "selected" : ""}>${l}</option>`).join("")}</select>
      <span><button class="btn btn-ghost btn-sm" type="button" data-up>Move up</button> <button class="btn btn-ghost btn-sm danger" type="button" data-del>Remove</button></span></div>
    <div class="row3">
      ${f("title", t === "physical" ? "Product name" : "Label", "text", t === "physical" ? "iPhone 16, JBL Flip 6…" : t === "picked" ? "Creator of the Week" : "Top creator")}
      ${f("amount", { fixed_prize: "Prize (₱)", pool_share: "Pool size (₱)", bounty: "Per video (₱)", commission: "Commission (%)", physical: "Estimated value (₱)", signup_bounty: "Per sign-up (₱)", picked: "Prize each (₱)" }[t], "number")}
      ${t === "fixed_prize" || t === "physical" ? f("rank_from", "From rank", "number", "1") : t === "bounty" ? f("quantity", "Max videos paid", "number", "Leave empty for no cap") : t === "signup_bounty" ? f("quantity", "Max sign-ups paid", "number", "Leave empty for no cap") : t === "picked" ? f("quantity", "Number of winners", "number", "1") : "<div></div>"}
      ${t === "fixed_prize" || t === "physical" ? f("rank_to", "To rank", "number", "Same as From") : ""}
    </div>
    ${t === "physical" ? f("image_url", "Product photo link (optional)", "url", "https://…") : ""}
    <div class="field"><label>Extra details (optional)</label><textarea data-k="description" placeholder="Shown under the reward">${esc(r.description || "")}</textarea></div>
  </div>`;
}
const lines = (v, sep = "\n") => (Array.isArray(v) ? v.join(sep) : v || "");
function editorHTML(q) {
  const pv = (q.rewards || []).find((r) => r.type === "bounty"), others = (q.rewards || []).filter((r) => r.type !== "bounty"), d = q.details || {};
  return `<h2>${q.id ? "Edit campaign" : "New campaign"}</h2>
  ${q.id ? `<p class="hint"><a href="quest.html?q=${encodeURIComponent(q.slug)}" target="_blank">Open the campaign page</a></p>` : '<p class="hint">Saved as a draft until you turn on Published.</p>'}
  <form id="q-form">
    <div class="row2">
      <div class="field"><label for="q-brand">Product</label><select id="q-brand" name="brand_id">${S.brands.map((b) => `<option value="${esc(b.id)}" ${b.id === q.brand_id ? "selected" : ""}>${esc(b.name)}${b.active ? "" : " (hidden)"}</option>`).join("")}</select></div>
      <div class="field"><label for="q-max">Max videos per creator</label><input id="q-max" name="max_videos_per_creator" type="number" min="1" max="100" value="${esc(q.max_videos_per_creator)}"><span class="hint">100 means no limit. Hashtag campaigns have no limit.</span></div>
    </div>
    <div class="field"><label for="q-title">Title</label><input id="q-title" name="title" required maxlength="90" value="${esc(q.title)}" placeholder="Show Onnit running your day"></div>
    <div class="field"><label for="q-slug">Link name</label><input id="q-slug" name="slug" required pattern="[a-z0-9\\-]{2,60}" value="${esc(q.slug)}"><span class="hint">Used in the page link: quest.html?q=<b id="slug-preview">${esc(q.slug || "…")}</b></span></div>
    <div class="field"><label for="q-sum">One-line summary</label><input id="q-sum" name="summary" maxlength="200" value="${esc(q.summary)}"></div>
    <div class="field"><label for="q-brief">What to make (brief)</label><textarea id="q-brief" name="brief" rows="5">${esc(q.brief)}</textarea><span class="hint">Works best when the idea can be shown on camera in 30 seconds and fits a creator's own life, not a product demo.</span></div>
    <div class="field"><label for="q-rules">Rules (one per line)</label><textarea id="q-rules" name="rules" rows="4">${esc(q.rules)}</textarea></div>
    <div class="row2">
      <div class="field"><label for="q-start">Starts (Manila time)</label><input id="q-start" name="start_at" type="datetime-local" required value="${toLocal(q.start_at)}"></div>
      <div class="field"><label for="q-end">Ends (Manila time)</label><input id="q-end" name="end_at" type="datetime-local" required value="${toLocal(q.end_at)}"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="q-tags">Hashtags</label><input id="q-tags" name="hashtags" value="${esc((q.hashtags || []).join(" "))}" placeholder="#OnnitCreator #OnnitPH"></div>
      <div class="field"><label for="q-brief-url">Full brief link (optional)</label><input id="q-brief-url" name="brief_url" type="url" value="${esc(q.brief_url || "")}" placeholder="Canva or Google Docs link"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="q-dest">Where creator links go</label><input id="q-dest" name="destination_url" type="url" value="${esc(q.destination_url || "")}" placeholder="Sign-up page, e.g. https://onnit.ai/signup"><span class="hint">Leave empty to use the brand's website. Each creator gets their own link that counts opens and sign-ups.</span></div>
      <div class="field"><label for="q-rank">Leaderboard ranks by</label><select id="q-rank" name="rank_by"><option value="engagement" ${!["signups", "views"].includes(q.rank_by) ? "selected" : ""}>Engagement</option><option value="views" ${q.rank_by === "views" ? "selected" : ""}>Total views</option><option value="signups" ${q.rank_by === "signups" ? "selected" : ""}>Sign-ups through creator links</option></select><span class="hint">Ranked prizes go to the top of whichever you pick.</span></div>
    </div>
    <div class="field"><label for="q-cover">Cover image link (optional)</label><input id="q-cover" name="cover_url" type="url" value="${esc(q.cover_url || "")}" placeholder="Square image works best"><span class="hint">Leave empty to use the product's thumbnail.</span></div>
    <div class="field"><label>Platforms</label><div class="checks">${PLATFORMS.map(([k, l]) => `<label><input type="checkbox" name="platforms" value="${k}" ${(q.platforms || []).includes(k) ? "checked" : ""}> ${l}</label>`).join("")}</div></div>
    <h3 style="margin:18px 0 6px">Rewards</h3>
    <div class="pv-box">
      <label class="switch"><input type="checkbox" id="pv-on" ${pv ? "checked" : ""}> Pay per approved video</label>
      <div class="row2" id="pv-fields" ${pv ? "" : "hidden"}>
        <div class="field"><label for="pv-amt">Per approved video (₱)</label><input id="pv-amt" type="number" min="1" step="any" value="${esc(pv?.amount ?? 100)}"></div>
        <div class="field"><label for="pv-cap">Max videos paid (optional)</label><input id="pv-cap" type="number" min="1" value="${esc(pv?.quantity ?? "")}" placeholder="Leave empty for no cap"></div>
        <div class="field"><label for="pv-per">Max paid videos per creator (optional)</label><input id="pv-per" type="number" min="1" value="${esc(q.details?.paid_per_creator ?? "")}" placeholder="Leave empty for no limit"></div>
      </div>
      <p class="hint">Our standard is ₱100 for every approved video. Turn it off for a prize-only campaign, like the Onnit Creator Program.</p>
    </div>
    <p class="hint" style="margin-top:14px">Add prizes on top. Each one shows as its own card on the campaign page.</p>
    <div id="rw-list">${others.map(rewardRow).join("")}</div>
    <div class="add-rw">${Object.entries(REWARD_TYPES).filter(([k]) => k !== "bounty").map(([k, l]) => `<button class="btn btn-ghost btn-sm" type="button" data-add="${k}">Add ${l.toLowerCase()}</button>`).join("")}
      <button class="btn btn-sm" type="button" id="preset-onnit">Use the Onnit prize setup</button></div>

    <h3 style="margin:26px 0 6px">How creators take part</h3>
    <div class="row2">
      <div class="field"><label for="d-mode">Entries</label><select id="d-mode" data-d="mode"><option value="link" ${d.mode === "link" ? "selected" : ""}>Paste the post link (simple)</option><option value="" ${!d.mode ? "selected" : ""}>Full form: title, date and links</option><option value="hashtag" ${d.mode === "hashtag" ? "selected" : ""}>Hashtag only: we import the posts</option></select><span class="hint">Simple: creators paste one post link in How to join. Hashtag only removes the form; you add posts in Import posts.</span></div>
      <div class="field"><label class="check-line"><input type="checkbox" id="d-pool" ${d.hide_breakdown ? "checked" : ""}> Show rewards as one prize pool (hide each prize's amount)</label></div>
      <div class="field"><label for="d-tagacct">Account to tag (optional)</label><input id="d-tagacct" data-d="tag_account" value="${esc(d.tag_account || "")}" placeholder="@onnit.ai"></div>
      <div class="field"><label for="d-refstep">Referral step (optional)</label><input id="d-refstep" data-d="referral_step" value="${esc(d.referral_step || "")}" placeholder="Get your referral link: type /ugc in your chat, then put it in your bio."><span class="hint">Shown as a step in How to join.</span></div>
      <div class="field"><label for="d-refinfo">Why it matters (optional)</label><input id="d-refinfo" data-d="referral_info" value="${esc(d.referral_info || "")}" placeholder="You only earn commission from sign-ups through your own link."><span class="hint">Shown behind an info icon.</span></div>
    </div>
    <h3 style="margin:26px 0 6px">Campaign page details</h3><p class="hint">All optional. Anything you fill in gets its own tab on the campaign page; empty parts fall back to sensible defaults.</p>
    <div class="row2">
      <div class="field"><label for="d-cta-label">Product button text</label><input id="d-cta-label" data-d="cta_label" value="${esc(d.cta_label || "")}" placeholder="Start with Onnit"></div>
      <div class="field"><label for="d-cta-url">Product button link</label><input id="d-cta-url" data-d="cta_url" type="url" value="${esc(d.cta_url || "")}" placeholder="https://onnit.ai"></div>
    </div>
    <div class="field"><label for="d-perks">What every creator gets (one per line)</label><textarea id="d-perks" data-d="perks" rows="4" placeholder="150,000 free Onnit credits to try every feature\nPaid ad boosts for top-performing content">${esc(lines(d.perks))}</textarea></div>
    <div class="field"><label for="d-caps">What the product can do (one per line, "Title: description")</label><textarea id="d-caps" data-d="caps" rows="5" placeholder="Compare prices: Look up marketplace prices and find the best deal">${esc(lines(d.caps))}</textarea><span class="hint">Shown as a "What it can do" tab, with a reminder to try each thing before filming it.</span></div>
    <div class="field"><label for="d-steps">How to join (one per line, "Step: description")</label><textarea id="d-steps" data-d="steps" rows="4" placeholder="Activate your Onnit: Open onnit.ai and start a chat on Telegram or WhatsApp">${esc(lines(d.steps))}</textarea><span class="hint">Leave empty to use the standard steps: sign in, join, get your link, post, submit.</span></div>
    <div class="row2">
      <div class="field"><label for="d-rv">The video must (one per line)</label><textarea id="d-rv" data-d="rules_video" rows="4" placeholder="30 to 60 seconds, in Taglish or English">${esc(lines(d.rules_video))}</textarea></div>
      <div class="field"><label for="d-rn">Not allowed (one per line)</label><textarea id="d-rn" data-d="rules_not" rows="4" placeholder="Other brands on screen">${esc(lines(d.rules_not))}</textarea></div>
    </div>
    <div class="field"><label for="d-chat">Step-by-step chat demo (one message per line, start with "me:" or "bot:")</label><textarea id="d-chat" data-d="chat" rows="6" placeholder="me: Can I earn from making content? 👀\nbot: On it! Just type \`/ugc\` to join.\nme: \`/ugc\`">${esc(lines(d.chat))}</textarea><span class="hint">Shows as a phone on the campaign page, with each message popping in. Lines that don't start with me: or bot: continue the message above. Use \`backticks\` for commands and **stars** for bold.</span></div>
    <div class="field"><label for="d-chat-name">Chat name on the phone</label><input id="d-chat-name" data-d="chat_name" value="${esc(d.chat_name || "")}" placeholder="Onnit"></div>
    <div class="field"><label for="d-samples">Sample videos (one per line, "Title | link")</label><textarea id="d-samples" data-d="samples" rows="3" placeholder="Chair broke? Found a better one | https://www.tiktok.com/@onnit.ai/video/…">${esc(lines(d.samples))}</textarea></div>
    <div class="field"><label for="d-orient">Orientation video (YouTube link, optional)</label><input id="d-orient" data-d="orientation_url" type="url" value="${esc(d.orientation_url || "")}" placeholder="https://www.youtube.com/watch?v=…"></div>
    <div class="field"><label for="d-faq">Extra questions (question on one line, answer on the next, blank line between)</label><textarea id="d-faq" data-d="faq" rows="5" placeholder="How do I get my referral link?\nType /ugc in your Onnit chat.">${esc(lines(d.faq, "\n\n"))}</textarea><span class="hint">Standard questions about joining, rewards, and payouts are added for you.</span></div>
    <div class="row2">
      <div class="field"><label for="d-tg">Telegram group link</label><input id="d-tg" data-d="telegram_url" type="url" value="${esc(d.telegram_url || "")}" placeholder="https://t.me/…"></div>
      <div class="field"><label for="d-wa">WhatsApp group link</label><input id="d-wa" data-d="whatsapp_url" type="url" value="${esc(d.whatsapp_url || "")}" placeholder="https://chat.whatsapp.com/…"></div>
    </div>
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
  $("#pv-on").onchange = (e) => { $("#pv-fields").hidden = !e.target.checked; };
  $("#preset-onnit").onclick = () => {
    $("#pv-on").checked = true; $("#pv-fields").hidden = false; $("#pv-amt").value = 100; $("#pv-cap").value = 50; $("#pv-per").value = 5;
    q.rewards = [
      { type: "fixed_prize", title: "1st place", amount: 2500, rank_from: 1, rank_to: 1, description: "Highest total engagement across approved videos." },
      { type: "fixed_prize", title: "2nd place", amount: 1500, rank_from: 2, rank_to: 2, description: "" },
      { type: "fixed_prize", title: "3rd place", amount: 1000, rank_from: 3, rank_to: 3, description: "" },
      { type: "commission", title: "Referral commission", amount: 10, description: "On eligible payments from people who join through your link, for 1 year." },
    ];
    $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); toast("Onnit prize setup added: ₱100 per video (50 total, 5 per creator) plus top 3.");
  };
  $$("[data-add]").forEach((b) => b.onclick = () => { q.rewards = collectRewards(); q.rewards.push({ type: b.dataset.add, title: "", amount: "", rank_from: b.dataset.add === "fixed_prize" || b.dataset.add === "physical" ? 1 : "", rank_to: "", quantity: "", description: "", image_url: "" }); $("#rw-list").innerHTML = q.rewards.map(rewardRow).join(""); bindRewards(); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const msg = $("#q-msg"), fd = new FormData(form);
    const data = { id: q.id, brand_id: fd.get("brand_id"), title: fd.get("title").trim(), slug: fd.get("slug").trim(), summary: fd.get("summary"), brief: fd.get("brief"), rules: fd.get("rules"),
      start_at: fromLocal(fd.get("start_at")), end_at: fromLocal(fd.get("end_at")), hashtags: String(fd.get("hashtags") || "").split(/[\s,]+/).filter(Boolean).map((h) => (h.startsWith("#") ? h : "#" + h)),
      brief_url: fd.get("brief_url"), cover_url: fd.get("cover_url"), destination_url: fd.get("destination_url"), rank_by: fd.get("rank_by"), platforms: fd.getAll("platforms"), published: fd.get("published") === "on", max_videos_per_creator: fd.get("max_videos_per_creator") };
    const pvOn = $("#pv-on").checked, pvAmt = Number($("#pv-amt").value);
    const rewards = (pvOn ? [{ type: "bounty", title: "Per approved video", amount: pvAmt, quantity: $("#pv-cap").value, description: "" }] : []).concat(collectRewards());
    const split = (v) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
    data.details = {};
    $$("[data-d]", form).forEach((i) => { const k = i.dataset.d, v = i.value.trim(); if (!v) return;
      data.details[k] = k === "faq" ? v.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean) : i.tagName === "TEXTAREA" ? split(v) : v; });
    data.details.hide_breakdown = !!$("#d-pool")?.checked;
    if (pvOn && Number($("#pv-per").value) > 0) data.details.paid_per_creator = Number($("#pv-per").value);
    const err = !data.title ? "Add a title." : !/^[a-z0-9-]{2,60}$/.test(data.slug) ? "The link name can only use lowercase letters, numbers, and dashes." : !data.start_at || !data.end_at || data.end_at <= data.start_at ? "The end must be after the start." : !data.platforms.length ? "Pick at least one platform." :
      S.quests.some((x) => x.slug === data.slug && x.id !== q.id) ? "Another campaign already uses that link name." :
      pvOn && !(pvAmt > 0) ? "Add the amount per approved video, or turn per-video pay off." : rewards.some((r) => r.type !== "physical" && !(Number(r.amount) > 0)) ? "Every cash or commission reward needs an amount." : rewards.some((r) => r.type === "physical" && !r.title.trim()) ? "Name each product prize." : "";
    if (err) { msg.className = "msg err"; msg.textContent = err; return; }
    const btn = $("button[type=submit]", form); btn.disabled = true; msg.className = "msg"; msg.textContent = "Saving…";
    try {
      const id = await admin.saveQuest(data, rewards);
      await load(); S.editQuest = JSON.parse(JSON.stringify(S.quests.find((x) => x.id === id))); quests(); toast("Campaign saved");
    } catch (ex) { msg.className = "msg err"; msg.textContent = "Couldn't save: " + ex.message; btn.disabled = false; }
  };
}

/* ---------------- Import posts (hashtag campaigns) ---------------- */
function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === "," || ch === "\t") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
const COLS = { url: ["url", "link", "post url", "post link", "video url", "permalink", "post"], handle: ["handle", "username", "user", "author", "account", "creator", "profile", "owner"],
  platform: ["platform", "network", "source", "channel"], title: ["caption", "title", "text", "description"], posted_on: ["date", "posted", "posted on", "post date", "created", "published", "timestamp"],
  views: ["views", "plays", "video views", "impressions"], likes: ["likes", "reactions", "hearts"], comments: ["comments"], shares: ["shares"], saves: ["saves", "bookmarks", "favorites"] };
const platformOf = (u) => (/tiktok\.com/i.test(u) ? "tiktok" : /instagram\.com/i.test(u) ? "instagram" : /(facebook\.com|fb\.watch|fb\.com)/i.test(u) ? "facebook" : /threads\.(net|com)/i.test(u) ? "threads" : /(youtube\.com|youtu\.be)/i.test(u) ? "youtube" : /(x\.com|twitter\.com)/i.test(u) ? "x" : "");
function readExport(text) {
  const rows = parseCSV(text); if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const idx = Object.fromEntries(Object.entries(COLS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h)) >= 0 ? head.findIndex((h) => names.includes(h)) : head.findIndex((h) => names.some((n) => h.includes(n)))]));
  const n = (v) => { const x = String(v || "").replace(/[, ]/g, "").trim(); if (!x) return ""; const m = x.match(/^([\d.]+)([kKmM]?)$/); return m ? Math.round(Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1)) : ""; };
  return rows.slice(1).map((r) => {
    const get = (k) => (idx[k] >= 0 ? String(r[idx[k]] || "").trim() : "");
    const url = get("url"), plat = (get("platform").toLowerCase().replace(/\s/g, "") || platformOf(url)).replace("twitter", "x");
    let date = get("posted_on"); const d = date ? new Date(date) : null; date = d && !isNaN(d) ? d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }) : "";
    let handle = normHandle(get("handle")); if (!handle && /tiktok\.com\/@/i.test(url)) handle = normHandle(url);
    return { url: /^https?:\/\//i.test(url) ? url : url ? "https://" + url : "", platform: PLATFORMS.some(([k]) => k === plat) ? plat : platformOf(url), handle, title: get("title").replace(/\s+/g, " ").slice(0, 120), posted_on: date,
      views: n(get("views")), likes: n(get("likes")), comments: n(get("comments")), shares: n(get("shares")), saves: n(get("saves")) };
  }).filter((r) => r.url);
}
function matchCreator(r) {
  if (!r.handle) return null;
  const same = (p, k) => p[k] && normHandle(p[k]) === r.handle;
  return S.creators.find((p) => same(p, r.platform)) || S.creators.find((p) => SOCIALS.some(([k]) => same(p, k))) || null;
}
function importTab() {
  if (!S.impQuest) S.impQuest = (S.quests.find((q) => q.details?.mode === "hashtag" && q.published) || S.quests.find((q) => q.published) || S.quests[0] || {}).id || "";
  const q = S.quests.find((x) => x.id === S.impQuest);
  $("#panel").innerHTML = `<section class="card"><h2>Import posts</h2>
    <p class="hint">For hashtag campaigns, creators don't submit anything. Export the posts that used ${q?.hashtags?.length ? `<b>${esc(q.hashtags.join(" "))}</b>` : "the campaign hashtag"} (for example from Onnit), then paste the file here. Each post is matched to a creator by the social handle in their profile and added to Review videos. Posts you've already imported just get their numbers updated.</p>
    <div class="toolbar"><select id="imp-q">${qOptions(S.impQuest)}</select><label class="btn btn-ghost btn-sm" style="cursor:pointer">Choose CSV file<input type="file" id="imp-file" accept=".csv,.tsv,text/csv,text/plain" hidden></label></div>
    <div class="field" style="margin-top:12px"><label for="imp-text">Or paste the export (CSV, first row is the column names)</label><textarea id="imp-text" rows="6" placeholder="url,username,platform,date,views,likes,comments,shares,saves,caption"></textarea>
      <span class="hint">Column names are read loosely: link/url, username/handle/author, date, views/plays, likes, comments, shares, saves, caption. Platform is worked out from the link if there's no column for it.</span></div>
    <button class="btn" id="imp-read" type="button">Check the posts</button>
    <div id="imp-out" style="margin-top:18px"></div></section>`;
  $("#imp-q").onchange = (e) => { S.impQuest = e.target.value; importTab(); };
  $("#imp-file").onchange = async (e) => { const f = e.target.files[0]; if (f) { $("#imp-text").value = await f.text(); $("#imp-read").click(); } };
  $("#imp-read").onclick = () => {
    const rows = readExport($("#imp-text").value), out = $("#imp-out");
    if (!rows.length) { out.innerHTML = '<p class="msg err">No posts found. Check that the first row has column names and there\'s a column with the post link.</p>'; return; }
    const known = new Set(S.subs.filter((x) => x.quest_id === S.impQuest).flatMap((x) => PLATFORMS.map(([k]) => x[k]).filter(Boolean).map(normLink)));
    rows.forEach((r) => { r.creator = matchCreator(r); r.exists = known.has(normLink(r.url)); });
    const ok = rows.filter((r) => r.creator), miss = rows.filter((r) => !r.creator);
    out.innerHTML = `<div class="tiles"><div class="tile"><div class="l">Posts in the file</div><div class="v">${num(rows.length)}</div></div><div class="tile"><div class="l">Matched to a creator</div><div class="v">${num(ok.length)}</div><div class="s">${num(ok.filter((r) => r.exists).length)} already imported, numbers will update</div></div><div class="tile"><div class="l">No matching creator</div><div class="v">${num(miss.length)}</div><div class="s">Not on Grove Creators yet, or the handle isn't in their profile</div></div></div>
      <div class="tbl-wrap" style="margin-top:14px"><table class="tbl"><thead><tr><th>Creator</th><th>Post</th><th>Posted</th><th class="r">Views</th><th class="r">Likes</th><th class="r">Comments</th><th class="r">Shares</th><th class="r">Saves</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${r.creator ? `<b>${esc(r.creator.display_name || r.creator.email)}</b>` : `<span class="flag">No match</span>`}<div class="faint small">@${esc(r.handle || "unknown")}</div></td><td><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc((PLATFORMS.find(([k]) => k === r.platform) || ["", "Link"])[1])}</a><div class="faint small">${esc(r.title.slice(0, 50))}</div></td><td class="small">${esc(r.posted_on || "–")}</td>
        ${["views", "likes", "comments", "shares", "saves"].map((m) => `<td class="r">${r[m] === "" ? "–" : num(r[m])}</td>`).join("")}<td class="small faint">${r.creator ? (r.exists ? "Update numbers" : "New") : "Skipped"}</td></tr>`).join("")}
      </tbody></table></div>
      ${ok.length ? `<div style="display:flex;gap:12px;align-items:center;margin-top:14px"><button class="btn" id="imp-go" type="button">Import ${num(ok.length)} post${ok.length === 1 ? "" : "s"}</button><span class="msg" id="imp-msg"></span></div>` : ""}
      ${miss.length ? `<p class="hint" style="margin-top:10px">Unmatched posts are skipped. Ask those creators to sign in and add that account to their profile, then import again.</p>` : ""}`;
    const go = $("#imp-go"); if (go) go.onclick = async () => {
      go.disabled = true; $("#imp-msg").className = "msg"; $("#imp-msg").textContent = "Importing…";
      try { const res = await admin.importPosts(S.impQuest, ok.map((r) => ({ ...r, user_id: r.creator.id }))); await load(); toast(`${res.added} new, ${res.updated} updated`); $("#imp-msg").className = "msg ok"; $("#imp-msg").textContent = `Done: ${res.added} new posts in Review videos, ${res.updated} updated.`; }
      catch (e) { go.disabled = false; $("#imp-msg").className = "msg err"; $("#imp-msg").textContent = "Couldn't import: " + e.message; }
    };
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
      ${METRICS.map((m) => `<td class="r"><input class="n" data-m="${m}" inputmode="numeric" value="${r.e[m] ?? ""}" data-was="${r.e[m] ?? ""}"></td>`).join("")}<td class="small faint">${r.e.checked_at ? esc(fmtWhen(r.e.checked_at)) : "Never"}${oddEng([r.e]).map((x) => `<span class="flag">${esc(x)}</span>`).join("")}</td></tr>`).join("") || '<tr><td colspan="8" class="faint" style="padding:24px">No approved videos in this campaign yet.</td></tr>'}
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

/* ---------------- Sign-ups ---------------- */
/* Traffic: people who came in through our UTM links, and how many signed up */
async function traffic() {
  $("#panel").innerHTML = `<section class="card"><h2>Traffic from your links</h2><p class="muted">Loading…</p></section>`;
  let rows = [];
  try { rows = await admin.traffic(); } catch (e) { $("#panel").innerHTML = `<section class="card"><h2>Traffic from your links</h2><p class="msg err">Couldn't load traffic. ${esc(e.message)}</p></section>`; return; }
  const tot = rows.reduce((a, r) => ({ v: a.v + Number(r.visitors), s: a.s + Number(r.signups), j: a.j + Number(r.joined), x: a.x + Number(r.submitted) }), { v: 0, s: 0, j: 0, x: 0 });
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const camps = S.quests.filter((q) => q.published);
  // Rebuild the link each row came from, so it can be copied and reused
  const linkOf = (r) => {
    if (!r.source || r.medium === "creator") return "";
    let page = r.page || "";
    if (!page) { const q = r.campaign && S.quests.find((x) => x.slug === r.campaign.replace(/_/g, "-")); page = q ? "/quest.html?q=" + q.slug : "/"; }
    const u = new URL(page, location.origin);
    u.searchParams.set("utm_source", r.source); if (r.medium) u.searchParams.set("utm_medium", r.medium); if (r.campaign) u.searchParams.set("utm_campaign", r.campaign);
    return u.href;
  };
  rows.forEach((r) => (r.link = linkOf(r)));
  const linkCell = (r) => r.link ? `<button class="lk-cell" type="button" data-copy-url="${esc(r.link)}" title="Click to copy"><span>${esc(r.link.replace(/^https?:\/\//, ""))}</span><b>Copy</b></button>` : `<span class="faint small">${r.medium === "creator" ? "Creator's own link (see Sign-ups)" : "–"}</span>`;
  $("#panel").innerHTML = `
  <section class="card"><h2>Traffic from your links</h2>
    <p class="hint">People who opened a Grove link with UTM tags. Clicks are unique visitors, counted once a day per link. A sign-up counts for the first link that person used (within 30 days).</p>
    <div class="tiles" style="margin-top:14px">
      <div class="tile"><div class="l">Clicks</div><div class="v">${num(tot.v)}</div></div>
      <div class="tile"><div class="l">Sign-ups</div><div class="v">${num(tot.s)}</div><div class="faint small">${pct(tot.s, tot.v)} of clicks</div></div>
      <div class="tile"><div class="l">Joined a campaign</div><div class="v">${num(tot.j)}</div></div>
      <div class="tile"><div class="l">Sent a video</div><div class="v">${num(tot.x)}</div></div>
    </div>
    ${rows.length ? `<div class="tbl-wrap" style="margin-top:16px"><table class="tbl"><thead><tr><th>Source</th><th>Medium</th><th>Campaign</th><th>Link</th><th class="r">Clicks</th><th class="r">Sign-ups</th><th class="r">Sign-up rate</th><th class="r">Joined</th><th class="r">Sent a video</th><th>Last click</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td><b>${esc(r.source || "(none)")}</b></td><td>${esc(r.medium || "–")}</td><td class="faint">${esc(r.campaign || "–")}</td><td>${linkCell(r)}</td><td class="r">${num(r.visitors)}</td><td class="r">${num(r.signups)}</td><td class="r">${pct(Number(r.signups), Number(r.visitors))}</td><td class="r">${num(r.joined)}</td><td class="r">${num(r.submitted)}</td><td class="faint small">${r.last_visit ? esc(fmtDate(r.last_visit)) : "–"}</td></tr>`).join("")}</tbody></table></div>
      <p style="margin-top:12px"><button class="btn btn-ghost btn-sm" type="button" id="tr-csv">Download CSV</button></p>`
      : `<p class="muted" style="margin-top:16px">No clicks yet. Share a link made below, and visits will show up here.</p>`}
  </section>
  <section class="card"><h2>Make a trackable link</h2>
    <p class="hint">Use one link per place you share it, so you can compare them.</p>
    <div class="row2" style="margin-top:10px">
      <div class="field"><label for="tl-page">Link to</label><select id="tl-page"><option value="">Homepage</option>${camps.map((q) => `<option value="${esc(q.slug)}">${esc(q.title)}</option>`).join("")}</select></div>
      <div class="field"><label for="tl-src">Where you'll share it (source)</label><input id="tl-src" placeholder="sher_community"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="tl-med">Type (medium)</label><select id="tl-med"><option>community</option><option>social_post</option><option>referral</option><option>email</option><option>dm</option><option>partner</option></select></div>
      <div class="field"><label for="tl-camp">Campaign name</label><input id="tl-camp" placeholder="onnit_december_2026"></div>
    </div>
    <div class="linkbox" style="max-width:none"><input id="tl-out" readonly value="" aria-label="Your trackable link"><button class="btn btn-sm" type="button" id="tl-copy">Copy link</button></div>
  </section>`;
  const csvBtn = $("#tr-csv"); if (csvBtn) csvBtn.onclick = () => csv([["Source", "Medium", "Campaign", "Link", "Clicks", "Sign-ups", "Joined", "Sent a video", "Last click"], ...rows.map((r) => [r.source, r.medium, r.campaign, r.link, r.visitors, r.signups, r.joined, r.submitted, r.last_visit || ""])], "grove-traffic.csv");
  $$("[data-copy-url]").forEach((b) => (b.onclick = async () => {
    const v = b.dataset.copyUrl;
    try { await navigator.clipboard.writeText(v); } catch (e) { const t = document.createElement("textarea"); t.value = v; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    b.classList.add("is-copied"); b.querySelector("b").textContent = "Copied"; toast("Link copied");
    setTimeout(() => { b.classList.remove("is-copied"); b.querySelector("b").textContent = "Copy"; }, 1600);
  }));
  const slug = (x) => x.trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  const build = () => {
    const page = $("#tl-page").value, src = slug($("#tl-src").value);
    if (!$("#tl-camp").dataset.touched) $("#tl-camp").value = page ? page.replace(/-/g, "_") : "grove";
    const u = new URL(page ? "/quest.html" : "/", location.origin);
    if (page) u.searchParams.set("q", page);
    if (src) { u.searchParams.set("utm_source", src); u.searchParams.set("utm_medium", $("#tl-med").value); const c = slug($("#tl-camp").value); if (c) u.searchParams.set("utm_campaign", c); }
    $("#tl-out").value = src ? u.href : "Type where you'll share it to make the link";
  };
  ["#tl-page", "#tl-src", "#tl-med"].forEach((id) => { $(id).oninput = build; $(id).onchange = build; });
  $("#tl-camp").oninput = () => { $("#tl-camp").dataset.touched = "1"; build(); };
  build();
  $("#tl-copy").onclick = async () => { const v = $("#tl-out").value; if (!/^https?:/.test(v)) return; try { await navigator.clipboard.writeText(v); toast("Link copied"); } catch (e) { $("#tl-out").select(); } };
}
async function signups() {
  if (!S.sigQuest) S.sigQuest = (S.quests.find((q) => q.published && questStatus(q) === "live") || S.quests[0] || {}).id || "";
  const q = S.quests.find((x) => x.id === S.sigQuest);
  const rows = S.links.filter((l) => l.quest_id === S.sigQuest).map((l) => {
    const p = S.creators.find((c) => c.id === l.user_id) || {}, subs = S.subs.filter((s) => s.quest_id === l.quest_id && s.user_id === l.user_id && (s.status === "approved" || s.status === "featured"));
    return { l, p, videos: subs.length, eng: subs.reduce((a, s) => a + engTotal(s.engagement), 0) };
  }).sort((a, b) => b.l.signups - a.l.signups || b.l.clicks - a.l.clicks);
  const tot = rows.reduce((a, r) => ({ clicks: a.clicks + Number(r.l.clicks), signups: a.signups + Number(r.l.signups) }), { clicks: 0, signups: 0 });
  const keyDates = await admin.brandKeyDates().catch(() => []);
  const brand = q ? S.brands.find((b) => b.id === q.brand_id) : null, keyAt = brand ? (keyDates.find((k) => k.brand_id === brand.id) || {}).created_at : null, key = S.newKey && brand && S.newKey.brand === brand.id ? S.newKey.key : "";
  const { SUPABASE_URL, SUPABASE_ANON_KEY } = await import("./config.js?v=s2");
  $("#panel").innerHTML = `<section class="card"><h2>Sign-ups</h2><p class="hint">Every creator gets their own link when they join. Opens are counted once per visitor per day. Sign-ups come from the product (automatically, or pasted below).</p>
    <div class="toolbar"><select id="sg-q">${qOptions(S.sigQuest)}</select><span class="grow"></span><button class="btn btn-ghost btn-sm" id="sg-csv" type="button">Download CSV</button></div>
    ${q ? `<div class="tiles"><div class="tile"><div class="l">Link opens</div><div class="v">${num(tot.clicks)}</div></div><div class="tile"><div class="l">Sign-ups</div><div class="v">${num(tot.signups)}</div><div class="s">${tot.clicks ? ((tot.signups / tot.clicks) * 100).toFixed(1) + "% of opens" : "No opens yet"}</div></div>
      <div class="tile"><div class="l">Cost per sign-up</div><div class="v">${tot.signups && rewardsSummary(q.rewards).cash ? money(rewardsSummary(q.rewards).cash / tot.signups) : "–"}</div><div class="s">Full cash budget ÷ sign-ups</div></div></div>` : ""}
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Creator</th><th>Link code</th><th class="r">Opens</th><th class="r">Sign-ups</th><th class="r">Rate</th><th class="r">Purchases</th><th class="r">Approved videos</th><th class="r">Engagement</th><th></th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td><b>${esc(r.p.display_name || "Creator")}</b><div class="faint small">${esc(r.p.email || "")}</div></td><td class="small"><code>${esc(r.l.ref_code)}</code></td><td class="r">${num(r.l.clicks)}</td><td class="r"><b>${num(r.l.signups)}</b></td><td class="r">${Number(r.l.clicks) ? ((r.l.signups / r.l.clicks) * 100).toFixed(1) + "%" : "–"}</td><td class="r">${num(r.l.purchases || 0)}</td><td class="r">${num(r.videos)}</td><td class="r">${num(r.eng)}</td><td class="r">${Number(r.l.signups) || Number(r.l.purchases) ? `<button class="btn btn-ghost btn-sm" type="button" data-sg-edit="${esc(r.l.ref_code)}">Edit</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="9" class="faint" style="padding:24px">No creators have joined this campaign yet.</td></tr>'}
    </tbody></table></div></section>
  <section class="card"><h2>Add sign-ups from a sheet</h2><p class="hint">For products that can't report sign-ups automatically yet. One line each: link code, then either the user's ID (counted once, duplicates skipped) or a number of sign-ups. Add "purchase" at the end for purchases.</p>
    <textarea id="sg-paste" class="input" rows="5" placeholder="${esc(rows[0]?.l.ref_code || "a1b2c3d4")}, user_8812&#10;${esc(rows[1]?.l.ref_code || "e5f6a7b8")}, 12"></textarea>
    <div style="display:flex;gap:12px;align-items:center;margin-top:10px"><button class="btn btn-ghost" id="sg-import" type="button">Add sign-ups</button><span class="msg" id="sg-msg"></span></div></section>
  <section class="card"><h2>UTM link builder</h2>
    <p class="hint">Creator links already add UTM tags on their own: <code>utm_source</code> = the app the link was shared on (or grove), <code>utm_medium=creator</code>, <code>utm_campaign</code> = the campaign, <code>utm_content</code> = the creator's code. Use this for the team's own links: brand posts, ads, partners, emails.</p>
    <div class="utm-grid">
      <div class="field"><label for="u-url">Page link</label><input id="u-url" class="input" type="url" placeholder="https://onnit.ai/signup" value="${esc(q?.destination_url || brand?.url || "")}"></div>
      <div class="field"><label for="u-src">Source</label><input id="u-src" class="input" list="u-src-list" placeholder="facebook"><datalist id="u-src-list">${["facebook", "instagram", "tiktok", "youtube", "threads", "x", "google", "newsletter", "partner"].map((x) => `<option value="${x}">`).join("")}</datalist></div>
      <div class="field"><label for="u-med">Medium</label><input id="u-med" class="input" list="u-med-list" placeholder="social"><datalist id="u-med-list">${["social", "paid_social", "creator", "email", "referral", "cpc", "community"].map((x) => `<option value="${x}">`).join("")}</datalist></div>
      <div class="field"><label for="u-camp">Campaign</label><input id="u-camp" class="input" placeholder="december-launch" value="${esc(q?.slug || "")}"></div>
      <div class="field"><label for="u-cont">Content (optional)</label><input id="u-cont" class="input" placeholder="reel-1"></div>
    </div>
    <div class="linkbox" style="max-width:none;margin-top:6px"><input id="u-out" readonly aria-label="Tracking link" placeholder="Fill in a page link, source, and medium"><button class="btn btn-sm" type="button" id="u-copy">Copy link</button></div>
    <p class="msg" id="u-msg"></p></section>
  ${brand ? `<section class="card"><h2>Connect ${esc(brand.name)}</h2>
    <p class="hint">Creator links send people to the product with <code>?ref=CODE</code> in the address. Save that code when someone signs up, then have the product's server report it once. Keep the key private: it's only for the product's server, never its website code.</p>
    <div class="field"><label>Secret key for ${esc(brand.name)}</label>${key ? `<div class="linkbox" style="max-width:none"><input class="input" readonly id="bk-val" value="${esc(key)}"><button class="btn btn-sm" type="button" id="bk-copy">Copy key</button></div><p class="hint" style="color:var(--warn,#e0a63a)"><b>Copy it now.</b> For safety, Grove Creators only stores a fingerprint of this key, so it can't be shown again. The previous key has stopped working.</p>` : `<p class="hint">${keyAt ? `A key is active (made ${esc(fmtDate(keyAt))}). Keys can't be viewed after they're made. If the product team lost it, make a new one: the old key stops working right away.` : "No key yet."}</p><button class="btn btn-ghost btn-sm" type="button" id="bk-new">${keyAt ? "Make a new key" : "Make a key"}</button>`}</div>
    <pre class="code">POST ${esc(SUPABASE_URL || "https://YOUR-PROJECT.supabase.co")}/rest/v1/rpc/record_conversion
apikey: ${esc(SUPABASE_ANON_KEY || "PUBLISHABLE_KEY")}
Content-Type: application/json

{ "p_key": "${esc(key || "SECRET_KEY")}", "p_ref": "CODE_FROM_URL", "p_event": "signup", "p_external_id": "THE_USER_ID", "p_platform": "UTM_SOURCE_FROM_URL" }</pre>
    <p class="hint">Use <code>"p_event": "purchase"</code> and <code>"p_amount"</code> for paid upgrades. The same user ID is only counted once per brand. Send <code>"p_platform"</code> (the <code>utm_source</code> the visitor arrived with) so sign-ups show up by platform.</p></section>` : ""}`;
  $("#sg-q").onchange = (e) => { S.sigQuest = e.target.value; S.newKey = null; signups(); };
  $$("[data-sg-edit]").forEach((b) => (b.onclick = () => { const r = rows.find((x) => x.l.ref_code === b.dataset.sgEdit); editSignups(r.l.ref_code, r.p.display_name || "Creator"); }));
  const bkNew = $("#bk-new"); if (bkNew) bkNew.onclick = async () => {
    if (keyAt && !confirm(`Make a new key for ${brand.name}? The current key stops working right away, so the product team must switch to the new one.`)) return;
    bkNew.disabled = true;
    try { S.newKey = { brand: brand.id, key: await admin.newBrandKey(brand.id) }; signups(); } catch (err) { toast(err.message); bkNew.disabled = false; }
  };
  const bkCopy = $("#bk-copy"); if (bkCopy) bkCopy.onclick = async () => { try { await navigator.clipboard.writeText(S.newKey.key); toast("Key copied"); } catch (e) { $("#bk-val").select(); } };
  $("#sg-csv").onclick = () => csv([["Creator", "Email", "Link code", "Opens", "Sign-ups", "Purchases", "Approved videos", "Engagement"], ...rows.map((r) => [r.p.display_name, r.p.email, r.l.ref_code, r.l.clicks, r.l.signups, r.l.purchases || 0, r.videos, r.eng])], `signups-${q?.slug || "campaign"}.csv`);
  $("#sg-import").onclick = async () => {
    const msg = $("#sg-msg"), known = new Set(S.links.map((l) => l.ref_code)), out = [], missed = [];
    $("#sg-paste").value.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line) => {
      const [code, second = "", third = ""] = line.split(/\t|,/).map((x) => x.trim());
      const c = code.toLowerCase(); if (!known.has(c)) { missed.push(code); return; }
      const event = /purchase/i.test(third) || /purchase/i.test(second) ? "purchase" : "signup";
      out.push(/^\d+$/.test(second) ? { ref_code: c, event, count: Number(second) } : { ref_code: c, event, external_id: /purchase/i.test(second) ? "" : second });
    });
    if (!out.length) { msg.className = "msg err"; msg.textContent = missed.length ? "None of those link codes exist." : "Paste at least one line."; return; }
    try { const n = await admin.addConversions(out); await load(); signups(); toast(`Added ${n}${missed.length ? `, ${missed.length} codes not found` : ""}`); }
    catch (e) { msg.className = "msg err"; msg.textContent = "Couldn't add: " + e.message; }
  };
  const slug = (v) => v.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9._-]/g, "");
  const build = () => {
    const out = $("#u-out"), msg = $("#u-msg"), raw = $("#u-url").value.trim();
    const src = slug($("#u-src").value), med = slug($("#u-med").value), camp = slug($("#u-camp").value), cont = slug($("#u-cont").value);
    out.value = ""; msg.textContent = "";
    if (!raw) return;
    let u; try { u = new URL(raw); if (!/^https?:$/.test(u.protocol)) throw 0; } catch (e) { msg.className = "msg err"; msg.textContent = "Use a full link starting with https://"; return; }
    if (!src || !med) return;
    ["utm_source", "utm_medium", "utm_campaign", "utm_content"].forEach((k) => u.searchParams.delete(k));
    u.searchParams.set("utm_source", src); u.searchParams.set("utm_medium", med);
    if (camp) u.searchParams.set("utm_campaign", camp); if (cont) u.searchParams.set("utm_content", cont);
    out.value = u.toString();
  };
  ["u-url", "u-src", "u-med", "u-camp", "u-cont"].forEach((id) => $("#" + id).addEventListener("input", build));
  build();
  $("#u-copy").onclick = async () => { const v = $("#u-out").value; if (!v) { $("#u-msg").className = "msg err"; $("#u-msg").textContent = "Add a page link, source, and medium first."; return; } try { await navigator.clipboard.writeText(v); } catch (e) { $("#u-out").select(); document.execCommand("copy"); } toast("Link copied"); };
}

/* List one creator link's sign-ups, so wrong or test ones can be deleted */
async function editSignups(code, name) {
  let dlg = adminDialog(`<h2>Sign-ups for ${esc(name)}</h2><p class="small">Link code <code>${esc(code)}</code></p><p class="muted" style="margin-top:14px">Loading…</p>`);
  let list = [];
  try { list = await admin.conversions(code); } catch (e) { dlg = adminDialog(`<h2>Sign-ups for ${esc(name)}</h2><p class="msg err">Couldn't load: ${esc(e.message)}</p>`); return; }
  const sel = new Set(), changed = { n: 0 };
  const draw = () => {
    dlg = adminDialog(`<h2>Sign-ups for ${esc(name)}</h2><p class="small">Link code <code>${esc(code)}</code>. Tick the ones to remove, for example test or duplicate sign-ups.</p>
      ${list.length ? `<div class="tbl-wrap sg-list" style="margin-top:14px"><table class="tbl"><thead><tr><th><input type="checkbox" id="sg-all" aria-label="Select all"></th><th>Type</th><th>User ID</th><th>Added by</th><th>When</th></tr></thead><tbody>
        ${list.map((c) => `<tr><td><input type="checkbox" data-cid="${esc(c.id)}" ${sel.has(String(c.id)) ? "checked" : ""} aria-label="Select"></td><td>${c.event === "purchase" ? "Purchase" : "Sign-up"}${c.amount ? ` · ${money(c.amount)}` : ""}</td><td class="small">${esc(c.external_id || "–")}</td><td class="small">${esc({ postback: "Product (automatic)", import: "Pasted in admin", manual: "Admin" }[c.source] || c.source || "")}</td><td class="small faint">${esc(fmtWhen(c.created_at))}</td></tr>`).join("")}
      </tbody></table></div>` : '<p class="muted" style="margin-top:14px">No sign-ups left on this link.</p>'}
      <div style="display:flex;gap:10px;margin-top:18px;align-items:center"><button class="btn btn-ghost" type="button" data-close>Done</button>${list.length ? `<button class="btn danger-btn" type="button" id="sg-del" ${sel.size ? "" : "disabled"}>Delete ${sel.size || ""} selected</button>` : ""}</div>`);
    dlg.onclose = () => { if (changed.n) load().then(() => show("signups")); };
    $$("[data-cid]", dlg).forEach((c) => (c.onchange = () => { c.checked ? sel.add(c.dataset.cid) : sel.delete(c.dataset.cid); draw(); }));
    const all = $("#sg-all", dlg); if (all) { all.checked = sel.size === list.length; all.onchange = () => { sel.clear(); if (all.checked) list.forEach((c) => sel.add(String(c.id))); draw(); }; }
    const del = $("#sg-del", dlg); if (del && sel.size) armDelete(del, `Click again to delete ${sel.size}`, async () => {
      const ids = list.filter((c) => sel.has(String(c.id))).map((c) => c.id);
      await admin.deleteConversions(ids); changed.n += ids.length; list = list.filter((c) => !sel.has(String(c.id))); sel.clear(); toast(`Deleted ${ids.length}`); draw();
    });
  };
  draw();
}

/* ---------------- Payouts ---------------- */
function boardFor(questId) {
  const subs = S.subs.filter((s) => s.quest_id === questId && (s.status === "approved" || s.status === "featured"));
  const by = new Map();
  subs.forEach((s) => { const k = s.user_id; if (!by.has(k)) by.set(k, { user_id: k, profile: s.profile || {}, videos: 0, engagement: 0, views: 0 }); const t = by.get(k); t.videos++; t.engagement += engTotal(s.engagement); t.views += (s.engagement || []).reduce((a, e) => a + (Number(e.views) || 0), 0); });
  const rows = [...by.values()].sort((a, b) => b.engagement - a.engagement), total = rows.reduce((a, r) => a + r.engagement, 0);
  let rank = 0, prev = null;
  S.links.filter((l) => l.quest_id === questId && Number(l.signups) > 0).forEach((l) => {
    if (!by.has(l.user_id)) by.set(l.user_id, { user_id: l.user_id, profile: S.creators.find((p) => p.id === l.user_id) || {}, videos: 0, engagement: 0, views: 0 });
    by.get(l.user_id).signups = Number(l.signups);
  });
  const q = S.quests.find((x) => x.id === questId) || {}, score = (r) => (q.rank_by === "signups" ? r.signups || 0 : q.rank_by === "views" ? Number(r.views) || 0 : r.engagement);
  const all = [...by.values()].sort((a, b) => score(b) - score(a));
  return all.map((r, i) => { if (score(r) !== prev) { rank = i + 1; prev = score(r); } return { ...r, signups: r.signups || 0, rank, share: total ? r.engagement / total : 0 }; });
}
function payoutsTab() {
  if (!S.payQuest) S.payQuest = (S.quests.find((q) => q.published && questStatus(q) !== "soon") || S.quests[0] || {}).id || "";
  const q = S.quests.find((x) => x.id === S.payQuest);
  const board = q ? boardFor(q.id) : [];
  const pays = q ? payouts(q.rewards, board, new Map(board.map((b) => [b.user_id, b.videos])), q.details?.paid_per_creator) : new Map();
  const totalCash = [...pays.values()].reduce((a, p) => a + p.cash, 0);
  const commission = (q?.rewards || []).find((r) => r.type === "commission");
  $("#panel").innerHTML = `<section class="card"><h2>Payouts</h2><p class="hint">Calculated from approved videos, the latest engagement, and sign-ups through creator links. Bonus prizes (like a raffle or Creator of the Week) are picked by the team, so add those by hand. Fixed and product prizes go by rank, the pool by engagement share, per-video and per-sign-up rewards by count (up to the cap). Check the numbers before paying.</p>
    <div class="toolbar"><select id="pay-q">${qOptions(S.payQuest)}</select>${q ? `<span class="faint small">${q.published ? ({ live: "Still live: these are estimates", soon: "Not started", ended: "Ended: final numbers" })[questStatus(q)] : "Draft"}</span>` : ""}<span class="grow"></span><button class="btn btn-ghost btn-sm" id="pay-csv" type="button">Download CSV</button></div>
    ${q ? `<div class="tiles"><div class="tile"><div class="l">Cash to pay</div><div class="v">${money(totalCash)}</div><div class="s">Budgeted ${money(rewardsSummary(q.rewards).cash)}</div></div>
      <div class="tile"><div class="l">Product prizes</div><div class="v">${num([...pays.values()].reduce((a, p) => a + p.items.length, 0))}</div><div class="s">${esc(rewardsSummary(q.rewards).items.join(", ") || "None")}</div></div>
      <div class="tile"><div class="l">Creators earning</div><div class="v">${num([...pays.values()].filter((p) => p.cash || p.items.length).length)}</div><div class="s">of ${num(board.length)} with approved videos</div></div></div>` : ""}
    ${commission ? `<p class="flag" style="margin-bottom:12px">Referral commission (${esc(commission.amount)}%) is paid from the product's own payment records. Use the Sign-ups tab to see which creator brought each user.</p>` : ""}
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th class="r">Rank</th><th>Creator</th><th>Email</th><th class="r">Videos</th><th class="r">Engagement</th><th class="r">Sign-ups</th><th class="r">Share</th><th class="r">Cash</th><th>Products</th></tr></thead><tbody>
    ${board.map((b) => { const p = pays.get(b.user_id) || { cash: 0, items: [] }; return `<tr><td class="r">${b.rank}</td><td><b>${esc(b.profile.display_name || "Creator")}</b></td><td class="small">${esc(b.profile.email || "")}</td><td class="r">${num(b.videos)}</td><td class="r">${num(b.engagement)}</td><td class="r">${num(b.signups)}</td><td class="r">${(b.share * 100).toFixed(1)}%</td><td class="r"><b>${p.cash ? money(p.cash) : "–"}</b></td><td>${esc(p.items.join(", "))}</td></tr>`; }).join("") || '<tr><td colspan="9" class="faint" style="padding:24px">No approved videos yet.</td></tr>'}
    </tbody></table></div></section>`;
  $("#pay-q").onchange = (e) => { S.payQuest = e.target.value; payoutsTab(); };
  $("#pay-csv").onclick = () => csv([["Rank", "Creator", "Email", "Videos", "Engagement", "Sign-ups", "Share", "Cash (PHP)", "Products"], ...board.map((b) => { const p = pays.get(b.user_id) || { cash: 0, items: [] }; return [b.rank, b.profile.display_name, b.profile.email, b.videos, b.engagement, b.signups, (b.share * 100).toFixed(2) + "%", p.cash, p.items.join("; ")]; })], `payouts-${q?.slug || "quest"}.csv`);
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
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Creator</th><th>Email</th><th>Socials</th><th class="r">Campaigns</th><th class="r">Videos</th><th class="r">Approved</th><th class="r">Engagement</th><th>Joined</th><th></th></tr></thead><tbody id="cr-body"></tbody></table></div></section>`;
  const draw = () => {
    const q = $("#cr-q").value.toLowerCase();
    $("#cr-body").innerHTML = rows.filter((r) => !q || [r.p.display_name, r.p.email, r.p.handle].join(" ").toLowerCase().includes(q)).map((r) => {
      const ok = r.subs.filter((s) => s.status === "approved" || s.status === "featured");
      return `<tr><td><b>${esc(r.p.display_name || "Creator")}</b>${r.p.handle ? `<div class="faint small">@${esc(r.p.handle)}</div>` : ""}</td><td class="small">${esc(r.p.email || "")}</td>
        <td class="small">${["tiktok", "instagram", "facebook", "youtube", "threads", "x"].filter((k) => r.p[k]).map((k) => `${k === "x" ? "X" : k[0].toUpperCase() + k.slice(1)}: ${esc(r.p[k])}`).join("<br>") || '<span class="faint">None</span>'}</td>
        <td class="r">${num(r.quests)}</td><td class="r">${num(r.subs.length)}</td><td class="r">${num(ok.length)}</td><td class="r">${num(ok.reduce((a, s) => a + engTotal(s.engagement), 0))}</td><td class="small faint">${r.p.created_at ? esc(fmtDate(r.p.created_at)) : ""}</td>
        <td class="r nowrap"><button class="btn btn-ghost btn-sm" type="button" data-edit-cr="${esc(r.p.id)}">Edit</button> <button class="btn btn-ghost btn-sm danger" type="button" data-del-cr="${esc(r.p.id)}">Delete</button></td></tr>`;
    }).join("") || '<tr><td colspan="9" class="faint">No creators yet.</td></tr>';
    $$("[data-edit-cr]").forEach((b) => (b.onclick = () => editCreator(S.creators.find((p) => p.id === b.dataset.editCr))));
    $$("[data-del-cr]").forEach((b) => (b.onclick = () => deleteCreatorDialog(rows.find((r) => r.p.id === b.dataset.delCr))));
  };
  draw(); $("#cr-q").oninput = draw;
  $("#cr-csv").onclick = () => csv([["Name", "Email", "Handle", "TikTok", "Instagram", "Facebook", "YouTube", "Threads", "X", "Quests", "Videos"], ...rows.map((r) => [r.p.display_name, r.p.email, r.p.handle, r.p.tiktok, r.p.instagram, r.p.facebook, r.p.youtube, r.p.threads, r.p.x, r.quests, r.subs.length])], "grove.csv");
}
function editCreator(p) {
  if (!p) return;
  const dlg = adminDialog(`<h2>Edit creator</h2><p class="small">${esc(p.email || "")}</p>
    <form id="ec-form" novalidate style="margin-top:16px">
      <div class="row2"><div class="field"><label for="ec-name">Display name</label><input id="ec-name" name="display_name" maxlength="60" value="${esc(p.display_name || "")}" required></div>
      <div class="field"><label for="ec-handle">Handle</label><input id="ec-handle" name="handle" maxlength="30" value="${esc(p.handle || "")}" placeholder="optional"></div></div>
      <div class="row2">${SOCIALS.map(([k, l]) => `<div class="field"><label for="ec-${k}">${l}</label><input id="ec-${k}" name="${k}" value="${esc(p[k] || "")}"></div>`).join("")}</div>
      <button class="btn" type="submit" style="width:100%">Save changes</button><p class="msg" id="ec-msg" role="status"></p>
    </form>`);
  $("#ec-form", dlg).onsubmit = async (e) => {
    e.preventDefault(); const fd = Object.fromEntries(new FormData(e.target).entries()), msg = $("#ec-msg", dlg);
    if (!fd.display_name.trim()) { msg.className = "msg err"; msg.textContent = "Add a display name."; return; }
    msg.className = "msg"; msg.textContent = "Saving…";
    try { await admin.updateCreator(p.id, fd); dlg.close(); toast("Creator updated"); await load(); show("creators"); }
    catch (err) { msg.className = "msg err"; msg.textContent = "Couldn't save: " + err.message; }
  };
}
function deleteCreatorDialog(r) {
  if (!r) return;
  const p = r.p, links = S.links.filter((l) => l.user_id === p.id), signups = links.reduce((a, l) => a + Number(l.signups || 0), 0);
  const dlg = adminDialog(`<h2>Delete ${esc(p.display_name || "this creator")}?</h2>
    <p>This permanently deletes their account (${esc(p.email || "no email")}) and everything tied to it. It can't be undone.</p>
    <ul class="del-list"><li>${num(r.quests)} campaign${r.quests === 1 ? "" : "s"} joined, with their creator links</li><li>${num(r.subs.length)} submitted video${r.subs.length === 1 ? "" : "s"} and their engagement numbers</li><li>${num(signups)} sign-up${signups === 1 ? "" : "s"} credited to their links</li></ul>
    <div style="display:flex;gap:10px;margin-top:18px"><button class="btn btn-ghost" type="button" data-close>Cancel</button><button class="btn danger-btn" type="button" id="dc-go">Delete creator</button></div>`);
  armDelete($("#dc-go", dlg), "Click again to delete", async () => { await admin.deleteCreator(p.id); dlg.close(); toast("Creator deleted"); await load(); show("creators"); });
}

/* Small pop-up for admin edits */
function adminDialog(html) {
  let dlg = $("#adm-dlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "adm-dlg"; dlg.className = "signin adm-dlg"; document.body.appendChild(dlg); }
  dlg.innerHTML = `<button class="x-btn" type="button" aria-label="Close" data-close>×</button><div class="signin-body">${html}</div>`;
  dlg.onclick = (ev) => { if (ev.target === dlg || ev.target.closest("[data-close]")) dlg.close(); };
  if (!dlg.open) dlg.showModal();
  return dlg;
}
// Two-step delete button: first click arms it, second click within 3 seconds runs it
function armDelete(b, label, run) {
  b.onclick = async () => {
    if (b.dataset.armed !== "1") { b.dataset.armed = "1"; const was = b.textContent; b.textContent = label; setTimeout(() => { if (b.isConnected && b.dataset.armed === "1") { b.dataset.armed = ""; b.textContent = was; } }, 3000); return; }
    b.disabled = true; try { await run(); } catch (e) { toast(e.message); b.disabled = false; b.dataset.armed = ""; }
  };
}

/* ---------------- Team ---------------- */
async function team() {
  const list = await admin.admins();
  $("#panel").innerHTML = `<section class="card" style="max-width:640px"><h2>Team</h2><p class="hint">People on this list can open this admin page. They sign in with the same email link as creators.</p>
    <div class="tbl-wrap"><table class="tbl"><tbody>${list.map((a) => `<tr><td>${esc(a.email)}</td><td class="r"><button class="btn btn-ghost btn-sm danger" type="button" data-rm="${esc(a.email)}">Remove</button></td></tr>`).join("")}</tbody></table></div>
    <form id="t-form" class="toolbar" style="margin-top:14px"><input class="grow" id="t-email" type="email" placeholder="name@company.com" required><button class="btn btn-sm" type="submit">Add admin</button></form><p class="msg" id="t-msg"></p></section>`;
  $("#t-form").onsubmit = async (e) => { e.preventDefault(); try { await admin.addAdmin($("#t-email").value); toast("Admin added"); team(); } catch (ex) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = ex.message; } };
  $$("[data-rm]").forEach((b) => b.onclick = async () => {
    if (list.length === 1) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = "Keep at least one admin."; return; }
    if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Confirm remove"; setTimeout(() => { b.dataset.armed = ""; b.textContent = "Remove"; }, 3000); return; }
    try { await admin.removeAdmin(b.dataset.rm); toast("Admin removed"); team(); } catch (ex) { $("#t-msg").className = "msg err"; $("#t-msg").textContent = ex.message; }
  });
}
main();
