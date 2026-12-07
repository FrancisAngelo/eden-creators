import { PLATFORM_COLORS as PF_COLORS } from "./charts.js";
import { getQuest, leaderboard, publicSubmissions, myJoins, joinQuest, submitVideo, mySubmissions, questStatus, rewardsSummary, payouts, PLATFORMS, linkFor, myLinkStats } from "./api.js";
import { TIMEZONE } from "./config.js";
import { $, $$, esc, safeUrl, num, money, compact, fmtDate, fmtWhen, timeLeft, startsIn, brandDot, mountHeader, openSignIn, toast, REWARD_TYPES, rankLabel, rewardHeadline, coverFor } from "./ui.js";

const slug = new URLSearchParams(location.search).get("q") || "";
let Q, USER, JOINED = false;

async function main() {
  USER = await mountHeader();
  try { Q = await getQuest(slug); } catch (e) { console.error(e); }
  if (!Q) { $("#quest").innerHTML = '<div class="wrap" style="padding:80px 0"><div class="empty">This campaign doesn\'t exist or isn\'t public yet.<br><a class="btn btn-sm" href="index.html#quests" style="margin-top:14px">See all campaigns</a></div></div>'; return; }
  document.title = `${Q.title} · ${Q.brand?.name || "Grove"} campaign`;
  JOINED = USER ? (await myJoins()).some((j) => j.quest_id === Q.id) : false;
  render();
  loadBoard(); loadVideos(); if (JOINED) { loadMine(); loadLink(); }
}

const TABS = [["prizes", "Prizes & perks"], ["leaderboard", "Leaderboard"], ["can-do", "What it can do"], ["join", "How to join"], ["rules", "Rules"], ["videos", "Creator videos"], ["submit", "Submit a video"], ["faq", "FAQ"]];
const D = () => Q.details || {};
const pair = (line) => { const i = line.indexOf(":"); return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line.trim(), ""]; };
const list = (v) => (Array.isArray(v) ? v : String(v || "").split("\n")).map((x) => String(x).trim()).filter(Boolean);
let TIMER;

