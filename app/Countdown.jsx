"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DAY_MS,
  DURATION_MS,
  bestMs,
  completeRun,
  getOrCreateDeadline,
  readAttempts,
  readHistory,
  readPref,
  readSince,
  restartRun,
  savePref,
  takeMoment
} from "../lib/storage";
import { QUOTE, SITE_TITLE, TOTAL_DAYS } from "../lib/config";
import { fitNumber } from "../lib/fit";
import { pad } from "../lib/format";
import { useDocumentTitle } from "../lib/title";
import { WORLDS, WORLD_IDS } from "../lib/worlds";
import Restart from "./Restart";
import styles from "./page.module.css";

const UNITS = ["hours", "days", "minutes", "sunrises"];
const MILESTONES = { 7: "One week down.", 14: "Two weeks down.", 21: "Three weeks down. Ten days to go." };

// shortcut: sunrise is fixed at 6:00 local time; use real sunrise times for the visitor's latitude if that matters.
function sunrises(now, deadline) {
  const next = new Date(now);
  next.setHours(6, 0, 0, 0);
  if (next.getTime() <= now) next.setDate(next.getDate() + 1);
  let count = 0;
  for (const day = new Date(next); day.getTime() <= deadline; day.setDate(day.getDate() + 1)) count++;
  return { count, next: next.getTime() };
}

// The big number, and the rest of the time in the chosen unit.
function reading(unit, remainingMs, now) {
  const s = Math.floor(remainingMs / 1000);
  if (unit === "days") {
    return { value: Math.floor(s / 86400), parts: [[pad(Math.floor(s / 3600) % 24), "hr"], [pad(Math.floor(s / 60) % 60), "min"]] };
  }
  if (unit === "minutes") {
    return { value: Math.floor(s / 60).toLocaleString("en").replace(",", "\u2009"), parts: [[pad(s % 60), "sec"]] };
  }
  if (unit === "sunrises") {
    const { count, next } = sunrises(now, now + remainingMs);
    const wait = Math.floor((next - now) / 1000);
    return { value: count, label: "Next sunrise in", parts: [[pad(Math.floor(wait / 3600)), "hr"], [pad(Math.floor(wait / 60) % 60), "min"]] };
  }
  return { value: Math.floor(s / 3600), parts: [[pad(Math.floor(s / 60) % 60), "min"], [pad(s % 60), "sec"]] };
}

