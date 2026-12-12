"use client";

import { useEffect, useRef, useState } from "react";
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
import { formatRange, pad } from "../lib/format";
import { useDocumentTitle } from "../lib/title";
import { WORLDS, WORLD_IDS } from "../lib/worlds";
import Restart from "./Restart";
import Sky from "./Sky";
import styles from "./page.module.css";

const UNITS = ["hours", "days", "minutes", "sunrises"];
const MILESTONES = { 7: "One week down.", 14: "Two weeks down.", 21: "Three weeks down. Ten days to go." };

// Moon phase glyph for the end of each day: a crescent on day 1, full on day 31. Lit side on the right.
const PHASE_R = 9;
const PHASES = Array.from({ length: TOTAL_DAYS }, (_, i) => {
  const lit = (i + 1) / TOTAL_DAYS;
  const rx = Math.abs(1 - 2 * lit) * PHASE_R;
  return "M0 " + -PHASE_R + "A" + PHASE_R + " " + PHASE_R + " 0 0 1 0 " + PHASE_R + "A" + rx.toFixed(2) + " " + PHASE_R + " 0 0 " + (lit < 0.5 ? 0 : 1) + " 0 " + -PHASE_R + "Z";
});

// shortcut: sunrise is fixed at 6:00 local time; use real sunrise times for the visitor's latitude if that matters.
function sunrises(now, deadline) {
  const next = new Date(now);
  next.setHours(6, 0, 0, 0);
  if (next.getTime() <= now) next.setDate(next.getDate() + 1);
  let count = 0;
  for (const day = new Date(next); day.getTime() <= deadline; day.setDate(day.getDate() + 1)) count++;
  return { count, next: next.getTime() };
}

// The big number and the clock beside it, in the chosen unit.
function reading(unit, remainingMs, now) {
  const s = Math.floor(remainingMs / 1000);
  if (unit === "days") {
    return { value: Math.floor(s / 86400), label: ["Days", "remaining"], parts: [[pad(Math.floor(s / 3600) % 24), "Hr"], [pad(Math.floor(s / 60) % 60), "Min"]] };
  }
  if (unit === "minutes") {
    return { value: Math.floor(s / 60).toLocaleString(), label: ["Minutes", "remaining"], parts: [[pad(s % 60), "Sec"]] };
  }
  if (unit === "sunrises") {
    const { count, next } = sunrises(now, now + remainingMs);
    const wait = Math.floor((next - now) / 1000);
    return { value: count, label: ["Sunrises", "to go"], parts: [[pad(Math.floor(wait / 3600)), "Next in"], [pad(Math.floor(wait / 60) % 60), "Min"]] };
  }
  return { value: Math.floor(s / 3600), label: ["Hours", "remaining"], parts: [[pad(Math.floor(s / 60) % 60), "Min"], [pad(s % 60), "Sec"]] };
}

