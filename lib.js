// Pure helpers, kept separate so they are easy to test.

/** Local date of the current Anki day, for example "2026-12-27". */
export function ankiDay(now, dayStartsAt) {
  const d = new Date(now);
  d.setHours(d.getHours() - dayStartsAt);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Moment (ms) when the current Anki day started. */
export function ankiDayStart(now, dayStartsAt) {
  const [y, m, d] = ankiDay(now, dayStartsAt).split("-").map(Number);
  return new Date(y, m - 1, d, dayStartsAt).getTime();
}

/**
 * Study minutes needed on an Anki day such as "2026-12-27".
 * byWeekday holds the exceptions, for example { 0: 60 } for Sundays (0 = Sunday, 6 = Saturday).
 */
export function minutesFor(day, usual, byWeekday) {
  const [y, m, d] = day.split("-").map(Number);
  return byWeekday?.[new Date(y, m - 1, d).getDay()] ?? usual;
}

/** Longest pause between updates before we assume the computer slept or Brave was closed. */
export const MAX_GAP_MS = 3 * 60_000;

/**
 * Brings the timer up to date. State: { day, running, sessions: [[start, end], ...] }.
 * After a long gap the timer pauses, and the gap does not count.
 */
export function tick(state, now, dayStartsAt) {
  const day = ankiDay(now, dayStartsAt);
  let { running = false, sessions = [] } = state ?? {};
  sessions = sessions.map((s) => [...s]);
  const last = sessions.at(-1);
  if (running && last) {
    const gap = now - last[1];
    if (gap >= 0 && gap <= MAX_GAP_MS) last[1] = now;
    else running = false;
  } else running = false;
  if (state?.day !== day) {
    // New day: keep only the part of a running session that falls in it.
    sessions = running ? [[Math.max(last[0], ankiDayStart(now, dayStartsAt)), now]] : [];
  }
  return { day, running, sessions };
}

export const timerMs = (sessions) => sessions.reduce((n, [a, b]) => n + b - a, 0);

/** Break time (ms) earned today. The break lengths and `every` are in minutes. */
export function breakEarned(cardsDone, studiedMs, { ankiBreak, studyBreak, studyBreakEvery }) {
  const blocks = Math.floor(studiedMs / (studyBreakEvery * 60_000));
  return ((cardsDone ? ankiBreak : 0) + blocks * studyBreak) * 60_000;
}

/**
 * Time spent on reviews today, from AnkiConnect's getReviewsOfCards result.
 * Reviews answered while the timer ran are skipped, because the timer already counts them.
 */
export function ankiMs(reviews, since, sessions) {
  let n = 0;
  for (const r of Object.values(reviews ?? {}).flat()) {
    const at = Number(r.id);
    if (at < since || sessions.some(([a, b]) => at >= a && at <= b)) continue;
    n += Number(r.time) || 0;
  }
  return n;
}

export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const p = (n) => String(n).padStart(2, "0");
  return `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/** Host name of an http(s) URL, or null. */
export function webHost(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.hostname : null;
  } catch {
    return null;
  }
}

/** True if blocking `site` also blocks `host`. */
export const coversSite = (site, host) => host === site || host.endsWith("." + site);

export function isBlockedUrl(url, sites) {
  const host = webHost(url);
  return host !== null && sites.some((s) => coversSite(s, host));
}

/** Turns typed text or a pasted URL into a site such as "reddit.com", or null if it is not one. */
export function parseSite(text) {
  const t = text.trim().replace(/^\*\./, "");
  const host = webHost(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `http://${t}`)?.replace(/\.$/, "").replace(/^www\.(?=.*\.)/, "");
  return host && /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]*$/.test(host) ? host : null;
}

export const missingDecks = (existing, wanted) => wanted.filter((d) => !existing.includes(d));

/** Decks that are not inside another deck. Their counts already include their subdecks. */
export const topDecks = (names) => names.filter((n) => !n.includes("::"));

const DEFAULT_DECK_ID = 1; // Anki hides this deck, and leaves out its counts, while it is empty

/** Cards left in the decks with these ids, from AnkiConnect's getDeckStats result. Throws on incomplete data. */
export function cardsLeft(stats, ids, includeNew) {
  let n = 0;
  for (const id of ids) {
    const r = stats?.[id];
    if (!r && stats && id === DEFAULT_DECK_ID) continue;
    n += r ? r.learn_count + r.review_count + (includeNew ? r.new_count : 0) : NaN;
  }
  if (!ids.length || !Number.isFinite(n)) throw new Error("Anki returned incomplete deck counts.");
  return n;
}
