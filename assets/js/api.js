// Data layer: Supabase when configured, otherwise an in-browser demo with sample data.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=s2";

export const DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
export const PLATFORMS = [
  ["tiktok", "TikTok"], ["instagram", "Instagram"], ["facebook", "Facebook"],
  ["youtube", "YouTube"], ["threads", "Threads"], ["x", "X"],
];
const METRICS = ["views", "likes", "comments", "shares", "saves"];

let sbP = null;
// supabase-js is served from our own site (assets/vendor), so no third-party script runs with a creator's session
function client() {
  if (!sbP) sbP = (async () => {
    if (!window.supabase?.createClient) await new Promise((ok, fail) => { const t = document.createElement("script"); t.src = "/assets/vendor/supabase-2.45.4.js?v=s2"; t.onload = ok; t.onerror = () => { sbP = null; fail(new Error("Couldn't load sign-in. Refresh to try again.")); }; document.head.appendChild(t); });
    return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
  })();
  return sbP;
}
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

/* ======================================================================
   Demo store
   ====================================================================== */
const DEMO_KEY = "grove_demo_v1";
const day = 86400000;
function seed() {
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const brands = [
    { id: "b-onnit", slug: "onnit", name: "Onnit", tagline: "Your AI assistant on WhatsApp and Telegram", url: "https://onnit.ai/", color: "#E5620F", active: true, sort: 10 },
    { id: "b-apex", slug: "apex-human", name: "Apex Human", tagline: "Practical AI training for people and teams", url: "https://www.apexhuman.ai/", color: "#2F5BEA", active: true, sort: 20 },
    { id: "b-maker", slug: "maker", name: "Maker", tagline: "One request, one finished deliverable", url: "https://www.makeragent.ai/", color: "#5B6B85", active: true, sort: 30 },
    { id: "b-internly", slug: "internly", name: "Internly", tagline: "Find your first internship", url: "https://internly.io/", color: "#7C3AED", active: true, sort: 40 },
    { id: "b-paldo", slug: "paldo", name: "Paldo", tagline: "Scan receipts, earn points, win prizes", url: "https://www.paldo.to/", color: "#16A34A", active: false, sort: 80 },
  ];
  const q = (o) => ({ published: true, hashtags: [], platforms: ["tiktok", "instagram", "facebook"], max_videos_per_creator: 10, brief_url: "", cover_url: "", rules: "", brief: "", created_at: iso(now), ...o });
  const quests = [
    q({ id: "q1", slug: "onnit-handles-my-day", brand_id: "b-onnit", title: "Show Onnit running your day",
      summary: "Film a real day where Onnit reminds, books, and replies for you on WhatsApp or Telegram.",
      brief: "Pick one busy day and let Onnit take over the small stuff: reminders, quick replies, a price check.\n\nShow your real chat on screen. Keep it 30 to 60 seconds, in Taglish or English, and end with \"Try Onnit for free. Link in bio.\"",
      rules: "Show your real Onnit chat on screen\nOnly show features you tried yourself\nTag @onnit.ai and use #OnnitCreator\nPut your Onnit referral link in your bio\nKeep the video public until winners are announced",
      hashtags: ["#OnnitCreator", "#OnnitPH"], start_at: iso(now - 3 * day), end_at: iso(now + 24 * day),
      details: { cta_label: "Start with Onnit", cta_url: "https://onnit.ai/",
        perks: ["150,000 free Onnit credits to try every feature", "10% commission on eligible payments from your referrals, for 1 year", "Paid ad boosts for top-performing content", "Content briefs and ideas from the Onnit team"],
        caps: ["Compare prices: Look up marketplace prices and find where to get the best deal", "Reminders and routines: One-time or repeating reminders and daily briefings", "Understand voice notes and photos: Send a voice note or a photo of a sign, menu, or label", "Research anything: Search the web, read pages, and find trends", "Create images: Draw pictures from a description, like thumbnails or post ideas", "Talk in your language: English, Tagalog, Taglish, and more"],
        steps: ["Activate your Onnit: Open onnit.ai and start a chat on Telegram or WhatsApp", "Get your referral link: Type /ugc in your Onnit chat, then add the link to your bio", "Join this campaign: Tap Join so your videos count here", "Post your video: Post on Facebook, Instagram, Threads, or TikTok and tag @onnit.ai", "Submit it here: Send your post links in the Submit tab within 48 hours"],
        rules_video: ["30 to 60 seconds, in Taglish or English", "Kwento-style, not salesy", "Shows a real screen recording of your Onnit chat", "Subtitles on, with no typos", "Ends with \"Try Onnit for free. Link in bio\""],
        rules_not: ["Other brands on screen, or comparisons with other apps", "Claiming features Onnit doesn't have"],
        samples: ["Chair broke? Found a better one with one voice note | https://www.instagram.com/onnit.ai/", "Post-workout meal near the gym | https://www.instagram.com/onnit.ai/", "Last-minute birthday gift for Mom | https://www.instagram.com/onnit.ai/", "First time in Japan and I knew nothing | https://www.instagram.com/onnit.ai/"],
        faq: ["How do I get my referral link?\nStart Onnit at onnit.ai, then type /ugc in your Onnit chat on Telegram or WhatsApp."],
        telegram_url: "https://t.me/", whatsapp_url: "https://chat.whatsapp.com/" } }),
    q({ id: "q2", slug: "apex-human-build-with-ai", brand_id: "b-apex", title: "Build something with AI in 60 seconds",
      summary: "Show one thing you built after an Apex Human lesson: a template, an ad, a chatbot, anything real.",
      brief: "Take one Apex Human course or free lesson and build something with it.\n\nShow the before and after. Viewers should feel they could do it too.",
      rules: "Show the thing you actually built\nMention which Apex Human course or lesson you used\nNo income promises\nTag @apexhuman.ai and use #BuiltWithApex",
      hashtags: ["#BuiltWithApex"], platforms: ["tiktok", "instagram", "youtube"], start_at: iso(now - 1 * day), end_at: iso(now + 30 * day) }),
    q({ id: "q3", slug: "maker-one-request", brand_id: "b-maker", title: "One request, one finished deliverable",
      summary: "Give Maker a single request and film it delivering a finished deck, doc, or design.",
      brief: "Think of a task you'd normally spend an afternoon on. Ask Maker once and show what comes back, uncut.",
      rules: "One request only, no retakes edited in\nShow the final file\nTag @makeragent and use #MadeWithMaker",
      hashtags: ["#MadeWithMaker"], start_at: iso(now - 6 * day), end_at: iso(now + 9 * day) }),
    q({ id: "q4", slug: "internly-first-internship", brand_id: "b-internly", title: "My first internship story",
      summary: "Tell students how you found (or are finding) your first internship, and how Internly helps.",
      brief: "Share a real story: your first application, an interview, or what you wish you knew. Show Internly's listings on screen.",
      rules: "Be a student or recent graduate\nShow Internly on screen\nTag @internly.io and use #InternlyStory",
      hashtags: ["#InternlyStory"], start_at: iso(now - 2 * day), end_at: iso(now + 19 * day) }),
    q({ id: "q6", slug: "onnit-taglish-hacks", brand_id: "b-onnit", title: "3 Onnit hacks in Taglish",
      summary: "Teach three things you ask Onnit every week, in under a minute.",
      brief: "List three real requests you send Onnit (a reminder, a translation, a quick budget) and show each answer on screen.",
      rules: "Show your real Onnit chat\nThree hacks, one video\nUse #OnnitHacks",
      hashtags: ["#OnnitHacks"], start_at: iso(now - 5 * day), end_at: iso(now + 2 * day + 7 * 3600000) }),
    q({ id: "q7", slug: "apex-human-first-client", brand_id: "b-apex", title: "From lesson to first client",
      summary: "Document the first week after an Apex Human course: what you built and who you pitched.",
      brief: "Film day one to day seven. Keep it honest: what worked, what didn't, what you'd do again.",
      rules: "Real progress only\nNo income promises\nUse #ApexWeekOne",
      hashtags: ["#ApexWeekOne"], platforms: ["tiktok", "youtube", "facebook"], start_at: iso(now - 8 * day), end_at: iso(now + 13 * day) }),
    q({ id: "q8", slug: "maker-deck-speedrun", brand_id: "b-maker", title: "Deck speedrun",
      summary: "Time how fast Maker turns your rough notes into a finished pitch deck.",
      brief: "Start a timer, paste your messy notes, and show the finished deck when it lands.",
      rules: "Keep the timer on screen\nShow every slide\nUse #MakerSpeedrun",
      hashtags: ["#MakerSpeedrun"], start_at: iso(now - 2 * day), end_at: iso(now + 5 * day + 3 * 3600000) }),
    q({ id: "q9", slug: "internly-interview-tips", brand_id: "b-internly", title: "Interview tips I wish I knew",
      summary: "Share one internship interview lesson and the Internly listing that got you there.",
      brief: "One lesson, one story, one Internly listing on screen. Keep it under 45 seconds.",
      rules: "Be a student or recent graduate\nShow Internly on screen\nUse #InternlyTips",
      hashtags: ["#InternlyTips"], start_at: iso(now - 1 * day), end_at: iso(now + 27 * day) }),
    q({ id: "q10", slug: "onnit-holiday-helper", brand_id: "b-onnit", title: "Onnit as your holiday helper",
      summary: "Show Onnit planning gifts, budgets, and Noche Buena errands.",
      hashtags: ["#OnnitHoliday"], start_at: iso(now + 6 * day), end_at: iso(now + 30 * day) }),
    q({ id: "q5", slug: "onnit-pilot", brand_id: "b-onnit", title: "Onnit pilot creators", summary: "Our first round of Onnit creator videos.",
      start_at: iso(now - 60 * day), end_at: iso(now - 20 * day) }),
  ];
  const r = (quest_id, type, o) => ({ id: "r" + Math.random().toString(36).slice(2, 8), quest_id, type, title: "", description: "", amount: null, currency: "PHP", rank_from: null, rank_to: null, quantity: null, image_url: "", sort: 100, ...o });
  const rewards = [
    r("q1", "fixed_prize", { title: "1st place", amount: 2500, rank_from: 1, rank_to: 1, sort: 1 }),
    r("q1", "fixed_prize", { title: "2nd place", amount: 1500, rank_from: 2, rank_to: 2, sort: 2 }),
    r("q1", "fixed_prize", { title: "3rd place", amount: 1000, rank_from: 3, rank_to: 3, sort: 3 }),
    r("q1", "picked", { title: "Creator of the Week", amount: 500, quantity: 4, description: "The best video each week, picked by the team.", sort: 4 }),
    r("q1", "picked", { title: "Active Creator raffle", amount: 500, quantity: 6, description: "Post 3 or more approved videos to join the draw.", sort: 5 }),
    r("q1", "commission", { title: "Referral commission", amount: 10, description: "On eligible payments from people who join through your link, for 1 year.", sort: 4 }),
    r("q2", "physical", { title: "JBL Flip 6 speaker", amount: 7990, rank_from: 1, rank_to: 1, description: "For the creator with the most engagement.", sort: 1 }),
    r("q2", "bounty", { title: "Per approved video", amount: 300, quantity: 40, description: "Paid for every approved video, up to 40 videos in total.", sort: 2 }),
    r("q3", "physical", { title: "iPhone 16", amount: 52990, rank_from: 1, rank_to: 1, sort: 1 }),
    r("q3", "pool_share", { title: "Engagement pool", amount: 15000, sort: 2 }),
    r("q4", "bounty", { title: "Per approved video", amount: 200, quantity: 50, sort: 1 }),
    r("q4", "fixed_prize", { title: "Best story", amount: 3000, rank_from: 1, rank_to: 1, sort: 2 }),
    r("q6", "bounty", { title: "Per approved video", amount: 250, quantity: 60, sort: 1 }),
    r("q6", "fixed_prize", { title: "Top creator", amount: 2000, rank_from: 1, rank_to: 1, sort: 2 }),
    r("q7", "fixed_prize", { title: "Best journey", amount: 8000, rank_from: 1, rank_to: 1, sort: 1 }),
    r("q7", "pool_share", { title: "Engagement pool", amount: 12000, sort: 2 }),
    r("q8", "physical", { title: "JBL Go 4 speaker", amount: 2990, rank_from: 1, rank_to: 3, quantity: 3, sort: 1 }),
    r("q8", "bounty", { title: "Per approved video", amount: 200, quantity: 50, sort: 2 }),
    r("q9", "pool_share", { title: "Engagement pool", amount: 6000, sort: 1 }),
    r("q10", "physical", { title: "Samsung Galaxy A56", amount: 24990, rank_from: 1, rank_to: 1, sort: 1 }),
    r("q5", "fixed_prize", { title: "Top creator", amount: 3000, rank_from: 1, rank_to: 1 }),
  ];
  const people = [["u1", "Juana D.", "juanadc"], ["u2", "Paolo R.", "paolo.r"], ["u3", "Bea L.", "bealim"], ["u4", "Gab T.", "gabtan"], ["u5", "Miko R.", "mikoramos"], ["u6", "Trina G.", "trinag"]];
  const profiles = people.map(([id, display_name, handle]) => ({ id, email: handle + "@example.com", display_name, handle, tiktok: "@" + handle, instagram: "", facebook: "", youtube: "", threads: "", x: "", city: "Manila", created_at: iso(now - 9 * day) }));
  profiles.push({ id: "demo-user", email: "you@example.com", display_name: "You", handle: "you.creates", tiktok: "@you.creates", instagram: "", facebook: "", youtube: "", threads: "", x: "", city: "", created_at: iso(now) });
  const joins = [], submissions = [], engagement = [], conversions = [], clickCounts = {}, clickLog = [];
  let n = 0;
  [["q1", ["u1", "u2", "u3", "u4", "u5", "u6"]], ["q2", ["u2", "u3", "u6", "demo-user"]], ["q3", ["u1", "u4", "u5"]], ["q5", ["u1", "u2"]], ["q6", ["u3", "u5", "u6", "u2"]], ["q7", ["u4", "u1", "demo-user"]], ["q8", ["u6", "u3"]], ["q9", ["u2"]]].forEach(([qid, users]) => {
    users.forEach((uid, i) => {
      const ref_code = (qid + uid).replace(/[^a-z0-9]/g, "").slice(0, 8);
      joins.push({ quest_id: qid, user_id: uid, referral_link: "", ref_code, joined_at: iso(now - (8 - i) * day) });
      const clicks = 40 + ((n + 3) * 37) % 260;
      // spread this creator's link opens and sign-ups over the past few weeks (demo data)
      const span = Math.max(1, Math.min(28, Math.round((now - new Date(quests.find((x) => x.id === qid)?.start_at || now).getTime()) / day)));
      const at = (k, salt) => iso(now - (((k * 7919 + salt * 104729) % (span * 24)) + 0.5) * 3600000);
      // which platform each open came from (demo mix, different per creator)
      const pf = (k) => { const r = ((k * 2654435761 + n * 97) >>> 0) % 100, t = 40 + (n * 13) % 30; return r < t ? "tiktok" : r < t + 22 ? "instagram" : r < t + 32 ? "facebook" : r < t + 36 ? "threads" : r < t + 40 ? "youtube" : ""; };
      for (let c = 0; c < Math.round(clicks / 25); c++) conversions.push({ id: conversions.length + 1, ref_code, event: "signup", source: "postback", platform: pf(c * 3 + 1), created_at: at(c + n, 3) });
      for (let c = 0; c < Math.round(clicks / 140); c++) conversions.push({ id: conversions.length + 1, ref_code, event: "purchase", source: "postback", platform: pf(c * 5 + 2), created_at: at(c + n, 11) });
      clickCounts[ref_code] = clicks;
      for (let c = 0; c < clicks; c++) clickLog.push({ ref_code, platform: pf(c), at: at(c + n * 3, 7) });
      const count = 1 + (i % 3);
      for (let k = 0; k < count; k++) {
        n++;
        const status = k === 2 ? "pending" : (i === 0 && k === 0 ? "featured" : (i === 5 && k === 1 ? "rejected" : "approved"));
        const id = "s" + n;
        submissions.push({ id, quest_id: qid, user_id: uid, title: ["Morning routine with Onnit", "Price check challenge", "Booking dinner in one chat", "Before and after", "First try", "Day in my life"][(n + k) % 6],
          // spread demo videos across the campaign so far, on a mix of platforms
          ...(() => {
            const q = quests.find((x) => x.id === qid), live = Math.max(1, Math.min(26, Math.floor((now - new Date(q?.start_at || now).getTime()) / day)));
            const ago = status === "pending" ? (k * 5 + 2) * 3600000 : (((n * 37 + k * 11) % live) + 0.3) * day;
            return { posted_on: new Date(now - ago).toISOString().slice(0, 10), created_at: iso(now - ago + 3600000) };
          })(),
          tiktok: "https://www.tiktok.com/@" + uid + "/video/" + (7000 + n), instagram: n % 2 ? "https://www.instagram.com/reel/demo" + n : "",
          facebook: n % 3 === 0 ? "https://www.facebook.com/reel/" + (9000 + n) : "", threads: n % 5 === 0 ? "https://www.threads.net/@" + uid + "/post/demo" + n : "",
          youtube: n % 7 === 0 ? "https://www.youtube.com/shorts/demo" + n : "", x: "",
          status, admin_note: "", reviewed_at: null });
        if (status !== "pending" && status !== "rejected") {
          const base = 800 + ((n * 7919) % 9000), sub = submissions[submissions.length - 1];
          [["tiktok", 1], ["instagram", 0.45], ["facebook", 0.3], ["threads", 0.12], ["youtube", 0.35]].forEach(([pf, f], m) => {
            if (!sub[pf]) return; const v = Math.round(base * f);
            engagement.push({ id: n * 10 + m, submission_id: id, platform: pf, views: v, likes: Math.round(v / (9 + m)), comments: Math.round(v / 70), shares: Math.round(v / (60 + m * 20)), saves: Math.round(v / 120), note: "", source: "manual", checked_at: iso(now - day / 2) });
          });
        }
      }
    });
  });
  return { brands, quests, rewards, profiles, joins, submissions, engagement, conversions, clickCounts, clickLog, admins: [{ email: "you@example.com" }], session: null, seq: 1000 };
}
let store = null;
function db() {
  if (store) return store;
  try { const raw = localStorage.getItem(DEMO_KEY); if (raw) store = JSON.parse(raw); } catch (e) {}
  if (!store) store = seed();
  return store;
}
function save() { try { localStorage.setItem(DEMO_KEY, JSON.stringify(store)); } catch (e) {} }
export function resetDemo() { store = seed(); save(); }
const uid = () => "x" + (db().seq++).toString(36) + Math.random().toString(36).slice(2, 6);

