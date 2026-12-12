"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DAY_MS, bestMs, exportBackup, parseBackup, readAttempts, readHistory, readPref, readSince, restoreBackup, saveHistory } from "../../lib/storage";
import { formatDate, formatRange, formatSpan } from "../../lib/format";
import { useDocumentTitle } from "../../lib/title";
import { WORLD_IDS } from "../../lib/worlds";
import Sky from "../Sky";
import styles from "./page.module.css";

const CHART_W = 520;

export default function Completed() {
  // null until mounted: runs only exist in the visitor's browser.
  const [history, setHistory] = useState(null);
  const [selected, setSelected] = useState(0);
  const [saved, setSaved] = useState("");
  const [life, setLife] = useState(null);
  const [world, setWorld] = useState("night");

  // Reads everything from this browser; runs again after a backup is restored.
  function load() {
    setLife({ attempts: readAttempts(), since: readSince(), now: Date.now() });
    const savedWorld = readPref("world", WORLD_IDS);
    setWorld(savedWorld);
    document.documentElement.dataset.world = savedWorld;
    const runs = readHistory();
    // Open on the newest unrated run, else the newest run.
    let open = runs.length - 1;
    for (let i = runs.length - 1; i >= 0; i--) {
      if (runs[i].rating === null) {
        open = i;
        break;
      }
    }
    setHistory(runs);
    setSelected(Math.max(0, open));
    setSaved("");
  }

  useEffect(load, []);

  const run = history?.[selected];
  const number = selected + 1;

  useDocumentTitle(run ? "Run " + number + " · 31 days to tomorrow" : null);

  function rate(score) {
    const next = history.map((entry, i) => (i === selected ? { ...entry, rating: score } : entry));
    setHistory(next);
    setSaved(saveHistory(next) ? "Saved. Run " + number + " is a " + score + " out of 10." : "Couldn't save. This browser is blocking storage.");
  }

  function open(i) {
    setSelected(i);
    setSaved("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <Sky progress={1} world={world} streak={history?.length ?? 0} />
      <main className={styles.app}>
        <header className={styles.top}>
          <Link className={styles.brand} href="/" aria-label="31 days to tomorrow, back to the countdown">
            <span className={styles.brandNum}>31</span> days to tomorrow
          </Link>
        </header>
        <section className={styles.content} aria-label="Completed 31-day runs">
          {history === null ? null : !run ? (
            <>
              <div>
                <h1>Nothing completed yet.</h1>
                <p className={styles.empty}>When your 31 days run out, they land here to be rated, and the countdown starts again.</p>
              </div>
              {life && <Lifetime history={history} {...life} />}
              <Backup onRestore={load} />
              <BackLink />
            </>
          ) : (
            <>
              <div>
                <h1>{selected === history.length - 1 ? "Tomorrow is here." : "Run " + number + "."}</h1>
                <p className={styles.range}>{"Run " + number + " · " + formatRange(run)}</p>

                <div className={styles.rate}>
                  <span className={styles.sectionLabel} id="rate-label">
                    {run.rating === null ? "Rate these 31 days" : "Your rating"}
                  </span>
                  <div className={styles.scale} role="group" aria-labelledby="rate-label">
                    {Array.from({ length: 10 }, (_, i) => (
                      <button key={i} type="button" aria-label={i + 1 + " out of 10"} aria-pressed={run.rating === i + 1} onClick={() => rate(i + 1)}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <p className={styles.saved} aria-live="polite">{saved}</p>
                </div>
              </div>

              {life && <Lifetime history={history} {...life} />}
              <RatingTrend history={history} />

              <div className={styles.history}>
                <span className={styles.sectionLabel}>Every run</span>
                <div className={styles.runs}>
                  {history
                    .map((entry, i) => (
                      <button key={entry.end} type="button" className={styles.run} aria-current={i === selected} onClick={() => open(i)}>
                        <span className={styles.runN}>Run {i + 1}</span>
                        <span className={styles.runDates}>{formatRange(entry)}</span>
                        <span className={entry.rating === null ? styles.runScore + " " + styles.isEmpty : styles.runScore}>
                          {entry.rating === null ? "Unrated" : entry.rating + "/10"}
                        </span>
                      </button>
                    ))
                    .reverse()}
                </div>
              </div>

              <Backup onRestore={load} />
              <BackLink />
            </>
          )}
        </section>
      </main>
    </>
  );
}

function BackLink() {
  return (
    <Link className={styles.back} href="/">
      Back to the countdown
    </Link>
  );
}

// Totals across every attempt, then the attempts themselves as a mountain range: each peak is how long one lasted.
function Lifetime({ history, attempts, since, now }) {
  const current = Math.max(0, now - since);
  const lengths = [...attempts.map(a => a.end - a.start), current];
  const rated = history.filter(run => run.rating !== null);
  const stats = [
    ["Days standing", Math.floor(lengths.reduce((sum, ms) => sum + ms, 0) / DAY_MS) + "d"],
    ["Longest", Math.floor(Math.max(bestMs(attempts), current) / DAY_MS) + "d"],
    ["Attempts", lengths.length],
    ["Avg rating", rated.length ? (rated.reduce((sum, run) => sum + run.rating, 0) / rated.length).toFixed(1) : "–"]
  ];

  const top = Math.max(...lengths, DAY_MS);
  const slot = CHART_W / lengths.length;
  const x = i => (i + 0.5) * slot;
  const y = ms => 118 - (ms / top) * 92;
  // Valleys sit between neighbouring peaks, a little above the baseline so the range reads as one ridge.
  const line = "M0 118" + lengths.map((ms, i) => "L" + x(i).toFixed(1) + " " + y(ms).toFixed(1) + (i < lengths.length - 1 ? "L" + ((i + 1) * slot).toFixed(1) + " 112" : "")).join("") + "L" + CHART_W + " 118";
  const labelled = lengths.length <= 16;

  return (
    <div className={styles.history}>
      <span className={styles.sectionLabel}>Lifetime</span>
      <dl className={styles.stats}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className={styles.sectionLabel}>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {attempts.length > 0 && (
        <>
          <div className={styles.ridgeWrap}>
            <svg
              className={styles.chart}
              viewBox={"0 0 " + CHART_W + " 120"}
              role="img"
              aria-label={"Attempt lengths, oldest first: " + lengths.map((ms, i) => (i === lengths.length - 1 ? "now " : "") + formatSpan(ms)).join(", ")}
            >
              <path className={styles.ridge} d={line + "L" + CHART_W + " 120L0 120Z"} />
              <path className={styles.ridgeLine} d={line} />
            </svg>
            {/* Markers and labels are HTML so their text stays the same size however narrow the chart gets. */}
            <div className={styles.peaks} aria-hidden="true">
              {lengths.map((ms, i) => (
                <span
                  key={i}
                  className={i === lengths.length - 1 ? styles.peakMark + " " + styles.isNow : styles.peakMark}
                  style={{ left: (x(i) / CHART_W) * 100 + "%", top: (y(ms) / 120) * 100 + "%" }}
                >
                  {labelled && (
                    <span className={styles.peakLabel}>
                      {i === lengths.length - 1 ? "Now " : ""}
                      {Math.floor(ms / DAY_MS)}d
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>
          <ol className={styles.runs} reversed>
            {[...attempts].reverse().map(attempt => (
              <li key={attempt.end} className={styles.run}>
                <span className={styles.runN}>Attempt</span>
                <span className={styles.runDates}>{formatRange(attempt)}</span>
                <span className={styles.runScore}>{formatSpan(attempt.end - attempt.start)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}

// Ratings across runs, once there are two to compare.
function RatingTrend({ history }) {
  const rated = history.map((run, i) => ({ n: i + 1, rating: run.rating })).filter(run => run.rating !== null);
  if (rated.length < 2) return null;
  const x = i => (i / (rated.length - 1)) * (CHART_W - 24) + 12;
  const y = rating => 92 - ((rating - 1) / 9) * 76;

  return (
    <div className={styles.history}>
      <span className={styles.sectionLabel}>Ratings</span>
      <div className={styles.ridgeWrap}>
        <svg
          className={styles.chart}
          viewBox={"0 0 " + CHART_W + " 100"}
          role="img"
          aria-label={"Ratings by run: " + rated.map(run => "run " + run.n + ", " + run.rating).join("; ")}
        >
          <path className={styles.ridgeLine} d={rated.map((run, i) => (i ? "L" : "M") + x(i) + " " + y(run.rating)).join("")} />
        </svg>
        <div className={styles.peaks} aria-hidden="true">
          {rated.map((run, i) => (
            <span key={run.n} className={styles.peakMark} style={{ left: (x(i) / CHART_W) * 100 + "%", top: y(run.rating) + "%" }}>
              <span className={styles.peakLabel}>{run.rating}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

// Everything lives in this browser only, so offer a file to keep and a way to bring it back.
function Backup({ onRestore }) {
  const [pending, setPending] = useState(null);
  const [note, setNote] = useState("");
  const fileRef = useRef(null);
  const restoreRef = useRef(null);
  const cancelRef = useRef(null);

  useEffect(() => {
    if (pending) cancelRef.current?.focus();
  }, [pending]);

  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(exportBackup(), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "31-days-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setPending(null);
    setNote("Backup saved to your downloads.");
  }

  async function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be picked again
    if (!file) return;
    const backup = parseBackup(await file.text().catch(() => null));
    setPending(backup);
    setNote(backup ? "" : "That file isn't a 31 days backup. Pick the .json file you downloaded here.");
  }

  function restore() {
    if (!restoreBackup(pending)) return setNote("Couldn't restore. This browser is blocking storage.");
    const from = pending.exportedAt;
    setPending(null);
    onRestore();
    setNote("Restored" + (from ? " the backup from " + formatDate(from) : "") + ".");
    restoreRef.current?.focus();
  }

  return (
    <div className={styles.history}>
      <span className={styles.sectionLabel} id="backup-label">
        Backup
      </span>
      <p className={styles.backupText}>Your countdown, runs and attempts live only in this browser. Keep a copy, or move them to another device.</p>
      <div className={styles.actions} role="group" aria-labelledby="backup-label">
        <button type="button" className={styles.action} onClick={download}>
          Download backup
        </button>
        <button ref={restoreRef} type="button" className={styles.action} onClick={() => fileRef.current?.click()}>
          Restore from file
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className={styles.srOnly} tabIndex={-1} aria-hidden="true" onChange={pick} />
      </div>

      {pending && (
        <div className={styles.confirm} role="group" aria-labelledby="restore-label">
          <p id="restore-label">
            Replace everything in this browser with the backup{pending.exportedAt ? " from " + formatDate(pending.exportedAt) : ""}? It holds{" "}
            {plural(pending.history.length, "completed run")} and {plural(pending.attempts.length, "attempt")}.
          </p>
          <div className={styles.actions}>
            <button
              ref={cancelRef}
              type="button"
              className={styles.action}
              onClick={() => {
                setPending(null);
                restoreRef.current?.focus();
              }}
            >
              Cancel
            </button>
            <button type="button" className={styles.action + " " + styles.primary} onClick={restore}>
              Replace
            </button>
          </div>
        </div>
      )}

      <p className={styles.saved} aria-live="polite">
        {note}
      </p>
    </div>
  );
}
