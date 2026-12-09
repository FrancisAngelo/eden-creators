import { PLATFORM_COLORS as PF_COLORS } from "./charts.js?v=s2";
import { questChat, getQuest, leaderboard, publicSubmissions, myJoins, joinQuest, submitVideo, mySubmissions, questStatus, rewardsSummary, payouts, PLATFORMS, linkFor, myLinkStats, myProfile, saveProfile, profileComplete, SOCIALS } from "./api.js?v=s2";
import { TIMEZONE } from "./config.js?v=s2";
import { $, $$, esc, safeUrl, safeMedia, num, money, compact, fmtDate, fmtWhen, timeLeft, startsIn, brandDot, mountHeader, openSignIn, toast, REWARD_TYPES, rankLabel, rewardHeadline, coverFor } from "./ui.js?v=s2";

const slug = new URLSearchParams(location.search).get("q") || "";
let Q, USER, JOINED = false, PROFILE = null;
// "hashtag": we find posts by hashtag. "link": creators paste their post link. Both use the simple How to join layout (no separate Submit tab).
const HT = () => ["hashtag", "link"].includes(Q?.details?.mode);
const SUB = () => Q?.details?.mode === "link";
// Show rewards as one prize pool, without per-prize amounts
const POOL = () => !!Q?.details?.hide_breakdown;
const LINK_HOSTS = [["tiktok", /(^|\.)tiktok\.com$/i], ["instagram", /(^|\.)instagram\.com$/i], ["facebook", /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i], ["threads", /(^|\.)threads\.(net|com)$/i], ["youtube", /(^|\.)(youtube\.com|youtu\.be)$/i], ["x", /(^|\.)(x\.com|twitter\.com)$/i]];
// Is this a link to one post (not a profile or home page)?
function isPostLink(k, url) {
  try {
    const u = new URL(url), path = u.pathname.replace(/\/+$/, ""), h = u.hostname.toLowerCase();
    if (k === "tiktok") return /^(vm|vt)\.tiktok\.com$/.test(h) ? path.length > 3 : /\/(video|photo)\/\d{6,}/.test(path) || /^\/t\/[\w-]{5,}/.test(path);
    if (k === "instagram") return /\/(p|reel|reels|tv)\/[\w-]{5,}/.test(path);
    if (k === "threads") return /\/post\/[\w-]{5,}/.test(path);
    if (k === "x") return /\/status\/\d{6,}/.test(path);
    if (k === "youtube") return h === "youtu.be" ? path.length > 5 : /\/shorts\/[\w-]{5,}/.test(path) || (path === "/watch" && !!u.searchParams.get("v"));
    if (k === "facebook") return h === "fb.watch" ? path.length > 3 : /\/(reel|videos|posts|watch|share|permalink\.php|story\.php|photo|photos)\b/.test(path) || /\/share\//.test(path) || u.searchParams.has("v") || u.searchParams.has("story_fbid");
    return false;
  } catch (e) { return false; }
}
function platformOf(url) { try { const h = new URL(url).hostname; return (LINK_HOSTS.find(([, re]) => re.test(h)) || [null])[0]; } catch (e) { return null; } }
const TAG = () => (Q?.hashtags || [])[0] || "";
const PER = () => Number(Q?.details?.paid_per_creator) || 0;

async function main() {
  USER = await mountHeader();
  try { Q = await getQuest(slug); } catch (e) { console.error(e); }
  if (!Q) { const m = document.createElement("meta"); m.name = "robots"; m.content = "noindex"; document.head.appendChild(m); $("#quest").innerHTML = '<div class="wrap" style="padding:80px 0"><div class="empty">This campaign doesn\'t exist or isn\'t public yet.<br><a class="btn btn-sm" href="index.html#quests" style="margin-top:14px">See all campaigns</a></div></div>'; return; }
  document.title = `${Q.title} · ${Q.brand?.name || "Grove Creators"} campaign`;
  JOINED = USER ? (await myJoins()).some((j) => j.quest_id === Q.id) : false;
  if (USER) PROFILE = await myProfile().catch(() => null);
  if (JOINED) await loadChat();
  render();
  loadBoard(); loadVideos(); if (JOINED) { loadMine(); loadLink(); }
}

const TABS = [["prizes", "Prizes & perks"], ["leaderboard", "Leaderboard"], ["can-do", "What it can do"], ["rules", "Rules"], ["videos", "Creator videos"], ["submit", "Your link & videos"], ["faq", "FAQ"]];
const D = () => Q.details || {};
const pair = (line) => { const i = line.indexOf(":"); return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line.trim(), ""]; };
const list = (v) => (Array.isArray(v) ? v : String(v || "").split("\n")).map((x) => String(x).trim()).filter(Boolean);
let TIMER;

