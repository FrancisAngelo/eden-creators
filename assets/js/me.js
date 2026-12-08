import { leaderboard, myProfile, saveProfile, myJoins, mySubmissions, listQuests, questStatus, myLinkStats, myLinkPlatforms, linkFor, PLATFORMS, socialsLockedUntil, SOCIAL_COOLDOWN_DAYS } from "./api.js?v=s2";
import { barList, lineChart, compactNum, PLATFORM_COLORS } from "./charts.js?v=s2";
import { $, $$, esc, safeUrl, num, fmtDate, timeLeft, mountHeader, doSignOut, toast, topReward, coverFor } from "./ui.js?v=s2";

const STATUS = { pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" };
const SOCIALS = [["tiktok", "TikTok", "@yourname"], ["instagram", "Instagram", "@yourname"], ["facebook", "Facebook", "Page or profile link"], ["youtube", "YouTube", "@channel"], ["threads", "Threads", "@yourname"], ["x", "X", "@yourname"]];
const TABS = [["overview", "Overview"], ["campaigns", "Campaigns"], ["videos", "Videos"], ["links", "Links"], ["profile", "Profile"]];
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
    <p class="muted">${num(mine.length)} campaign${mine.length === 1 ? "" : "s"} · ${num(ok.length)} approved video${ok.length === 1 ? "" : "s"} · ${compactNum(ok.reduce((a, v) => a + vEng(v), 0))} engagement${D.earn?.total ? " · " + peso(D.earn.total) + " estimated" : ""}</p>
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
  ({ overview, campaigns, videos, links: linksTab, profile: profileTab })[t]();
}

const M = ["views", "likes", "comments", "shares", "saves"];
const latestByPlatform = (list) => { const m = new Map(); (list || []).forEach((e) => { const c = m.get(e.platform); if (!c || new Date(e.checked_at || 0) >= new Date(c.checked_at || 0)) m.set(e.platform, e); }); return [...m.values()]; };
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
      <div><span class="k">Engagement</span><b>${compactNum(ok.reduce((a, v) => a + vEng(v), 0))}</b><span class="s">Latest numbers</span></div>
      ${sign || opens ? `<div><span class="k">Sign-ups</span><b>${num(sign)}</b><span class="s">${num(opens)} link opens</span></div>` : ""}
    </div>
    ${todo.length ? `<section class="me-block"><h2>Next up</h2><ul class="todo">${todo.join("")}</ul></section>` : ""}
    <div id="strengths"></div>`;
  renderStrengths(D.subs, D.linkPf);
}

/* Campaigns you joined */
function campaigns() {
  const { mine, subs } = D;
  $("#me-panel").innerHTML = mine.length ? `<div class="camp-grid">${mine.map((q) => {
    const st = questStatus(q), l = linkOf(q.id) || {}, v = subs.filter((s) => s.quest_id === q.id), r = topReward(q.rewards), cover = coverFor(q);
    return `<article class="camp" style="--brand:${esc(q.brand?.color || "#86C633")}">
      <div class="camp-top">${cover ? `<img src="${esc(cover)}" alt="" width="72" height="72">` : `<span class="camp-ph"></span>`}
        <div><p class="faint small">${esc(q.brand?.name || "")}</p><h3><a href="quest.html?q=${encodeURIComponent(q.slug)}">${esc(q.title)}</a></h3>
        <p class="small ${st === "live" ? "live-t" : "faint"}">${esc(whenText(q))}</p></div></div>
      ${r ? `<p class="camp-prize"><span class="faint">${esc(r.label)}</span> <b>${esc(r.value)}</b></p>` : ""}
      <div class="camp-nums"><span><b>${num(v.length)}</b> video${v.length === 1 ? "" : "s"}</span><span><b>${num(l.clicks || 0)}</b> link opens</span><span><b>${num(l.signups || 0)}</b> sign-ups</span></div>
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
        <div class="v-num">${e ? `<b>${compactNum(e)}</b><span class="faint small">engagement</span>` : `<span class="faint small">${v.status === "pending" ? "Numbers after review" : "No numbers yet"}</span>`}</div>
        <span class="pill ${esc(v.status)}">${STATUS[v.status]}</span></div>`;
    }).join("")}</div>` : `<div class="empty">No videos here yet.</div>`}`;
  $$(".v-filters [data-f]").forEach((b) => (b.onclick = () => { VFILTER = b.dataset.f; videos(); }));
}

