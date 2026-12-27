import { CONFIG } from "./config.js";
import { ankiDay, ankiDayStart, ankiMs, breakEarned, cardsLeft, isBlockedUrl, minutesFor, missingDecks, tick, timerMs, topDecks } from "./lib.js";

const RULE_ID = 1;
const SETTINGS = ["sites", "studyMinutes", "weekdayMinutes", "ankiBreak", "studyBreak", "studyBreakEvery"]; // from the options page
const today = () => ankiDay(Date.now(), CONFIG.dayStartsAt);

async function anki(action, params = {}, timeout = 5000) {
  const body = { action, version: 6, params };
  if (CONFIG.apiKey) body.key = CONFIG.apiKey;
  let reply;
  try {
    const r = await fetch(CONFIG.ankiConnect, {
      method: "POST",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    reply = await r.json();
  } catch {
    throw new Error("Cannot reach Anki. Open Anki and check that AnkiConnect is installed.");
  }
  if (reply.error) throw new Error(`AnkiConnect: ${reply.error}`);
  return reply.result;
}

async function lock(sites) {
  if (!sites.length) return unlock(); // a rule needs at least one site
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [RULE_ID],
    addRules: [{
      id: RULE_ID,
      action: {
        type: "redirect",
        redirect: { regexSubstitution: chrome.runtime.getURL("blocked.html") + "#\\0" },
      },
      condition: {
        regexFilter: "^https?://.*",
        requestDomains: sites,
        resourceTypes: ["main_frame"],
      },
    }],
  });
  // Also cover tabs that were already open.
  for (const t of await chrome.tabs.query({})) {
    if (t.url && isBlockedUrl(t.url, sites)) {
      chrome.tabs.update(t.id, { url: chrome.runtime.getURL("blocked.html") + "#" + t.url }).catch(() => {});
    }
  }
}

const unlock = () => chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [RULE_ID] });

async function readAnki(sessions) {
  const deckIds = await anki("deckNamesAndIds");
  const decks = CONFIG.decks.length ? CONFIG.decks : topDecks(Object.keys(deckIds));
  // getDeckStats creates unknown decks with 0 cards due, so a typo would unlock everything.
  const missing = missingDecks(Object.keys(deckIds), decks);
  if (missing.length) throw new Error(`Deck not found: ${missing.join(", ")}. Check config.js.`);
  const left = cardsLeft(await anki("getDeckStats", { decks }), decks.map((d) => deckIds[d]), CONFIG.includeNew);
  let time = 0;
  if (CONFIG.countAnkiTime) {
    const cards = await anki("findCards", { query: "rated:1" });
    const reviews = cards.length ? await anki("getReviewsOfCards", { cards }) : {};
    time = ankiMs(reviews, ankiDayStart(Date.now(), CONFIG.dayStartsAt), sessions);
  }
  return { left, time };
}

/**
 * Updates the timer, asks Anki for progress, and locks or unlocks the sites.
 * Finished cards and finished days are remembered, so later due cards don't lock again.
 */
async function update(command) {
  const day = today();
  const saved = await chrome.storage.local.get(["timer", "breakTimer", "openDay", "cardsDay", "ankiTime", ...SETTINGS]);
  const settings = { ...CONFIG, ...saved };
  const { sites } = settings;
  const timer = tick(saved.timer, Date.now(), CONFIG.dayStartsAt);
  const breakTimer = tick(saved.breakTimer, Date.now(), CONFIG.dayStartsAt);
  if (command === "start" && !timer.running) {
    timer.running = true;
    timer.sessions.push([Date.now(), Date.now()]);
  }
  if (command === "pause" || command === "break") timer.running = false;
  if (command === "start" || command === "endBreak") breakTimer.running = false;

  let open = saved.openDay === day;
  let cardsDone = saved.cardsDay === day;
  let fromAnki = saved.ankiTime?.day === day ? saved.ankiTime.ms : 0;
  const fromTimer = timerMs(timer.sessions);
  const breakLeft = () => breakEarned(cardsDone, fromTimer + fromAnki, settings) - timerMs(breakTimer.sessions);

  if (command === "break" && !breakTimer.running) {
    breakTimer.running = true;
    breakTimer.sessions.push([Date.now(), Date.now()]);
  }
  if (open || breakLeft() <= 0) breakTimer.running = false;
  const onBreak = breakTimer.running;
  await chrome.storage.local.set({ timer, breakTimer });

  // Before asking Anki, which can be slow.
  if (onBreak) {
    await unlock();
    await chrome.alarms.create("break", { when: Date.now() + breakLeft() }); // locks again on time
  } else {
    await chrome.alarms.clear("break");
    if (!open) await lock(sites);
  }

  let left = null, error = null;
  try {
    const r = await readAnki(timer.sessions);
    left = r.left;
    fromAnki = r.time;
    if (left === 0) cardsDone = true;
    await chrome.storage.local.set({ ankiTime: { day, ms: fromAnki }, ...(cardsDone && { cardsDay: day }) });
  } catch (e) {
    error = e.message;
  }

  const goal = minutesFor(day, settings.studyMinutes, settings.weekdayMinutes) * 60_000;
  if (!open && cardsDone && fromTimer + fromAnki >= goal) {
    open = true;
    await chrome.storage.local.set({ openDay: day });
  }
  if (open) await unlock();

  const minutes = Math.ceil((onBreak ? breakLeft() : goal - fromTimer - fromAnki) / 60_000);
  await chrome.action.setBadgeText({ text: open ? "" : minutes > 0 ? String(minutes) : "!" });
  await chrome.action.setBadgeBackgroundColor({ color: onBreak ? "#1565c0" : timer.running ? "#2e7d32" : "#757575" });
  return { open, cardsDone, left, error, goal, fromTimer, fromAnki, running: timer.running, sites, onBreak, breakLeft: Math.max(0, breakLeft()) };
}

// One update at a time, so that two of them never overwrite each other's timer.
let queue = Promise.resolve();
const run = (command) => (queue = queue.catch(() => {}).then(() => update(command)));

async function handle(msg) {
  if (msg !== "sync") return run(msg);
  try {
    await anki("sync", {}, 60000);
  } catch (e) {
    return { ...(await run("check")), error: e.message };
  }
  return run("check");
}

chrome.runtime.onMessage.addListener((msg, _sender, send) => {
  if (!["check", "start", "pause", "break", "endBreak", "sync"].includes(msg)) return false;
  handle(msg).then(send, (e) => send({ failed: e.message }));
  return true;
});

chrome.storage.onChanged.addListener((changes) => { if (SETTINGS.some((k) => changes[k])) run("check"); });
chrome.runtime.onInstalled.addListener(() => {
  // The decks in config.js may have changed, so count today's cards again.
  queue = queue.catch(() => {}).then(() => chrome.storage.local.remove("cardsDay"));
  run("check");
});
chrome.runtime.onStartup.addListener(() => run("check"));
chrome.alarms.onAlarm.addListener(() => run("check")); // keeps the timer going and re-locks on a new day
chrome.alarms.create("tick", { periodInMinutes: 1 });
