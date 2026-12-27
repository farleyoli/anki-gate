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

const WEEK = [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]];
const dayInputs = WEEK.map(([day, name]) => {
  const label = document.createElement("label");
  const input = document.createElement("input");
  Object.assign(input, { id: `day-${day}`, type: "number", min: 0, max: 1440, step: 1 });
  input.addEventListener("change", () => saveMinutes(input, async () => {
    const { weekdayMinutes = {} } = await chrome.storage.local.get("weekdayMinutes");
    if (input.value === "") delete weekdayMinutes[day];
    else weekdayMinutes[day] = input.valueAsNumber;
    await chrome.storage.local.set({ weekdayMinutes });
  }));
  label.append(name, input);
  $("week").append(label);
  return [day, input];
});

async function drawMinutes() {
  const saved = await chrome.storage.local.get(["studyMinutes", "weekdayMinutes"]);
  const usual = saved.studyMinutes ?? CONFIG.studyMinutes;
  $("minutes").value = usual;
  for (const [day, input] of dayInputs) {
    input.value = saved.weekdayMinutes?.[day] ?? "";
    input.placeholder = usual;
  }
}

// Runs when you press Enter in a time field or leave it.
async function saveMinutes(input, save, message = "time-message") {
  const say = (text) => { $(message).textContent = text; };
  if (!input.checkValidity()) return say(`Enter a whole number of minutes from ${input.min} to ${input.max}.`);
  try {
    await save();
    say("Saved.");
  } catch (e) {
    say(e.message);
  }
}
$("minutes").addEventListener("change", () => saveMinutes($("minutes"),
  () => chrome.storage.local.set({ studyMinutes: $("minutes").valueAsNumber })));

const BREAKS = ["ankiBreak", "studyBreak", "studyBreakEvery"];
async function drawBreaks() {
  const settings = { ...CONFIG, ...await chrome.storage.local.get(BREAKS) };
  for (const key of BREAKS) $(key).value = settings[key];
}
for (const key of BREAKS) {
  $(key).addEventListener("change", () => saveMinutes($(key),
    () => chrome.storage.local.set({ [key]: $(key).valueAsNumber }), "break-message"));
}

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  add($("site").value).catch((err) => say(err.message));
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.sites) draw();
  if (changes.studyMinutes || changes.weekdayMinutes) drawMinutes();
  if (BREAKS.some((k) => changes[k])) drawBreaks();
});
draw();
drawBreaks();
drawMinutes();
