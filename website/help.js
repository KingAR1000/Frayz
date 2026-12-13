// The browser opens /help/<version>/<os>/<locale>/<topic> or /help/kb/<article>
// for its "Learn more" links.
const parts = location.pathname.split("/").filter(Boolean).slice(1);
const safe = parts.every(p => /^[\w.-]+$/.test(p));
let guide;
if (safe && parts[0] == "kb" && parts.length == 2) {
  guide = "kb/" + parts[1];
} else if (safe && parts.length == 4 && parts[3] != "preferences") {
  guide = "1/firefox/" + parts.join("/");
}
if (guide) {
  document.getElementById("guide-link").href = "https://support.mozilla.org/" + guide;
  document.getElementById("guide").hidden = false;
}
