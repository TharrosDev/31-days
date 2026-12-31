"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { DAY_MS, DURATION_MS, bestMs, exportBackup, parseBackup, readAttempts, readHistory, readPref, readSince, restoreBackup, saveHistory } from "../../lib/storage";
import { formatDate, formatRange, formatSpan } from "../../lib/format";
import { useDocumentTitle } from "../../lib/title";
import { WORLD_IDS } from "../../lib/worlds";
import styles from "./page.module.css";

export default function Completed() {
  // null until mounted: runs only exist in the visitor's browser.
  const [history, setHistory] = useState(null);
  const [selected, setSelected] = useState(0);
  const [saved, setSaved] = useState("");
  const [life, setLife] = useState(null);

  // Reads everything from this browser; runs again after a backup is restored.
  function load() {
    setLife({ attempts: readAttempts(), since: readSince(), now: Date.now() });
    document.documentElement.dataset.world = readPref("world", WORLD_IDS);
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

  // Going back, the countdown's light recedes from here to today.
  useEffect(() => {
    if (history) document.documentElement.style.setProperty("--lit", history.length ? 1 : 0);
  }, [history]);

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
    // Every finished run leaves the page fully lit; before the first one it is dark.
    // The light starts wherever the countdown left it and carries on from there.
    <main className={history?.length === 0 ? styles.app + " " + styles.unlit : styles.app}>
      <div className={styles.field} style={{ transform: "scaleX(" + (history === null ? "var(--lit, 0)" : history.length ? 1 : 0) + ")" }} />
      <header className={styles.top}>
        <Link className={styles.brand} href="/" aria-label="31 days to tomorrow, back to the countdown">
          31 days to tomorrow
        </Link>
        <Link className={styles.back} href="/">
          Back to the countdown
        </Link>
      </header>

      {history !== null && (
        <>
          <section className={styles.lead} aria-label="Completed 31-day runs">
            {!run ? (
              <>
                <h1>Nothing completed yet.</h1>
                <p className={styles.empty}>When your 31 days run out, they land here to be rated, and the countdown starts again.</p>
              </>
            ) : (
              <>
                <h1>{selected === history.length - 1 ? "Tomorrow is here." : "Run " + number + "."}</h1>
                <p className={styles.range}>{"Run " + number + ", " + formatRange(run)}</p>

                <h2 id="rate-label">{run.rating === null ? "Rate these 31 days" : "Your rating"}</h2>
                <div className={styles.scale} role="group" aria-labelledby="rate-label">
                  {Array.from({ length: 10 }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      className={i < (run.rating ?? 0) ? styles.isLit : undefined}
                      aria-label={i + 1 + " out of 10"}
                      aria-pressed={run.rating === i + 1}
                      onClick={() => rate(i + 1)}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <p className={styles.saved} aria-live="polite">{saved}</p>
              </>
            )}
          </section>

          <div className={styles.record}>
            {life && <Lifetime history={history} {...life} />}
            {run && (
              <section>
                <h2>Every run</h2>
                <div className={styles.rows}>
                  {history
                    .map((entry, i) => (
                      <button key={entry.end} type="button" className={styles.row} aria-current={i === selected} onClick={() => open(i)}>
                        <span className={styles.name}>Run {i + 1}</span>
                        <span>{formatRange(entry)}</span>
                        <span className={styles.amount}>{entry.rating === null ? "Unrated" : entry.rating + "/10"}</span>
                        <span className={styles.bar} style={{ "--part": (entry.rating ?? 0) / 10 }} aria-hidden="true" />
                      </button>
                    ))
                    .reverse()}
                </div>
              </section>
            )}
            <Backup onRestore={load} />
          </div>
        </>
      )}
    </main>
  );
}

// Totals across every attempt, then each attempt as a bar out of 31 days.
function Lifetime({ history, attempts, since, now }) {
  const current = Math.max(0, now - since);
  const lengths = [...attempts.map(a => a.end - a.start), current];
  const rated = history.filter(run => run.rating !== null);
  const stats = [
    ["Days standing", Math.floor(lengths.reduce((sum, ms) => sum + ms, 0) / DAY_MS) + "d"],
    ["Longest", Math.floor(Math.max(bestMs(attempts), current) / DAY_MS) + "d"],
    ["Attempts", lengths.length],
    ["Average rating", rated.length ? (rated.reduce((sum, run) => sum + run.rating, 0) / rated.length).toFixed(1) : "–"]
  ];
  // Bars share one scale; an attempt can outlast a single 31-day run.
  const top = Math.max(...lengths, DURATION_MS);

  return (
    <section>
      <h2>Lifetime</h2>
      <dl className={styles.stats}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {attempts.length > 0 && (
        <ol className={styles.rows} reversed>
          <li className={styles.row}>
            <span className={styles.name}>Now</span>
            <span>Since {formatDate(since)}</span>
            <span className={styles.amount}>{formatSpan(current)}</span>
            <span className={styles.bar} style={{ "--part": current / top }} aria-hidden="true" />
          </li>
          {[...attempts].reverse().map((attempt, i) => (
            <li key={attempt.end} className={styles.row}>
              <span className={styles.name}>Attempt {attempts.length - i}</span>
              <span>{formatRange(attempt)}</span>
              <span className={styles.amount}>{formatSpan(attempt.end - attempt.start)}</span>
              <span className={styles.bar} style={{ "--part": (attempt.end - attempt.start) / top }} aria-hidden="true" />
            </li>
          ))}
        </ol>
      )}
    </section>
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
    <section>
      <h2 id="backup-label">Backup</h2>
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
    </section>
  );
}
