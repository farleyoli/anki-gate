import { CONFIG } from "./config.js";
import { coversSite, parseSite } from "./lib.js";

const $ = (id) => document.getElementById(id);
const origins = (site) => [`*://*.${site}/*`];
const say = (text) => { $("message").textContent = text; };

const load = async () => (await chrome.storage.local.get("sites")).sites ?? CONFIG.sites;
// The background script notices the change and updates the blocking.
const save = (sites) => chrome.storage.local.set({ sites });

async function draw() {
  const sites = await load();
  $("list").replaceChildren(...sites.toSorted().map((site) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    const button = document.createElement("button");
    name.textContent = site;
    button.textContent = "Remove";
    button.setAttribute("aria-label", `Remove ${site}`);
    button.addEventListener("click", () => remove(site).catch((e) => say(e.message)));
    li.append(name, button);
    return li;
  }));
  if (!sites.length) $("list").textContent = "No sites are blocked.";
}

async function add(text) {
  const site = parseSite(text);
  if (!site) return say("Enter a site such as youtube.com.");
  // Ask first: the browser only shows the permission prompt right after a click.
  if (!await chrome.permissions.request({ origins: origins(site) })) {
    return say(`${site} was not added, because the browser permission was declined.`);
  }
  const sites = await load();
  const cover = sites.find((s) => coversSite(s, site));
  if (cover) return say(cover === site ? `${site} is already blocked.` : `${site} is already blocked by ${cover}.`);
  await save([...sites.filter((s) => !coversSite(site, s)), site]);
  $("site").value = "";
  say(`${site} added.`);
}

async function remove(site) {
  await save((await load()).filter((s) => s !== site));
  // The default sites have a built-in permission, which cannot be given back.
  await chrome.permissions.remove({ origins: origins(site) }).catch(() => {});
  say(`${site} removed.`);
}

async function drawMinutes() {
  $("minutes").value = (await chrome.storage.local.get("studyMinutes")).studyMinutes ?? CONFIG.studyMinutes;
}

// Saves when you press Enter or leave the field.
$("minutes").addEventListener("change", async () => {
  const input = $("minutes");
  if (!input.checkValidity()) {
    $("time-message").textContent = "Enter a whole number of minutes from 0 to 1440.";
    return;
  }
  try {
    await chrome.storage.local.set({ studyMinutes: input.valueAsNumber });
    $("time-message").textContent = "Saved.";
  } catch (e) {
    $("time-message").textContent = e.message;
  }
});

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  add($("site").value).catch((err) => say(err.message));
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.sites) draw();
  if (changes.studyMinutes) drawMinutes();
});
draw();
drawMinutes();