/* Your creator links, per campaign and app */
function linksTab() {
  const rows = D.mine.map((q) => ({ q, l: linkOf(q.id) })).filter((x) => x.l);
  $("#me-panel").innerHTML = `
    <p class="muted" style="max-width:62ch;margin-bottom:18px">Put your link in your bio or caption. Everyone who opens it and signs up counts for you. If you post on more than one app, use each app's own link so you can see where your sign-ups come from.</p>
    ${rows.length ? `<div class="lk-list">${rows.map(({ q, l }) => {
      const pf = D.linkPf.filter((x) => x[0] === q.id), pfs = PLATFORMS.filter(([k]) => !(q.platforms || []).length || q.platforms.includes(k));
      return `<article class="lk"><div class="lk-head"><div><h3>${esc(q.title)}</h3><p class="faint small">${esc(q.brand?.name || "")} · ${esc(whenText(q))}</p></div>
          <div class="lk-nums"><span><b>${num(l.clicks)}</b> opens</span><span><b>${num(l.signups)}</b> sign-ups</span></div></div>
        <div class="lk-copy"><code class="link-chip" title="${esc(linkFor(l.ref_code))}">${esc(linkFor(l.ref_code).replace(/^https?:\/\//, ""))}</code><button class="btn btn-sm" type="button" data-copy="${esc(linkFor(l.ref_code))}" data-label="Link">Copy link</button></div>
        <div class="pf-links">${pfs.map(([k, lab]) => { const x = pf.find((p) => p[1] === k); return `<button type="button" data-copy="${esc(linkFor(l.ref_code, k))}" data-label="${esc(lab)} link"><i style="background:${PLATFORM_COLORS[k]}"></i>Copy ${esc(lab)} link${x ? ` <span class="faint">· ${num(x[3])} sign-up${Number(x[3]) === 1 ? "" : "s"}</span>` : ""}</button>`; }).join("")}</div>
      </article>`;
    }).join("")}</div>` : `<div class="empty">Join a campaign to get your creator links.<br><a class="btn btn-sm" href="index.html#quests">Browse campaigns</a></div>`}`;
  $$("[data-copy]").forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); } catch (e) { const t = document.createElement("textarea"); t.value = b.dataset.copy; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } toast(b.dataset.label + " copied"); }));
}

/* Profile */
function profileTab() {
  const profile = D.profile, LOCK = socialsLockedUntil(profile);
  $("#me-panel").innerHTML = `<div class="form-card" style="max-width:620px">
      <p class="muted small" style="margin-bottom:18px">Your display name shows on leaderboards. Add the accounts you post from: we check that the videos you submit are yours, so you need at least one before you can join a campaign.</p>
      ${LOCK ? `<div class="cheer" style="margin-bottom:18px"><strong>Your social accounts are locked until ${esc(fmtDate(LOCK))}.</strong> You can change them once every ${SOCIAL_COOLDOWN_DAYS} days.</div>` : `<div class="cheer" style="margin-bottom:18px"><strong>Double-check your social accounts before saving.</strong> Once saved, you can't change them again for ${SOCIAL_COOLDOWN_DAYS} days.</div>`}
      <form id="profile-form">
        <div class="row2">
          <div class="field"><label for="p-name">Display name</label><input id="p-name" name="display_name" maxlength="60" value="${esc(profile.display_name || "")}" required><span class="hint">Shown publicly, e.g. "Juana D."</span></div>
          <div class="field"><label for="p-handle">Creator handle</label><input id="p-handle" name="handle" maxlength="31" value="${esc(profile.handle || "")}" placeholder="yourname"><span class="hint">Letters, numbers, dots, underscores.</span></div>
        </div>
        <div class="row2">${SOCIALS.map(([k, l, ph]) => `<div class="field"><label for="p-${k}">${l}</label><input id="p-${k}" name="${k}" value="${esc(profile[k] || "")}" placeholder="${ph}"${LOCK ? " disabled" : ""}></div>`).join("")}</div>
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
    const changed = !LOCK && ["tiktok", "instagram", "facebook", "threads", "youtube", "x"].some((k) => k in fd && String(fd[k] || "").trim() !== String(profile[k] || "").trim());
    try { await saveProfile(fd); Object.assign(D.profile, fd); if (changed) D.profile.socials_updated_at = new Date().toISOString(); msg.className = "msg ok"; msg.textContent = "Profile saved."; toast("Profile saved"); if (changed) profileTab(); }
    catch (err) { msg.className = "msg err"; msg.textContent = /socials_cooldown/.test(err.message) ? `You can change your social accounts once every ${SOCIAL_COOLDOWN_DAYS} days.` : /handle/.test(err.message) ? "That handle is taken. Try another." : "Couldn't save. Try again."; }
  });
}

