import { myProfile, saveProfile, myJoins, mySubmissions, listQuests, questStatus, myLinkStats, linkFor } from "./api.js";
import { $, esc, num, fmtDate, timeLeft, mountHeader, doSignOut, toast } from "./ui.js";

const STATUS = { pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" };
const SOCIALS = [["tiktok", "TikTok", "@yourname"], ["instagram", "Instagram", "@yourname"], ["facebook", "Facebook", "Page or profile link"], ["youtube", "YouTube", "@channel"], ["threads", "Threads", "@yourname"], ["x", "X", "@yourname"]];

async function main() {
  const user = await mountHeader();
  if (!user) {
    $("#me").innerHTML = `<div style="padding:80px 0;max-width:520px"><h1 style="font-size:2rem">My campaigns</h1><p class="muted" style="margin-top:10px">Sign in to see the campaigns you joined, your videos, and their review status.</p><button class="btn" type="button" data-signin data-next="me.html" style="margin-top:20px">Sign in</button></div>`;
    return;
  }
  const [profile, joins, subs, quests, links] = await Promise.all([myProfile(), myJoins(), mySubmissions(), listQuests(), myLinkStats().catch(() => [])]);
  const byId = new Map(quests.map((q) => [q.id, q]));
  const mine = joins.map((j) => byId.get(j.quest_id)).filter(Boolean).sort((a, b) => (questStatus(a) === "live" ? -1 : 1) - (questStatus(b) === "live" ? -1 : 1));
  const approved = subs.filter((s) => s.status === "approved" || s.status === "featured").length;
  const engagement = subs.filter((s) => s.status === "approved" || s.status === "featured").reduce((a, s) => a + (s.engagement || []).reduce((x, e) => x + ["views", "likes", "comments", "shares", "saves"].reduce((y, k) => y + (Number(e[k]) || 0), 0), 0), 0);
  $("#me").innerHTML = `
  <div class="me-grid">
    <section>
      <h1 style="font-size:clamp(1.7rem,3.5vw,2.4rem)">Hi${profile.display_name ? ", " + esc(profile.display_name) : ""}</h1>
      <p class="muted" style="margin-top:8px">${num(mine.length)} campaign${mine.length === 1 ? "" : "s"} joined · ${num(approved)} approved video${approved === 1 ? "" : "s"} · ${num(engagement)} total engagement</p>
      <div class="mine" style="margin-top:24px">
        ${mine.length ? mine.map((q) => {
          const s = subs.filter((x) => x.quest_id === q.id);
          const st = questStatus(q);
          return `<article class="mine-q" style="--brand:${esc(q.brand?.color || "#86C633")}">
            <header><span><a href="quest.html?q=${encodeURIComponent(q.slug)}">${esc(q.title)}</a><br><span class="faint small">${esc(q.brand?.name || "")} · ${st === "live" ? esc(timeLeft(q.end_at)) : st === "soon" ? "Opens " + esc(fmtDate(q.start_at)) : "Ended"}</span></span>
              ${st === "live" ? `<a class="btn btn-sm" href="quest.html?q=${encodeURIComponent(q.slug)}#submit">Submit a video</a>` : ""}</header>
            ${(() => { const l = links.find((x) => x.quest_id === q.id); return l ? `<div class="mine-sub"><span class="small"><span class="faint">Your link</span><br><a href="${esc(linkFor(l.ref_code))}" target="_blank" rel="noopener">${esc(linkFor(l.ref_code).replace(/^https?:\/\//, ""))}</a></span><span class="small">${num(l.clicks)} opens</span><span class="small"><b>${num(l.signups)}</b> sign-ups</span></div>` : ""; })()}
            ${s.length ? s.map((v) => `<div class="mine-sub"><span><b>${esc(v.title)}</b><br><span class="faint small">Sent ${esc(fmtDate(v.created_at))}${v.status === "rejected" && v.admin_note ? " · " + esc(v.admin_note) : ""}</span></span>
              <span class="small">${(v.engagement || []).length ? num(v.engagement.reduce((x, e) => x + ["views", "likes", "comments", "shares", "saves"].reduce((y, k) => y + (Number(e[k]) || 0), 0), 0)) + " engagement" : ""}</span>
              <span class="pill ${esc(v.status)}">${STATUS[v.status]}</span></div>`).join("") : '<div class="mine-sub"><span class="muted small">No videos submitted yet.</span></div>'}
          </article>`;
        }).join("") : `<div class="empty">You haven't joined a campaign yet.<br><a class="btn btn-sm" href="index.html#quests">Browse campaigns</a></div>`}
      </div>
    </section>
    <aside class="form-card">
      <h2 style="font-size:1.2rem">Your creator profile</h2>
      <p class="muted small" style="margin:6px 0 18px">Your display name shows on leaderboards. Your socials help the team review your videos.</p>
      <form id="profile-form">
        <div class="field"><label for="p-name">Display name</label><input id="p-name" name="display_name" maxlength="60" value="${esc(profile.display_name || "")}" required><span class="hint">Shown publicly, e.g. "Juana D."</span></div>
        <div class="field"><label for="p-handle">Creator handle</label><input id="p-handle" name="handle" maxlength="31" value="${esc(profile.handle || "")}" placeholder="yourname"><span class="hint">Letters, numbers, dots, underscores.</span></div>
        ${SOCIALS.map(([k, l, ph]) => `<div class="field"><label for="p-${k}">${l}</label><input id="p-${k}" name="${k}" value="${esc(profile[k] || "")}" placeholder="${ph}"></div>`).join("")}
        <div class="field"><label for="p-city">City</label><input id="p-city" name="city" maxlength="60" value="${esc(profile.city || "")}"></div>
        <p class="faint small" style="margin-bottom:14px">Signed in as ${esc(profile.email)}</p>
        <button class="btn" type="submit">Save profile</button>
        <button class="btn btn-ghost" type="button" id="signout" style="margin-left:6px">Sign out</button>
        <p class="msg" id="p-msg" role="status"></p>
      </form>
    </aside>
  </div>`;
  $("#signout").addEventListener("click", doSignOut);
  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries()), msg = $("#p-msg");
    if (fd.handle && !/^@?[a-zA-Z0-9_.]{2,30}$/.test(fd.handle)) { msg.className = "msg err"; msg.textContent = "Handles use 2 to 30 letters, numbers, dots, or underscores."; return; }
    try { await saveProfile(fd); msg.className = "msg ok"; msg.textContent = "Profile saved."; toast("Profile saved"); }
    catch (err) { msg.className = "msg err"; msg.textContent = /handle/.test(err.message) ? "That handle is taken. Try another." : "Couldn't save. Try again."; }
  });
}
main();
