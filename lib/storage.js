// Browser-side state for the countdown and completed runs.
// Every visitor's countdown lives under these exact names and formats (carried over from the
// original static site). Renaming a key or changing a value format resets everyone's countdown.
// shortcut: per-browser only, no account or server; add a backend if runs must sync across devices.

import { PR_DAYS, SINCE_START_ISO } from "./config";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const DURATION_MS = 31 * DAY_MS;
export const WORLD_PREF = "daysToTomorrowWorldV1"; // also read by the inline script in app/layout.jsx

const DEADLINE_NAME = "daysToTomorrowDeadlineV1"; // cookie and localStorage: deadline as epoch ms
const HISTORY_NAME = "daysToTomorrowHistoryV1"; // localStorage: JSON [{ start, end, rating: 1-10 | null }]
const SINCE_NAME = "daysToTomorrowSinceV1"; // localStorage: start of the current attempt ("Stand on it") as epoch ms
const ATTEMPTS_NAME = "daysToTomorrowAttemptsV1"; // localStorage: JSON [{ start, end }], one per restart
const SEEN_NAME = "daysToTomorrowSeenV1"; // localStorage: JSON [key], milestone moments already shown
const PREF_NAMES = { unit: "daysToTomorrowUnitV1", world: WORLD_PREF };
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const isTime = value => Number.isSafeInteger(value) && value > 0;
const isRating = value => Number.isInteger(value) && value >= 1 && value <= 10;

export function readSavedDeadline() {
  try {
    const prefix = encodeURIComponent(DEADLINE_NAME) + "=";
    const savedCookie = document.cookie
      .split(";")
      .map(cookie => cookie.trim())
      .find(cookie => cookie.startsWith(prefix));

    if (savedCookie) {
      const savedValue = Number(decodeURIComponent(savedCookie.slice(prefix.length)));
      if (isTime(savedValue)) return savedValue;
    }
  } catch (error) {
    console.warn("Could not read the countdown cookie.", error);
  }

  try {
    const savedValue = Number(window.localStorage.getItem(DEADLINE_NAME));
    return isTime(savedValue) ? savedValue : null;
  } catch (error) {
    console.warn("Countdown storage is unavailable.", error);
    return null;
  }
}

export function saveDeadline(deadline) {
  const value = encodeURIComponent(String(deadline));
  const secure = window.location.protocol === "https:" ? "; Secure" : "";

  try {
    // Keep the original deadline across browser sessions and restarts.
    document.cookie = encodeURIComponent(DEADLINE_NAME) + "=" + value + "; Max-Age=" + COOKIE_MAX_AGE + "; Path=/; SameSite=Lax" + secure;
  } catch (error) {
    console.warn("Could not save the countdown cookie.", error);
  }

  try {
    // Local storage is a fallback when browser cookie access is restricted.
    window.localStorage.setItem(DEADLINE_NAME, String(deadline));
  } catch (error) {
    console.warn("Could not save the countdown locally.", error);
  }
}

export function getOrCreateDeadline() {
  const savedDeadline = readSavedDeadline();
  if (savedDeadline !== null) {
    saveDeadline(savedDeadline); // refresh the cookie's one-year lifetime
    return savedDeadline;
  }

  // Round up to the next second so the first displayed value is 744 hours.
  const deadline = Math.ceil(Date.now() / 1000) * 1000 + DURATION_MS;
  saveDeadline(deadline);
  return deadline;
}

// The cleaners below check stored values and backup files alike.
const cleanHistory = saved =>
  Array.isArray(saved)
    ? saved
        .filter(run => run && Number.isSafeInteger(run.start) && isTime(run.end))
        .map(run => ({ start: run.start, end: run.end, rating: isRating(run.rating) ? run.rating : null }))
    : [];

const cleanAttempts = saved =>
  Array.isArray(saved) ? saved.filter(a => a && isTime(a.start) && isTime(a.end) && a.end > a.start).map(a => ({ start: a.start, end: a.end })) : [];

const cleanSeen = saved => (Array.isArray(saved) ? saved.filter(key => typeof key === "string").slice(-40) : []);

export function readHistory() {
  return cleanHistory(readJSON(HISTORY_NAME));
}

export function saveHistory(history) {
  try {
    window.localStorage.setItem(HISTORY_NAME, JSON.stringify(history));
    return true;
  } catch (error) {
    console.warn("Could not save completed runs.", error);
    return false;
  }
}

