import { trackClick } from "/assets/js/api.js?v=s2";
const qs = new URLSearchParams(location.search);
const code = (location.pathname.match(/\/r\/([a-z0-9]+)/i) || [])[1] || qs.get("c") || "";
const platform = (qs.get("p") || "").toLowerCase();
let visitor = "";
try { visitor = localStorage.getItem("ec_v") || Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("ec_v", visitor); } catch (e) {}
try {
  const url = code ? await trackClick(code.toLowerCase(), visitor, platform) : null;
  let ok = false; try { const u = new URL(url); ok = u.protocol === "https:" || u.protocol === "http:"; } catch (e) {}
  if (ok) location.replace(url);
  else document.getElementById("m").innerHTML = 'This link isn\'t active anymore. <a href="/">See Grove Creators campaigns</a>';
} catch (e) {
  document.getElementById("m").innerHTML = 'Something went wrong opening this link. <a href="/">See Grove Creators campaigns</a>';
}
