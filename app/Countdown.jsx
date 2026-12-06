"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DURATION_MS, completeRun, getOrCreateDeadline, readHistory } from "../lib/storage";
import { PR_DAYS, QUOTE, SINCE_START_ISO, SITE_TITLE, TOTAL_DAYS } from "../lib/config";
import { useDocumentTitle } from "../lib/title";
import Sky from "./Sky";
import styles from "./page.module.css";

const DAY_MS = 24 * 60 * 60 * 1000;

const pad = value => String(value).padStart(2, "0");

// Moon phase glyph for the end of each day: a crescent on day 1, full on day 31. Lit side on the right.
const PHASE_R = 9;
const PHASES = Array.from({ length: TOTAL_DAYS }, (_, i) => {
  const lit = (i + 1) / TOTAL_DAYS;
  const rx = Math.abs(1 - 2 * lit) * PHASE_R;
  return "M0 " + -PHASE_R + "A" + PHASE_R + " " + PHASE_R + " 0 0 1 0 " + PHASE_R + "A" + rx.toFixed(2) + " " + PHASE_R + " 0 0 " + (lit < 0.5 ? 0 : 1) + " 0 " + -PHASE_R + "Z";
});

export default function Countdown() {
  const router = useRouter();
  // Both stay null on the server; the deadline only exists in the visitor's browser.
  const [deadline, setDeadline] = useState(null);
  const [now, setNow] = useState(null);
  const [streak, setStreak] = useState(0);
  const secondsRef = useRef(null);
  const lastSeconds = useRef(null);

  useEffect(() => {
    const target = getOrCreateDeadline();
    let timerId = null;
    let done = false;

    setDeadline(target);
    setStreak(readHistory().length);

    function tick() {
      const time = Date.now();
      if (time >= target) {
        if (done) return;
        done = true;
        completeRun(target);
        router.replace("/complete");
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
  }, [router]);

  const ready = deadline !== null && now !== null;
  const remainingMs = ready ? Math.max(0, deadline - now) : DURATION_MS;
  const totalSeconds = Math.floor(remainingMs / 1000);
  const totalHours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  // Index of the current day (0-30); -1 before the deadline is known.
  const dayIndex = ready
    ? Math.min(TOTAL_DAYS - 1, Math.max(0, Math.floor((now - (deadline - DURATION_MS)) / DAY_MS)))
    : -1;

  useDocumentTitle(ready ? totalHours + "h " + pad(minutes) + "m · " + SITE_TITLE : null);

  useEffect(() => {
    if (!ready) return;
    const changed = lastSeconds.current !== null && lastSeconds.current !== seconds;
    lastSeconds.current = seconds;
    const el = secondsRef.current;
    if (!changed || !el || typeof el.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate(
      [
        { opacity: 0.2, filter: "blur(6px)", transform: "translateY(-4px)" },
        { opacity: 1, filter: "blur(0)", transform: "translateY(0)" }
      ],
      { duration: 600, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
  }, [ready, seconds]);

  const elapsedPct = ready ? Math.min(100, Math.max(0, (1 - remainingMs / DURATION_MS) * 100)) : 0;
  const day = Math.max(0, dayIndex) + 1;

  return (
    <>
      <Sky progress={ready ? elapsedPct / 100 : null} />
      <main className={styles.app}>
        <header className={styles.top}>
          <h1>
            <span className={styles.brandNum}>31</span> days to tomorrow
          </h1>
          <Link
            className={styles.streak}
            href="/complete"
            aria-label={"Streak: " + streak + " completed 31-day " + (streak === 1 ? "run" : "runs") + ". View and rate them."}
          >
            <span className={styles.streakDot} aria-hidden="true" />
            Streak <strong>{streak}</strong>
          </Link>
        </header>

        <section className={styles.center} aria-label="Countdown to tomorrow">
          <div
            className={styles.countdown}
            role="timer"
            aria-live="off"
            aria-label={totalHours + " total hours, " + minutes + " minutes and " + seconds + " seconds remaining"}
          >
            <span className={styles.hoursNumber}>{totalHours}</span>

            <div className={styles.side}>
              <span className={styles.hoursLabel}>
                Hours{" "}
                <br />
                remaining
              </span>
              <div className={styles.clock} aria-label="Minutes and seconds remaining">
                <span className={styles.clockValue}>{pad(minutes)}</span>
                <span className={styles.clockSep} aria-hidden="true">:</span>
                <span className={styles.clockValue + " " + styles.clockSeconds} ref={secondsRef}>{pad(seconds)}</span>
              </div>
              <div className={styles.clockLabels} aria-hidden="true">
                <span>Min</span>
                <span>Sec</span>
              </div>
            </div>
          </div>

          <div className={styles.progress}>
            <div className={styles.progressMeta}>
              <span className={styles.label}>
                Day <strong>{day}</strong> / 31
              </span>
              <span className={styles.label}>
                <strong>{elapsedPct.toFixed(1)}%</strong> spent
              </span>
            </div>
            <div className={styles.dayTrack} aria-hidden="true">
              {Array.from({ length: TOTAL_DAYS }, (_, i) => (
                <span
                  key={i}
                  style={{ "--i": i }}
                  className={[styles.day, i < dayIndex && styles.isPast, i === dayIndex && styles.isToday].filter(Boolean).join(" ")}
                >
                  <svg className={styles.phase} viewBox="-10 -10 20 20">
                    <circle r={PHASE_R} />
                    <path d={PHASES[i]} />
                  </svg>
                  <span className={styles.dayNum}>{i + 1}</span>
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

          <SinceRestart />
        </footer>
      </main>
    </>
  );
}

const SINCE_START = new Date(SINCE_START_ISO).getTime();

function SinceRestart() {
  const [text, setText] = useState("0d 00h 00m 00s");

  useEffect(() => {
    function render() {
      const s = Math.max(0, Math.floor((Date.now() - SINCE_START) / 1000));
      setText(Math.floor(s / 86400) + "d " + pad(Math.floor(s / 3600) % 24) + "h " + pad(Math.floor(s / 60) % 60) + "m " + pad(s % 60) + "s");
    }
    render();
    const id = window.setInterval(render, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className={styles.since}>
      <div className={styles.sinceBlock}>
        <span className={styles.label}>Stand on it</span>
        <span className={styles.sinceValue} role="timer" aria-label="Time since December 6">{text}</span>
      </div>
      <div className={styles.sinceBlock}>
        <span className={styles.label}>PR</span>
        <span className={styles.sinceValue}>{PR_DAYS}d</span>
      </div>
    </div>
  );
}
