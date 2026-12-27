// Shared by the block page and the toolbar popup.
import { CONFIG } from "./config.js";
import { clock, isBlockedUrl, webHost } from "./lib.js";

const $ = (id) => document.getElementById(id);
const target = location.hash.slice(1); // empty in the popup
let state = null, at = 0, busy = false;

// True on the block page once its site may be opened.
const canLeave = () => webHost(target) !== null && (state.open || state.onBreak || !isBlockedUrl(target, state.sites));

function draw() {
  if (!state) return;
  const timer = state.fromTimer + (state.running ? Date.now() - at : 0);
  const remaining = state.goal - timer - state.fromAnki;
  $("time").textContent = state.open ? "✓" : clock(remaining);
  $("detail").textContent = (state.open ? "Done for today. " : remaining > 0 ? "of study left. " : "Study time done. ")
    + `Timer ${clock(timer)}` + (CONFIG.countAnkiTime ? ` + Anki ${clock(state.fromAnki)}` : "");
  $("cards").textContent = state.cardsDone ? "Anki cards done ✓"
    : state.left === null ? "Anki cards: unknown"
    : `${state.left} Anki ${state.left === 1 ? "card" : "cards"} left`;
  const breakLeft = Math.max(0, state.breakLeft - (state.onBreak ? Date.now() - at : 0));
  $("break").textContent = state.open ? "" : state.onBreak ? `Sites unlocked for ${clock(breakLeft)}` : `Saved time for the sites: ${clock(breakLeft)}`;
  $("refresh").textContent = canLeave() ? "Refresh this page to open the site." : "";
  $("toggle-break").hidden = state.open || !(state.onBreak || breakLeft);
  $("toggle-break").textContent = state.onBreak ? "Lock again" : "Unlock";
  $("toggle").textContent = state.running ? "Pause" : "Start studying";
  $("error").textContent = state.error ?? "";
}

async function ask(msg) {
  if (busy) return;
  busy = true;
  try {
    const r = await chrome.runtime.sendMessage(msg);
    if (r.failed) { $("error").textContent = r.failed; return; }
    state = r;
    at = Date.now();
    draw();
  } finally {
    busy = false;
  }
}

async function click(msg) {
  while (busy) await new Promise((r) => setTimeout(r, 50));
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  if (msg === "sync") $("error").textContent = "Syncing";
  await ask(msg).finally(() => {
    for (const b of document.querySelectorAll("button")) b.disabled = false;
  });
}

$("toggle").addEventListener("click", () => click(state?.running ? "pause" : "start"));
$("toggle-break").addEventListener("click", () => click(state?.onBreak ? "endBreak" : "break"));
$("sync").addEventListener("click", () => click("sync"));
// Only a page load goes to the site, so a block page stays until it is refreshed.
ask("check").then(() => { if (state && canLeave()) location.replace(target); });
setInterval(() => ask("check"), 5000);
setInterval(draw, 1000);