// Log the finished run and start a fresh 31 days.
export function completeRun(deadline) {
  const history = readHistory();
  if (!history.some(run => run.end === deadline)) {
    history.push({ start: deadline - DURATION_MS, end: deadline, rating: null });
    saveHistory(history);
  }

  // Another tab may have already restarted; never overwrite a live deadline.
  const saved = readSavedDeadline();
  if (!(saved > Date.now())) saveDeadline(Math.ceil(Date.now() / 1000) * 1000 + DURATION_MS);
}

function readJSON(name) {
  try {
    return JSON.parse(window.localStorage.getItem(name));
  } catch (error) {
    return null;
  }
}

function writeItem(name, value) {
  try {
    window.localStorage.setItem(name, value);
    return true;
  } catch (error) {
    console.warn("Could not save " + name + ".", error);
    return false;
  }
}

export function readSince() {
  const saved = Number(readJSON(SINCE_NAME));
  return isTime(saved) ? saved : Date.parse(SINCE_START_ISO);
}

export function readAttempts() {
  return cleanAttempts(readJSON(ATTEMPTS_NAME));
}

// The PR: the hand-set baseline or the longest logged attempt, whichever is longer.
export const bestMs = attempts => Math.max(PR_DAYS * DAY_MS, ...attempts.map(a => a.end - a.start));

// A restart must fall after the current attempt began and recently enough that the new run has not already ended.
export const earliestRestart = (since, now) => Math.max(since, now - DURATION_MS) + 60 * 1000;

// Log the current attempt as ended at `start`, and begin a fresh attempt and 31-day run from `start`.
export function restartRun(start) {
  const since = readSince();
  const now = Date.now();
  if (!isTime(start) || start < earliestRestart(since, now) || start > now) return false;
  const attempts = [...readAttempts(), { start: since, end: start }];
  if (!writeItem(ATTEMPTS_NAME, JSON.stringify(attempts)) || !writeItem(SINCE_NAME, String(start))) return false;
  saveDeadline(start + DURATION_MS);
  return true;
}

// True only the first time this browser sees `key`.
export function takeMoment(key) {
  const list = cleanSeen(readJSON(SEEN_NAME));
  if (list.includes(key)) return false;
  writeItem(SEEN_NAME, JSON.stringify([...list, key].slice(-40)));
  return true;
}

export function readPref(name, allowed) {
  const saved = readJSON(PREF_NAMES[name]) ?? null;
  return allowed.includes(saved) ? saved : allowed[0];
}

export function savePref(name, value) {
  writeItem(PREF_NAMES[name], JSON.stringify(value));
}

// Backups: everything above in one file, so a cleared browser or a new device can pick up where this one left off.
const BACKUP_APP = "31-days-to-tomorrow";
const BACKUP_MAX_BYTES = 1024 * 1024;

export function exportBackup() {
  const since = Number(readJSON(SINCE_NAME));
  return {
    app: BACKUP_APP,
    version: 1,
    exportedAt: Date.now(),
    deadline: readSavedDeadline(),
    since: isTime(since) ? since : null,
    history: readHistory(),
    attempts: readAttempts(),
    seen: cleanSeen(readJSON(SEEN_NAME)),
    unit: readJSON(PREF_NAMES.unit),
    world: readJSON(PREF_NAMES.world)
  };
}

// The file is untrusted: null unless it is a backup from this site, and every value is checked as the readers check it.
export function parseBackup(text) {
  if (typeof text !== "string" || text.length > BACKUP_MAX_BYTES) return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return null;
  }
  if (!data || data.app !== BACKUP_APP || !isTime(data.deadline)) return null;
  const word = value => (typeof value === "string" && value.length < 40 ? value : null);
  return {
    exportedAt: isTime(data.exportedAt) ? data.exportedAt : null,
    deadline: data.deadline,
    since: isTime(data.since) ? data.since : null,
    history: cleanHistory(data.history),
    attempts: cleanAttempts(data.attempts),
    seen: cleanSeen(data.seen),
    unit: word(data.unit),
    world: word(data.world)
  };
}

// Replace this browser's countdown with a parsed backup. False if storage refused it.
export function restoreBackup(backup) {
  const written =
    writeItem(HISTORY_NAME, JSON.stringify(backup.history)) &&
    writeItem(ATTEMPTS_NAME, JSON.stringify(backup.attempts)) &&
    writeItem(SEEN_NAME, JSON.stringify(backup.seen));
  if (!written) return false;
  try {
    // No start in the backup means it never restarted: fall back to the default start.
    if (backup.since) window.localStorage.setItem(SINCE_NAME, String(backup.since));
    else window.localStorage.removeItem(SINCE_NAME);
  } catch (error) {
    return false;
  }
  for (const name of ["unit", "world"]) if (backup[name]) savePref(name, backup[name]);
  saveDeadline(backup.deadline);
  return true;
}
