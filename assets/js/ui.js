// Shared UI helpers: header, sign-in dialog, formatting
import { noteVisit, DEMO, getUser, sendMagicLink, signOut, onAuth, isAdmin, rewardsSummary, emailSignIn, emailSignUp, sendPasswordReset, updatePassword, onPasswordRecovery } from "./api.js?v=s2";
import { CURRENCY, TIMEZONE } from "./config.js?v=s2";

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
  return b.logo_url && safeMedia(b.logo_url) ? `<span class="brand-dot"><img src="${esc(b.logo_url)}" alt="${esc(b.name || "")} logo"></span>` : `<span class="brand-dot">${esc(initials(b.name).slice(0, 1))}</span>`;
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
  noteVisit();
  const host = $("#topbar");
  const user = await getUser();
  const admin = user ? await isAdmin() : false;
  host.innerHTML = `
    ${DEMO ? '<div class="demo-bar">Demo mode: sample data, saved only in this browser. Connect Supabase to go live.</div>' : ""}
    <header class="topbar"><div class="wrap">
      <a class="logo" href="index.html" aria-label="Grove Creators home"><img class="logo-mark" src="assets/img/logo.svg" alt="" width="34" height="34"><span class="logo-word">grove<span class="logo-sub">creators</span></span></a>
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
  // say clearly that sign-in worked (on some pages only the header changes)
  try { const h = sessionStorage.getItem("grove_hello"); if (h && user) { sessionStorage.removeItem("grove_hello"); setTimeout(() => toast(h === "new" ? "Welcome to Grove Creators! Your account is ready." : "You're signed in."), 300); } } catch (e) {}
  return user;
}
/* If a page is still "Loading…" after a while (slow connection or a blocked script), say so and offer a retry */
setTimeout(() => {
  const stuck = [...document.querySelectorAll("main .empty, main .muted, main p, main div")].filter((el) => !el.children.length && /^Loading/i.test(el.textContent.trim()));
  if (!stuck.length) return;
  stuck.forEach((el) => { el.innerHTML = `This is taking too long. Check your connection, then <button type="button" class="linkish" data-retry>try again</button>.`; });
  document.querySelectorAll("[data-retry]").forEach((b) => (b.onclick = () => location.reload()));
}, 15000);
let dlg;
const MODES = {
  signin: { h: "Sign in to Grove Creators", p: "Welcome back. Sign in with your email and password.", btn: "Sign in", pw: true },
  signup: { h: "Create your Grove Creators account", p: "Free, and no follower minimum. Use an email you check: we send campaign updates there.", btn: "Create account", pw: true },
  forgot: { h: "Reset your password", p: "Enter your email and we'll send you a link to set a new password.", btn: "Send reset link", pw: false },
  link: { h: "Sign in with an email link", p: "We'll email you a link that signs you in. No password needed.", btn: "Email me a sign-in link", pw: false },
  reset: { h: "Set a new password", p: "Choose a new password for your Grove Creators account.", btn: "Save new password", pw: true, noEmail: true },
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAIL_HOSTS = ["gmail.com", "yahoo.com", "yahoo.com.ph", "outlook.com", "hotmail.com", "icloud.com", "ymail.com", "live.com", "proton.me", "protonmail.com", "aol.com", "msn.com"];
const TLD_OK = /^(com|net|org|edu|gov|ph|io|ai|co|me|app|dev|info|biz|xyz|us|uk|ca|au|sg|jp|kr|cn|de|fr|es|it|nl|in|id|my|th|vn|tw|hk|nz|team|tech|online|site|store|email|asia)$/;
/* Returns an error message for an email that looks mistyped, or "" if it looks fine. */
function emailProblem(email) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e)) return "Enter a valid email address, like you@gmail.com.";
  const dom = e.split("@")[1], parts = dom.split("."), tld = parts[parts.length - 1], label = parts[0];
  const TYPO = { gmial: "gmail.com", gamil: "gmail.com", gmai: "gmail.com", gmal: "gmail.com", gnail: "gmail.com", gmaill: "gmail.com", yaho: "yahoo.com", yahooo: "yahoo.com", hotmial: "hotmail.com", hotmal: "hotmail.com", outlok: "outlook.com", iclod: "icloud.com" };
  if (TYPO[label]) return `Check your email. Did you mean ${e.split("@")[0]}@${TYPO[label]}?`;
  const known = MAIL_HOSTS.find((h) => h.split(".")[0] === label);
  if (known && !MAIL_HOSTS.includes(dom)) return `Check your email. Did you mean ${e.split("@")[0]}@${known}?`;
  if (/(.)\1\1/.test(tld) || !TLD_OK.test(tld) && tld.length > 4) return `Check the end of your email ("${"." + tld}"). It doesn't look right.`;
  return "";
}
function renderDialog(mode) {
  const m = MODES[mode]; dlg.dataset.mode = mode;
  const email = $("#signin-email", dlg)?.value || "";
  const alt = {
    signin: `<p class="signin-alt"><button type="button" class="linkish" data-mode="forgot">Forgot password?</button></p>
      <p class="signin-alt">New to Grove Creators? <button type="button" class="linkish" data-mode="signup">Create an account</button></p>
      <p class="signin-alt faint">Or <button type="button" class="linkish" data-mode="link">email me a sign-in link</button> instead.</p>`,
    signup: `<p class="signin-alt">Already have an account? <button type="button" class="linkish" data-mode="signin">Sign in</button></p>`,
    forgot: `<p class="signin-alt"><button type="button" class="linkish" data-mode="signin">Back to sign in</button></p>`,
    link: `<p class="signin-alt"><button type="button" class="linkish" data-mode="signin">Sign in with a password</button></p>`,
    reset: "",
  }[mode];
  $(".signin-body", dlg).innerHTML = `<h2>${m.h}</h2><p>${m.p}</p>
    <form id="signin-form" novalidate>
      ${m.noEmail ? "" : `<div class="field"><label for="signin-email">Email</label><input id="signin-email" type="email" autocomplete="email" required placeholder="you@email.com" value="${esc(email)}"></div>`}
      ${m.pw ? `<div class="field"><label for="signin-pw">${mode === "reset" ? "New password" : "Password"}</label><div class="pw-wrap"><input id="signin-pw" type="password" autocomplete="${mode === "signin" ? "current-password" : "new-password"}" required minlength="8" aria-describedby="pw-hint" placeholder="${mode === "signin" ? "Your password" : "8+ characters, letters and a number"}"><button type="button" class="pw-toggle" aria-label="Show password">Show</button></div></div>` : ""}
      ${mode === "signup" || mode === "reset" ? `<p class="pw-hint" id="pw-hint">Use at least 8 characters, with letters and at least one number.</p>` : ""}
      ${mode === "signup" || mode === "reset" ? `<div class="field"><label for="signin-pw2">Confirm password</label><input id="signin-pw2" type="password" autocomplete="new-password" required placeholder="Type it again"></div>` : ""}
      ${mode === "signup" ? `<label class="consent"><input type="checkbox" id="signin-consent" required><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms and payout rules</a> and the <a href="privacy.html" target="_blank" rel="noopener">Privacy policy</a>, and I'm 18 or older or have my parent's or guardian's permission.</span></label>` : ""}
      <button class="btn" type="submit" style="width:100%">${m.btn}</button>
      <p class="msg" id="signin-msg" role="status"></p>
    </form>${alt}`;
  $$("[data-mode]", dlg).forEach((b) => (b.onclick = () => { renderDialog(b.dataset.mode); focusFirst(); }));
  const tg = $(".pw-toggle", dlg); if (tg) tg.onclick = () => { const i = $("#signin-pw", dlg), show = i.type === "password"; i.type = show ? "text" : "password"; const i2 = $("#signin-pw2", dlg); if (i2) i2.type = i.type; tg.textContent = show ? "Hide" : "Show"; tg.setAttribute("aria-label", show ? "Hide password" : "Show password"); };
  $("#signin-form", dlg).onsubmit = onAuthSubmit;
}
function storageOk() { try { const k = "__grove_t"; localStorage.setItem(k, "1"); localStorage.removeItem(k); return true; } catch (e) { return false; } }
function focusFirst() { setTimeout(() => { const i = $("#signin-email", dlg)?.value ? $("#signin-pw", dlg) : $("#signin-email", dlg) || $("#signin-pw", dlg); i?.focus(); }, 30); }
async function onAuthSubmit(e) {
  e.preventDefault();
  const mode = dlg.dataset.mode, m = MODES[mode];
  const email = ($("#signin-email", dlg)?.value || "").trim(), pw = $("#signin-pw", dlg)?.value || "";
  const msg = $("#signin-msg", dlg), btn = $("button[type=submit]", dlg);
  const say = (t, cls = "") => { msg.className = "msg " + cls; msg.textContent = t; };
  if (!m.noEmail) { const bad = emailProblem(email); if (bad) return say(bad, "err"); }
  if (m.pw && mode !== "signin") {
    if (pw.length < 8 || !/[a-z]/i.test(pw) || !/\d/.test(pw)) return say("Use at least 8 characters, with at least one letter and one number.", "err");
    if (pw !== ($("#signin-pw2", dlg)?.value || "")) return say("The two passwords don't match.", "err");
  }
  if (mode === "signup" && !$("#signin-consent", dlg)?.checked) return say("Tick the box to agree to the Terms and Privacy policy.", "err");
  if (m.pw && !pw) return say("Enter your password.", "err");
  const next = dlg.dataset.next || location.pathname + location.search;
  if (!storageOk()) return say("This browser is blocking sign-in (private mode or an in-app browser like Messenger or Instagram). Open grovecreators.vercel.app in Chrome or Safari and try again.", "err");
  btn.disabled = true; say("One moment…");
  try {
    if (mode === "signin") { const r = await emailSignIn(email, pw); say(r.demo ? "Demo mode: you're signed in." : "Signed in.", "ok"); try { sessionStorage.setItem("grove_hello", "in"); } catch (e) {} setTimeout(() => (location.href = next), 300); return; }
    if (mode === "signup") { const r = await emailSignUp(email, pw, next); if (r.demo || !r.confirm) { say("Account created. You're signed in.", "ok"); try { sessionStorage.setItem("grove_hello", "new"); } catch (e) {} setTimeout(() => (location.href = next), 400); return; } say(`Almost there. We sent a confirmation link to ${email}. Open it to finish creating your account.`, "ok"); }
    if (mode === "forgot") { await sendPasswordReset(email); say(`If there's an account for ${email}, a reset link is on its way.`, "ok"); }
    if (mode === "link") { const r = await sendMagicLink(email, next); if (r.demo) { say("Demo mode: you're signed in.", "ok"); setTimeout(() => location.reload(), 600); return; } say(`Check ${email} for your sign-in link. It can take a minute.`, "ok"); }
    if (mode === "reset") { await updatePassword(pw); say("Password saved. You're signed in.", "ok"); setTimeout(() => { dlg.close(); location.href = "index.html"; }, 700); return; }
  } catch (err) { say(err.message || "Something went wrong. Try again.", "err"); }
  btn.disabled = false;
}
function ensureDialog() {
  if (dlg) return;
  dlg = document.createElement("dialog"); dlg.className = "signin";
  dlg.innerHTML = `<button class="x-btn" type="button" aria-label="Close" data-close>×</button><div class="signin-body"></div>`;
  document.body.appendChild(dlg);
  renderDialog("signin");
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); });
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-signin]"); if (b) { e.preventDefault(); openSignIn(b.dataset.next); } });
  onAuth(() => { if (dlg.open && dlg.dataset.mode !== "reset" && dlg.dataset.mode !== "signin" && dlg.dataset.mode !== "signup") location.reload(); });
  const showReset = () => { if (dlg.dataset.mode === "reset" && dlg.open) return; renderDialog("reset"); if (!dlg.open) dlg.showModal(); focusFirst(); };
  onPasswordRecovery(showReset);
  if (new URLSearchParams(location.search).get("reset") === "1") {
    history.replaceState(null, "", location.pathname + location.hash.replace(/^#.*type=recovery.*$/, ""));
    getUser().then((u) => { if (u) showReset(); });
  }
}
export function openSignIn(next, mode = "signin") { ensureDialog(); if (next) dlg.dataset.next = next; renderDialog(mode); dlg.showModal(); focusFirst(); }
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
      ${cover ? `<img src="${esc(cover)}" alt="${esc((q.brand?.name || "") + " campaign")}" loading="lazy">` : `<span class="cover-fallback">${esc(q.brand?.name || "")}</span>`}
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
