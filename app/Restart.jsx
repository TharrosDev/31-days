"use client";

import { useId, useState } from "react";
import { earliestRestart } from "../lib/storage";
import styles from "./page.module.css";

// datetime-local wants local wall-clock time, "2026-12-06T02:00".
const toLocalInput = ms => new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const formatMoment = ms => new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// A restart is a slip: pick when the new run began, then hold for three seconds so it is never a mis-tap.
export default function Restart({ since, onRestart }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const [prefilled, setPrefilled] = useState("");
  const [holding, setHolding] = useState(false);
  const [error, setError] = useState("");
  const id = useId();

  function show() {
    const now = toLocalInput(Date.now());
    setWhen(now);
    setPrefilled(now);
    setError("");
    setOpen(true);
  }

  function commit() {
    setHolding(false);
    // An untouched field means right now, to the second.
    const start = when === prefilled ? Date.now() : new Date(when).getTime();
    if (onRestart(start)) return setOpen(false);
    setError("Pick a time after " + formatMoment(earliestRestart(since, Date.now())) + " and not in the future.");
  }

  function startHold(event) {
    if (event.type === "keydown") {
      if ((event.key !== " " && event.key !== "Enter") || event.repeat) return;
      event.preventDefault();
    }
    setHolding(true);
  }

  const stopHold = () => setHolding(false);

  if (!open) {
    return (
      <button type="button" className={styles.restart} onClick={show}>
        Restart
      </button>
    );
  }

  return (
    <div className={styles.restartPanel} role="group" aria-labelledby={id + "title"}>
      <span className={styles.label} id={id + "title"}>
        Restart the run
      </span>
      <label className={styles.restartField}>
        <span className={styles.label}>New run started</span>
        <input
          type="datetime-local"
          value={when}
          min={toLocalInput(earliestRestart(since, Date.now()))}
          max={toLocalInput(Date.now())}
          onChange={event => setWhen(event.target.value)}
        />
      </label>
      <div className={styles.restartActions}>
        <button type="button" className={styles.cancel} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button
          type="button"
          className={holding ? styles.hold + " " + styles.holding : styles.hold}
          aria-describedby={id + "hint"}
          onPointerDown={startHold}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={startHold}
          onKeyUp={stopHold}
          onBlur={stopHold}
          onContextMenu={event => event.preventDefault()}
          onAnimationEnd={commit}
        >
          {holding ? "Keep holding" : "Hold to restart"}
        </button>
      </div>
      <span id={id + "hint"} className={styles.srOnly}>
        Press and hold for three seconds. This logs your current attempt and starts a new 31 days.
      </span>
      <p className={styles.restartError} role="alert">
        {error}
      </p>
    </div>
  );
}
