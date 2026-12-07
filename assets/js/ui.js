// Shared UI helpers: header, sign-in dialog, formatting
import { DEMO, getUser, sendMagicLink, signOut, onAuth, isAdmin, rewardsSummary } from "./api.js";
import { CURRENCY, TIMEZONE } from "./config.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "");
/* a link or a file that ships with the site (assets/...) */
export const safeMedia = (u) => { const s = String(u || "").trim(); return /^https?:\/\//i.test(s) || /^assets\/[\w\/.-]+$/.test(s) ? s : ""; };
export const num = (n) => Number(n || 0).toLocaleString("en-US");
export const money = (n, cur = CURRENCY) => (cur === "PHP" ? "₱" : cur + " ") + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
export const compact = (n) => Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(n || 0));
export const fmtDate = (iso, opts) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TIMEZONE, ...opts });
export const fmtWhen = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TIMEZONE });
export function timeLeft(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return "Ended";
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24;
  return d >= 1 ? `${d} day${d === 1 ? "" : "s"} left` : `${h} hour${h === 1 ? "" : "s"} left`;
}
// "8d 04h 12m" style time left, used on campaign thumbnails
export function countdown(iso) {
  let ms = Math.max(0, new Date(iso).getTime() - Date.now());
  const d = Math.floor(ms / 86400000), h = Math.floor(ms / 3600000) % 24, m = Math.floor(ms / 60000) % 60;
  const p = (n) => String(n).padStart(2, "0");
  return d ? `${d}d ${p(h)}h ${p(m)}m` : `${p(h)}h ${p(m)}m`;
}
export function tickCountdowns() {
  const run = () => document.querySelectorAll("[data-countdown]").forEach((el) => (el.textContent = countdown(el.dataset.countdown)));
  run(); setInterval(run, 20000);
}
export function startsIn(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  const d = Math.ceil(ms / 86400000);
  return d <= 1 ? "Starts tomorrow" : `Starts in ${d} days`;
}
export function initials(name) { return String(name || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase(); }
export function brandDot(b) {
  if (!b) return '<span class="brand-dot">?</span>';
  return b.logo_url && safeMedia(b.logo_url) ? `<span class="brand-dot"><img src="${esc(b.logo_url)}" alt=""></span>` : `<span class="brand-dot">${esc(initials(b.name).slice(0, 1))}</span>`;
}
export function toast(text) {
  const t = document.createElement("div"); t.className = "toast"; t.setAttribute("role", "status"); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2800);
}

/* reward labels */
export const REWARD_TYPES = {
  fixed_prize: "Cash prize",
  pool_share: "Engagement pool",
  bounty: "Per approved video",
  commission: "Referral commission",
  physical: "Product prize",
  signup_bounty: "Per sign-up",
  picked: "Bonus prize",
};
export function rankLabel(r) {
  const a = r.rank_from, b = r.rank_to || r.rank_from;
  if (!a) return "";
  const o = (n) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
  return a === b ? o(a) + " place" : `${o(a)} to ${o(b)} place`;
}
export function rewardHeadline(r) {
  if (r.type === "commission") return `${Number(r.amount || 0)}%`;
  if (r.type === "physical") return r.title || "Prize";
  if (r.type === "bounty") return `${money(r.amount, r.currency)}/video`;
  if (r.type === "signup_bounty") return `${money(r.amount, r.currency)}/sign-up`;
  if (r.type === "picked") return money(r.amount, r.currency) + (Number(r.quantity) > 1 ? ` × ${Number(r.quantity)}` : "");
  return money(r.amount, r.currency);
}
/* the single most attractive reward, for the ticket stub */
export function topReward(rewards) {
  const rs = rewards || [];
  const phys = rs.find((r) => r.type === "physical" && (r.rank_from || 1) === 1);
  if (phys) return { label: "Top prize", value: phys.title };
  const fixed = rs.filter((r) => r.type === "fixed_prize").sort((a, b) => b.amount - a.amount)[0];
  const pool = rs.find((r) => r.type === "pool_share");
  if (fixed && (!pool || fixed.amount >= pool.amount)) return { label: "Top prize", value: money(fixed.amount, fixed.currency) };
  if (pool) return { label: "Pool", value: money(pool.amount, pool.currency) };
  const b = rs.find((r) => r.type === "bounty"); if (b) return { label: "Per video", value: money(b.amount, b.currency) };
  const sb = rs.find((r) => r.type === "signup_bounty"); if (sb) return { label: "Per sign-up", value: money(sb.amount, sb.currency) };
  const c = rs.find((r) => r.type === "commission"); if (c) return { label: "Commission", value: c.amount + "%" };
  return { label: "Rewards", value: "See campaign" };
}

/* ---------- header + sign-in ---------- */