function render() {
  const st = questStatus(Q), d = D(), brand = Q.brand?.name || "the product";
  const sum = rewardsSummary(Q.rewards);
  const cta = !USER ? `<button class="btn" type="button" data-signin data-next="${esc(location.pathname + location.search)}">Sign in to join</button>`
    : JOINED ? (st === "live" && (SUB() || !HT()) ? `<button class="btn" type="button" data-open-submit>${SUB() ? "Submit your post" : "Submit a video"}</button>` : HT() && TAG() && !SUB() ? `<button class="btn" type="button" data-copy-tag>Copy ${esc(TAG())}</button>` : `<a class="btn" href="#join" data-tab-link="join">${SUB() ? "Your videos" : "You joined"}</a>`)
    : st === "ended" ? "" : `<button class="btn" type="button" id="join-btn">Join this campaign</button>`;
  const ctaNote = !USER ? "Free. No follower minimum." : JOINED ? "You're in this campaign." : st === "ended" ? "This campaign has ended." : st === "soon" ? "Join now, submit when it opens." : "Free. No follower minimum.";
  const prod = safeUrl(d.cta_url) ? `<a class="btn btn-ghost" href="${esc(d.cta_url)}" target="_blank" rel="noopener">${esc(d.cta_label || "Try " + brand)}</a>` : "";
  const chat = chatLines();
  const tabs = TABS.filter(([k]) => k !== "videos" && (k !== "submit" || !HT()) && (k !== "can-do" || list(d.caps).length)).map(([k, l]) => [k, k === "can-do" ? `What ${brand} can do` : k === "submit" && HT() ? "Post & tag" : l]);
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
          ${sum.cash ? `<div><dt>${POOL() ? "Cash prizes" : "Cash rewards"}</dt><dd>${POOL() ? "Up to " : ""}${money(sum.cash)}</dd></div>` : ""}
          ${!POOL() && (Q.rewards || []).find((r) => r.type === "bounty") ? `<div><dt>Per approved video</dt><dd>${money((Q.rewards || []).find((r) => r.type === "bounty").amount)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "commission") ? `<div><dt>Commission</dt><dd>${Number((Q.rewards || []).find((r) => r.type === "commission").amount)}%</dd></div>` : ""}
          ${sum.items.length ? `<div><dt>Prizes</dt><dd>${esc(sum.items.join(", "))}</dd></div>` : ""}
          <div><dt>Dates</dt><dd>${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}</dd></div>
        </dl>` : ""}
      </div>
      ${chat.length ? phoneHTML(chat) : `<aside class="q-facts-card">
        ${coverFor(Q) ? `<img class="q-cover" src="${esc(coverFor(Q))}" alt="${esc((Q.brand?.name || "") + " campaign")}">` : ""}
        <dl>
          ${sum.cash ? `<div><dt>${POOL() ? "Cash prizes" : "Cash rewards"}</dt><dd>${POOL() ? "Up to " : ""}${money(sum.cash)}</dd></div>` : ""}
          ${!POOL() && (Q.rewards || []).find((r) => r.type === "bounty") ? `<div><dt>Per approved video</dt><dd>${money((Q.rewards || []).find((r) => r.type === "bounty").amount)}</dd></div>` : ""}
          ${(Q.rewards || []).find((r) => r.type === "commission") ? `<div><dt>Commission</dt><dd>${Number((Q.rewards || []).find((r) => r.type === "commission").amount)}%</dd></div>` : ""}
          ${sum.items.length ? `<div><dt>Prizes</dt><dd>${esc(sum.items.join(", "))}</dd></div>` : ""}
          <div><dt>Dates</dt><dd>${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}</dd></div>
        </dl>
      </aside>`}
    </div>
  </section>
  <section class="q-start" id="join" aria-label="How to join"><div class="wrap">${joinHTML()}</div></section>
  <nav class="q-tabs" aria-label="Campaign sections"><div class="wrap" role="tablist">
    ${tabs.map(([k, l]) => `<button class="q-tab ${k === "submit" ? "is-submit" : ""}" role="tab" type="button" id="tab-${k}" aria-controls="panel-${k}" data-tab="${k}">${esc(l)}</button>`).join("")}
  </div></nav>
  <div class="q-body"><div class="wrap">
    <section class="q-panel" role="tabpanel" id="panel-prizes" aria-labelledby="tab-prizes">${prizesHTML()}</section>
    <section class="q-panel" role="tabpanel" id="panel-leaderboard" aria-labelledby="tab-leaderboard"><h2>Leaderboard</h2>
      <p class="intro">${Q.rank_by === "views" ? `Ranked by total views across each creator's approved videos. ${tip("No buying views. We compare likes, comments, and shares with the view count, and check for bots. Videos with bought or botted views are rejected, and the creator can lose all rewards.", "Fair play")}` : Q.rank_by === "signups" ? "Ranked by sign-ups through each creator's link." : "Ranked by total engagement (views, likes, comments, shares, and saves) across each creator's approved videos."}</p>
      <div class="cheer"><strong>Not at the top? You can still earn.</strong> ${cheerLine()}</div>
      <ol class="lb" id="lb"><li class="lb-empty">Loading…</li></ol>
      <p class="faint small" id="lb-foot" style="margin-top:10px">Numbers are checked regularly and verified by the team before rewards go out.</p>
      <h3 class="lb-sub">Creator videos</h3><p class="intro" style="margin-top:6px">Approved videos from creators in this campaign. Watch a few for ideas, then make your own.</p><div class="vids" id="vids"><div class="empty">Loading…</div></div>
    </section>
    ${list(d.caps).length ? `<section class="q-panel" role="tabpanel" id="panel-can-do" aria-labelledby="tab-can-do">${capsHTML(brand)}</section>` : ""}
    <section class="q-panel" role="tabpanel" id="panel-rules" aria-labelledby="tab-rules">${rulesHTML()}</section>
    <section class="q-panel" role="tabpanel" id="panel-submit" aria-labelledby="tab-submit">${HT() ? "" : JOINED ? linkHTML() + myVideosHTML(st) : `<h2>Your link & videos</h2><div class="empty" style="margin-top:8px">${st === "ended" ? "This campaign has ended." : "Join the campaign first. You'll get your own creator link, and your videos will show up here."}${!USER ? `<br><button class="btn btn-sm" type="button" data-signin data-next="${esc(location.pathname + location.search)}" style="margin-top:14px">Sign in to join</button>` : st !== "ended" ? '<br><button class="btn btn-sm" type="button" id="join-btn-2" style="margin-top:14px">Join this campaign</button>' : ""}</div>`}</section>
    <section class="q-panel" role="tabpanel" id="panel-faq" aria-labelledby="tab-faq">${faqHTML()}</section>
  </div></div>
  ${samplesHTML()}`;
  ["#join-btn", "#join-btn-2"].forEach((id) => { const b = $(id); if (b) b.addEventListener("click", onJoin); });
  $$("[data-join], [data-profile]").forEach((b) => b.addEventListener("click", onJoin));
  $$("[data-open-submit]").forEach((b) => (b.onclick = openSubmit));
  $$("[data-copy-tag]").forEach((b) => (b.onclick = async () => { try { await navigator.clipboard.writeText(TAG()); } catch (e) { const t = document.createElement("textarea"); t.value = TAG(); document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } toast(TAG() + " copied"); }));
  $$(".q-tab").forEach((b) => (b.onclick = () => showTab(b.dataset.tab, true)));
  $$("[data-tab-link]").forEach((a) => (a.onclick = (e) => { e.preventDefault(); showTab(a.dataset.tabLink, true); }));
  showTab(location.hash.slice(1), false);
  startCountdown(st);
  animateMascot(); playSamples();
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
  const d = D(), name = d.chat_name || Q.brand?.name || "Chat", av = safeMedia(d.chat_avatar) || safeMedia(Q.brand?.logo_url) || coverFor(Q);
  const wall = safeMedia(d.chat_wallpaper), mascot = safeMedia(d.mascot_url), mvid = safeMedia(d.mascot_video);
  return `<div class="phone-wrap"><div class="phone" role="img" aria-label="Example chat showing how to join">
    <div class="phone-screen"${wall ? ` style="background-image:url('${esc(wall)}')"` : ""}>
      <div class="phone-status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="ph-icons"><i></i><i></i><i></i></span></div>
      <div class="phone-bar" aria-hidden="true"><span class="back">‹</span><div class="who"><strong>${esc(name)}</strong><span>${esc(d.chat_sub || "bot")}</span></div>${av ? `<img src="${esc(av)}" alt="">` : ""}</div>
      <div class="chat-body">${chat.map((c, i) => `<p class="bubble ${c.me ? "bubble-me" : "bubble-bot"}" style="--d:${0.25 + i * 0.75}s">${fmtChat(c.text)}</p>`).join("")}</div>
      <div class="phone-input" aria-hidden="true"><span class="field">Message</span><span class="mic"></span></div>
    </div></div>${mascot ? `<img class="hero-mascot" id="hero-mascot" src="${esc(mascot)}" alt="" width="480" height="368"${mvid ? ` data-video="${esc(mvid)}"` : ""}>` : ""}</div>`;
}
function animateMascot() {
  const img = $("#hero-mascot"); if (!img || !img.dataset.video) return;
  const ua = navigator.userAgent, webkitOnly = /AppleWebKit/.test(ua) && !/(Chrome|Chromium|Edg|OPR)\//.test(ua);
  const v = document.createElement("video");
  if (webkitOnly || matchMedia("(prefers-reduced-motion: reduce)").matches || !v.canPlayType('video/webm; codecs="vp9"')) return;
  Object.assign(v, { className: img.className, muted: true, loop: true, autoplay: true, playsInline: true, poster: img.src, width: 480, height: 368, src: img.dataset.video });
  v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("aria-hidden", "true"); v.style.opacity = "0";
  v.addEventListener("playing", () => { v.style.opacity = ""; img.remove(); }, { once: true });
  img.after(v); v.play().catch(() => {});
}
function showTab(k, push) {
  if (k === "mylink") k = "submit";
  if (k === "videos") k = "leaderboard";
  if (HT() && (k === "submit" || k === "post")) k = "join";
  if (k === "join") { const sec = $("#join"); if (!$$(".q-tab").some((b) => b.getAttribute("aria-selected") === "true")) showTab("prizes", false); if (sec && (push || location.hash === "#join")) sec.scrollIntoView({ behavior: push ? "smooth" : "auto" }); if (push) history.replaceState(null, "", "#join"); return; }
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
  const items = list(D().samples).map((l) => { const p = l.split("|").map((x) => x.trim()); return p.length === 1 ? { t: "Sample video", u: p[0] } : { t: p[0], u: p[1], clip: p[2] }; }).filter((x) => safeUrl(x.u) || safeMedia(x.clip));
  if (!items.length) return "";
  const host = (u) => { try { const h = new URL(u).hostname.replace(/^www\./, ""); return { "tiktok.com": "TikTok", "instagram.com": "Instagram", "facebook.com": "Facebook", "youtube.com": "YouTube", "youtu.be": "YouTube", "threads.net": "Threads", "threads.com": "Threads", "x.com": "X" }[h] || h; } catch (e) { return ""; } };
  return `<section class="samples"><div class="wrap"><h2>Need ideas? Watch these</h2></div>
    <div class="marquee" aria-label="Sample creator videos"><ul class="marquee-track" style="--dur:${Math.max(30, items.length * 6)}s">${items.map((x) => `<li class="sample ${safeMedia(x.clip) ? "has-clip" : ""}"><a ${safeUrl(x.u) ? `href="${esc(x.u)}" target="_blank" rel="noopener"` : ""} aria-label="${esc(x.t)}">
      ${safeMedia(x.clip) ? `<video data-src="${esc(x.clip)}" muted loop playsinline preload="none" aria-hidden="true"></video>` : '<span class="play" aria-hidden="true"></span>'}
      <span class="cap"><b>${esc(x.t)}</b>${safeUrl(x.u) ? `<small>${new URL(x.u).pathname.split("/").filter(Boolean).length > 1 ? "Watch on " + esc(host(x.u)) : "More on " + esc(host(x.u))}</small>` : ""}</span></a></li>`).join("")}${items.map((x) => `<li aria-hidden="true" class="sample ${safeMedia(x.clip) ? "has-clip" : ""}"><a ${safeUrl(x.u) ? `href="${esc(x.u)}" target="_blank" rel="noopener"` : ""} aria-label="${esc(x.t)}">
      ${safeMedia(x.clip) ? `<video data-src="${esc(x.clip)}" muted loop playsinline preload="none" aria-hidden="true"></video>` : '<span class="play" aria-hidden="true"></span>'}
      <span class="cap"><b>${esc(x.t)}</b>${safeUrl(x.u) ? `<small>${new URL(x.u).pathname.split("/").filter(Boolean).length > 1 ? "Watch on " + esc(host(x.u)) : "More on " + esc(host(x.u))}</small>` : ""}</span></a></li>`).join("")}</ul></div></section>`;
}
function playSamples() {
  const vids = $$(".sample video"); if (!vids.length) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const io = new IntersectionObserver((ents) => ents.forEach((en) => { const v = en.target;
    if (en.isIntersecting) { if (!v.src) v.src = v.dataset.src; if (!reduce) v.play().catch(() => {}); } else v.pause(); }), { rootMargin: "100px" });
  vids.forEach((v) => io.observe(v));
}
const PERK_ICONS = [`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0"/></svg>`,`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.7 0-2.8 1-2.8 2.1 0 2.6 5.6 1.4 5.6 4 0 1.1-1.2 2-2.8 2-1.2 0-2.2-.6-2.6-1.6M12 6.5V8M12 16v1.5"/></svg>`,`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15c-1 1-1.5 3.5-1.5 5.5 2 0 4.5-.5 5.5-1.5M9 15l-3-3c2-6 7-9 14-9 0 7-3 12-9 14zM15 9h.01"/></svg>`,`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/></svg>`,`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>`,`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3 5 14h6l-1 7 8-11h-6z"/></svg>`];
/* Small "i" button that shows extra detail on tap/click, so the page stays light */
function tip(text, label = "More info") {
  if (!text) return "";
  return `<span class="tip-wrap"><button class="tip" type="button" aria-label="${esc(label)}" aria-expanded="false" data-tip>i</button><span class="tip-pop" role="tooltip" hidden>${esc(text)}</span></span>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-tip]");
  document.querySelectorAll(".tip[aria-expanded=true]").forEach((x) => { if (x !== b) { x.setAttribute("aria-expanded", "false"); x.nextElementSibling.hidden = true; } });
  if (b) { const open = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(open)); b.nextElementSibling.hidden = !open; }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".tip[aria-expanded=true]").forEach((x) => { x.setAttribute("aria-expanded", "false"); x.nextElementSibling.hidden = true; }); });