/* ======================================================================
   Shared computations
   ====================================================================== */
export function questStatus(q, now = Date.now()) {
  const s = new Date(q.start_at).getTime(), e = new Date(q.end_at).getTime();
  return now < s ? "soon" : now > e ? "ended" : "live";
}
export const normLink = (u) => String(u || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^(www|m|vm|vt)\./, "").replace(/[?#].*$/, "").replace(/\/+$/, "");

function latestPerLink(rows) {
  const m = new Map();
  rows.forEach((e) => { const k = e.submission_id + "|" + e.platform; const p = m.get(k); if (!p || e.checked_at > p.checked_at || (e.checked_at === p.checked_at && e.id > p.id)) m.set(k, e); });
  return [...m.values()];
}
function demoLeaderboard(questId) {
  const d = db();
  const subs = d.submissions.filter((s) => s.quest_id === questId && (s.status === "approved" || s.status === "featured"));
  const latest = latestPerLink(d.engagement.filter((e) => subs.some((s) => s.id === e.submission_id)));
  const by = new Map();
  subs.forEach((s) => {
    if (!by.has(s.user_id)) by.set(s.user_id, { user_id: s.user_id, videos: 0, engagement: 0, views: 0, checked_at: null });
    const t = by.get(s.user_id); t.videos++;
    latest.filter((e) => e.submission_id === s.id).forEach((e) => {
      t.engagement += METRICS.reduce((a, k) => a + (Number(e[k]) || 0), 0); t.views += Number(e.views) || 0;
      if (!t.checked_at || e.checked_at > t.checked_at) t.checked_at = e.checked_at;
    });
  });
  d.joins.filter((j) => j.quest_id === questId).forEach((j) => {
    const n = (d.conversions || []).filter((c) => c.ref_code === j.ref_code && c.event === "signup").length;
    if (!n) return;
    if (!by.has(j.user_id)) by.set(j.user_id, { user_id: j.user_id, videos: 0, engagement: 0, views: 0, checked_at: null });
    by.get(j.user_id).signups = n;
  });
  const q = d.quests.find((x) => x.id === questId) || {};
  const score = (r) => (q.rank_by === "signups" ? r.signups || 0 : q.rank_by === "views" ? r.views || 0 : r.engagement);
  const rows = [...by.values()].sort((a, b) => score(b) - score(a));
  const total = rows.reduce((a, r) => a + r.engagement, 0);
  let rank = 0, prev = null;
  return rows.map((r, i) => {
    if (score(r) !== prev) { rank = i + 1; prev = score(r); }
    const p = d.profiles.find((x) => x.id === r.user_id) || {};
    return { quest_id: questId, creator: p.display_name || "Creator", handle: p.handle || null, videos: r.videos, engagement: r.engagement, views: r.views, checked_at: r.checked_at, rank, share: total ? r.engagement / total : 0, signups: r.signups || 0, user_id: r.user_id };
  });
}

/* Reward math used by both the public page and the admin payouts view */
export function rewardsSummary(rewards) {
  let cash = 0; const items = [];
  (rewards || []).forEach((r) => {
    const amt = Number(r.amount) || 0;
    if (r.type === "fixed_prize") cash += amt * ((r.rank_to || r.rank_from || 1) - (r.rank_from || 1) + 1);
    if (r.type === "pool_share") cash += amt;
    if ((r.type === "bounty" || r.type === "signup_bounty") && r.quantity) cash += amt * r.quantity;
    if (r.type === "picked") cash += amt * (Number(r.quantity) || 1);
    if (r.type === "physical") items.push(r.title);
  });
  return { cash, items };
}
export function payouts(rewards, board, approvedCountByUser, perCreator) {
  // returns Map(user_id or creator) -> { cash, items[] }
  const out = new Map();
  const get = (row) => { const k = row.user_id || row.creator; if (!out.has(k)) out.set(k, { cash: 0, items: [] }); return out.get(k); };
  (rewards || []).forEach((r) => {
    const amt = Number(r.amount) || 0;
    if (r.type === "fixed_prize" || r.type === "physical") {
      board.filter((b) => (b.engagement > 0 || b.signups > 0) && b.rank >= (r.rank_from || 1) && b.rank <= (r.rank_to || r.rank_from || 1)).forEach((b) => {
        if (r.type === "fixed_prize") get(b).cash += amt; else get(b).items.push(r.title);
      });
    }
    if (r.type === "pool_share") board.forEach((b) => { get(b).cash += Math.floor(amt * b.share); });
    if (r.type === "bounty" && approvedCountByUser) {
      let left = r.quantity || Infinity;
      const cap = Number(perCreator) || Infinity;
      board.forEach((b) => { const n = Math.min(approvedCountByUser.get(b.user_id || b.creator) || 0, cap, left); left -= n; get(b).cash += n * amt; });
    }
    if (r.type === "signup_bounty") {
      let left = r.quantity || Infinity;
      board.forEach((b) => { const n = Math.min(b.signups || 0, left); left -= n; if (n) get(b).cash += n * amt; });
    }
  });
  return out;
}

/* ======================================================================
   Public reads
   ====================================================================== */
export async function listBrands({ all = false } = {}) {
  if (DEMO) return db().brands.filter((b) => all || b.active).sort((a, b) => a.sort - b.sort);
  const c = await client();
  let q = c.from("brands").select("*").order("sort");
  return must(await q);
}

export async function listQuests({ includeDrafts = false } = {}) {
  if (DEMO) {
    const d = db();
    return d.quests.filter((q) => includeDrafts || q.published).map((q) => decorate(q, d));
  }
  const c = await client();
  const [quests, stats] = await Promise.all([
    must(await c.from("quests").select("*, brand:brands(*), rewards:quest_rewards(*)").order("end_at")),
    must(await c.from("quest_stats").select("*")),
  ]);
  return quests.filter((q) => includeDrafts || q.published).map((q) => ({ ...q, rewards: (q.rewards || []).sort((a, b) => a.sort - b.sort), stats: stats.find((s) => s.quest_id === q.id) || { creators: 0, videos: 0 } }));
}
function decorate(q, d) {
  return { ...q, brand: d.brands.find((b) => b.id === q.brand_id) || null, rewards: d.rewards.filter((r) => r.quest_id === q.id).sort((a, b) => a.sort - b.sort),
    stats: { creators: d.joins.filter((j) => j.quest_id === q.id).length, videos: d.submissions.filter((s) => s.quest_id === q.id && (s.status === "approved" || s.status === "featured")).length } };
}
export async function getQuest(slug) {
  const all = await listQuests({ includeDrafts: true });
  return all.find((q) => q.slug === slug) || null;
}
/* Group chat invite links: only creators who joined (and admins) can read them */
export async function questChat(questId) {
  if (DEMO) { const q = db().quests.find((x) => x.id === questId) || {}; return { telegram_url: q.details?.telegram_url || "", whatsapp_url: q.details?.whatsapp_url || "" }; }
  const c = await client();
  const r = must(await c.from("quest_chat").select("telegram_url, whatsapp_url").eq("quest_id", questId).maybeSingle());
  return r || {};
}
export async function leaderboard(questId) {
  if (DEMO) return demoLeaderboard(questId);
  const c = await client();
  return must(await c.from("quest_leaderboard").select("*").eq("quest_id", questId).order("rank").limit(100));
}
export async function publicSubmissions(questId) {
  if (DEMO) {
    const d = db();
    return d.submissions.filter((s) => s.quest_id === questId && (s.status === "approved" || s.status === "featured"))
      .map((s) => ({ ...s, featured: s.status === "featured", creator: (d.profiles.find((p) => p.id === s.user_id) || {}).display_name || "Creator" }))
      .sort((a, b) => (b.featured - a.featured) || (b.created_at > a.created_at ? 1 : -1));
  }
  const c = await client();
  return must(await c.from("public_submissions").select("*").eq("quest_id", questId).order("featured", { ascending: false }).order("created_at", { ascending: false }).limit(200));
}

/* ======================================================================
   Auth
   ====================================================================== */
export async function getUser() {
  if (DEMO) { const s = db().session; return s ? { id: s.id, email: s.email } : null; }
  const c = await client();
  const { data } = await c.auth.getSession();
  return data.session ? { id: data.session.user.id, email: data.session.user.email } : null;
}
export async function onAuth(cb) {
  if (DEMO) return;
  const c = await client();
  c.auth.onAuthStateChange((_e, session) => cb(session ? { id: session.user.id, email: session.user.email } : null));
}
export async function sendMagicLink(email, redirectPath) {
  if (DEMO) { db().session = { id: "demo-user", email: "you@example.com" }; save(); return { demo: true }; }
  const c = await client();
  const redirect = new URL(redirectPath || location.pathname + location.search, location.origin).href;
  const src = firstSource();
  must(await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, ...(src ? { data: { utm_source: src.source, utm_medium: src.medium, utm_campaign: src.campaign } } : {}) } }));
  return { demo: false };
}
// Creator email + password
const authMsg = (m) => /invalid login/i.test(m) ? "Wrong email or password." : /not confirmed/i.test(m) ? "Confirm your email first. Check your inbox for the link we sent." : /already registered|already been registered/i.test(m) ? "There's already an account with this email. Sign in instead." : /rate|seconds/i.test(m) ? "Too many tries. Wait a minute, then try again." : /password/i.test(m) && /least|short|weak/i.test(m) ? "Use a password with at least 8 characters." : m;
export async function emailSignIn(email, password) {
  if (DEMO) { db().session = { id: "demo-user", email: "you@example.com" }; save(); return { demo: true }; }
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(authMsg(error.message));
  return {};
}
/* Where a visitor came from: the first UTM link they used (kept 30 days in their browser) */
export function visitorId() {
  try { let v = localStorage.getItem("ec_v"); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("ec_v", v); } return v; } catch (e) { return ""; }
}
export function firstSource() {
  try { const s = JSON.parse(localStorage.getItem("grove_src") || "null"); return s && Date.now() - s.at < 30 * 86400000 ? s : null; } catch (e) { return null; }
}
export async function noteVisit() {
  const q = new URLSearchParams(location.search), src = (q.get("utm_source") || "").trim();
  if (!src) return;
  const hit = { source: src.toLowerCase().slice(0, 60), medium: (q.get("utm_medium") || "").toLowerCase().slice(0, 60), campaign: (q.get("utm_campaign") || "").toLowerCase().slice(0, 80), at: Date.now() };
  try { if (!firstSource()) localStorage.setItem("grove_src", JSON.stringify(hit)); } catch (e) {}
  if (DEMO) return;
  try { const c = await client(); await c.rpc("track_visit", { p_source: hit.source, p_medium: hit.medium, p_campaign: hit.campaign, p_visitor: visitorId(), p_page: location.pathname + (q.get("q") ? "?q=" + q.get("q") : "") }); } catch (e) {}
}
export async function emailSignUp(email, password, redirectPath) {
  if (DEMO) { db().session = { id: "demo-user", email: "you@example.com" }; save(); return { demo: true }; }
  const c = await client();
  const redirect = new URL(redirectPath || location.pathname + location.search, location.origin).href;
  const { data, error } = await c.auth.signUp({ email, password, options: { emailRedirectTo: redirect, data: { terms_accepted_at: new Date().toISOString(), terms_version: "2026-12-07", ...(firstSource() ? { utm_source: firstSource().source, utm_medium: firstSource().medium, utm_campaign: firstSource().campaign } : {}) } } });
  if (error) throw new Error(authMsg(error.message));
  if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length) throw new Error(authMsg("already registered"));
  return { confirm: !data.session };
}
export async function sendPasswordReset(email) {
  if (DEMO) return { demo: true };
  const c = await client();
  const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: new URL("index.html?reset=1", location.origin).href });
  if (error) throw new Error(authMsg(error.message));
  return {};
}
export async function updatePassword(password) {
  if (DEMO) return;
  const c = await client();
  const { error } = await c.auth.updateUser({ password });
  if (error) throw new Error(authMsg(error.message));
}
export async function onPasswordRecovery(cb) {
  if (DEMO) return;
  const c = await client();
  c.auth.onAuthStateChange((e) => { if (e === "PASSWORD_RECOVERY") cb(); });
}
// Admin page login: full email + password only
export async function signInWithPassword(user, password) {
  const email = String(user || "").trim().toLowerCase();
  if (!email.includes("@")) throw new Error("Enter your full team email address.");
  if (DEMO) { db().session = { id: "demo-user", email: "you@example.com" }; save(); return; }
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid/i.test(error.message) ? "Wrong email or password." : /rate|seconds/i.test(error.message) ? "Too many tries. Wait a minute, then try again." : error.message);
}
export async function signOut() {
  if (DEMO) { db().session = null; save(); return; }
  const c = await client(); await c.auth.signOut();
}
/* Admin two-step login (authenticator app codes) */
export async function adminListed() {
  if (DEMO) return isAdmin();
  const c = await client();
  const { data, error } = await c.rpc("admin_listed");
  return !error && data === true;
}
export async function mfaState() {
  if (DEMO) return { level: "aal2" };
  const c = await client();
  const { data: aal } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  const { data: f } = await c.auth.mfa.listFactors();
  const all = (f?.all || []).filter((x) => x.factor_type === "totp");
  return { level: aal?.currentLevel, verified: all.filter((x) => x.status === "verified"), unverified: all.filter((x) => x.status !== "verified") };
}
export async function mfaEnroll() {
  const c = await client();
  const st = await mfaState();
  for (const x of st.unverified || []) await c.auth.mfa.unenroll({ factorId: x.id });
  const { data, error } = await c.auth.mfa.enroll({ factorType: "totp", friendlyName: "Grove Creators admin " + new Date().toISOString().slice(0, 16) });
  if (error) throw new Error(error.message);
  // the QR comes as an unencoded SVG data URL; encode it so characters like "#" can't break the image
  let qr = data.totp.qr_code || "";
  const m = qr.match(/^data:image\/svg\+xml(;[^,]*)?,(.*)$/s);
  if (m && !/base64/.test(m[1] || "")) { const svg = m[2].startsWith("%3C") ? decodeURIComponent(m[2]) : m[2]; qr = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }
  return { factorId: data.id, qr, secret: data.totp.secret };
}
export async function mfaVerify(factorId, code) {
  const c = await client();
  const { error } = await c.auth.mfa.challengeAndVerify({ factorId, code: String(code).replace(/\s+/g, "") });
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? "That code didn't work. Check your authenticator app and try the newest code." : error.message);
}
export async function isAdmin() {
  if (DEMO) { const s = db().session; return !!s && db().admins.some((a) => a.email === s.email); }
  const c = await client();
  const { data, error } = await c.rpc("is_admin");
  return !error && data === true;
}

