import { DAY_MS } from "./storage";

export const pad = value => String(value).padStart(2, "0");

export const formatDate = ms => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
export const formatRange = run => formatDate(run.start) + " – " + formatDate(run.end);

// "4d 07h"
export const formatSpan = ms => Math.floor(ms / DAY_MS) + "d " + pad(Math.floor(ms / 3600000) % 24) + "h";
