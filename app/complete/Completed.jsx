"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DAY_MS, bestMs, readAttempts, readHistory, readPref, readSince, saveHistory } from "../../lib/storage";
import { formatRange, formatSpan } from "../../lib/format";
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

  useEffect(() => {
    setLife({ attempts: readAttempts(), since: readSince(), now: Date.now() });
    setWorld(readPref("world", WORLD_IDS));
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
  }, []);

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
        <section className={styles.content} aria-label="Completed 31-day runs">
          {history === null ? null : !run ? (
            <>
              <div>
                <h1>Nothing completed yet.</h1>
                <p className={styles.empty}>When your 31 days run out, they land here to be rated, and the countdown starts again.</p>
              </div>
              {life && <Lifetime history={history} {...life} />}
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

// Totals across every attempt, then the attempts themselves as a ridge: each peak is how long one lasted.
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
  const x = i => (lengths.length === 1 ? CHART_W / 2 : (i / (lengths.length - 1)) * (CHART_W - 24) + 12);
  const y = ms => 112 - (ms / top) * 96;
  const line = lengths.map((ms, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(ms).toFixed(1)).join("");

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
          <svg
            className={styles.chart}
            viewBox={"0 0 " + CHART_W + " 120"}
            role="img"
            aria-label={"Attempt lengths, oldest first: " + lengths.map((ms, i) => (i === lengths.length - 1 ? "now " : "") + formatSpan(ms)).join(", ")}
          >
            <path className={styles.ridge} d={line + "L" + x(lengths.length - 1) + " 120L" + x(0) + " 120Z"} />
            <path className={styles.ridgeLine} d={line} />
            {lengths.map((ms, i) => (
              <circle key={i} className={i === lengths.length - 1 ? styles.now : styles.peak} cx={x(i)} cy={y(ms)} r={i === lengths.length - 1 ? 4 : 3} />
            ))}
          </svg>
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
  const y = rating => 92 - ((rating - 1) / 9) * 80;

  return (
    <div className={styles.history}>
      <span className={styles.sectionLabel}>Ratings</span>
      <svg
        className={styles.chart}
        viewBox={"0 0 " + CHART_W + " 100"}
        role="img"
        aria-label={"Ratings by run: " + rated.map(run => "run " + run.n + ", " + run.rating).join("; ")}
      >
        <path className={styles.ridgeLine} d={rated.map((run, i) => (i ? "L" : "M") + x(i) + " " + y(run.rating)).join("")} />
        {rated.map((run, i) => (
          <g key={run.n}>
            <circle className={styles.peak} cx={x(i)} cy={y(run.rating)} r={3.5} />
            <text className={styles.chartLabel} x={x(i)} y={y(run.rating) - 10} textAnchor="middle">
              {run.rating}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