function poolHTML() {
  const rs = Q.rewards || [], d = D(), sum = rewardsSummary(rs), perks = list(d.perks);
  const ranked = rs.filter((r) => r.type === "fixed_prize" || (r.type === "physical" && r.rank_from));
  const bounty = rs.find((r) => r.type === "bounty"), comm = rs.find((r) => r.type === "commission");
  const perCap = bounty && PER() ? PER() * (Number(bounty.amount) || 0) : 0;
  const ord = (n) => n + ({ 1: "st", 2: "nd", 3: "rd" }[n] || "th");
  const rankTip = ranked.slice().sort((a, b) => (a.rank_from || 1) - (b.rank_from || 1)).map((r) => `${ord(r.rank_from || 1)}${r.rank_to && r.rank_to !== r.rank_from ? "–" + ord(r.rank_to) : ""}: ${r.type === "physical" ? r.title : money(r.amount)}`).join(" · ") + ". Ranked by " + (Q.rank_by === "views" ? "total views" : "total engagement") + " on your approved videos.";
  const bountyTip = bounty ? `${money(bounty.amount)} per approved video${PER() ? `, paid for up to ${num(PER())} videos per creator (${money(PER() * (Number(bounty.amount) || 0))})` : ""}${bounty.quantity ? `, for the first ${num(bounty.quantity)} approved videos in the campaign` : ""}. There's no limit on how many you post: after that, every approved video still counts toward the leaderboard prizes. Approved means it follows every rule on the Rules tab.` : "";
  const commTip = (comm?.description ? comm.description + " " : "") + (D().referral_info || "");
  const cards = [
    ranked.length ? `<article class="reward pool-card"><span class="reward-type">Leaderboard prizes ${tip(rankTip, "Prize breakdown")}</span><span class="reward-value">Top ${ranked.length}</span><p>${Q.rank_by === "views" ? "Most views wins." : "Most engagement wins."}</p></article>` : "",
    bounty ? `<article class="reward pool-card"><span class="reward-type">Paid per approved video ${tip(bountyTip, "How per-video pay works")}</span><span class="reward-value">${perCap ? "Up to " + money(perCap) : "Cash"}</span><p>No posting limit. Keep going for the top prizes.</p>${bounty.quantity ? `<div class="spots"><div class="spots-bar"><span id="spots-fill" style="width:0%"></span></div><span class="small" id="spots-text">${num(bounty.quantity)} paid spots</span></div>` : ""}</article>` : "",
    comm ? `<article class="reward pool-card"><span class="reward-type">Referral commission ${tip(commTip.trim(), "How commission works")}</span><span class="reward-value">${esc(rewardHeadline(comm))}</span><p>On top-ups from your referrals.</p></article>` : "",
  ].join("");
  return `<div class="pool-hero"><span class="pool-label">Prize pool</span><span class="pool-amt">${money(sum.cash)}</span><p>Cash prizes for creators. More approved videos, more chances to win.</p></div>
    <div class="pool-grid">${cards}</div>
    ${perks.length ? `<div class="perks-box"><h3>Every creator also gets</h3><ul class="perk-tiles">${perks.map((p, i) => `<li><span class="pk-ic" aria-hidden="true">${PERK_ICONS[i % 6]}</span>${esc(p)}</li>`).join("")}</ul></div>` : ""}`;
}
function prizesHTML() {
  if (POOL() && rewardsSummary(Q.rewards || []).cash) return poolHTML();
  const rs = Q.rewards || [], d = D(), sum = rewardsSummary(rs);
  const ranked = rs.filter((r) => r.type === "fixed_prize" || (r.type === "physical" && r.rank_from)).sort((a, b) => (a.rank_from || 1) - (b.rank_from || 1));
  const rest = rs.filter((r) => !ranked.includes(r));
  const perks = list(d.perks);
  // podium: 2nd, 1st, 3rd
  const pod = [ranked.find((r) => r.rank_from === 2), ranked.find((r) => r.rank_from === 1), ranked.find((r) => r.rank_from === 3)];
  const maxAmt = Math.max(1, ...ranked.map((r) => Number(r.amount) || 0));
  const podium = ranked.length && pod[1] ? `<div class="podium-viz" role="img" aria-label="Top 3 prizes">${pod.map((r, i) => r ? `<div class="pv-col ${i === 1 ? "first" : ""}"><span class="pv-amt">${esc(r.type === "physical" ? r.title : money(r.amount, r.currency))}</span>
      <span class="pv-bar" style="--h:${Math.round(45 + 55 * ((Number(r.amount) || maxAmt * 0.6) / maxAmt))}%"><b>${r.rank_from}</b></span></div>` : '<div class="pv-col"></div>').join("")}</div>` : "";
  // where the money goes
  const parts = [];
  if (ranked.length) parts.push(["Top 3", ranked.reduce((a, r) => a + (r.type === "fixed_prize" ? Number(r.amount) || 0 : 0), 0)]);
  rs.filter((r) => r.type === "picked" || r.type === "pool_share").forEach((r) => parts.push([r.title || REWARD_TYPES[r.type], (Number(r.amount) || 0) * (r.type === "picked" ? Number(r.quantity) || 1 : 1)]));
  const bq = rs.find((r) => r.type === "bounty" && r.quantity); if (bq) parts.push(["Per video", bq.amount * bq.quantity]);
  const tot = parts.reduce((a, p) => a + p[1], 0);
  const split = tot && parts.length > 1 ? `<div class="split-viz"><h3>Where the ${money(tot)} goes</h3><div class="split-bar">${parts.map(([l, v], i) => `<span class="c${i}" style="flex:${v}"></span>`).join("")}</div>
    <ul class="split-legend">${parts.map(([l, v], i) => `<li><i class="c${i}"></i>${esc(l)} <b>${money(v)}</b></li>`).join("")}</ul></div>` : "";
  return `<h2>${sum.cash ? `${money(sum.cash)} in prizes` : "Rewards"}</h2>
    ${!rs.length ? '<p class="muted">Rewards will be announced soon.</p>' : `<div class="prize-grid">
      ${podium ? `<article class="prize-top"><span class="reward-type">Top 3 by ${Q.rank_by === "signups" ? "sign-ups" : "engagement"}</span>${podium}</article>` : ""}
      <div class="prize-side">${rewardCards(rest)}</div>
    </div>${split}`}
    ${perks.length ? `<div class="perks-box"><h3>Every creator also gets</h3><ul class="perk-tiles">${perks.map((p, i) => `<li><span class="pk-ic" aria-hidden="true">${PERK_ICONS[i % 6]}</span>${esc(p)}</li>`).join("")}</ul></div>` : ""}`;
}
function rewardCards(rs) {
  return rs.map((r) => {
    const desc = r.description || {
      fixed_prize: "For the creator with the most engagement.",
      pool_share: "Split across every approved creator by their share of total engagement.",
      bounty: (r.quantity ? `Paid for each approved video until ${num(r.quantity)} videos are paid.` : "Paid for every approved video.") + (PER() ? ` Up to ${num(PER())} paid videos per creator (${money(PER() * (Number(r.amount) || 0))}).` : "") + (r.quantity || PER() ? " After that, your videos still count toward the top prizes." : ""),
      commission: "On eligible payments from people who sign up through your creator link.",
      signup_bounty: `Paid for every sign-up through your creator link${r.quantity ? `, up to ${num(r.quantity)} sign-ups in total` : ""}.`,
      physical: "For the creator with the most engagement.",
      picked: "Picked by the team.",
    }[r.type];
    return `<article class="reward ${r.type === "physical" ? "physical" : ""}">
      ${r.type === "physical" && safeUrl(r.image_url) ? `<img src="${esc(r.image_url)}" alt="${esc(r.title)}" loading="lazy">` : ""}
      <span class="reward-type">${esc(REWARD_TYPES[r.type] || "Reward")}${rankLabel(r) ? ", " + esc(rankLabel(r)) : ""}</span>
      <span class="reward-value">${esc(rewardHeadline(r))}</span>
      ${r.type !== "physical" && r.title && r.title !== REWARD_TYPES[r.type] ? `<span class="reward-title">${esc(r.title)}</span>` : ""}
      ${r.type === "physical" && r.amount ? `<span class="faint small">Worth about ${money(r.amount, r.currency)}</span>` : ""}
      <p>${esc(desc)}</p>
      ${r.type === "bounty" ? `<p class="approved-note"><b>Approved</b> means your video strictly follows every rule on the <a href="#rules" data-tab-link="rules">Rules tab</a>.</p>` : ""}
      ${r.type === "bounty" && r.quantity ? `<div class="spots"><div class="spots-bar"><span id="spots-fill" style="width:0%"></span></div><span class="small" id="spots-text">${num(r.quantity)} paid spots</span></div>` : ""}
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
    ["Create your account", "Sign up with your email and a password."],
    ["Join this campaign", "Tap Join. You get your own creator link right away."],
    ["Read the brief", "Check what to make, the hashtags, and the rules below."],
    ["Post your video", `Post on ${(Q.platforms || []).map((p) => (PLATFORMS.find(([k]) => k === p) || [p, p])[1]).join(", ") || "your own page"} with your creator link in your bio or caption.`],
    ["Submit it here", "Tap Submit a video on this page and paste your post links. Approved videos count toward rewards."],
  ];
  const st = questStatus(Q);
  if (HT()) return `<h2>How to join</h2>${postHTML(st)}`;
  return `<h2>How to join</h2>
    <ol class="step-cards">${steps.map(([t, x], i) => `<li><span class="sc-n">${i + 1}</span><h3>${esc(t)}</h3>${x ? `<p>${esc(x)}</p>` : ""}</li>`).join("")}</ol>
    ${JOINED ? submitCtaHTML(st, "Submit a video") : `<div class="submit-cta">${st === "ended" ? '<span class="muted">This campaign has ended.</span>' : !USER ? `<button class="btn" type="button" data-signin data-next="${esc(location.pathname + location.search)}">Sign in to join</button>` : '<button class="btn" type="button" data-join>Join this campaign</button>'}</div>`}`;
}
function briefHTML() {
  const d = D(), emb = embedFor(d.orientation_url);
  return `${emb ? `<div class="orient"><div><h3>Watch the orientation</h3><p class="muted small">A walkthrough of the campaign and tips for content that performs.</p><p style="margin-top:12px"><a class="btn btn-ghost btn-sm" href="${esc(d.orientation_url)}" target="_blank" rel="noopener">Open in a new tab</a></p></div><div class="video-frame"><iframe src="${esc(emb)}" title="Orientation video" loading="lazy" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe></div></div>` : ""}
    <div class="brief" style="margin-top:36px">
      <div><h3 style="margin-bottom:10px">What to make</h3><div class="brief-text">${esc(Q.brief || "The team will add the brief soon.")}</div>${safeUrl(Q.brief_url) ? `<p style="margin-top:16px"><a class="btn btn-ghost btn-sm" href="${esc(Q.brief_url)}" target="_blank" rel="noopener">Open the full brief</a></p>` : ""}</div>
      <aside class="tagbox">
        ${Q.hashtags?.length ? `<div><h3>Use these hashtags</h3><div class="tags">${Q.hashtags.map((h) => `<span class="tag">${esc(h)}</span>`).join("")}</div></div>` : ""}
        <div><h3>Post on</h3><div class="tags">${(Q.platforms || []).map((p) => `<span class="tag">${esc((PLATFORMS.find(([k]) => k === p) || [p, p])[1])}</span>`).join("")}</div></div>
        <div><h3>Video limit</h3><p class="muted small">${Q.max_videos_per_creator >= 100 || HT() ? `No limit. Post as many as you like: every approved video counts toward the top prizes${POOL() ? "" : PER() ? `, and up to ${num(PER())} of them are also paid ${money((Q.rewards || []).find((r) => r.type === "bounty")?.amount || 0)} each` : ""}.` : `Up to ${num(Q.max_videos_per_creator)} videos per creator.`}</p></div>
        ${safeUrl(Q.brand?.url) ? `<div><h3>About ${esc(Q.brand.name)}</h3><p class="muted small">${esc(Q.brand.tagline || "")} <a href="${esc(Q.brand.url)}" target="_blank" rel="noopener">Visit site</a></p></div>` : ""}
      </aside>
    </div>`;
}
let CHAT = {};
async function loadChat() { try { CHAT = await questChat(Q.id); } catch (e) { CHAT = {}; } }
function communityHTML() {
  const d = CHAT;
  if (!safeUrl(d.telegram_url) && !safeUrl(d.whatsapp_url)) return D().has_chat && !JOINED ? `<div class="community"><div><h3>Questions? Join the creator community</h3><p>Join this campaign to get the links to the creator group chats on Telegram and WhatsApp.</p></div></div>` : "";
  return `<div class="community"><div><h3>Questions? Join the creator community</h3><p>Ask the team, swap ideas, and hear about new campaigns first.</p></div>
    <div class="community-btns">${safeUrl(d.telegram_url) ? `<a class="btn btn-tg" href="${esc(d.telegram_url)}" target="_blank" rel="noopener">Telegram group</a>` : ""}${safeUrl(d.whatsapp_url) ? `<a class="btn btn-wa" href="${esc(d.whatsapp_url)}" target="_blank" rel="noopener">WhatsApp group</a>` : ""}</div></div>`;
}
const ytId = (u) => { const m = String(u || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : ""; };
const embedFor = (u) => { const y = ytId(u); if (y) return `https://www.youtube-nocookie.com/embed/${y}`; const g = String(u || "").match(/drive\.google\.com\/file\/d\/([\w-]+)/); return g ? `https://drive.google.com/file/d/${g[1]}/preview` : ""; };
function rulesHTML() {
  const d = D(), video = list(d.rules_video), posting = list(Q.rules), not = list(d.rules_not);
  const postingAll = [...posting, ...(HT() && TAG() ? [...(posting.some((x) => x.includes(TAG())) ? [] : [`Caption includes ${TAG()}`]), "Posted from an account in your profile"] : []), `Posted between ${fmtDate(Q.start_at)} and ${fmtDate(Q.end_at, { year: "numeric" })} on a public account`, "Marked as a paid partnership or with #ad", ...(HT() && !SUB() ? [] : ["Submitted on this campaign page"]), "Stays public until winners are announced"];
  const notAll = [...not, "Bought or botted views, likes, or engagement pods", "Reposting the same video on one platform for extra entries"];
  const col = (t, arr, cls) => `<div><h3>${t}</h3><ul class="${cls}">${arr.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
  return `<h2>The brief</h2>${briefHTML().replace('<div class="brief" style="margin-top:36px">', '<div class="brief" style="margin-top:12px">')}<h2 style="margin-top:44px">What makes a video qualify</h2><p class="intro">A video counts toward rewards only if it meets all of these. Every video is reviewed by the team.</p>
    <div class="rules-grid">${video.length ? col("The video", video, "checks") : ""}${col("Posting", postingAll, "checks")}${col("Not allowed", notAll, "crosses")}</div>
    <div class="crosspost-note"><strong>Posted the same video on several apps?</strong> ${SUB() ? "Add each link to the same form. It counts as one video, and views from every app are added together." : `It counts as one entry, but views and engagement from every app are added together. ${HT() ? "We match them up when we find your posts." : "Submit all the links in one form."}`}</div>`;
}
function faqHTML() {
  const d = D(), rs = Q.rewards || [], t = new Set(rs.map((r) => r.type));
  const qa = [
    ["Who can join? Do I need a lot of followers?", "Anyone who makes content can join. There's no follower requirement, and it's free."],
    ["How are the top creators picked?", Q.rank_by === "views" ? "By total views across all your approved videos posted during the campaign. Views must be real: we compare likes, comments, and shares with the view count and check for bots. Bought or botted views get the video rejected and can cost you all rewards." : Q.rank_by === "signups" ? "We count sign-ups through each creator's link. The creators with the most sign-ups win the ranked prizes." : "We add up the views, likes, comments, shares, and saves across all your approved videos posted during the campaign. The highest totals win the ranked prizes."],
    ...(t.has("bounty") && POOL() ? [["How does pay per video work?", `Approved videos get paid while paid spots last${PER() ? `, up to ${money(PER() * (Number(rs.find((r) => r.type === "bounty").amount) || 0))} per creator` : ""}. You can keep posting after that: there's no limit, and every approved video counts toward the leaderboard prizes.`]] : []),
    ...(t.has("bounty") && !POOL() ? [["How does pay per video work?", `Every approved video earns ${money(rs.find((r) => r.type === "bounty").amount)}${rs.find((r) => r.type === "bounty").quantity ? `, first come first served, until ${num(rs.find((r) => r.type === "bounty").quantity)} videos are paid across the campaign` : ""}${PER() ? `. Each creator can be paid for up to ${num(PER())} videos` : ""}${rs.find((r) => r.type === "bounty").quantity || PER() ? ". After that, approved videos still count toward the top prizes" : ""}. Low-effort or off-brief videos aren't approved.`]] : []),
    ...(t.has("commission") && !list(d.faq).some((x) => /commission/i.test(x.split("\n")[0])) ? [["How does the commission work?", `You earn ${Number(rs.find((r) => r.type === "commission").amount)}% on eligible payments from people who join through your creator link.`]] : []),
    ...(t.has("picked") ? [["How do the bonus prizes work?", rs.filter((r) => r.type === "picked").map((r) => `${r.title || "Bonus prize"}: ${r.description || "picked by the team"}`).join(" ")]] : []),
    ...(SUB() ? [["How do I submit my video?", "Post it, then tap Submit your post at the top of the campaign page and paste the post link for each app you posted it on, all in one form. We review it within 24 hours, and approved videos show up on the leaderboard."]] : HT() ? [["Do I need to submit my videos?", `No. Post with ${TAG() || "the campaign hashtag"} from an account in your profile and we'll find it. Finding and checking new videos takes up to 24 hours, so yours will show up under How to join and on the leaderboard within a day of posting.`]] : []),
    SUB() ? ["If I post the same video on several platforms, does it count more than once?", "It counts as one video. Add every link for it in the same form, and views from all of them are added together. Posting it again on the same app doesn't count as a new video."]
      : ["If I post the same video on several platforms, does it count more than once?", "No, it counts as one entry. Views and engagement from every platform are added together, so cross-posting still helps your total."],
    ["How do you check my numbers?", "We review your public posts on every platform you submitted. Keep your videos public until winners are announced. The team may message you to confirm your numbers."],
    ["When and how do I get my reward?", "After the campaign ends, the team verifies the final numbers and emails everyone who earned a reward. The payout rules (linked at the bottom of the page) explain timing and payment methods."],
    ...list(d.faq).map((b) => { const [q, ...a] = b.split("\n"); return [q.trim(), a.join(" ").trim()]; }).filter(([q, a]) => q && a),
  ];
  return `<h2>Questions</h2><div class="faq">${qa.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("")}</div>${communityHTML()}`;
}

function cheerLine() {
  const t = new Set((Q.rewards || []).map((r) => r.type));
  const bits = [];
  if (t.has("pool_share")) bits.push("the engagement pool pays every approved creator their share");
  if (t.has("bounty")) bits.push(POOL() ? "approved videos get paid while paid spots last" : "every approved video earns a fixed amount");
  if (t.has("signup_bounty")) bits.push("every sign-up through your link earns a fixed amount");
  if (t.has("commission")) bits.push(HT() ? "you earn commission through your referral link" : "you earn commission from your creator link");
  if (t.has("picked")) bits.push("the team also picks winners outside the top ranks");
  const joined = bits.length > 1 ? bits.slice(0, -1).join(", ") + ", and " + bits[bits.length - 1] : bits[0];
  return bits.length ? joined.replace(/^./, (c) => c.toUpperCase()) + "." : "Keep posting: every approved video adds to your total.";
}

async function loadBoard() {
  try {
    const board = await leaderboard(Q.id);
    const counts = new Map(board.map((b) => [b.user_id || b.creator, b.videos]));
    const pays = payouts(Q.rewards, board, counts, PER());
    const showEarn = !POOL() && [...pays.values()].some((p) => p.cash || p.items.length);
    const byViews = Q.rank_by === "views", bySignups = Q.rank_by === "signups", showSignups = bySignups || (Q.rewards || []).some((r) => r.type === "signup_bounty" || r.type === "commission") || board.some((b) => b.signups > 0);
    const top = board.slice(0, 20);
    $("#lb").innerHTML = top.length ? top.map((b) => {
      const p = pays.get(b.user_id || b.creator) || { cash: 0, items: [] };
      const earn = [p.cash ? money(p.cash) : "", ...p.items].filter(Boolean).join(" + ");
      return `<li><span class="rk">${b.rank}</span>
        <span class="who">${esc(b.creator)}<small>${num(b.videos)} video${b.videos === 1 ? "" : "s"}${b.handle ? " · @" + esc(b.handle) : ""}</small></span>
        <span class="num extra">${byViews ? `${compact(b.engagement)}<small>engagement</small>` : showSignups && !bySignups ? `${num(b.signups || 0)}<small>sign-ups</small>` : `${compact(b.views)}<small>views</small>`}</span>
        <span class="num">${bySignups ? num(b.signups || 0) : byViews ? num(b.views) : num(b.engagement)}<small>${showEarn && earn ? `<span class="earn">est. ${esc(earn)}</span>` : bySignups ? "sign-ups" : byViews ? "views" : "engagement"}</small></span></li>`;
    }).join("") : `<li class="lb-empty">${questStatus(Q) === "soon" ? "The leaderboard opens when the campaign starts." : "No approved videos yet. Be the first on the board."}</li>`;
    const bq = (Q.rewards || []).find((r) => r.type === "bounty" && r.quantity);
    if (bq && $("#spots-text")) { const used = Math.min(bq.quantity, board.reduce((a, b) => a + Math.min(Number(b.videos) || 0, PER() || Infinity), 0)), left = bq.quantity - used;
      $("#spots-fill").style.width = (used / bq.quantity * 100).toFixed(1) + "%";
      $("#spots-text").textContent = left ? `${num(left)} of ${num(bq.quantity)} paid spots left` : "All paid spots are taken. Videos still count toward the top prizes."; }
    const last = board.reduce((a, b) => (b.checked_at && b.checked_at > a ? b.checked_at : a), "");
    if (last) $("#lb-foot").textContent = `Last checked ${fmtWhen(last)}. Numbers are verified by the team before rewards go out.`;
  } catch (e) { console.error(e); $("#lb").innerHTML = '<li class="lb-empty">The leaderboard couldn\'t load. Refresh to try again.</li>'; }
}
async function loadVideos() {
  try {
    const vids = await publicSubmissions(Q.id);
    $("#vids").innerHTML = vids.length ? vids.map((v) => `<article class="vid">
      <span class="t">${esc(v.creator)} ${v.featured ? '<span class="badge">Featured</span>' : ""}</span>
      <span class="faint small">${esc(v.title)}, ${esc(fmtDate(v.posted_on + "T12:00:00+08:00"))}</span>
      <span class="links">${PLATFORMS.filter(([k]) => safeUrl(v[k])).map(([k, l]) => `<a href="${esc(v[k])}" target="_blank" rel="noopener">${l}</a>`).join("")}</span>
    </article>`).join("") : '<div class="empty">Approved videos will show up here.</div>';
  } catch (e) { console.error(e); $("#vids").innerHTML = '<div class="empty">Videos couldn\'t load.</div>'; }
}

function submitFormHTML() {
  const d0 = new Date(Q.start_at).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const d1 = new Date(Math.min(Date.now(), new Date(Q.end_at).getTime())).toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  const plats = (Q.platforms?.length ? Q.platforms : PLATFORMS.map(([k]) => k));
  return `<form id="submit-form" novalidate>
      <div class="row2">
        <div class="field"><label for="f-title">Video title</label><input id="f-title" maxlength="120" required placeholder="What the video is about"></div>
        <div class="field"><label for="f-date">Date posted</label><input id="f-date" type="date" min="${d0}" max="${d1}" value="${d1}" required></div>
      </div>
      ${plats.map((k) => { const l = (PLATFORMS.find(([x]) => x === k) || [k, k])[1]; return `<div class="field"><label for="f-${k}">${l} link</label><input id="f-${k}" data-plat="${k}" inputmode="url" placeholder="Paste your ${l} post link"></div>`; }).join("")}
      <p class="hint faint small" style="margin:-4px 0 12px">Add at least one link. Keep the post public until the campaign ends.</p>
      <label class="check-line"><input type="checkbox" id="f-ad"> ${esc(Q.brand?.name || "The brand")} can run this video as a partnership ad (TikTok Spark Ads, Meta partnership ads). You stay credited as the creator.</label>
      <button class="btn" type="submit" style="width:100%">Submit video</button>
      <p class="msg" id="submit-msg" role="status"></p>
    </form>`;
}
function myVideosHTML(st) {
  return `<section class="q-sec" id="submit"><h2>Your videos</h2>
    ${submitCtaHTML(st, "Submit a video")}
    <div class="mine" id="mine-list" style="margin-top:16px"></div>
  </section>`;
}
function submitCtaHTML(st, label) {
  if (!JOINED) return "";
  if (st !== "live") return `<p class="muted" style="margin-top:20px">${st === "soon" ? `Submissions open ${esc(fmtDate(Q.start_at))}.` : "This campaign has ended, so it's no longer taking videos."}</p>`;
  return `<div class="submit-cta"><button class="btn" type="button" data-open-submit>${esc(label)}</button><span class="faint small">Posted it on more than one app? Add every link in the same form.</span></div>`;
}
function linkFormHTML() {
  return `<form id="link-form" novalidate>
      <p class="faint small" style="margin:0 0 14px">One video per form. Posted it on more than one app? Add each link ${tip("Paste the post link from each app where you posted this video. Open the post, tap Share, then Copy link. It counts as one video, and views from every link are added together. We review within 24 hours.", "How to submit")}</p>
      ${linkPlats().map(([k, l]) => `<div class="field"><label for="f-${k}" class="plat-label"><img class="plat-ic" src="assets/img/social/${k}.svg" alt="" width="18" height="18">${esc(l)} link</label><input id="f-${k}" data-plat="${k}" inputmode="url" autocomplete="off" placeholder="Paste your ${esc(l)} post link"></div>`).join("")}
      <button class="btn" type="submit" style="width:100%">Submit video</button>
      <p class="msg" id="link-msg" role="status"></p>
    </form>`;
}
/* Submit form in a pop-up, so the page stays clean */
function openSubmit() {
  if (!JOINED || questStatus(Q) !== "live") return;
  let dlg = $("#submit-dlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "submit-dlg"; dlg.className = "signin submit-dlg"; dlg.setAttribute("aria-labelledby", "submit-dlg-h"); document.body.appendChild(dlg); }
  dlg.innerHTML = `<button class="x-btn" type="button" aria-label="Close" data-close>×</button><div class="signin-body">
    <h2 id="submit-dlg-h">${SUB() ? "Submit your post" : "Submit a video"}</h2>
    <p>${SUB() ? "Paste the link to your post. We review it, usually within 24 hours." : "One form per video. If you posted the same video on several platforms, add all the links here."}</p>
    <div style="margin-top:18px">${HT() ? linkFormHTML() : submitFormHTML()}</div></div>`;
  dlg.onclick = (ev) => { if (ev.target === dlg || ev.target.closest("[data-close]")) dlg.close(); };
  const f = $("#link-form", dlg) || $("#submit-form", dlg);
  f.addEventListener("submit", HT() ? onSubmitLink : onSubmit);
  dlg.showModal(); setTimeout(() => { const first = $("input", f); if (first) first.focus(); }, 30);
}
function submitted() {
  const dlg = $("#submit-dlg"); if (dlg && dlg.open) dlg.close();
  toast("Submitted. We'll review it, usually within 24 hours.");
  loadMine();
}
const linkPlats = () => { const ok = Q.platforms?.length ? Q.platforms : PLATFORMS.map(([k]) => k); return PLATFORMS.filter(([k]) => ok.includes(k)); };
async function onSubmitLink(e) {
  e.preventDefault();
  const msg = $("#link-msg"), btn = $("#link-form button[type=submit]"), links = {};
  const fail = (inp, t) => { inp.classList.add("invalid"); inp.focus(); msg.className = "msg err"; msg.textContent = t; };
  for (const inp of $$("#link-form [data-plat]")) {
    inp.classList.remove("invalid");
    let v = inp.value.trim(); if (!v) continue;
    if (!/^https?:\/\//i.test(v)) v = "https://" + v;
    const k = inp.dataset.plat, name = (PLATFORMS.find(([x]) => x === k) || [k, k])[1];
    if (platformOf(v) !== k) return fail(inp, `That isn't a ${name} link. Paste it in the right box.`);
    if (!isPostLink(k, v)) return fail(inp, `That ${name} link looks like a profile or page. Open your post, tap Share, then Copy link.`);
    links[k] = v;
  }
  const ks = Object.keys(links);
  if (!ks.length) { const first = $("#link-form [data-plat]"); return fail(first, "Add at least one post link."); }
  const names = ks.map((k) => (PLATFORMS.find(([x]) => x === k) || [k, k])[1]);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: TIMEZONE });
  btn.disabled = true; msg.className = "msg"; msg.textContent = "Submitting…";
  try {
    await submitVideo(Q.id, { title: names.join(" + ") + " video", posted_on: today, ad_permission: false, ...links });
    $$("#link-form [data-plat]").forEach((x) => (x.value = ""));
    msg.textContent = ""; submitted();
  } catch (err) { msg.className = "msg err"; msg.textContent = err.message.replace(/^.*?:\s*(?=[A-Z])/, ""); }
  btn.disabled = false;
}
function postHTML(st) {
  const tag = TAG(), brand = Q.brand?.name || "the brand", P = PROFILE || {};
  const accts = SOCIALS.filter(([k]) => String(P[k] || "").trim()).map(([k, l]) => `<li><b>${esc(l)}</b> ${esc(P[k])}</li>`).join("");
  const acct = Q.details?.tag_account || "@" + String(brand).toLowerCase().replace(/\s+/g, "") + ".ai";
  const done = (ok) => (ok ? ' class="done"' : "");
  const ref = D().referral_step;
  return `<p class="intro">${SUB() ? "Post your video, then paste its link here." : "No forms to fill in. Post your video with this hashtag from an account in your profile, and we'll find it."}</p>
    <h3 class="steps-h">How to start</h3>
    <ol class="post-steps start-steps">
      <li${done(USER)}>${USER ? "<b>Sign in or create an account.</b>" : `<button class="step-link" type="button" data-signin data-next="${esc(location.pathname + location.search)}">Sign in or create an account</button>`}</li>
      <li${done(profileComplete(PROFILE))}>${USER && !profileComplete(PROFILE) ? '<button class="step-link" type="button" data-profile>Set up your profile</button>' : "<b>Set up your profile:</b>"} add a display name and at least one social account.</li>
      <li${done(JOINED)}>${USER && profileComplete(PROFILE) && !JOINED && questStatus(Q) !== "ended" ? '<button class="step-link" type="button" data-join>Join this campaign</button>' : "<b>Join this campaign.</b>"}</li>
      ${ref ? `<li><b>${esc(ref)}</b> ${tip(D().referral_info, "Why the referral link matters")}</li>` : ""}
      <li><b>Post your video</b> following the guideline below${SUB() ? ", then submit its link" : ""}.</li>
    </ol>
    <h3 class="steps-h">Posting guideline</h3>
    <div class="tag-card"><span class="tag-big">${esc(tag || "#hashtag")}</span><button class="btn" type="button" data-copy-tag>Copy hashtag</button></div>
    <ol class="post-steps">
      <li>Make sure to <b>put ${esc(tag)} in your caption, and tag ${esc(acct)}</b>.${SUB() ? "" : " We track posts by this hashtag."}</li>
      <li>Make sure to <b>post from an account in your profile</b>. ${tip("We check that every video you submit comes from one of your accounts. Posts from other accounts aren't approved.")}</li>
      <li>Make sure to <b>keep the post public</b>${SUB() ? ". " + tip("Keep it public until winners are announced. Deleted or private posts stop counting.") : ". We check for new videos every day."}</li>
    </ol>
    ${SUB() ? submitCtaHTML(st, "Submit your post") : `<div class="cheer wait-note"><strong>Posted already? Give it up to 24 hours.</strong> We collect and check new videos once a day, so yours can take up to 24 hours to appear here and on the leaderboard. No need to message us. It will show up once we have checked it.</div>`}
    ${JOINED ? `<div class="accts"><h3>Your accounts</h3>${accts ? `<ul>${accts}</ul>` : '<p class="muted small">No accounts yet.</p>'}<a class="btn btn-ghost btn-sm" href="me.html#profile">Edit profile</a></div>`
      : `<div class="empty" style="margin-top:20px">${st === "ended" ? "This campaign has ended." : "Join the campaign first, so your videos count here."}${!USER ? `<br><button class="btn btn-sm" type="button" data-signin data-next="${esc(location.pathname + location.search)}" style="margin-top:14px">Sign in to join</button>` : st !== "ended" ? '<br><button class="btn btn-sm" type="button" id="join-btn-2" style="margin-top:14px">Join this campaign</button>' : ""}</div>`}
    ${JOINED ? `<section class="q-sec found"><h3>${SUB() ? "Your submitted videos" : "Videos we've found for you"}</h3><div class="mine" id="mine-list" style="margin-top:12px"></div></section>` : ""}`;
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
async function onJoin(e) {
  const b = e?.currentTarget || $("#join-btn") || $("#join-btn-2") || document.createElement("button");
  if (!profileComplete(PROFILE)) { profileDialog(); return; }
  b.disabled = true; b.textContent = "Joining…";
  try { await joinQuest(Q.id); toast("You joined the campaign"); JOINED = true; Q.stats.creators++; await loadChat(); render(); loadBoard(); loadVideos(); loadMine(); loadLink(); showTab("join", true); }
  catch (err) { b.disabled = false; b.textContent = "Join this campaign"; toast(err.message); }
}
function profileDialog() {
  let dlg = $("#profile-dlg");
  if (!dlg) { dlg = document.createElement("dialog"); dlg.id = "profile-dlg"; dlg.className = "signin"; document.body.appendChild(dlg); }
  const P = PROFILE || {};
  dlg.innerHTML = `<button class="x-btn" type="button" aria-label="Close" data-close>×</button><div class="signin-body">
    <h2>Set up your profile</h2><p>One step before you join. ${HT() ? "We check that your videos come from these accounts, so add the ones you'll post from." : "Your name shows on the leaderboard."}</p>
    <form id="pd-form" novalidate>
      <div class="field"><label for="pd-name">Display name</label><input id="pd-name" name="display_name" maxlength="60" required value="${esc(P.display_name || "")}" placeholder="Juana D."></div>
      ${SOCIALS.slice(0, 4).map(([k, l]) => `<div class="field"><label for="pd-${k}">${l}</label><input id="pd-${k}" name="${k}" value="${esc(P[k] || "")}" placeholder="${k === "facebook" ? "Page or profile link" : "@yourname"}"></div>`).join("")}
      <p class="faint small" style="margin:-4px 0 12px">Add at least one. Use the accounts you'll post from: we check that your videos come from them.</p>
      <button class="btn" type="submit" style="width:100%">Save and join</button><p class="msg" id="pd-msg" role="status"></p>
    </form></div>`;
  dlg.onclick = (ev) => { if (ev.target === dlg || ev.target.closest("[data-close]")) dlg.close(); };
  $("#pd-form", dlg).onsubmit = async (ev) => {
    ev.preventDefault(); const fd = Object.fromEntries(new FormData(ev.target).entries()), msg = $("#pd-msg", dlg);
    if (!profileComplete(fd)) { msg.className = "msg err"; msg.textContent = "Add your display name and at least one social account."; return; }
    msg.className = "msg"; msg.textContent = "Saving…";
    try { await saveProfile(fd); PROFILE = { ...P, ...fd }; dlg.close(); onJoin(); }
    catch (err) { msg.className = "msg err"; msg.textContent = "Couldn't save. Try again."; }
  };
  dlg.showModal(); setTimeout(() => $("#pd-name", dlg).focus(), 30);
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
  try { await submitVideo(Q.id, f); e.target.reset(); $("#f-date").value = $("#f-date").max; msg.textContent = ""; submitted(); }
  catch (err) { msg.className = "msg err"; msg.textContent = err.message.replace(/^.*?:\s*(?=[A-Z])/, ""); }
  btn.disabled = false;
}
async function loadMine() {
  const box = $("#mine-list"); if (!box) return;
  const subs = (await mySubmissions()).filter((s) => s.quest_id === Q.id);
  box.innerHTML = subs.length ? `<div class="sub-list">${subs.map((s) => {
    const eng = (s.engagement || []).reduce((a, e) => a + ["views", "likes", "comments", "shares", "saves"].reduce((x, k) => x + (Number(e[k]) || 0), 0), 0);
    const lk = PLATFORMS.map(([k]) => s[k]).find((u) => safeUrl(u));
    return `<div class="mine-sub"><span><b>${lk ? `<a href="${esc(lk)}" target="_blank" rel="noopener">${esc(s.title)}</a>` : esc(s.title)}</b><br><span class="faint small">Sent ${esc(fmtDate(s.created_at))}${s.admin_note && s.status === "rejected" ? " · " + esc(s.admin_note) : ""}</span></span>
      <span class="small">${eng ? num(eng) + " engagement" : ""}</span><span class="pill ${esc(s.status)}">${{ pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" }[s.status]}</span></div>`;
  }).join("")}</div>` : `<p class="muted small">${SUB() ? "No links submitted yet." : HT() ? "No videos found yet. If you posted with " + esc(TAG()) + ", give it up to 24 hours to show up here." : "No videos yet."}</p>`;
}
main();
