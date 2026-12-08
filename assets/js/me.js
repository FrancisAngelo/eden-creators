import { leaderboard, myProfile, saveProfile, myJoins, mySubmissions, listQuests, questStatus, myLinkStats, myLinkPlatforms, linkFor, PLATFORMS, rewardsSummary } from "./api.js?v=s2";
import { barList, lineChart, compactNum, PLATFORM_COLORS } from "./charts.js?v=s2";
import { $, $$, esc, safeUrl, num, fmtDate, timeLeft, mountHeader, doSignOut, toast, topReward, coverFor } from "./ui.js?v=s2";

const STATUS = { pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" };
const SOCIALS = [["tiktok", "TikTok", "@yourname"], ["instagram", "Instagram", "@yourname"], ["facebook", "Facebook", "Page or profile link"], ["youtube", "YouTube", "@channel"], ["threads", "Threads", "@yourname"], ["x", "X", "@yourname"]];
const TABS = [["overview", "Overview"], ["campaigns", "Campaigns"], ["videos", "Videos"], ["insights", "Insights"], ["profile", "Profile"]];
let D = null, VFILTER = "all";

async function main() {
  const user = await mountHeader();
  if (!user) {
    $("#me").innerHTML = `<div style="padding:80px 0;max-width:520px"><h1 style="font-size:2rem">My campaigns</h1><p class="muted" style="margin-top:10px">Sign in to see the campaigns you joined, your videos, and how they're doing.</p><button class="btn" type="button" data-signin data-next="me.html" style="margin-top:20px">Sign in</button></div>`;
    return;
  }
  const [profile, joins, subs, quests, links, linkPf] = await Promise.all([myProfile(), myJoins(), mySubmissions(), listQuests(), myLinkStats().catch(() => []), myLinkPlatforms().catch(() => [])]);
  const byId = new Map(quests.map((q) => [q.id, q]));
  const order = { live: 0, soon: 1, ended: 2 };
  const mine = joins.map((j) => byId.get(j.quest_id)).filter(Boolean).sort((a, b) => order[questStatus(a)] - order[questStatus(b)] || new Date(a.end_at) - new Date(b.end_at));
  D = { profile, subs, mine, links, linkPf, byId };
  D.earn = await estimateEarnings(profile, subs, mine).catch(() => ({ total: 0, videos: 0, prizes: 0, rows: [] }));
  const ok = subs.filter((s) => s.status === "approved" || s.status === "featured");
  $("#me").innerHTML = `
  <div class="me-head">
    <h1>Hi${profile.display_name ? ", " + esc(profile.display_name) : ""}</h1>
    <p class="muted">${num(mine.length)} campaign${mine.length === 1 ? "" : "s"} · ${num(ok.length)} approved video${ok.length === 1 ? "" : "s"} · ${compactNum(ok.reduce((a, v) => a + vViews(v), 0))} views${D.earn?.total ? " · " + peso(D.earn.total) + " estimated" : ""}</p>
  </div>
  <div class="me-tabs" role="tablist" aria-label="Your creator account">${TABS.map(([k, l]) => `<button type="button" role="tab" id="tab-${k}" aria-controls="me-panel" data-tab="${k}">${l}${k === "videos" && subs.some((s) => s.status === "pending") ? `<span class="tab-dot" aria-label="videos in review"></span>` : ""}</button>`).join("")}</div>
  <div id="me-panel" role="tabpanel" class="me-panel"></div>`;
  $$(".me-tabs [data-tab]").forEach((b) => b.addEventListener("click", () => { location.hash = b.dataset.tab; }));
  $(".me-tabs").addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const ks = TABS.map(([k]) => k), i = ks.indexOf(current()), n = ks[(i + (e.key === "ArrowRight" ? 1 : ks.length - 1)) % ks.length];
    location.hash = n; setTimeout(() => $("#tab-" + n).focus(), 0);
  });
  window.addEventListener("hashchange", show);
  show();
}
const current = () => { const h = location.hash.slice(1); return TABS.some(([k]) => k === h) ? h : "overview"; };
function show() {
  const t = current();
  $$(".me-tabs [data-tab]").forEach((b) => { const on = b.dataset.tab === t; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  $("#me-panel").setAttribute("aria-labelledby", "tab-" + t);
  ({ overview, campaigns, videos, insights, profile: profileTab })[t]();
}

const M = ["views", "likes", "comments", "shares", "saves"];
const latestByPlatform = (list) => { const m = new Map(); (list || []).forEach((e) => { const c = m.get(e.platform); if (!c || new Date(e.checked_at || 0) >= new Date(c.checked_at || 0)) m.set(e.platform, e); }); return [...m.values()]; };
const vViews = (v) => latestByPlatform(v.engagement).reduce((a, e) => a + (Number(e.views) || 0), 0);
const vEng = (v) => latestByPlatform(v.engagement).reduce((a, e) => a + M.reduce((x, k) => x + (Number(e[k]) || 0), 0), 0);
const linkOf = (qid) => D.links.find((l) => l.quest_id === qid);
const whenText = (q) => { const st = questStatus(q); return st === "live" ? timeLeft(q.end_at) : st === "soon" ? "Opens " + fmtDate(q.start_at) : "Ended " + fmtDate(q.end_at); };

/* Estimated cash earnings: pay for approved videos (with the campaign's caps) plus any prize for your current rank */
async function estimateEarnings(profile, subs, mine) {
  const out = { total: 0, videos: 0, prizes: 0, rows: [] };
  for (const q of mine) {
    const rs = q.rewards || [], bounty = rs.find((r) => r.type === "bounty"), prizes = rs.filter((r) => r.type === "fixed_prize");
    if (!bounty && !prizes.length) continue;
    const myOk = subs.filter((s) => s.quest_id === q.id && (s.status === "approved" || s.status === "featured")).length;
    const cap = Number(q.details?.paid_per_creator) || Infinity;
    const board = myOk ? await leaderboard(q.id).catch(() => []) : [];
    let vid = 0;
    if (bounty && myOk) {
      const amt = Number(bounty.amount) || 0, mineN = Math.min(myOk, cap);
      const used = board.filter((b) => !(profile.handle && b.handle === profile.handle)).reduce((a, b) => a + Math.min(Number(b.videos) || 0, cap), 0);
      const left = bounty.quantity ? Math.max(0, bounty.quantity - used) : Infinity;
      vid = Math.min(mineN, left) * amt;
    }
    const me = board.find((b) => profile.handle && b.handle === profile.handle);
    const prize = me && (Number(me.engagement) > 0 || Number(me.views) > 0) ? prizes.filter((r) => me.rank >= (r.rank_from || 1) && me.rank <= (r.rank_to || r.rank_from || 1)).reduce((a, r) => a + (Number(r.amount) || 0), 0) : 0;
    if (vid || prize) out.rows.push({ q, vid, prize, rank: me?.rank });
    out.videos += vid; out.prizes += prize;
  }
  out.total = out.videos + out.prizes;
  return out;
}
const peso = (n) => "₱" + Math.round(n).toLocaleString("en-PH");

/* Overview: the numbers, what to do next, and where you're strong */
function overview() {
  const { subs, mine, links } = D;
  const ok = subs.filter((s) => s.status === "approved" || s.status === "featured"), pending = subs.filter((s) => s.status === "pending");
  const opens = links.reduce((a, l) => a + Number(l.clicks || 0), 0), sign = links.reduce((a, l) => a + Number(l.signups || 0), 0);
  const live = mine.filter((q) => questStatus(q) === "live");
  const todo = [];
  live.filter((q) => !subs.some((s) => s.quest_id === q.id)).forEach((q) => todo.push(`<li><span><b>${esc(q.title)}</b> is waiting for your first video <span class="faint">· ${esc(timeLeft(q.end_at))}</span></span><a class="btn btn-sm" href="quest.html?q=${encodeURIComponent(q.slug)}#submit">Submit a video</a></li>`));
  subs.filter((s) => s.status === "rejected" && D.byId.get(s.quest_id) && questStatus(D.byId.get(s.quest_id)) === "live").slice(0, 2).forEach((s) => todo.push(`<li><span><b>${esc(s.title)}</b> wasn't approved${s.admin_note ? `: <span class="muted">${esc(s.admin_note)}</span>` : ""}</span><a class="btn btn-ghost btn-sm" href="quest.html?q=${encodeURIComponent(D.byId.get(s.quest_id).slug)}#submit">Send a new one</a></li>`));
  if (pending.length) todo.push(`<li><span>${num(pending.length)} video${pending.length === 1 ? " is" : "s are"} in review. We'll update the status here.</span><a class="btn btn-ghost btn-sm" href="#videos">See videos</a></li>`);
  if (!mine.length) todo.push(`<li><span>Join your first campaign to get started.</span><a class="btn btn-sm" href="index.html#quests">Browse campaigns</a></li>`);
  $("#me-panel").innerHTML = `
    <div class="earn-card">
      <div><span class="k">Estimated earnings</span><b>${peso(D.earn.total)}</b>
        <span class="s">${D.earn.total ? `${peso(D.earn.videos)} from approved videos${D.earn.prizes ? ` + ${peso(D.earn.prizes)} prize if you keep your rank` : ""}` : pending.length ? "Your earnings show here once your videos are approved." : "Get videos approved to start earning."}</span></div>
      <p class="faint small">Final amounts are confirmed after each campaign ends. Referral commission is paid by the brand and isn't included. <a href="terms.html#payouts">Payout rules</a></p>
    </div>
    <div class="me-stats">
      <div><span class="k">Live campaigns</span><b>${num(live.length)}</b><span class="s">${num(mine.length)} joined in total</span></div>
      <div><span class="k">Approved videos</span><b>${num(ok.length)}</b><span class="s">${num(pending.length)} in review</span></div>
      <div><span class="k">Views</span><b>${compactNum(ok.reduce((a, v) => a + vViews(v), 0))}</b><span class="s">Latest numbers</span></div>
      ${sign || opens ? `<div><span class="k">Sign-ups</span><b>${num(sign)}</b><span class="s">${num(opens)} link opens</span></div>` : ""}
    </div>
    ${todo.length ? `<section class="me-block"><h2>Next up</h2><ul class="todo">${todo.join("")}</ul></section>` : ""}
    ${ok.length ? `<p style="margin-top:18px"><a class="btn btn-ghost btn-sm" href="#insights">See where your views come from</a></p>` : ""}`;
}
function insights() {
  $("#me-panel").innerHTML = `<div id="strengths"></div>`;
  renderStrengths(D.subs);
}

/* Campaigns you joined */
function campaigns() {
  const { mine, subs } = D;
  $("#me-panel").innerHTML = mine.length ? `<div class="camp-grid">${mine.map((q) => {
    const st = questStatus(q), l = linkOf(q.id) || {}, v = subs.filter((s) => s.quest_id === q.id), pool = rewardsSummary(q.rewards).cash, r = topReward(q.rewards), cover = coverFor(q);
    return `<article class="camp" style="--brand:${esc(q.brand?.color || "#86C633")}">
      <div class="camp-top">${cover ? `<img src="${esc(cover)}" alt="" width="72" height="72">` : `<span class="camp-ph"></span>`}
        <div><p class="faint small">${esc(q.brand?.name || "")}</p><h3><a href="quest.html?q=${encodeURIComponent(q.slug)}">${esc(q.title)}</a></h3>
        <p class="small ${st === "live" ? "live-t" : "faint"}">${esc(whenText(q))}</p></div></div>
      ${pool ? `<p class="camp-prize"><span class="faint">Prize pool</span> <b>₱${Math.round(pool).toLocaleString("en-PH")}</b></p>` : r ? `<p class="camp-prize"><span class="faint">${esc(r.label)}</span> <b>${esc(r.value)}</b></p>` : ""}
      <div class="camp-nums"><span><b>${num(v.length)}</b> video${v.length === 1 ? "" : "s"} sent</span><span><b>${num(v.filter((x) => x.status === "approved" || x.status === "featured").length)}</b> approved</span><span><b>${compactNum(v.reduce((a, x) => a + vViews(x), 0))}</b> views</span></div>
      <div class="camp-actions"><a class="btn btn-ghost btn-sm" href="quest.html?q=${encodeURIComponent(q.slug)}">View campaign</a>${st === "live" ? `<a class="btn btn-sm" href="quest.html?q=${encodeURIComponent(q.slug)}#submit">Submit a video</a>` : ""}</div>
    </article>`;
  }).join("")}</div>` : `<div class="empty">You haven't joined a campaign yet.<br><a class="btn btn-sm" href="index.html#quests">Browse campaigns</a></div>`;
}

/* Every video you sent, with its status and numbers */
function videos() {
  const F = [["all", "All"], ["pending", "In review"], ["approved", "Approved"], ["rejected", "Not approved"]];
  const list = D.subs.filter((s) => VFILTER === "all" || s.status === VFILTER || (VFILTER === "approved" && s.status === "featured")).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  $("#me-panel").innerHTML = `
    <div class="v-filters" role="group" aria-label="Show videos">${F.map(([k, l]) => `<button type="button" class="chip" data-f="${k}" aria-pressed="${VFILTER === k}">${l} <span class="faint">${num(D.subs.filter((s) => k === "all" || s.status === k || (k === "approved" && s.status === "featured")).length)}</span></button>`).join("")}</div>
    ${list.length ? `<div class="v-list">${list.map((v) => {
      const q = D.byId.get(v.quest_id) || {}, e = vEng(v), on = PLATFORMS.filter(([k]) => safeUrl(v[k]));
      return `<div class="v-row"><div class="v-main"><b>${esc(v.title || "Untitled")}</b><span class="faint small">${esc(q.title || "")} · sent ${esc(fmtDate(v.created_at))}</span>
          ${on.length ? `<span class="v-links">${on.map(([k, l]) => `<a href="${esc(v[k])}" target="_blank" rel="noopener"><i style="background:${PLATFORM_COLORS[k]}"></i>${esc(l)}</a>`).join("")}</span>` : ""}
          ${v.status === "rejected" && v.admin_note ? `<span class="v-note">${esc(v.admin_note)}</span>` : ""}</div>
        <div class="v-num">${vViews(v) ? `<b>${compactNum(vViews(v))}</b><span class="faint small">views</span>` : `<span class="faint small">${v.status === "pending" ? "Numbers after review" : "No numbers yet"}</span>`}</div>
        <span class="pill ${esc(v.status)}">${STATUS[v.status]}</span></div>`;
    }).join("")}</div>` : `<div class="empty">No videos here yet.</div>`}`;
  $$(".v-filters [data-f]").forEach((b) => (b.onclick = () => { VFILTER = b.dataset.f; videos(); }));
}

function profileTab() {
  const profile = D.profile;
  $("#me-panel").innerHTML = `<div class="form-card" style="max-width:620px">
      <p class="muted small" style="margin-bottom:18px">Your display name shows on leaderboards. Add the accounts you post from: we check that the videos you submit are yours, so you need at least one before you can join a campaign.</p>
      <form id="profile-form">
        <div class="row2">
          <div class="field"><label for="p-name">Display name</label><input id="p-name" name="display_name" maxlength="60" value="${esc(profile.display_name || "")}" required><span class="hint">Shown publicly, e.g. "Juana D."</span></div>
          <div class="field"><label for="p-handle">Creator handle</label><input id="p-handle" name="handle" maxlength="31" value="${esc(profile.handle || "")}" placeholder="yourname"><span class="hint">Letters, numbers, dots, underscores.</span></div>
        </div>
        <div class="row2">${SOCIALS.map(([k, l, ph]) => `<div class="field"><label for="p-${k}">${l}</label><input id="p-${k}" name="${k}" value="${esc(profile[k] || "")}" placeholder="${ph}"></div>`).join("")}</div>
        <p class="faint small" style="margin-bottom:14px">Signed in as ${esc(profile.email)}</p>
        <button class="btn" type="submit">Save profile</button>
        <button class="btn btn-ghost" type="button" id="signout" style="margin-left:6px">Sign out</button>
        <p class="msg" id="p-msg" role="status"></p>
      </form></div>`;
  $("#signout").addEventListener("click", doSignOut);
  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries()), msg = $("#p-msg"), all = { ...profile, ...fd };
    if (!String(all.display_name || "").trim() || !["tiktok", "instagram", "facebook", "threads", "youtube", "x"].some((k) => String(all[k] || "").trim())) { msg.className = "msg err"; msg.textContent = "Add your display name and at least one social account."; return; }
    if (fd.handle && !/^@?[a-zA-Z0-9_.]{2,30}$/.test(fd.handle)) { msg.className = "msg err"; msg.textContent = "Handles use 2 to 30 letters, numbers, dots, or underscores."; return; }
    try { await saveProfile(fd); Object.assign(D.profile, fd); msg.className = "msg ok"; msg.textContent = "Profile saved."; toast("Profile saved"); }
    catch (err) { msg.className = "msg err"; msg.textContent = /handle/.test(err.message) ? "That handle is taken. Try another." : "Couldn't save. Try again."; }
  });
}

