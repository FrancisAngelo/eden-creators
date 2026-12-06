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
  document.title = `${Q.title} · ${Q.brand?.name || "Eden"} campaign`;
  JOINED = USER ? (await myJoins()).some((j) => j.quest_id === Q.id) : false;
  render();
  loadBoard(); loadVideos(); if (JOINED) { loadMine(); loadLink(); }
}

function render() {
  const st = questStatus(Q);
  const sum = rewardsSummary(Q.rewards);
  const when = st === "live" ? timeLeft(Q.end_at) : st === "soon" ? startsIn(Q.start_at) : "Ended";
  const cta = !USER ? `<button class="btn" type="button" data-signin data-next="${esc(location.pathname + location.search)}">Sign in to join</button><span class="note">Free. No follower minimum.</span>`
    : JOINED ? `<a class="btn" href="#submit">${st === "live" ? "Submit a video" : "You joined"}</a><span class="note">You're in this campaign.</span>`
    : st === "ended" ? `<span class="note">This campaign has ended.</span>`
    : `<button class="btn" type="button" id="join-btn">Join this campaign</button><span class="note">${st === "soon" ? "Join now, submit when it opens." : "Free. No follower minimum."}</span>`;
  $("#quest").innerHTML = `
  <section class="q-hero" style="--brand:${esc(Q.brand?.color || "#86C633")}">
    <div class="wrap">
      <div>
        <div class="ticket-brand">${brandDot(Q.brand)}${esc(Q.brand?.name || "")}${Q.published ? "" : " (draft, only admins can see this)"}</div>
        <h1>${esc(Q.title)}</h1>
        <p class="lede">${esc(Q.summary)}</p>
        <div class="q-facts">
          <span><b>${esc(when)}</b></span>
          <span>${esc(fmtDate(Q.start_at))} to ${esc(fmtDate(Q.end_at, { year: "numeric" }))}</span>
          ${sum.cash ? `<span><b>${money(sum.cash)}</b> in cash rewards</span>` : ""}
          ${sum.items.length ? `<span><b>${esc(sum.items.join(", "))}</b></span>` : ""}
          <span><b>${num(Q.stats?.creators)}</b> joined</span>
        </div>
      </div>
      <div class="q-cta">${coverFor(Q) ? `<img class="q-cover" src="${esc(coverFor(Q))}" alt="">` : ""}${cta}</div>
    </div>
  </section>
  <nav class="q-nav" aria-label="Quest sections"><div class="wrap">
    <a href="#rewards">Rewards</a><a href="#brief">Brief</a><a href="#rules">Rules</a><a href="#leaderboard">Leaderboard</a><a href="#videos">Creator videos</a>${JOINED ? '<a href="#mylink">Your link</a><a href="#submit">Submit</a>' : ""}
  </div></nav>
  <div class="q-body"><div class="wrap">
    <section class="q-sec" id="rewards"><h2>Rewards</h2>${rewardsHTML()}</section>
    <section class="q-sec" id="brief"><h2>What to make</h2>
      <div class="brief">
        <div class="brief-text">${esc(Q.brief || "The team will add the brief soon.")}${safeUrl(Q.brief_url) ? `<p style="margin-top:16px"><a class="btn btn-ghost btn-sm" href="${esc(Q.brief_url)}" target="_blank" rel="noopener">Open the full brief</a></p>` : ""}</div>
        <aside class="tagbox">
          ${Q.hashtags?.length ? `<div><h3>Use these hashtags</h3><div class="tags">${Q.hashtags.map((h) => `<span class="tag">${esc(h)}</span>`).join("")}</div></div>` : ""}
          <div><h3>Post on</h3><div class="tags">${(Q.platforms || []).map((p) => `<span class="tag">${esc((PLATFORMS.find(([k]) => k === p) || [p, p])[1])}</span>`).join("")}</div></div>
          <div><h3>Video limit</h3><p class="muted small">Up to ${num(Q.max_videos_per_creator)} videos per creator.</p></div>
          ${safeUrl(Q.brand?.url) ? `<div><h3>About ${esc(Q.brand.name)}</h3><p class="muted small">${esc(Q.brand.tagline)} <a href="${esc(Q.brand.url)}" target="_blank" rel="noopener">Visit site</a></p></div>` : ""}
        </aside>
      </div>
    </section>
    <section class="q-sec" id="rules"><h2>Rules</h2>
      <ul class="rules">${(Q.rules || "").split("\n").map((s) => s.trim()).filter(Boolean).map((s) => `<li>${esc(s)}</li>`).join("") || "<li>Keep it real and post it on your own page.</li>"}
        <li>Mark your post as a paid partnership or add #ad. It keeps you and your audience on the same page.</li>
        <li>Videos are reviewed by the team. Only approved videos count toward rewards.</li>
        <li>Bought views, engagement pods, or reposts for extra entries get you removed from the campaign.</li></ul>
    </section>
    <section class="q-sec" id="leaderboard"><h2>Leaderboard</h2>
      <div class="cheer"><strong>Not at the top? You can still earn.</strong> ${cheerLine()}</div>
      <ol class="lb" id="lb"><li class="lb-empty">Loading…</li></ol>
      <p class="faint small" id="lb-foot" style="margin-top:10px">Numbers are checked regularly and verified by the team before rewards go out.</p>
    </section>
    <section class="q-sec" id="videos"><h2>Creator videos</h2><div class="vids" id="vids"><div class="empty">Loading…</div></div></section>
    ${JOINED ? linkHTML() + submitHTML(st) : ""}
  </div></div>`;
  const jb = $("#join-btn"); if (jb) jb.addEventListener("click", onJoin);
  const f = $("#submit-form"); if (f) f.addEventListener("submit", onSubmit);
  spy();
}