/* Where this creator is strong: engagement and sign-ups by platform, and over time */
function renderStrengths(subs, linkPf) {
  const ok = subs.filter((v) => v.status === "approved" || v.status === "featured");
  const P = new Map(PLATFORMS.map(([k, l]) => [k, { key: k, name: l, videos: 0, eng: 0, views: 0, inter: 0, opens: 0, signups: 0 }]));
  ok.forEach((v) => {
    PLATFORMS.forEach(([k]) => { if (v[k]) P.get(k).videos++; });
    latestByPlatform(v.engagement).forEach((e) => { const p = P.get(e.platform); if (!p) return; const t = M.reduce((a, k) => a + (Number(e[k]) || 0), 0); p.eng += t; p.views += Number(e.views) || 0; p.inter += t - (Number(e.views) || 0); });
  });
  let otherOpens = 0, otherSign = 0;
  linkPf.forEach(([, pf, o, sg]) => { const p = P.get(pf); if (p) { p.opens += Number(o); p.signups += Number(sg); } else { otherOpens += Number(o); otherSign += Number(sg); } });
  const all = PLATFORMS.map(([k]) => P.get(k)), used = all.filter((p) => p.videos || p.eng || p.opens || p.signups);
  const el = $("#strengths");
  if (!used.length) { el.innerHTML = ""; return; }
  const totalEng = used.reduce((a, p) => a + p.eng, 0), totalSign = used.reduce((a, p) => a + p.signups, 0) + otherSign;
  const best = [...used].filter((p) => p.videos).sort((a, b) => b.eng / b.videos - a.eng / a.videos)[0];
  const conv = [...used].filter((p) => p.opens >= 20).sort((a, b) => b.signups / b.opens - a.signups / a.opens)[0];
  const lines = [];
  if (best && totalEng) lines.push(`<b>${esc(best.name)}</b> is your strongest platform: ${Math.round((best.eng / totalEng) * 100)}% of your engagement, about ${compactNum(best.eng / best.videos)} per video.`);
  if (conv) lines.push(`People from <b>${esc(conv.name)}</b> sign up the most: ${((conv.signups / conv.opens) * 100).toFixed(1)}% of link opens.`);
  el.innerHTML = `<section class="strengths" aria-labelledby="st-title">
    <h2 id="st-title">Where you're strong</h2>
    ${lines.length ? `<p class="muted small" style="margin-bottom:14px">${lines.join(" ")}</p>` : ""}
    <div class="st-grid">
      <div class="chart-card"><h3>Engagement by platform</h3><p class="hint">Latest numbers on your approved videos.</p><div id="st-eng"></div></div>
      <div class="chart-card"><h3>Sign-ups by platform</h3><p class="hint">From your creator links. Use a platform's own link to see this.</p><div id="st-sign"></div></div>
    </div>
    <div class="chart-card" style="margin-top:14px"><h3>Engagement over time</h3><p class="hint">By the day you posted.</p><div class="legend" id="st-legend"></div><div class="chart" id="st-time"></div></div>
  </section>`;
  const engItems = used.filter((p) => p.eng).map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], value: p.eng, detail: [{ value: String(p.videos), name: "videos" }, { value: p.views ? ((p.inter / p.views) * 100).toFixed(1) + "%" : "–", name: "interaction rate" }] })).sort((a, b) => b.value - a.value);
  if (engItems.length) barList($("#st-eng"), { title: "Engagement by platform", unit: "engagement", items: engItems }); else $("#st-eng").innerHTML = '<p class="muted small">No approved videos with numbers yet.</p>';
  const signItems = used.filter((p) => p.opens || p.signups).map((p) => ({ name: p.name, color: PLATFORM_COLORS[p.key], value: p.signups, detail: [{ value: compactNum(p.opens), name: "link opens" }] }));
  if (otherOpens || otherSign) signItems.push({ name: "Main link", color: "#8a8a8a", value: otherSign, detail: [{ value: compactNum(otherOpens), name: "link opens" }] });
  if (signItems.length) barList($("#st-sign"), { title: "Sign-ups by platform", unit: "sign-ups", items: signItems.sort((a, b) => b.value - a.value) }); else $("#st-sign").innerHTML = '<p class="muted small">No link opens yet. Share your creator link to start counting.</p>';
  // engagement over time by posted day, from the first approved video to today
  const days = [...new Set(ok.map((v) => v.posted_on).filter(Boolean))].sort();
  if (!days.length) { $("#st-time").closest(".chart-card").remove(); return; }
  const start = new Date(days[0] + "T00:00:00Z"), today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
  const n = Math.max(1, Math.round((today - start) / 86400000) + 1), labels = [], tips = [];
  for (let i = 0; i < n; i++) { const d = new Date(start.getTime() + i * 86400000); labels.push(d.toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" })); tips.push(d.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" })); }
  const ser = new Map(used.filter((p) => p.eng).map((p) => [p.key, Array(n).fill(0)]));
  ok.forEach((v) => { const i = Math.round((new Date(v.posted_on + "T00:00:00Z") - start) / 86400000); if (i < 0 || i >= n) return; latestByPlatform(v.engagement).forEach((e) => { const a = ser.get(e.platform); if (a) a[i] += M.reduce((x, k) => x + (Number(e[k]) || 0), 0); }); });
  const series = PLATFORMS.filter(([k]) => ser.has(k)).map(([k, l]) => ({ name: l, color: PLATFORM_COLORS[k], values: ser.get(k) }));
  $("#st-legend").innerHTML = series.map((x) => `<span><i style="background:${x.color}"></i>${esc(x.name)}</span>`).join("");
  lineChart($("#st-time"), { title: "Your engagement over time by platform", labels, tips, series });
}
main();
