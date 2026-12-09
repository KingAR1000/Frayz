// The browser opens /help/<version>/<os>/<locale>/<topic> for its "Learn more" links.
const parts = location.pathname.split("/").filter(Boolean).slice(1);
const topic = parts[3];
if (topic && topic != "preferences" && /^[\w.-]+$/.test(parts.join(""))) {
  document.getElementById("guide-link").href =
    "https://support.mozilla.org/1/firefox/" + parts.map(encodeURIComponent).join("/");
  document.getElementById("guide").hidden = false;
}