function rewardsHTML() {
  if (!Q.rewards?.length) return '<p class="muted">Rewards will be announced soon.</p>';
  return `<div class="rewards">${Q.rewards.map((r) => {
    const desc = r.description || {
      fixed_prize: `For the creator${r.rank_to && r.rank_to !== r.rank_from ? "s" : ""} with the most engagement.`,
      pool_share: "Split across every approved creator by their share of total engagement.",
      bounty: `Paid for every approved video${r.quantity ? `, up to ${num(r.quantity)} videos in total` : ""}.`,
      commission: "On eligible payments from people who sign up through your creator link.",
      signup_bounty: `Paid for every sign-up through your creator link${r.quantity ? `, up to ${num(r.quantity)} sign-ups in total` : ""}.`,
      physical: "For the creator with the most engagement.",
    }[r.type];
    return `<article class="reward ${r.type === "physical" ? "physical" : ""}">
      ${r.type === "physical" && safeUrl(r.image_url) ? `<img src="${esc(r.image_url)}" alt="${esc(r.title)}" loading="lazy">` : ""}
      <span class="reward-type">${esc(REWARD_TYPES[r.type])}${rankLabel(r) ? ", " + esc(rankLabel(r)) : ""}</span>
      <span class="reward-value">${esc(rewardHeadline(r))}</span>
      ${r.type !== "physical" && r.title ? `<span class="reward-title">${esc(r.title)}</span>` : ""}
      ${r.type === "physical" && r.amount ? `<span class="faint small">Worth about ${money(r.amount, r.currency)}</span>` : ""}
      <p>${esc(desc)}</p>
    </article>`;
  }).join("")}</div>`;
}
function cheerLine() {
  const t = new Set((Q.rewards || []).map((r) => r.type));
  const bits = [];
  if (t.has("pool_share")) bits.push("the engagement pool pays every approved creator their share");
  if (t.has("bounty")) bits.push("every approved video earns a fixed amount");
  if (t.has("signup_bounty")) bits.push("every sign-up through your link earns a fixed amount");
  if (t.has("commission")) bits.push("you earn commission from your creator link");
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
  try { await joinQuest(Q.id); toast("You joined the campaign"); JOINED = true; Q.stats.creators++; render(); loadBoard(); loadVideos(); loadMine(); loadLink(); location.hash = "#mylink"; }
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
function spy() {
  const links = $$(".q-nav a"), secs = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
  const io = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) links.forEach((a) => a.classList.toggle("on", a.getAttribute("href") === "#" + en.target.id)); }), { rootMargin: "-40% 0px -55% 0px" });
  secs.forEach((s) => io.observe(s));
}
main();