export default function Countdown() {
  const router = useRouter();
  const skyRef = useRef(null);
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
  const [moment, setMoment] = useState(null);
  const [finale, setFinale] = useState(false);
  const tickRef = useRef(null);
  const lastTick = useRef(null);
  const lastHours = useRef(null);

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

  // The run is complete (and already logged): let the sunrise play, then move on.
  useEffect(() => {
    if (!finale) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const id = window.setTimeout(() => router.replace("/complete"), still ? 2000 : 6500);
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
  const shown = reading(ready ? unit : "hours", remainingMs, now ?? 0);
  const tickValue = shown.parts[shown.parts.length - 1][0];

  const countUp = ready ? Math.max(0, now - since) : 0;
  const best = bestMs(attempts);
  const newRecord = ready && countUp > best;
  const prDays = Math.floor(Math.max(best, countUp) / DAY_MS);
  // The track day where the count-up will pass the PR, while that is still ahead and inside this run.
  const ghostIndex = ready && !newRecord ? Math.ceil((since + best - runStart) / DAY_MS) - 1 : -1;

  const previewIndex = preview === null ? -1 : Math.min(TOTAL_DAYS - 1, Math.floor(preview * TOTAL_DAYS));
  const trackDay = (preview === null ? Math.max(0, dayIndex) : previewIndex) + 1;

  useDocumentTitle(ready ? totalHours + "h " + pad(minutes) + "m · " + SITE_TITLE : null);

  useEffect(() => {
    if (!ready) return;
    const changed = lastTick.current !== null && lastTick.current !== tickValue;
    lastTick.current = tickValue;
    const el = tickRef.current;
    if (!changed || !el || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { opacity: 0.35, filter: "blur(3px)", transform: "translateY(-3px)" },
        { opacity: 1, filter: "blur(0)", transform: "translateY(0)" }
      ],
      { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
  }, [ready, tickValue]);

  // Every hour that falls, a meteor falls.
  useEffect(() => {
    if (!ready) return;
    if (lastHours.current !== null && totalHours < lastHours.current) skyRef.current?.meteors(1, 0);
    lastHours.current = totalHours;
  }, [ready, totalHours]);

  // One-time moments: a new PR, and days 7, 14 and 21 of each run.
  useEffect(() => {
    if (!ready || finale) return;
    const sky = skyRef.current;
    if (newRecord && takeMoment("pr:" + since)) {
      setMoment("New PR. Past " + Math.floor(best / DAY_MS) + " days.");
      sky?.aurora(10);
      sky?.meteors(16, 7);
      return;
    }
    const mark = [21, 14, 7].find(days => fullDays >= days);
    if (!mark || !takeMoment("day" + mark + ":" + deadline)) return;
    [7, 14].filter(days => days < mark).forEach(days => takeMoment("day" + days + ":" + deadline));
    setMoment(MILESTONES[mark]);
    if (mark !== 14) sky?.meteors(mark === 7 ? 14 : 10, 6);
    if (mark !== 7) sky?.aurora(10);
  }, [ready, finale, newRecord, best, since, fullDays, deadline]);

  useEffect(() => {
    if (!moment) return;
    const id = window.setTimeout(() => setMoment(null), 7000);
    return () => window.clearTimeout(id);
  }, [moment]);

  function cycleUnit() {
    const next = UNITS[(UNITS.indexOf(unit) + 1) % UNITS.length];
    setUnit(next);
    savePref("unit", next);
    const el = numberRef.current;
    if (!el || typeof el.animate !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { opacity: 0, filter: "blur(14px)", transform: "scale(0.97)" },
        { opacity: 1, filter: "blur(0)", transform: "none" }
      ],
      { duration: 650, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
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
    skyRef.current?.eclipse();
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

  return (
    <>
      <Sky ref={skyRef} progress={preview ?? (ready ? progress : null)} world={world} streak={history.length} sunrise={finale} />
      <PastStars history={history} />
      {/* Busy until the browser's own run is read, so the 744-hour placeholder never shows */}
      <main className={finale ? styles.app + " " + styles.finale : styles.app} aria-busy={!ready}>
        <header className={styles.top}>
          <h1>
            <span className={styles.brandNum}>31</span> days <span className={styles.brandTail}>to tomorrow</span>
          </h1>
          <div className={styles.topRight}>
            <div className={styles.worlds} role="group" aria-label="Sky">
              {WORLDS.map(option => (
                <button
                  key={option.id}
                  type="button"
                  className={styles.world}
                  style={{ "--swatch": option.swatch }}
                  aria-pressed={option.id === world}
                  aria-label={option.name}
                  title={option.name}
                  onClick={() => chooseWorld(option.id)}
                />
              ))}
            </div>
            <Link
              className={styles.streak}
              href="/complete"
              aria-label={"Streak: " + history.length + " completed 31-day " + (history.length === 1 ? "run" : "runs") + ". View and rate them."}
            >
              <span className={styles.streakDot} aria-hidden="true" />
              <span className={styles.streakWord}>Streak</span> <strong>{history.length}</strong>
            </Link>
          </div>
        </header>

        <section className={styles.center} aria-label="Countdown to tomorrow">
          <div className={styles.reading}>
            <p className={styles.moment} role="status">
              {moment && (
                <span key={moment} className={styles.momentText}>
                  {moment}
                </span>
              )}
            </p>
            <div
              className={styles.countdown}
              role="timer"
              aria-live="off"
              aria-label={totalHours + " total hours, " + minutes + " minutes and " + seconds + " seconds remaining"}
            >
              <button
                ref={numberRef}
                type="button"
                className={styles.hoursNumber}
                style={{ "--len": String(shown.value).length }}
                onClick={cycleUnit}
                title="Change units"
                aria-label={"Showing " + shown.label[0].toLowerCase() + ". Change units."}
              >
                {shown.value}
              </button>

              <div className={styles.side}>
                {/* The label cycles too (for pointers; the number is the keyboard control), and its dots show there are four units */}
                <span className={styles.hoursLabel} onClick={cycleUnit}>
                  {shown.label[0]}{" "}
                  <br />
                  {shown.label[1]}
                  <span className={styles.unitDots} aria-hidden="true">
                    {UNITS.map(option => (
                      <span key={option} className={option === (ready ? unit : "hours") ? styles.unitDot + " " + styles.isOn : styles.unitDot} />
                    ))}
                  </span>
                </span>
                <div className={styles.clock}>
                  {shown.parts.map(([value], i) => (
                    <span key={i} className={styles.clockPart}>
                      {i > 0 && <span className={styles.clockSep} aria-hidden="true">:</span>}
                      <span className={i === shown.parts.length - 1 ? styles.clockValue + " " + styles.clockTick : styles.clockValue} ref={i === shown.parts.length - 1 ? tickRef : null}>
                        {value}
                      </span>
                    </span>
                  ))}
                </div>
                <div className={styles.clockLabels} aria-hidden="true">
                  {shown.parts.map(([, label]) => (
                    <span key={label}>{label}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className={styles.progress}>
            <div className={styles.progressMeta}>
              <span className={styles.label}>
                Day <strong>{trackDay}</strong> / 31
              </span>
              <span className={styles.label}>
                {preview === null ? (
                  <>
                    <strong>{(progress * 100).toFixed(1)}%</strong> spent
                  </>
                ) : (
                  <strong className={styles.accent}>Preview</strong>
                )}
              </span>
            </div>
            <div
              className={styles.dayTrack}
              role="slider"
              tabIndex={0}
              aria-label="Drag to see the moon on any day"
              aria-valuemin={1}
              aria-valuemax={TOTAL_DAYS}
              aria-valuenow={trackDay}
              aria-valuetext={preview === null ? "Day " + trackDay + ", today" : "Previewing day " + trackDay}
              onPointerDown={event => {
                event.currentTarget.setPointerCapture(event.pointerId);
                previewAt(event);
              }}
              onPointerMove={event => {
                if (event.currentTarget.hasPointerCapture(event.pointerId)) previewAt(event);
              }}
              onPointerUp={() => setPreview(null)}
              onPointerCancel={() => setPreview(null)}
              onKeyDown={previewKey}
              onBlur={() => setPreview(null)}
            >
              {Array.from({ length: TOTAL_DAYS }, (_, i) => (
                <span
                  key={i}
                  style={{ "--i": i }}
                  className={[
                    styles.day,
                    i < dayIndex && styles.isPast,
                    i === dayIndex && styles.isToday,
                    i === previewIndex && styles.isPreview,
                    i === ghostIndex && styles.isGhost
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <svg className={styles.phase} viewBox="-10 -10 20 20" aria-hidden="true">
                    <circle r={PHASE_R} />
                    <path d={PHASES[i]} />
                  </svg>
                  <span className={styles.dayNum} aria-hidden="true">
                    {i === ghostIndex ? "PR" : i + 1}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </section>

        <footer className={styles.bottom}>
          <blockquote className={styles.quote}>
            <span className={styles.quoteMark} aria-hidden="true">“</span>
            {QUOTE}.
          </blockquote>

          <div className={styles.since}>
            <SinceRestart since={since} />
            <div className={styles.sinceBlock}>
              <span className={styles.label}>{newRecord ? <strong className={styles.accent}>New PR</strong> : "PR"}</span>
              <span className={styles.sinceValue}>{prDays}d</span>
            </div>
            {ready && !finale && <Restart since={since} onRestart={restart} />}
          </div>
        </footer>
      </main>
    </>
  );
}

function SinceRestart({ since }) {
  const [text, setText] = useState("0d 00h 00m 00s");

  useEffect(() => {
    if (since === null) return;
    function render() {
      const s = Math.max(0, Math.floor((Date.now() - since) / 1000));
      setText(Math.floor(s / 86400) + "d " + pad(Math.floor(s / 3600) % 24) + "h " + pad(Math.floor(s / 60) % 60) + "m " + pad(s % 60) + "s");
    }
    render();
    const id = window.setInterval(render, 1000);
    return () => window.clearInterval(id);
  }, [since]);

  return (
    <div className={styles.sinceBlock}>
      <span className={styles.label}>Stand on it</span>
      <span className={styles.sinceValue} role="timer" aria-label="Time since this attempt began">
        {text}
      </span>
    </div>
  );
}

const scatter = (value, salt) => Math.abs((Math.sin(value * salt) * 43758.5453) % 1);

// Each completed run is a star, brighter the higher it was rated. Placed by its end time so it never moves.
function PastStars({ history }) {
  const [open, setOpen] = useState(null);
  if (history.length === 0) return null;

  return (
    <div className={styles.stars}>
      {history.map((run, i) => {
        const x = 6 + scatter(run.end, 1) * 88;
        const y = 10 + scatter(run.end, 1.37) * 13;
        const score = run.rating === null ? "unrated" : run.rating + "/10";
        return (
          <button
            key={run.end}
            type="button"
            className={x < 30 ? styles.star + " " + styles.starLeft : x > 70 ? styles.star + " " + styles.starRight : styles.star}
            style={{ left: x + "%", top: y + "%", "--glow": (run.rating === null ? 3 : 4 + run.rating * 1.4) + "px" }}
            aria-label={"Run " + (i + 1) + ", " + formatRange(run) + ", " + score}
            aria-expanded={open === i}
            onClick={() => setOpen(open === i ? null : i)}
            onBlur={() => setOpen(null)}
          >
            <span className={styles.starTip} aria-hidden="true">
              Run {i + 1} · {formatRange(run)} · {score}
            </span>
          </button>
        );
      })}
    </div>
  );
}