function render() {
  const st = questStatus(Q), d = D(), brand = Q.brand?.name || "the product";
  const sum = rewardsSummary(Q.rewards);
  const cta = !USER ? `<button class="btn" type="button" data-signin data-next="${esc(location.pathname + location.search)}">Sign in to join</button>`
    : JOINED ? `<a class="btn" href="#submit" data-tab-link="submit">${st === "live" ? "Submit a video" : "You joined"}</a>`
    : st === "ended" ? "" : `<button class="btn" type="button" id="join-btn">Join this campaign</button>`;
  const ctaNote = !USER ? "Free. No follower minimum." : JOINED ? "You're in this campaign." : st === "ended" ? "This campaign has ended." : st === "soon" ? "Join now, submit when it opens." : "Free. No follower minimum.";
  const prod = safeUrl(d.cta_url) ? `<a class="btn btn-ghost" href="${esc(d.cta_url)}" target="_blank" rel="noopener">${esc(d.cta_label || "Try " + brand)}</a>` : "";
  const chat = chatLines();
  const tabs = TABS.filter(([k]) => k !== "can-do" || list(d.caps).length).map(([k, l]) => [k, k === "can-do" ? `What ${brand} can do` : l]);
  $("#quest").innerHTML = `
  ${st !== "ended" ? `<div class="cd-bar" role="timer" aria-live="off"><span>${st === "live" ? "Campaign ends" : "Campaign opens"} ${esc(fmtDate(st === "live" ? Q.end_at : Q.start_at, { year: "numeric" }))}, ${esc(new Date(st === "live" ? Q.end_at : Q.start_at).toLocaleTimeString("en-PH", { timeZone: TIMEZONE, hour: "numeric", minute: "2-digit" }))} (PH time)</span>
    <span class="cd-clock">${["d", "h", "m", "s"].map((u) => `<span class="cd-unit"><b id="cd-${u}">--</b><small>${{ d: "days", h: "hrs", m: "min", s: "sec" }[u]}</small></span>`).join("")}</span></div>` : ""}
  <section class="q-hero" style="--brand:${esc(Q.brand?.color || "#86C633")}">
    <div class="wrap">
      <div>
        <div class="ticket-brand">${brandDot(Q.brand)}${esc(Q.brand?.name || "")}${Q.published ? "" : " (draft, only admins can see this)"}</div>
        <h1>${esc(Q.title)}</h1>
        <p class="lede">${esc(Q.summary)}</p>
        <div class="q-actions">${cta}${prod}</div>
        <p class="q-note">${esc(ctaNote)}</p>
        ${chat.length ? `<dl class="q-strip">
          ${sum.cash ? `<div><dt>Cash rewards</dt><dd>${money(sum.cash)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "bounty") ? `<div><dt>Per approved video</dt><dd>${money((Q.rewards || []).find((r) => r.type === "bounty").amount)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "commission") ? `<div><dt>Commission</dt><dd>${Number((Q.rewards || []).find((r) => r.type === "commission").amount)}%</dd></div>` : ""}
          ${sum.items.length ? `<div><dt>Prizes</dt><dd>${esc(sum.items.join(", "))}</dd></div>` : ""}
          <div><dt>Dates</dt><dd>${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}</dd></div>
          <div><dt>Creators joined</dt><dd>${num(Q.stats?.creators)}</dd></div>
        </dl>` : ""}
      </div>
      ${chat.length ? phoneHTML(chat) : `<aside class="q-facts-card">
        ${coverFor(Q) ? `<img class="q-cover" src="${esc(coverFor(Q))}" alt="">` : ""}
        <dl>
          ${sum.cash ? `<div><dt>Cash rewards</dt><dd>${money(sum.cash)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "bounty") ? `<div><dt>Per approved video</dt><dd>${money((Q.rewards || []).find((r) => r.type === "bounty").amount)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "commission") ? `<div><dt>Commission</dt><dd>${Number((Q.rewards || []).find((r) => r.type === "commission").amount)}%</dd></div>` : ""}
          ${sum.items.length ? `<div><dt>Prizes</dt><dd>${esc(sum.items.join(", "))}</dd></div>` : ""}
          <div><dt>Dates</dt><dd>${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}</dd></div>
          <div><dt>Creators joined</dt><dd>${num(Q.stats?.creators)}</dd></div>
        </dl>
      </aside>`}
    </div>
  </section>
  ${samplesHTML()}
  <nav class="q-tabs" aria-label="Campaign sections"><div class="wrap" role="tablist">
    ${tabs.map(([k, l]) => `<button class="q-tab ${k === "submit" ? "is-submit" : ""}" role="tab" type="button" id="tab-${k}" aria-controls="panel-${k}" data-tab="${k}">${esc(l)}</button>`).join("")}
  </div></nav>
  <div class="q-body"><div class="wrap">
    <section class="q-panel" role="tabpanel" id="panel-prizes" aria-labelledby="tab-prizes">${prizesHTML()}</section>
    <section class="q-panel" role="tabpanel" id="panel-leaderboard" aria-labelledby="tab-leaderboard"><h2>Leaderboard</h2>
      <p class="intro">${Q.rank_by === "signups" ? "Ranked by sign-ups through each creator's link." : "Ranked by total engagement (views, likes, comments, shares, and saves) across each creator's approved videos."}</p>
      <div class="cheer"><strong>Not at the top? You can still earn.</strong> ${cheerLine()}</div>
      <ol class="lb" id="lb"><li class="lb-empty">Loading…</li></ol>
      <p class="faint small" id="lb-foot" style="margin-top:10px">Numbers are checked regularly and verified by the team before rewards go out.</p>
    </section>
    ${list(d.caps).length ? `<section class="q-panel" role="tabpanel" id="panel-can-do" aria-labelledby="tab-can-do">${capsHTML(brand)}</section>` : ""}
    <section class="q-panel" role="tabpanel" id="panel-join" aria-labelledby="tab-join">${joinHTML()}</section>
    <section class="q-panel" role="tabpanel" id="panel-rules" aria-labelledby="tab-rules">${rulesHTML()}</section>
    <section class="q-panel" role="tabpanel" id="panel-videos" aria-labelledby="tab-videos"><h2>Creator videos</h2><p class="intro">Approved videos from creators in this campaign. Watch a few for ideas, then make your own.</p><div class="vids" id="vids"><div class="empty">Loading…</div></div></section>
    <section class="q-panel" role="tabpanel" id="panel-submit" aria-labelledby="tab-submit">${JOINED ? linkHTML() + submitHTML(st) : `<h2>Submit a video</h2><div class="empty" style="margin-top:8px">${st === "ended" ? "This campaign has ended." : "Join the campaign first. You'll get your own creator link and the submit form right here."}${!USER ? `<br><button class="btn btn-sm" type="button" data-signin data-next="${esc(location.pathname + location.search)}" style="margin-top:14px">Sign in to join</button>` : st !== "ended" ? '<br><button class="btn btn-sm" type="button" id="join-btn-2" style="margin-top:14px">Join this campaign</button>' : ""}</div>`}</section>
    <section class="q-panel" role="tabpanel" id="panel-faq" aria-labelledby="tab-faq">${faqHTML()}</section>
  </div></div>`;
  ["#join-btn", "#join-btn-2"].forEach((id) => { const b = $(id); if (b) b.addEventListener("click", onJoin); });
  const f = $("#submit-form"); if (f) f.addEventListener("submit", onSubmit);
  $$(".q-tab").forEach((b) => (b.onclick = () => showTab(b.dataset.tab, true)));
  $$("[data-tab-link]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); showTab(a.dataset.tabLink, true); }));
  showTab(location.hash.slice(1), false);
  startCountdown(st);
}
function chatLines() {
  const out = [];
  list(D().chat).forEach((l) => {
    const m = l.match(/^(me|you|bot)\s*:\s*(.*)$/i);
    if (m) out.push({ me: m[1].toLowerCase() !== "bot", text: m[2] });
    else if (out.length) out[out.length - 1].text += "\n" + l;
  });
  return out;
}
const fmtChat = (t) => esc(t).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
function phoneHTML(chat) {
  const d = D(), name = d.chat_name || Q.brand?.name || "Chat", av = safeUrl(Q.brand?.logo_url) ? Q.brand.logo_url : coverFor(Q);
  return `<div class="phone-wrap"><div class="phone" role="img" aria-label="Example chat showing how to join">
    <div class="phone-screen">
      <div class="phone-status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="ph-icons"><i></i><i></i><i></i></span></div>
      <div class="phone-bar" aria-hidden="true"><span class="back">‹</span><div class="who"><strong>${esc(name)}</strong><span>${esc(d.chat_sub || "bot")}</span></div>${av ? `<img src="${esc(av)}" alt="">` : ""}</div>
      <div class="chat-body">${chat.map((c, i) => `<p class="bubble ${c.me ? "bubble-me" : "bubble-bot"}" style="--d:${0.25 + i * 0.75}s">${fmtChat(c.text)}</p>`).join("")}</div>
      <div class="phone-input" aria-hidden="true"><span class="field">Message</span><span class="mic"></span></div>
    </div></div></div>`;
}
function showTab(k, push) {
  if (k === "mylink") k = "submit";
  const ok = $$(".q-tab").map((b) => b.dataset.tab);
  if (!ok.includes(k)) k = "prizes";
  $$(".q-tab").forEach((b) => { const on = b.dataset.tab === k; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  $$(".q-panel").forEach((p) => (p.hidden = p.id !== "panel-" + k));
  if (push) { history.replaceState(null, "", "#" + k); const body = $(".q-body"); if (body) { const top = body.getBoundingClientRect().top; if (top < 120 || top > innerHeight * 0.75) window.scrollTo({ top: Math.max(0, top + scrollY - 124), behavior: "smooth" }); } }
}
window.addEventListener("hashchange", () => showTab(location.hash.slice(1), false));
function startCountdown(st) {
  clearInterval(TIMER); if (st === "ended") return;
  const target = new Date(st === "live" ? Q.end_at : Q.start_at).getTime();
  const tick = () => { let s = Math.max(0, Math.floor((target - Date.now()) / 1000)); const v = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
    Object.entries(v).forEach(([k, n]) => { const el = $("#cd-" + k); if (el) el.textContent = String(n).padStart(2, "0"); }); if (!s) clearInterval(TIMER); };
  tick(); TIMER = setInterval(tick, 1000);
}
function samplesHTML() {
  const items = list(D().samples).map((l) => { const [t, u] = l.includes("|") ? l.split("|").map((x) => x.trim()) : ["Sample video", l.trim()]; return { t, u }; }).filter((x) => safeUrl(x.u));
  if (!items.length) return "";
  const host = (u) => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return { "tiktok.com": "TikTok", "instagram.com": "Instagram", "facebook.com": "Facebook", "youtube.com": "YouTube", "youtu.be": "YouTube", "threads.net": "Threads", "threads.com": "Threads", "x.com": "X" }[h] || h; } catch (e) { return ""; } };
  return `<section class="samples"><div class="wrap"><h2>Sample videos</h2><p class="intro">Need ideas? Watch what other creators made.</p>
    <div class="sample-row">${items.map((x) => `<a class="sample" href="${esc(x.u)}" target="_blank" rel="noopener"><span class="play" aria-hidden="true"></span><b>${esc(x.t)}</b><small>Watch on ${esc(host(x.u))}</small></a>`).join("")}</div></div></section>`;
}
function prizesHTML() {
  const rs = Q.rewards || [], d = D(), sum = rewardsSummary(rs);
  const ranked = rs.filter((r) => r.type === "fixed_prize" || (r.type === "physical" && r.rank_from)).sort((a, b) => (a.rank_from || 1) - (b.rank_from || 1));
  const rest = rs.filter((r) => !ranked.includes(r));
  const perks = list(d.perks);
  return `<h2>${sum.cash ? `${money(sum.cash)} in rewards` : "Rewards"}</h2>
    <p class="intro">For videos posted ${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}. Rewards are given out after the campaign ends, once the team checks the final numbers.</p>
    ${!rs.length ? '<p class="muted">Rewards will be announced soon.</p>' : `<div class="prize-ladder">
      ${ranked.length ? `<article class="prize prize-top"><span class="reward-type">Top creators</span><h3>${Q.rank_by === "signups" ? "Most sign-ups" : "Highest engagement"}</h3>
        <p class="muted small">${Q.rank_by === "signups" ? "Ranked by sign-ups through your creator link." : "Ranked by total engagement across all your approved videos."}</p>
        <ul class="podium">${ranked.map((r) => `<li><span>${esc(rankLabel(r) || r.title)}</span><b>${esc(r.type === "physical" ? r.title : money(r.amount, r.currency))}</b></li>`).join("")}</ul></article>` : ""}
      ${rewardCards(rest)}
    </div>`}
    ${perks.length ? `<div class="perks-box"><h3>What every creator gets</h3><ul class="perks">${perks.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>` : ""}`;
}
function rewardCards(rs) {
  return rs.map((r) => {
    const desc = r.description || {
      fixed_prize: "For the creator with the most engagement.",
      pool_share: "Split across every approved creator by their share of total engagement.",
      bounty: `Paid for every approved video${r.quantity ? `, up to ${num(r.quantity)} videos in total` : ""}.`,
      commission: "On eligible payments from people who sign up through your creator link.",
      signup_bounty: `Paid for every sign-up through your creator link${r.quantity ? `, up to ${num(r.quantity)} sign-ups in total` : ""}.`,
      physical: "For the creator with the most engagement.",
      picked: "Picked by the team.",
    }[r.type];
    return `<article class="reward ${r.type === "physical" ? "physical" : ""}">
      ${r.type === "physical" && safeUrl(r.image_url) ? `<img src="${esc(r.image_url)}" alt="${esc(r.title)}" loading="lazy">` : ""}
      <span class="reward-type">${esc(REWARD_TYPES[r.type] || "Reward")}${rankLabel(r) ? ", " + esc(rankLabel(r)) : ""}</span>
      <span class="reward-value">${esc(rewardHeadline(r))}</span>
      ${r.type !== "physical" && r.title ? `<span class="reward-title">${esc(r.title)}</span>` : ""}
      ${r.type === "physical" && r.amount ? `<span class="faint small">Worth about ${money(r.amount, r.currency)}</span>` : ""}
      <p>${esc(desc)}</p>
    </article>`;
  }).join("");
}
function capsHTML(brand) {
  return `<h2>What ${esc(brand)} can do</h2><p class="intro">Show these in your videos. Real tasks, real results.</p>
    <div class="try-first"><strong>Try it first, then film it.</strong><p>Before you say ${esc(brand)} can do something, test it yourself. Film the real request and the real result instead of describing what you think it does.</p></div>
    <ul class="caps">${list(D().caps).map((l) => { const [t, x] = pair(l); return `<li><span class="cap-mark" aria-hidden="true"></span><div><h3>${esc(t)}</h3>${x ? `<p>${esc(x)}</p>` : ""}</div></li>`; }).join("")}</ul>`;
}
function joinHTML() {
  const d = D(), custom = list(d.steps).map(pair);
  const steps = custom.length ? custom : [
    ["Sign in with your email", "We send you a link. No password to remember."],
    ["Join this campaign", "Tap Join. You get your own creator link right away."],
    ["Read the brief", "Check what to make, the hashtags, and the rules below."],
    ["Post your video", `Post on ${(Q.platforms || []).map((p) => (PLATFORMS.find(([k]) => k === p) || [p, p])[1]).join(", ") || "your own page"} with your creator link in your bio or caption.`],
    ["Submit it here", "Send your post links in the Submit tab. Approved videos count toward rewards."],
  ];
  const yt = ytId(d.orientation_url);
  return `<h2>How to join</h2>
    <ol class="steps steps-tight">${steps.map(([t, x]) => `<li><h3>${esc(t)}</h3>${x ? `<p>${esc(x)}</p>` : ""}</li>`).join("")}</ol>
    <div class="brief" style="margin-top:36px">
      <div><h3 style="margin-bottom:10px">What to make</h3><div class="brief-text">${esc(Q.brief || "The team will add the brief soon.")}</div>${safeUrl(Q.brief_url) ? `<p style="margin-top:16px"><a class="btn btn-ghost btn-sm" href="${esc(Q.brief_url)}" target="_blank" rel="noopener">Open the full brief</a></p>` : ""}</div>
      <aside class="tagbox">
        ${Q.hashtags?.length ? `<div><h3>Use these hashtags</h3><div class="tags">${Q.hashtags.map((h) => `<span class="tag">${esc(h)}</span>`).join("")}</div></div>` : ""}
        <div><h3>Post on</h3><div class="tags">${(Q.platforms || []).map((p) => `<span class="tag">${esc((PLATFORMS.find(([k]) => k === p) || [p, p])[1])}</span>`).join("")}</div></div>
        <div><h3>Video limit</h3><p class="muted small">Up to ${num(Q.max_videos_per_creator)} videos per creator.</p></div>
        ${safeUrl(Q.brand?.url) ? `<div><h3>About ${esc(Q.brand.name)}</h3><p class="muted small">${esc(Q.brand.tagline || "")} <a href="${esc(Q.brand.url)}" target="_blank" rel="noopener">Visit site</a></p></div>` : ""}
      </aside>
    </div>
    ${yt ? `<div class="orient"><div><h3>Watch the orientation</h3><p class="muted small">A walkthrough of the campaign and tips for content that performs.</p></div><div class="video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${esc(yt)}" title="Orientation video" loading="lazy" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe></div></div>` : ""}
    ${communityHTML()}`;
}
function communityHTML() {
  const d = D(); if (!safeUrl(d.telegram_url) && !safeUrl(d.whatsapp_url)) return "";
  return `<div class="community"><div><h3>Questions? Join the creator community</h3><p>Ask the team, swap ideas, and hear about new campaigns first.</p></div>
    <div class="community-btns">${safeUrl(d.telegram_url) ? `<a class="btn btn-tg" href="${esc(d.telegram_url)}" target="_blank" rel="noopener">Telegram group</a>` : ""}${safeUrl(d.whatsapp_url) ? `<a class="btn btn-wa" href="${esc(d.whatsapp_url)}" target="_blank" rel="noopener">WhatsApp group</a>` : ""}</div></div>`;
}
const ytId = (u) => { const m = String(u || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ""; };
function rulesHTML() {
  const d = D(), video = list(d.rules_video), posting = list(Q.rules), not = list(d.rules_not);
  const postingAll = [...posting, `Posted between ${fmtDate(Q.start_at)} and ${fmtDate(Q.end_at, { year: "numeric" })} on a public account`, "Marked as a paid partnership or with #ad", "Submitted through the Submit tab", "Stays public until winners are announced"];
  const notAll = [...not, "Bought views, likes, or engagement pods", "Reposting the same video on one platform for extra entries"];
  const col = (t, arr, cls) => `<div><h3>${t}</h3><ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
  return `<h2>What makes a video qualify</h2><p class="intro">A video counts toward rewards only if it meets all of these. Every video is reviewed by the team.</p>
    <div class="rules-grid">${video.length ? col("The video", video, "checks") : ""}${col("Posting", postingAll, "checks")}${col("Not allowed", notAll, "crosses")}</div>
    <div class="crosspost-note"><strong>Posted the same video on several apps?</strong> It counts as one entry, but views and engagement from every app are added together. Submit all the links in one form.</div>`;
}
function faqHTML() {
  const d = D(), rs = Q.rewards || [], t = new Set(rs.map((r) => r.type));
  const qa = [
    ["Who can join? Do I need a lot of followers?", "Anyone who makes content can join. There's no follower requirement, and it's free."],
    ["How are the top creators picked?", Q.rank_by === "signups" ? "We count sign-ups through each creator's link. The creators with the most sign-ups win the ranked prizes." : "We add up the views, likes, comments, shares, and saves across all your approved videos posted during the campaign. The highest totals win the ranked prizes."],
    ...(t.has("bounty") ? [["How does pay per video work?", `Every approved video earns ${money(rs.find((r) => r.type === "bounty").amount)}${rs.find((r) => r.type === "bounty").quantity ? `, up to ${num(rs.find((r) => r.type === "bounty").quantity)} videos in total across the campaign` : ""}. Low-effort or off-brief videos aren't approved.`]] : []),
    ...(t.has("commission") ? [["How does the commission work?", `You earn ${Number(rs.find((r) => r.type === "commission").amount)}% on eligible payments from people who join through your creator link.`]] : []),
    ...(t.has("picked") ? [["How do the bonus prizes work?", rs.filter((r) => r.type === "picked").map((r) => `${r.title || "Bonus prize"}: ${r.description || "picked by the team"}`).join(" ")]] : []),
    ["If I post the same video on several platforms, does it count more than once?", "No, it counts as one entry. Views and engagement from every platform are added together, so cross-posting still helps your total."],
    ["How do you check my numbers?", "We review your public posts on every platform you submitted. Keep your videos public until winners are announced. The team may message you to confirm your numbers."],
    ["When and how do I get my reward?", "After the campaign ends, the team checks the final numbers and contacts winners by email to arrange the reward."],
    ...list(d.faq).map((b) => { const [q, ...a] = b.split("\n"); return [q.trim(), a.join(" ").trim()]; }).filter(([q, a]) => q && a),
  ];
  return `<h2>Questions</h2><div class="faq">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>${communityHTML()}`;
}

function cheerLine() {
  const t = new Set((Q.rewards || []).map((r) => r.type));
  const bits = [];
  if (t.has("pool_share")) bits.push("the engagement pool pays every approved creator their share");
  if (t.has("bounty")) bits.push("every approved video earns a fixed amount");
  if (t.has("signup_bounty")) bits.push("every sign-up through your link earns a fixed amount");
  if (t.has("commission")) bits.push("you earn commission from your creator link");
  if (t.has("picked")) bits.push("the team also picks winners outside the top ranks");
  return bits.length ? bits.join(", ").replace(/^./, (c) => c.toUpperCase()) + "." : "Keep posting: every approved video adds to your total.";
}

async function loadBoard() {
  try {
    const board = await leaderboard(Q.id);
    const counts = new Map(board.map((b) => [b.user_id || b.creator, b.videos]));
    const pays = payouts(Q.rewards, board, counts);
    const showEarn = [...pays.values()].some((p) => p.cash || p.items.length);
    const bySignups = Q.rank_by === "signups", showSignups = bySignups || (Q.rewards || []).some((r) => r.type === "signup_bounty" || r.type === "commission") || board.some((b) => b.signups > 0);
    const top = board.slice(0, 20);
    $("#lb").innerHTML = top.length ? top.map((b) => {
      const p = pays.get(b.user_id || b.creator) || { cash: 0, items: [] };
      const earn = [p.cash ? money(p.cash) : "", ...p.items].filter(Boolean).join(" + ");
      return `<li><span class="rk">${b.rank}</span>
        <span class="who">${esc(b.creator)}<small>${num(b.videos)} video${b.videos === 1 ? "" : "s"}${b.handle ? " · @" + esc(b.handle) : ""}</small></span>
        <span class="num extra">${showSignups && !bySignups ? `${num(b.signups || 0)}<small>sign-ups</small>` : `${compact(b.views)}<small>views</small>`}</span>
        <span class="num">${bySignups ? num(b.signups || 0) : num(b.engagement)}<small>${showEarn && earn ? `<span class="earn">est. ${esc(earn)}</span>` : bySignups ? "sign-ups" : "engagement"}</small></span></li>`;
    }).join("") : `<li class="lb-empty">${questStatus(Q) === "soon" ? "The leaderboard opens when the campaign starts." : "No approved videos yet. Be the first on the board."}</li>`;
    const last = board.reduce((a, b) => (b.checked_at && b.checked_at > a ? b.checked_at : a), "");
    if (last) $("#lb-foot").textContent = `Last checked ${fmtWhen(last)}. Numbers are verified by the team before rewards go out.`;
  } catch (e) { console.error(e); $("#lb").innerHTML = '<li class="lb-empty">The leaderboard couldn\'t load. Refresh to try again.</li>'; }
}
async function loadVideos() {
  try {
    const vids = await publicSubmissions(Q.id);
    $("#vids").innerHTML = vids.length ? vids.map((v) => `<article class="vid">
      <span class="t">${esc(v.title)} ${v.featured ? '<span class="badge">Featured</span>' : ""}</span>
      <span class="faint small">${esc(v.creator)} · posted ${esc(fmtDate(v.posted_on + "T12:00:00+08:00"))}</span>
      <span class="links">${PLATFORMS.filter(([k]) => safeUrl(v[k])).map(([k, l]) => `<a href="${esc(v[k])}" target="_blank" rel="noopener">${l}</a>`).join("")}</span>
    </article>`).join("") : '<div class="empty">Approved videos will show up here.</div>';
  } catch (e) { console.error(e); $("#vids").innerHTML = '<div class="empty">Videos couldn\'t load.</div>'; }
}

function submitHTML(st) {
  const d0 = new Date(Q.start_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const d1 = new Date(Math.min(Date.now(), new Date(Q.end_at).getTime())).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const plats = (Q.platforms?.length ? Q.platforms : PLATFORMS.map(([k]) => k));
  return `<section class="q-sec" id="submit"><h2>Submit a video</h2>
    ${st !== "live" ? `<p class="intro">${st === "soon" ? `Submissions open ${esc(fmtDate(Q.start_at))}.` : "This campaign has ended, so it's no longer taking videos."}</p>` : `
    <p class="intro">One form per video. If you posted the same video on several platforms, add all the links here.</p>
    <form class="form-card" id="submit-form" novalidate>
      <div class="row2">
        <div class="field"><label for="f-title">Video title</label><input id="f-title" maxlength="120" required placeholder="What the video is about"></div>
        <div class="field"><label for="f-date">Date posted</label><input id="f-date" type="date" min="${d0}" max="${d1}" value="${d1}" required></div>
      </div>
      ${plats.map((k) => { const l = (PLATFORMS.find(([x]) => x === k) || [k, k])[1]; return `<div class="field"><label for="f-${k}">${l} link</label><input id="f-${k}" data-plat="${k}" inputmode="url" placeholder="Paste your ${l} post link"></div>`; }).join("")}
      <p class="hint faint small" style="margin:-4px 0 12px">Add at least one link. Keep the post public until the campaign ends.</p>
      <label class="check-line"><input type="checkbox" id="f-ad"> ${esc(Q.brand?.name || "The brand")} can run this video as a partnership ad (TikTok Spark Ads, Meta partnership ads). You stay credited as the creator.</label>
      <button class="btn" type="submit">Submit video</button>
      <p class="msg" id="submit-msg" role="status"></p>
    </form>`}
    <div style="margin-top:28px"><h3>Your videos for this campaign</h3><div class="mine" id="mine-list" style="margin-top:12px"></div></div>
  </section>`;
}
function linkHTML() {
  return `<section class="q-sec" id="mylink"><h2>Your creator link</h2>
    <p class="intro">Put this link in your bio or caption. We count everyone who opens it and signs up, so you get credit for the people your video brings in.</p>
    <div class="linkbox"><input id="my-link" readonly value="Loading…" aria-label="Your creator link"><button class="btn btn-sm" type="button" id="copy-link">Copy link</button></div>
    <p class="faint small" style="margin-top:14px">Posting on more than one app? Use each app's own link so you can see where your sign-ups come from.</p>
    <div class="pf-links" id="pf-links"></div>
    <div class="link-stats"><span><b id="ls-clicks">–</b> link opens</span><span><b id="ls-signups">–</b> sign-ups</span></div>
  </section>`;
}
async function loadLink() {
  try {
    const st = (await myLinkStats()).find((x) => x.quest_id === Q.id); if (!st) return;
    const url = linkFor(st.ref_code), inp = $("#my-link"); if (!inp) return;
    inp.value = url; $("#ls-clicks").textContent = num(st.clicks); $("#ls-signups").textContent = num(st.signups);
    const copy = async (u, label) => { try { await navigator.clipboard.writeText(u); } catch (e) { inp.value = u; inp.select(); document.execCommand("copy"); inp.value = url; } toast(label + " copied"); };
    $("#copy-link").onclick = () => copy(url, "Link");
    const pfs = PLATFORMS.filter(([k]) => !(Q.platforms || []).length || Q.platforms.includes(k));
    $("#pf-links").innerHTML = pfs.map(([k, l]) => `<button type="button" data-pf="${esc(k)}"><i style="background:${PF_COLORS[k]}"></i>Copy ${esc(l)} link</button>`).join("");
    $$("#pf-links [data-pf]").forEach((b) => (b.onclick = () => copy(linkFor(st.ref_code, b.dataset.pf), PLATFORMS.find(([k]) => k === b.dataset.pf)[1] + " link")));
  } catch (e) { console.error(e); }
}
async function onJoin() {
  const b = $("#join-btn"); b.disabled = true; b.textContent = "Joining…";
  try { await joinQuest(Q.id); toast("You joined the campaign"); JOINED = true; Q.stats.creators++; render(); loadBoard(); loadVideos(); loadMine(); loadLink(); showTab("submit", true); }
  catch (e) { b.disabled = false; b.textContent = "Join this campaign"; toast(e.message); }
}
async function onSubmit(e) {
  e.preventDefault();
  const msg = $("#submit-msg"), btn = $("#submit-form button[type=submit]");
  $$("#submit-form .invalid").forEach((x) => x.classList.remove("invalid"));
  const f = { title: $("#f-title").value, posted_on: $("#f-date").value, ad_permission: $("#f-ad")?.checked };
  let links = 0, bad = null;
  $$("#submit-form [data-plat]").forEach((i) => {
    const v = i.value.trim(); f[i.dataset.plat] = v; if (!v) return; links++;
    const host = { tiktok: /tiktok\.com/i, instagram: /instagram\.com/i, facebook: /(facebook\.com|fb\.watch|fb\.com)/i, youtube: /(youtube\.com|youtu\.be)/i, threads: /threads\.(net|com)/i, x: /(x\.com|twitter\.com)/i }[i.dataset.plat];
    if (host && !host.test(v)) { i.classList.add("invalid"); bad = bad || i; }
  });
  if (!f.title.trim()) { $("#f-title").classList.add("invalid"); bad = bad || $("#f-title"); }
  if (!f.posted_on) { $("#f-date").classList.add("invalid"); bad = bad || $("#f-date"); }
  if (!links) { const first = $("#submit-form [data-plat]"); first.classList.add("invalid"); bad = bad || first; }
  if (bad) { msg.className = "msg err"; msg.textContent = !links ? "Add at least one post link." : "Check the highlighted fields."; bad.focus(); return; }
  btn.disabled = true; msg.className = "msg"; msg.textContent = "Submitting…";
  try { await submitVideo(Q.id, f); e.target.reset(); $("#f-date").value = $("#f-date").max; msg.className = "msg ok"; msg.textContent = "Submitted. The team will review it soon."; loadMine(); }
  catch (err) { msg.className = "msg err"; msg.textContent = err.message.replace(/^.*?:\s*(?=[A-Z])/, ""); }
  btn.disabled = false;
}
async function loadMine() {
  const box = $("#mine-list"); if (!box) return;
  const subs = (await mySubmissions()).filter((s) => s.quest_id === Q.id);
  box.innerHTML = subs.length ? `<div class="mine-q">${subs.map((s) => {
    const eng = (s.engagement || []).reduce((a, e) => a + ["views", "likes", "comments", "shares", "saves"].reduce((x, k) => x + (Number(e[k]) || 0), 0), 0);
    return `<div class="mine-sub"><span><b>${esc(s.title)}</b><br><span class="faint small">Sent ${esc(fmtDate(s.created_at))}${s.admin_note && s.status === "rejected" ? " · " + esc(s.admin_note) : ""}</span></span>
      <span class="small">${eng ? num(eng) + " engagement" : ""}</span><span class="pill ${esc(s.status)}">${{ pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" }[s.status]}</span></div>`;
  }).join("")}</div>` : '<p class="muted small">No videos yet.</p>';
}
main();