export default function Countdown() {
  const router = useRouter();
  const fieldRef = useRef(null);
  const numberRef = useRef(null);
  // All stay empty on the server; the run only exists in the visitor's browser.
  const [deadline, setDeadline] = useState(null);
  const [now, setNow] = useState(null);
  const [runKey, setRunKey] = useState(0);
  const [history, setHistory] = useState([]);
  const [since, setSince] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [unit, setUnit] = useState("hours");
  const [world, setWorld] = useState("night");
  const [preview, setPreview] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [moment, setMoment] = useState(null);
  const [finale, setFinale] = useState(false);

  useEffect(() => {
    setHistory(readHistory());
    setSince(readSince());
    setAttempts(readAttempts());
    setUnit(readPref("unit", UNITS));
    setWorld(readPref("world", WORLD_IDS));
  }, []);

  useEffect(() => {
    const target = getOrCreateDeadline();
    let timerId = null;
    let done = false;

    setDeadline(target);

    function tick() {
      const time = Date.now();
      if (time >= target) {
        if (done) return;
        done = true;
        completeRun(target);
        setNow(target);
        setFinale(true);
        return;
      }
      setNow(time);
      // Recalculate from the real deadline on every tick, avoiding drift.
      // Align updates to the next second and recover immediately after sleep.
      timerId = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    }

    function refresh() {
      window.clearTimeout(timerId);
      tick();
    }

    const onVisibility = () => {
      if (!document.hidden) refresh();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("focus", refresh);
    tick();

    return () => {
      done = true;
      window.clearTimeout(timerId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [runKey]);

  // The run is complete (and already logged): let the page fill with light, then move on.
  useEffect(() => {
    if (!finale) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => router.replace("/complete"), still ? 1200 : 2600);
    return () => window.clearTimeout(id);
  }, [finale, router]);

  const ready = deadline !== null && now !== null && since !== null;
  const remainingMs = ready ? Math.max(0, deadline - now) : DURATION_MS;
  const runStart = ready ? deadline - DURATION_MS : 0;
  const totalSeconds = Math.floor(remainingMs / 1000);
  const totalHours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const progress = ready ? Math.min(1, Math.max(0, (now - runStart) / DURATION_MS)) : 0;
  const fullDays = ready ? Math.floor((now - runStart) / DAY_MS) : 0;
  // Index of the current day (0-30); -1 before the deadline is known.
  const dayIndex = ready ? Math.min(TOTAL_DAYS - 1, Math.max(0, fullDays)) : -1;

  const countUp = ready ? Math.max(0, now - since) : 0;
  const best = bestMs(attempts);
  const newRecord = ready && countUp > best;
  const prDays = Math.floor(Math.max(best, countUp) / DAY_MS);
  // The track day where the count-up will pass the PR, while that is still ahead and inside this run.
  const ghostIndex = ready && !newRecord ? Math.ceil((since + best - runStart) / DAY_MS) - 1 : -1;

  const previewIndex = preview === null ? -1 : Math.min(TOTAL_DAYS - 1, Math.floor(preview * TOTAL_DAYS));
  const filled = finale ? 1 : preview ?? progress;
  // While previewing, the readings show what will be left on that day.
  const shown =
    preview === null
      ? reading(ready ? unit : "hours", remainingMs, now ?? 0)
      : reading(unit, (1 - preview) * DURATION_MS, runStart + preview * DURATION_MS);
  const trackDay = (preview === null ? Math.max(0, dayIndex) : previewIndex) + 1;

  useDocumentTitle(ready ? totalHours + "h " + pad(minutes) + "m · " + SITE_TITLE : null);

  // Before paint, so the number never shows at the wrong size; again once the real font has loaded.
  useLayoutEffect(() => {
    if (!ready) return;
    const fit = () => numberRef.current && fitNumber(numberRef.current);
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ready, shown.value]);

  // Where the light is, so the completed page can carry on from here.
  useEffect(() => {
    if (ready) document.documentElement.style.setProperty("--lit", filled);
  }, [ready, filled]);

  // One-time moments: a new PR, and days 7, 14 and 21 of each run.
  useEffect(() => {
    if (!ready || finale) return;
    if (newRecord && takeMoment("pr:" + since)) {
      setMoment("New PR. Past " + Math.floor(best / DAY_MS) + " days.");
      surge();
      return;
    }
    const mark = [21, 14, 7].find(days => fullDays >= days);
    if (!mark || !takeMoment("day" + mark + ":" + deadline)) return;
    [7, 14].filter(days => days < mark).forEach(days => takeMoment("day" + days + ":" + deadline));
    setMoment(MILESTONES[mark]);
    surge();
  }, [ready, finale, newRecord, best, since, fullDays, deadline]);

  useEffect(() => {
    if (!moment) return;
    const id = window.setTimeout(() => setMoment(null), 7000);
    return () => window.clearTimeout(id);
  }, [moment]);

  // A milestone: light runs all the way across to day 31, then settles back to today.
  function surge() {
    const el = fieldRef.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{}, { transform: "scaleX(1)", offset: 0.5 }, {}], { duration: 3600, delay: 1200, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
  }

  function chooseUnit(next) {
    if (next === unit) return;
    setUnit(next);
    savePref("unit", next);
    const el = numberRef.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ clipPath: "inset(-10% 100% -10% 0)" }, { clipPath: "inset(-10% -5% -10% 0)" }], { duration: 700, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }

  function chooseWorld(id) {
    setWorld(id);
    savePref("world", id);
    document.documentElement.dataset.world = id;
  }

  function restart(start) {
    if (!restartRun(start)) return false;
    setAttempts(readAttempts());
    setSince(readSince());
    setPreview(null);
    setRunKey(key => key + 1);
    return true;
  }

  function previewAt(event) {
    const box = event.currentTarget.getBoundingClientRect();
    setPreview(Math.min(0.9999, Math.max(0, (event.clientX - box.left) / box.width)));
  }

  function previewKey(event) {
    if (event.key === "Escape") return setPreview(null);
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const from = preview === null ? Math.max(0, dayIndex) : previewIndex;
    setPreview((Math.min(TOTAL_DAYS - 1, Math.max(0, from + step)) + 0.5) / TOTAL_DAYS);
  }


  const release = () => {
    setDragging(false);
    setPreview(null);
  };

  return (
    // Drawn in pure black and white so everything can invert where the light's edge crosses it; .tint then recolours the result.
    <div className={styles.stage}>
      <div
        ref={fieldRef}
        className={dragging ? styles.field + " " + styles.dragging : styles.field}
        style={{ transform: "scaleX(" + (ready ? filled : "var(--lit, 0)") + ")" }}
      />

      <div
        className={styles.days}
        role="slider"
        tabIndex={0}
        aria-label="Drag to preview any day"
        aria-valuemin={1}
        aria-valuemax={TOTAL_DAYS}
        aria-valuenow={trackDay}
        aria-valuetext={preview === null ? "Day " + trackDay + ", today" : "Previewing day " + trackDay}
        onPointerDown={event => {
          if (event.button > 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
          previewAt(event);
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) previewAt(event);
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={previewKey}
        onBlur={release}
      >
        {Array.from({ length: TOTAL_DAYS }, (_, i) => (
          <span
            key={i}
            className={[styles.day, i === dayIndex && styles.isToday, i === previewIndex && styles.isPreview, i === ghostIndex && styles.isGhost]
              .filter(Boolean)
              .join(" ")}
          >
            <span aria-hidden="true">{i === ghostIndex ? "PR" : i + 1}</span>
          </span>
        ))}
      </div>

      {ready && !finale && <div className={styles.minute} style={{ "--at": -((now / 1000) % 60) + "s" }} key={runKey} aria-hidden="true" />}

      {/* Busy until the browser's own run is read, so the 744-hour placeholder never shows */}
      <main className={finale ? styles.app + " " + styles.finale : styles.app} aria-busy={!ready}>
        <header className={styles.top}>
          <h1>31 days to tomorrow</h1>
          <div className={styles.options} role="group" aria-label="Colour">
            {WORLDS.map(option => (
              <button key={option.id} type="button" className={styles.option} aria-pressed={option.id === world} onClick={() => chooseWorld(option.id)}>
                {option.name}
              </button>
            ))}
          </div>
          <Link
            className={styles.link}
            href="/complete"
            aria-label={"Streak: " + history.length + " completed 31-day " + (history.length === 1 ? "run" : "runs") + ". View and rate them."}
          >
            Streak {history.length}
          </Link>
        </header>

        <section className={styles.center} aria-label="Countdown to tomorrow">
          <div className={styles.above}>
            <div className={styles.options} role="group" aria-label="Count in">
              {UNITS.map(option => (
                <button key={option} type="button" className={styles.option} aria-pressed={option === (ready ? unit : "hours")} onClick={() => chooseUnit(option)}>
                  {option[0].toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>
            <p className={styles.moment} role="status">
              {moment}
            </p>
            {!moment && (
              <p className={styles.dayLine}>
                {preview === null ? (
                  <>
                    Day {trackDay} of 31 <span className={styles.quiet}>{(progress * 100).toFixed(1)}% spent</span>
                  </>
                ) : (
                  <>
                    Day {trackDay} of 31 <span className={styles.quiet}>Preview</span>
                  </>
                )}
              </p>
            )}
          </div>

          <div
            className={styles.countdown}
            role="timer"
            aria-live="off"
            aria-label={totalHours + " total hours, " + minutes + " minutes and " + seconds + " seconds remaining"}
          >
            <span ref={numberRef} className={styles.number}>
              {shown.value}
            </span>
          </div>
        </section>

        <footer className={styles.bottom}>
          <div className={styles.fact}>
            <span className={styles.quiet}>{shown.label ?? "And"}</span>
            <span className={styles.clock}>
              {shown.parts.map(([value, label]) => (
                <span key={label}>
                  <span className={label === "sec" ? styles.digits : undefined}>{value}</span> <small>{label}</small>
                </span>
              ))}
            </span>
          </div>
          <SinceRestart since={since} />
          <div className={styles.fact}>
            <span className={styles.quiet}>{newRecord ? "New PR" : "PR"}</span>
            <span className={styles.value}>{prDays}d</span>
          </div>
          <blockquote className={styles.quote}>{QUOTE}.</blockquote>
          <div className={styles.restartSlot}>{ready && !finale && <Restart since={since} onRestart={restart} />}</div>
        </footer>
      </main>

      <div className={styles.tint} aria-hidden="true" />
    </div>
  );
}

function SinceRestart({ since }) {
  const [parts, setParts] = useState([]);

  useEffect(() => {
    if (since === null) return;
    function render() {
      const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
      setParts([[Math.floor(s / 86400), "d"], [pad(Math.floor(s / 3600) % 24), "h"], [pad(Math.floor(s / 60) % 60), "m"], [pad(s % 60), "s"]]);
    }
    render();
    const id = window.setInterval(render, 1000);
    return () => window.clearInterval(id);
  }, [since]);

  return (
    <div className={styles.fact}>
      <span className={styles.quiet}>Stand on it</span>
      <span className={styles.value} role="timer" aria-label="Time since this attempt began">
        {parts.map(([value, unit]) => (
          <span key={unit}>
            <span className={unit === "s" ? styles.digits : undefined}>{value}</span>
            {unit}{" "}
          </span>
        ))}
      </span>
    </div>
  );
}