/* Insights: where this creator's views come from, which videos do best, and views over time */
function renderStrengths(subs) {
  const ok = subs.filter((v) => v.status === "approved" || v.status === "featured");
  const P = new Map(PLATFORMS.map(([k, l]) => [k, { key: k, name: l, videos: 0, views: 0, inter: 0 }]));
  ok.forEach((v) => {
    PLATFORMS.forEach(([k]) => { if (v[k]) P.get(k).videos++; });
    latestByPlatform(v.engagement).forEach((e) => { const p = P.get(e.platform); if (!p) return; p.views += Number(e.views) || 0; p.inter += (Number(e.likes) || 0) + (Number(e.comments) || 0) + (Number(e.shares) || 0) + (Number(e.saves) || 0); });
  });
  const used = PLATFORMS.map(([k]) => P.get(k)).filter((p) => p.videos || p.views);
  const el = $("#strengths");
  const totalViews = used.reduce((a, p) => a + p.views, 0);
  if (!ok.length || !totalViews) {
    el.innerHTML = `<div class="empty" style="margin-top:8px"><b>Your insights show up here</b><br><span class="muted small">Once your videos are approved and we've added their numbers, you'll see which app gets you the most views and which videos do best.</span>${ok.length ? "" : `<br><a class="btn btn-sm" href="index.html#quests" style="margin-top:12px">Browse campaigns</a>`}</div>`;
    return;
  }
  const best = [...used].filter((p) => p.videos && p.views).sort((a, b) => b.views / b.videos - a.views / a.videos)[0];
  const top = ok.map((v) => ({ v, views: vViews(v) })).filter((x) => x.views).sort((a, b) => b.views - a.views).slice(0, 5);
  el.innerHTML = `<section class="strengths" aria-labelledby="st-title">
    <h2 id="st-title">Where your views come from</h2>
    <div class="me-stats" style="margin:14px 0 18px">
      <div><span class="k">Total views</span><b>${compactNum(totalViews)}</b><span class="s">${num(ok.length)} approved video${ok.length === 1 ? "" : "s"}</span></div>
      <div><span class="k">Views per video</span><b>${compactNum(totalViews / ok.length)}</b><span class="s">On average</span></div>
      ${best ? `<div><span class="k">Strongest app</span><b>${esc(best.name)}</b><span class="s">${Math.round((best.views / totalViews) * 100)}% of your views</span></div>` : ""}
    </div>
    <div class="st-grid">
      <div class="chart-card"><h3>Views by app</h3><p class="hint">Latest numbers on your approved videos.</p><div id="st-views"></div></div>
      <div class="chart-card"><h3>Your top videos</h3><p class="hint">By views.</p><div id="st-top"></div></div>
    </div>
    <div class="chart-card" style="margin-top:14px"><h3>Views over time</h3><p class="hint">By the day you posted.</p><div class="legend" id="st-legend"></div><div class="chart" id="st-time"></div></div>
  </section>`;
  barList($("#st-views"), { title: "Views by app", unit: "views", items: used.filter((p) => p.views).map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], value: p.views, detail: [{ value: String(p.videos), name: "videos" }, { value: ((p.inter / p.views) * 100).toFixed(1) + "%", name: "interaction rate" }] })).sort((a, b) => b.value - a.value) });
  barList($("#st-top"), { title: "Your top videos by views", unit: "views", items: top.map(({ v, views }) => { const q = D.byId.get(v.quest_id) || {}; return { name: v.title || "Video", color: "#86C633", value: views, detail: [{ value: fmtDate(v.posted_on + "T12:00:00+08:00"), name: q.brand?.name || "" }] }; }) });
  const days = [...new Set(ok.map((v) => v.posted_on).filter(Boolean))].sort();
  if (!days.length) { $("#st-time").closest(".chart-card").remove(); return; }
  const start = new Date(days[0] + "T00:00:00Z"), today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const n = Math.max(1, Math.round((today - start) / 86400000) + 1), labels = [], tips = [];
  for (let i = 0; i < n; i++) { const d = new Date(start.getTime() + i * 86400000); labels.push(d.toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" })); tips.push(d.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })); }
  const ser = new Map(used.filter((p) => p.views).map((p) => [p.key, Array(n).fill(0)]));
  ok.forEach((v) => { const i = Math.round((new Date(v.posted_on + "T00:00:00Z") - start) / 86400000); if (i < 0 || i >= n) return; latestByPlatform(v.engagement).forEach((e) => { const a = ser.get(e.platform); if (a) a[i] += Number(e.views) || 0; }); });
  const series = PLATFORMS.filter(([k]) => ser.has(k)).map(([k, l]) => ({ name: l, color: PLATFORM_COLORS[k], values: ser.get(k) }));
  $("#st-legend").innerHTML = series.map((x) => `<span><i style="background:${x.color}"></i>${esc(x.name)}</span>`).join("");
  lineChart($("#st-time"), { title: "Your views over time by app", labels, tips, series });
}
main();
