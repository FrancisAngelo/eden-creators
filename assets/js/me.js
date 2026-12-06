import { myProfile, saveProfile, myJoins, mySubmissions, listQuests, questStatus, myLinkStats, myLinkPlatforms, linkFor, PLATFORMS } from "./api.js";
import { barList, lineChart, compactNum, PLATFORM_COLORS } from "./charts.js";
import { $, esc, num, fmtDate, timeLeft, mountHeader, doSignOut, toast } from "./ui.js";

const STATUS = { pending: "In review", approved: "Approved", featured: "Featured", rejected: "Not approved" };
const SOCIALS = [["tiktok", "TikTok", "@yourname"], ["instagram", "Instagram", "@yourname"], ["facebook", "Facebook", "Page or profile link"], ["youtube", "YouTube", "@channel"], ["threads", "Threads", "@yourname"], ["x", "X", "@yourname"]];

async function main() {
  const user = await mountHeader();
  if (!user) {
    $("#me").innerHTML = `<div style="padding:80px 0;max-width:520px"><h1 style="font-size:2rem">My campaigns</h1><p class="muted" style="margin-top:10px">Sign in to see the campaigns you joined, your videos, and their review status.</p><button class="btn" type="button" data-signin data-next="me.html" style="margin-top:20px">Sign in</button></div>`;
    return;
  }
  const [profile, joins, subs, quests, links, linkPf] = await Promise.all([myProfile(), myJoins(), mySubmissions(), listQuests(), myLinkStats().catch(() => []), myLinkPlatforms().catch(() => [])]);
  const byId = new Map(quests.map((q) => [q.id, q]));
  const mine = joins.map((j) => byId.get(j.quest_id)).filter(Boolean).sort((a, b) => (questStatus(a) === "live" ? -1 : 1) - (questStatus(b) === "live" ? -1 : 1));
  const approved = subs.filter((s) => s.status === "approved" || s.status === "featured").length;
  const engagement = subs.filter((s) => s.status === "approved" || s.status === "featured").reduce((a, s) => a + (s.engagement || []).reduce((x, e) => x + ["views", "likes", "comments", "shares", "saves"].reduce((y, k) => y + (Number(e[k]) || 0), 0), 0), 0);
  $("#me").innerHTML = `
  <div class="me-grid">
    <section>
      <h1 style="font-size:clamp(1.7rem,3.5vw,2.4rem)">Hi${profile.display_name ? ", " + esc(profile.display_name) : ""}</h1>
      <p class="muted" style="margin-top:8px">${num(mine.length)} campaign${mine.length === 1 ? "" : "s"} joined · ${num(approved)} approved video${approved === 1 ? "" : "s"} · ${num(engagement)} total engagement</p>
      <div id="strengths"></div>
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
  renderStrengths(subs, linkPf);
  $("#signout").addEventListener("click", doSignOut);
  $("#profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries()), msg = $("#p-msg");
    if (fd.handle && !/^@?[a-zA-Z0-9_.]{2,30}$/.test(fd.handle)) { msg.className = "msg err"; msg.textContent = "Handles use 2 to 30 letters, numbers, dots, or underscores."; return; }
    try { await saveProfile(fd); msg.className = "msg ok"; msg.textContent = "Profile saved."; toast("Profile saved"); }
    catch (err) { msg.className = "msg err"; msg.textContent = /handle/.test(err.message) ? "That handle is taken. Try another." : "Couldn't save. Try again."; }
  });
}

/* Where this creator is strong: engagement and sign-ups by platform, and over time */
const M = ["views", "likes", "comments", "shares", "saves"];
const latestByPlatform = (list) => { const m = new Map(); (list || []).forEach((e) => { const c = m.get(e.platform); if (!c || new Date(e.checked_at || 0) >= new Date(c.checked_at || 0)) m.set(e.platform, e); }); return [...m.values()]; };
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
    <h2 id="st-title" style="font-size:1.25rem;margin:28px 0 6px">Where you're strong</h2>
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