/* ======================================================================
   Creator actions
   ====================================================================== */
export async function myProfile() {
  const u = await getUser(); if (!u) return null;
  if (DEMO) return { ...db().profiles.find((p) => p.id === u.id), email: u.email };
  const c = await client();
  const p = must(await c.from("profiles").select("*").eq("id", u.id).maybeSingle());
  return { ...(p || { id: u.id }), email: u.email };
}
export async function saveProfile(fields) {
  const u = await getUser(); if (!u) throw new Error("Sign in first.");
  const clean = {};
  ["display_name", "handle", "tiktok", "instagram", "facebook", "youtube", "threads", "x"].forEach((k) => { if (k in fields) clean[k] = String(fields[k] || "").trim() || (k === "display_name" ? "" : null); });
  if (clean.handle) clean.handle = clean.handle.replace(/^@/, "").toLowerCase();
  if (DEMO) {
    const p = db().profiles.find((x) => x.id === u.id);
    const changed = SOCIAL_KEYS.some((k) => k in clean && (clean[k] || null) !== (p[k] || null));
    if (changed && socialsLockedUntil(p)) throw new Error("socials_cooldown");
    if (changed) clean.socials_updated_at = new Date().toISOString();
    Object.assign(p, clean); save(); return;
  }
  const c = await client();
  clean.updated_at = new Date().toISOString();
  const res = await c.from("profiles").update(clean).eq("id", u.id);
  if (res.error && /socials_cooldown/.test(res.error.message)) throw new Error("socials_cooldown");
  must(res);
}
export async function myJoins() {
  const u = await getUser(); if (!u) return [];
  if (DEMO) return db().joins.filter((j) => j.user_id === u.id);
  const c = await client();
  return must(await c.from("quest_joins").select("*").eq("user_id", u.id));
}
/* A creator can join campaigns once they have a name and at least one social account, so we can match their posts. */
export const SOCIAL_COOLDOWN_DAYS = 7;
const SOCIAL_KEYS = ["tiktok", "instagram", "facebook", "youtube", "threads", "x"];
/* Social accounts can change once every 7 days, so videos stay matched to the right creator. Returns the date they unlock, or null. */
export function socialsLockedUntil(p) {
  if (!p?.socials_updated_at || !SOCIAL_KEYS.some((k) => String(p[k] || "").trim())) return null;
  const t = new Date(p.socials_updated_at).getTime() + SOCIAL_COOLDOWN_DAYS * 86400000;
  return t > Date.now() ? new Date(t) : null;
}
export const SOCIALS = [["tiktok", "TikTok"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["threads", "Threads"], ["youtube", "YouTube"], ["x", "X"]];
export const profileComplete = (p) => !!(p && String(p.display_name || "").trim() && SOCIALS.some(([k]) => String(p[k] || "").trim()));
/* "@Juana.Cruz", "tiktok.com/@juana.cruz", "https://www.instagram.com/juana.cruz/" -> "juana.cruz" */
export const normHandle = (h) => { let s = String(h || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (s.includes("/")) { const parts = s.split("/").filter(Boolean); const at = parts.find((x) => x.startsWith("@")); s = at || (parts.length > 1 ? parts[1] : parts[0]); }
  return s.replace(/^@/, ""); };
export async function joinQuest(questId, referral) {
  const u = await getUser(); if (!u) throw new Error("Sign in first.");
  if (!profileComplete(await myProfile())) throw new Error("Set up your profile first: your name and at least one social account.");
  if (DEMO) {
    const d = db(), q = d.quests.find((x) => x.id === questId);
    if (!q || questStatus(q) === "ended") throw new Error("This campaign isn't open.");
    if (!d.joins.some((j) => j.quest_id === questId && j.user_id === u.id)) d.joins.push({ quest_id: questId, user_id: u.id, referral_link: referral || "", ref_code: Math.random().toString(36).slice(2, 10), joined_at: new Date().toISOString() });
    save(); return;
  }
  const c = await client();
  const { error } = await c.from("quest_joins").insert({ quest_id: questId, referral_link: referral || null });
  if (error && !/duplicate key/.test(error.message)) throw new Error(error.message);
}
/* Creator links: <site>/r/<code> counts a click, then sends people to the product */
export const linkFor = (code, platform) => `${location.origin}/r/${code}${platform ? `?p=${platform}` : ""}`;
const PLATFORM_KEYS = ["tiktok", "instagram", "facebook", "youtube", "threads", "x"];
const utmFor = (url, code, slug, platform) => url + (url.includes("?") ? "&" : "?") + `ref=${code}&utm_source=${PLATFORM_KEYS.includes(platform) ? platform : "grove"}&utm_medium=creator&utm_campaign=${slug}&utm_content=${code}`;
export async function trackClick(code, visitor, platform) {
  platform = PLATFORM_KEYS.includes(platform) ? platform : "";
  if (DEMO) {
    const d = db(), j = d.joins.find((x) => x.ref_code === code); if (!j) return null;
    d.clickCounts[code] = (d.clickCounts[code] || 0) + 1; (d.clickLog = d.clickLog || []).push({ ref_code: code, platform, at: new Date().toISOString() }); save();
    const q = d.quests.find((x) => x.id === j.quest_id), b = d.brands.find((x) => x.id === q?.brand_id);
    const url = q?.destination_url || b?.url; if (!url) return null;
    return utmFor(url, code, q.slug, platform);
  }
  const c = await client();
  const { data, error } = await c.rpc("track_click", { p_code: code, p_visitor: visitor || "", p_platform: platform });
  if (error) throw error; return data;
}
export async function myLinkStats() {
  const u = await getUser(); if (!u) return [];
  if (DEMO) { const d = db(); return d.joins.filter((j) => j.user_id === u.id).map((j) => ({ quest_id: j.quest_id, ref_code: j.ref_code, clicks: d.clickCounts[j.ref_code] || 0, signups: d.conversions.filter((c) => c.ref_code === j.ref_code && c.event === "signup").length })); }
  const c = await client();
  return must(await c.rpc("my_link_stats"));
}
// [[quest_id, platform, opens, signups], …] for the signed-in creator
export async function myLinkPlatforms() {
  const u = await getUser(); if (!u) return [];
  if (DEMO) {
    const d = db(), mine = new Map(d.joins.filter((j) => j.user_id === u.id).map((j) => [j.ref_code, j.quest_id])), by = new Map();
    const add = (code, pf, k) => { if (!mine.has(code)) return; const key = mine.get(code) + "|" + (pf || ""); if (!by.has(key)) by.set(key, [mine.get(code), pf || "", 0, 0]); by.get(key)[k]++; };
    (d.clickLog || []).forEach((c) => add(c.ref_code, c.platform, 2));
    d.conversions.filter((c) => c.event === "signup").forEach((c) => add(c.ref_code, c.platform, 3));
    return [...by.values()];
  }
  const c = await client();
  const { data, error } = await c.rpc("my_link_platforms"); if (error) throw error; return data || [];
}
export async function mySubmissions() {
  const u = await getUser(); if (!u) return [];
  if (DEMO) {
    const d = db();
    return d.submissions.filter((s) => s.user_id === u.id).map((s) => ({ ...s, engagement: latestPerLink(d.engagement.filter((e) => e.submission_id === s.id)) }));
  }
  const c = await client();
  const subs = must(await c.from("submissions").select("*").eq("user_id", u.id).order("created_at", { ascending: false }));
  if (!subs.length) return [];
  const eng = must(await c.from("latest_engagement").select("*").in("submission_id", subs.map((s) => s.id)));
  return subs.map((s) => ({ ...s, engagement: eng.filter((e) => e.submission_id === s.id) }));
}
export async function submitVideo(questId, f) {
  const u = await getUser(); if (!u) throw new Error("Sign in first.");
  const row = { quest_id: questId, title: String(f.title || "").trim(), posted_on: f.posted_on, ad_permission: !!f.ad_permission };
  PLATFORMS.forEach(([k]) => { const v = String(f[k] || "").trim(); row[k] = v ? (/^https?:\/\//i.test(v) ? v : "https://" + v) : null; });
  if (DEMO) {
    const d = db(), q = d.quests.find((x) => x.id === questId);
    if (!d.joins.some((j) => j.quest_id === questId && j.user_id === u.id)) throw new Error("Join the campaign before submitting.");
    if (questStatus(q) !== "live") throw new Error("This campaign isn't accepting videos right now.");
    const links = PLATFORMS.map(([k]) => normLink(row[k])).filter(Boolean);
    if (!links.length) throw new Error("Add at least one post link.");
    if (d.submissions.some((s) => PLATFORMS.some(([k]) => s[k] && links.includes(normLink(s[k]))))) throw new Error("This video was already submitted.");
    d.submissions.push({ id: uid(), user_id: u.id, status: "pending", admin_note: "", created_at: new Date().toISOString(), reviewed_at: null, ...row });
    save(); return;
  }
  const c = await client();
  must(await c.from("submissions").insert(row));
}

/* ======================================================================
   Admin
   ====================================================================== */
export const admin = {
  async brands() { return listBrands({ all: true }); },
  async saveBrand(b) {
    const row = { slug: b.slug, name: b.name, tagline: b.tagline || "", url: b.url || null, logo_url: b.logo_url || null, color: b.color || "#86C633", active: !!b.active, sort: Number(b.sort) || 100 };
    if (DEMO) { const d = db(); if (b.id) Object.assign(d.brands.find((x) => x.id === b.id), row); else d.brands.push({ id: uid(), ...row }); save(); return; }
    const c = await client();
    must(b.id ? await c.from("brands").update(row).eq("id", b.id) : await c.from("brands").insert(row));
  },
  async quests() { return listQuests({ includeDrafts: true }); },
  async saveQuest(q, rewards) {
    const row = { slug: q.slug, brand_id: q.brand_id, title: q.title, summary: q.summary || "", brief: q.brief || "", rules: q.rules || "", cover_url: q.cover_url || null,
      hashtags: q.hashtags || [], platforms: q.platforms || [], brief_url: q.brief_url || null, start_at: q.start_at, end_at: q.end_at, published: !!q.published,
      max_videos_per_creator: Number(q.max_videos_per_creator) || 10, destination_url: q.destination_url || null, rank_by: ["signups", "views"].includes(q.rank_by) ? q.rank_by : "engagement", details: { ...(q.details || {}) } };
    // invite links are kept out of the public campaign row
    const chat = { telegram_url: row.details.telegram_url || null, whatsapp_url: row.details.whatsapp_url || null };
    delete row.details.telegram_url; delete row.details.whatsapp_url;
    row.details.has_chat = !!(chat.telegram_url || chat.whatsapp_url);
    const rw = (rewards || []).map((r, i) => ({ type: r.type, title: r.title || "", description: r.description || "", amount: r.amount === "" || r.amount == null ? null : Number(r.amount),
      currency: r.currency || "PHP", rank_from: r.rank_from ? Number(r.rank_from) : null, rank_to: r.rank_to ? Number(r.rank_to) : null, quantity: r.quantity ? Number(r.quantity) : null, image_url: r.image_url || null, sort: i + 1 }));
    if (DEMO) {
      const d = db(); let id = q.id;
      row.details = { ...row.details, ...chat };
      if (id) Object.assign(d.quests.find((x) => x.id === id), row); else { id = uid(); d.quests.push({ id, created_at: new Date().toISOString(), ...row }); }
      d.rewards = d.rewards.filter((r) => r.quest_id !== id).concat(rw.map((r) => ({ id: uid(), quest_id: id, ...r })));
      save(); return id;
    }
    const c = await client();
    let id = q.id;
    if (id) must(await c.from("quests").update(row).eq("id", id));
    else id = must(await c.from("quests").insert(row).select("id").single()).id;
    must(await c.from("quest_rewards").delete().eq("quest_id", id));
    if (rw.length) must(await c.from("quest_rewards").insert(rw.map((r) => ({ ...r, quest_id: id }))));
    if (row.details.has_chat) must(await c.from("quest_chat").upsert({ quest_id: id, ...chat, updated_at: new Date().toISOString() }));
    else must(await c.from("quest_chat").delete().eq("quest_id", id));
    return id;
  },
  async submissions({ questId, status } = {}) {
    if (DEMO) {
      const d = db();
      return d.submissions.filter((s) => (!questId || s.quest_id === questId) && (!status || s.status === status))
        .map((s) => ({ ...s, profile: d.profiles.find((p) => p.id === s.user_id) || {}, engagement: latestPerLink(d.engagement.filter((e) => e.submission_id === s.id)) }))
        .sort((a, b) => (a.created_at > b.created_at ? -1 : 1));
    }
    const c = await client();
    let q = c.from("submissions").select("*").order("created_at", { ascending: false }).limit(1000);
    if (questId) q = q.eq("quest_id", questId);
    if (status) q = q.eq("status", status);
    const subs = must(await q);
    if (!subs.length) return [];
    const ids = subs.map((s) => s.id), users = [...new Set(subs.map((s) => s.user_id))];
    const [eng, profs] = await Promise.all([
      c.from("latest_engagement").select("*").in("submission_id", ids).then(must),
      c.from("profiles").select("*").in("id", users).then(must),
    ]);
    return subs.map((s) => ({ ...s, profile: profs.find((p) => p.id === s.user_id) || {}, engagement: eng.filter((e) => e.submission_id === s.id) }));
  },
  async review(id, status, note) {
    if (DEMO) { const s = db().submissions.find((x) => x.id === id); s.status = status; if (note !== undefined) s.admin_note = note; s.reviewed_at = new Date().toISOString(); save(); return; }
    const c = await client();
    const patch = { status }; if (note !== undefined) patch.admin_note = note;
    must(await c.from("submissions").update(patch).eq("id", id));
  },
  async note(id, note) {
    if (DEMO) { db().submissions.find((x) => x.id === id).admin_note = note; save(); return; }
    const c = await client(); must(await c.from("submissions").update({ admin_note: note }).eq("id", id));
  },
  async addEngagement(rows) {
    const clean = rows.map((r) => ({ submission_id: r.submission_id, platform: r.platform, note: r.note || "", source: r.source || "manual",
      ...Object.fromEntries(METRICS.map((k) => [k, r[k] === "" || r[k] == null ? null : Math.max(0, Math.round(Number(r[k])))])) }));
    if (DEMO) { const d = db(); clean.forEach((r) => d.engagement.push({ id: d.seq++, checked_at: new Date().toISOString(), ...r })); save(); return; }
    const c = await client(); must(await c.from("engagement").insert(clean));
  },
  /* Add posts found through the campaign hashtag (e.g. an Onnit export). rows: { user_id, platform, url, title, posted_on, views, likes, comments, shares, saves } */
  async importPosts(questId, rows) {
    let added = 0, updated = 0;
    const subs = await this.submissions({ questId });
    for (const r of rows) {
      const key = normLink(r.url);
      let sub = subs.find((s) => PLATFORMS.some(([k]) => s[k] && normLink(s[k]) === key));
      if (!sub) {
        const row = { quest_id: questId, user_id: r.user_id, title: String(r.title || "Video").slice(0, 120), posted_on: r.posted_on || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }), status: "pending", ad_permission: false };
        PLATFORMS.forEach(([k]) => (row[k] = k === r.platform ? r.url : null));
        if (DEMO) { const d = db(); sub = { id: uid(), admin_note: "", created_at: new Date().toISOString(), reviewed_at: null, ...row }; d.submissions.push(sub); save(); }
        else { const c = await client(); sub = { ...row, id: must(await c.from("submissions").insert(row).select("id").single()).id }; }
        subs.push(sub); added++;
      } else updated++;
      if (METRICS.some((m) => r[m] !== "" && r[m] != null)) await this.addEngagement([{ submission_id: sub.id, platform: r.platform, source: "import", ...Object.fromEntries(METRICS.map((m) => [m, r[m]])) }]);
    }
    return { added, updated };
  },
  async creators() {
    if (DEMO) { const d = db(); return d.profiles.filter((p) => p.id !== "demo-user" || d.joins.some((j) => j.user_id === p.id)).map((p) => ({ ...p })); }
    const c = await client();
    const [ps, team] = await Promise.all([must(await c.from("profiles").select("*").order("created_at", { ascending: false }).limit(2000)), must(await c.from("admins").select("user_id"))]);
    const staff = new Set(team.map((a) => a.user_id));
    return ps.filter((p) => !staff.has(p.id));
  },
  async updateCreator(id, fields) {
    const clean = {};
    ["display_name", "handle", "tiktok", "instagram", "facebook", "youtube", "threads", "x"].forEach((k) => { if (k in fields) clean[k] = String(fields[k] || "").trim() || (k === "display_name" ? "" : null); });
    if (clean.handle) clean.handle = clean.handle.replace(/^@/, "").toLowerCase();
    if (DEMO) { Object.assign(db().profiles.find((p) => p.id === id) || {}, clean); save(); return; }
    const c = await client(); must(await c.from("profiles").update(clean).eq("id", id));
  },
  async deleteCreator(id) {
    if (DEMO) { const d = db(), codes = new Set(d.joins.filter((j) => j.user_id === id).map((j) => j.ref_code)), subs = new Set(d.submissions.filter((x) => x.user_id === id).map((x) => x.id));
      d.profiles = d.profiles.filter((p) => p.id !== id); d.joins = d.joins.filter((j) => j.user_id !== id); d.submissions = d.submissions.filter((x) => x.user_id !== id);
      d.engagement = d.engagement.filter((e) => !subs.has(e.submission_id)); d.conversions = d.conversions.filter((x) => !codes.has(x.ref_code)); save(); return; }
    const c = await client(); const { error } = await c.rpc("admin_delete_creator", { p_user: id });
    if (error) throw new Error(/admin_delete_creator|function/i.test(error.message) && /not find|does not exist/i.test(error.message) ? "Deleting creators isn't set up yet: run supabase/delete-creator.sql in Supabase first." : error.message);
  },
  async conversions(refCode) {
    if (DEMO) return db().conversions.filter((x) => x.ref_code === refCode).slice().sort((a, b) => (a.created_at > b.created_at ? -1 : 1));
    const c = await client(); return must(await c.from("conversions").select("id, event, external_id, amount, source, created_at").eq("ref_code", refCode).order("created_at", { ascending: false }).limit(2000));
  },
  async deleteConversions(ids) {
    if (!ids.length) return;
    if (DEMO) { const d = db(), set = new Set(ids); d.conversions = d.conversions.filter((x) => !set.has(x.id)); save(); return; }
    const c = await client(); must(await c.from("conversions").delete().in("id", ids));
  },
  async joins() {
    if (DEMO) return db().joins;
    const c = await client(); return must(await c.from("quest_joins").select("*").limit(5000));
  },
  async admins() {
    if (DEMO) return db().admins;
    const c = await client(); return must(await c.from("admins").select("*").order("added_at"));
  },
  async addAdmin(email) {
    const e = String(email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new Error("Enter a valid email.");
    if (DEMO) { if (!db().admins.some((a) => a.email === e)) db().admins.push({ email: e }); save(); return; }
    const c = await client(); must(await c.from("admins").insert({ email: e }));
  },
  async removeAdmin(email) {
    if (DEMO) { db().admins = db().admins.filter((a) => a.email !== email); save(); return; }
    const c = await client(); must(await c.from("admins").delete().eq("email", email));
  },
  async linkStats() {
    if (DEMO) { const d = db(); return d.joins.map((j) => ({ quest_id: j.quest_id, user_id: j.user_id, ref_code: j.ref_code, clicks: d.clickCounts[j.ref_code] || 0, signups: d.conversions.filter((c) => c.ref_code === j.ref_code && c.event === "signup").length, purchases: d.conversions.filter((c) => c.ref_code === j.ref_code && c.event === "purchase").length })); }
    const c = await client(); return must(await c.rpc("admin_link_stats"));
  },
  // rows: [{ ref_code, event, external_id, count }]
  async addConversions(rows) {
    const out = [];
    rows.forEach((r) => { const n = Math.max(1, Math.min(10000, Number(r.count) || 1)); for (let i = 0; i < (r.external_id ? 1 : n); i++) out.push({ ref_code: r.ref_code, event: r.event || "signup", external_id: r.external_id || null, source: "import" }); });
    if (DEMO) { const d = db(); out.forEach((r) => d.conversions.push({ id: d.seq++, created_at: new Date().toISOString(), ...r })); save(); return out.length; }
    const c = await client();
    const joins = must(await c.from("quest_joins").select("ref_code, quest:quests(brand_id)").in("ref_code", [...new Set(out.map((r) => r.ref_code))]));
    const brandOf = new Map(joins.map((j) => [j.ref_code, j.quest?.brand_id]));
    const rowsOk = out.filter((r) => brandOf.has(r.ref_code)).map((r) => ({ ...r, brand_id: brandOf.get(r.ref_code) }));
    if (!rowsOk.length) throw new Error("None of those link codes exist.");
    const { error } = await c.from("conversions").insert(rowsOk);
    if (!error) return rowsOk.length;
    if (error.code !== "23505") throw new Error(error.message);
    let added = 0; // some were already counted: add the rest one by one, skipping duplicates
    for (const r of rowsOk) { const { error: e } = await c.from("conversions").insert(r); if (!e) added++; else if (e.code !== "23505") throw new Error(e.message); }
    return added;
  },
  // [[epochSeconds, quest_id, platform, opens, signups, purchases], …] per hour
  async linkEvents(since) {
    const t0 = since ? new Date(since).getTime() : 0;
    if (DEMO) {
      const d = db(), qOf = new Map(d.joins.map((j) => [j.ref_code, j.quest_id])), by = new Map();
      const add = (atIso, code, pf, k) => { const t = new Date(atIso).getTime(); if (t < t0 || !qOf.has(code)) return; const h = Math.floor(t / 3600000) * 3600, key = h + "|" + qOf.get(code) + "|" + (pf || ""); if (!by.has(key)) by.set(key, [h, qOf.get(code), pf || "", 0, 0, 0]); by.get(key)[k]++; };
      (d.clickLog || []).forEach((c) => add(c.at, c.ref_code, c.platform, 3));
      d.conversions.forEach((c) => add(c.created_at, c.ref_code, c.platform, c.event === "purchase" ? 5 : 4));
      return [...by.values()].sort((a, b) => a[0] - b[0]);
    }
    const c = await client();
    const { data, error } = await c.rpc("admin_link_events", { p_since: since || null });
    if (error) throw error; return data || [];
  },
  // Keys are stored as fingerprints only: admins can see when a key was made and make a new one (shown once)
  async traffic() {
    if (DEMO) return [{ source: "sher_community", medium: "community", campaign: "onnit_december_2026", visitors: 42, signups: 9, joined: 7, submitted: 3, last_visit: new Date().toISOString() }];
    const c = await client(); return must(await c.rpc("admin_traffic"));
  },
  async brandKeyDates() {
    if (DEMO) return db().brands.map((b) => ({ brand_id: b.id, created_at: new Date().toISOString() }));
    const c = await client(); return must(await c.rpc("admin_brand_key_dates"));
  },
  async newBrandKey(brandId) {
    if (DEMO) return "demo-" + Math.random().toString(16).slice(2);
    const c = await client(); return must(await c.rpc("admin_new_brand_key", { p_brand: brandId }));
  },
  leaderboard,
};
