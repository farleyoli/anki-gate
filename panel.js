// Shared by the block page and the toolbar popup.
import { CONFIG } from "./config.js";
import { clock, isBlockedUrl, webHost } from "./lib.js";

const $ = (id) => document.getElementById(id);
const target = location.hash.slice(1); // empty in the popup
let state = null, at = 0, busy = false;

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
    if (webHost(target) && (r.open || !isBlockedUrl(target, r.sites))) location.replace(target);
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
$("sync").addEventListener("click", () => click("sync"));
ask("check");
setInterval(() => ask("check"), 5000);
setInterval(draw, 1000);