export async function mountHeader(active) {
  const host = $("#topbar");
  const user = await getUser();
  const admin = user ? await isAdmin() : false;
  host.innerHTML = `
    ${DEMO ? '<div class="demo-bar">Demo mode: sample data, saved only in this browser. Connect Supabase to go live.</div>' : ""}
    <header class="topbar"><div class="wrap">
      <a class="logo" href="index.html" aria-label="Grove home"><img class="logo-mark" src="assets/img/logo.svg" alt="" width="34" height="34">grove</a>
      <nav class="nav" aria-label="Main">
        <a href="index.html#quests" ${active === "quests" ? 'aria-current="page"' : ""}>Campaigns</a>
        <a href="index.html#how">How it works</a>
        <a href="index.html#faq">FAQ</a>
        ${admin ? '<a href="admin.html">Admin</a>' : ""}
      </nav>
      ${user ? `<a class="user-chip" href="me.html" title="My campaigns"><span class="avatar">${esc(initials(user.email))}</span><span class="small">My campaigns</span></a>`
             : '<button class="btn btn-sm" type="button" data-signin>Sign in</button>'}
    </div></header>`;
  ensureDialog();
  const setH = () => document.documentElement.style.setProperty("--hdr", host.offsetHeight + "px");
  setH(); addEventListener("resize", setH);
  return user;
}
let dlg;
function ensureDialog() {
  if (dlg) return;
  dlg = document.createElement("dialog"); dlg.className = "signin";
  dlg.innerHTML = `<button class="x-btn" type="button" aria-label="Close" data-close>×</button>
    <div class="signin-body">
      <h2>Sign in to Grove</h2>
      <p>Enter your email and we'll send you a sign-in link. No password needed.</p>
      <form id="signin-form">
        <div class="field"><label for="signin-email">Email</label><input id="signin-email" type="email" autocomplete="email" required placeholder="you@email.com"></div>
        <button class="btn" type="submit" style="width:100%">Email me a sign-in link</button>
        <p class="msg" id="signin-msg" role="status"></p>
      </form>
    </div>`;
  document.body.appendChild(dlg);
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); });
  $("#signin-form", dlg).addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#signin-email", dlg).value.trim(), msg = $("#signin-msg", dlg), btn = $("button[type=submit]", dlg);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.className = "msg err"; msg.textContent = "Enter a valid email address."; return; }
    btn.disabled = true; msg.className = "msg"; msg.textContent = "Sending…";
    try {
      const r = await sendMagicLink(email, dlg.dataset.next || location.pathname + location.search);
      if (r.demo) { msg.className = "msg ok"; msg.textContent = "Demo mode: you're signed in."; setTimeout(() => location.reload(), 600); }
      else { msg.className = "msg ok"; msg.textContent = `Check ${email} for your sign-in link. It can take a minute.`; }
    } catch (err) { msg.className = "msg err"; msg.textContent = /rate|seconds/i.test(err.message) ? "Too many tries. Wait a minute, then try again." : "We couldn't send the link. Check the email and try again."; }
    btn.disabled = false;
  });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-signin]"); if (b) { e.preventDefault(); openSignIn(b.dataset.next); } });
  onAuth(() => { if (dlg.open) location.reload(); });
}
export function openSignIn(next) { ensureDialog(); if (next) dlg.dataset.next = next; dlg.showModal(); setTimeout(() => $("#signin-email", dlg).focus(), 30); }
export async function doSignOut() { await signOut(); location.href = "index.html"; }

/* Product thumbnails, used as default campaign covers */
export const PROJECT_THUMBS = ["onnit", "apex-human", "maker", "internly", "citizenai", "chika", "movara", "paldo", "sidequest", "xentry"];
export function coverFor(q) {
  if (safeUrl(q.cover_url)) return q.cover_url;
  const slug = q.brand?.slug;
  return PROJECT_THUMBS.includes(slug) ? `assets/img/projects/${slug}.webp` : "";
}

export function ticketHTML(q, opts = {}) {
  const st = opts.status;
  const sum = rewardsSummary(q.rewards);
  const top = sum.cash ? { label: "Total rewards", value: money(sum.cash) } : topReward(q.rewards);
  const more = sum.cash && sum.items.length ? `+ ${sum.items.length} gadget prize${sum.items.length === 1 ? "" : "s"}` : "";
  const when = st === "live" ? "Ends " + fmtDate(q.end_at) : st === "soon" ? "Opens " + fmtDate(q.start_at) : "Ended " + fmtDate(q.end_at);
  const cover = coverFor(q);
  return `<a class="ticket" href="quest.html?q=${encodeURIComponent(q.slug)}" style="--brand:${esc(q.brand?.color || "#86C633")}">
    <div class="ticket-cover">
      ${cover ? `<img src="${esc(cover)}" alt="" loading="lazy">` : `<span class="cover-fallback">${esc(q.brand?.name || "")}</span>`}
      <span class="ticket-brand">${brandDot(q.brand)}${esc(q.brand?.name || "")}</span>
      <span class="status-tag ${st}">${st === "live" ? `<i class="dot"></i><span data-countdown="${esc(q.end_at)}">${esc(countdown(q.end_at))}</span> left` : st === "soon" ? esc(startsIn(q.start_at)) : "Ended"}</span>
      <div class="ticket-prize">
        <span class="stub-label">${esc(top.label)}</span>
        <span class="stub-value">${esc(top.value)}</span>
        ${more ? `<span class="stub-more">${esc(more)}</span>` : ""}
      </div>
    </div>
    <div class="ticket-main">
      <h3>${esc(q.title)}</h3>
      <p class="ticket-sum">${esc(q.summary)}</p>
      <div class="ticket-meta">
        <span>${esc(when)}</span>
        ${opts.joined ? '<span class="you">You joined</span>' : ""}
      </div>
    </div>
  </a>`;
}
