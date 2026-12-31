// Fits a big number to the page: as tall as --max-size allows, then widened or narrowed with the font's own width axis
// until its ink touches both margins. Only if even the narrowest cut is too wide does it get smaller.
const WIDTHS = [
  { stretch: 75, keyword: "condensed", weight: 600 }, // thin strokes look weak when condensed
  { stretch: 100, keyword: "normal", weight: 500 },
  { stretch: 125, keyword: "expanded", weight: 500 }
];
const PROBE = 200; // px
const mix = (a, b, t) => a + (b - a) * t;

export function fitNumber(el) {
  const room = el.parentElement.clientWidth;
  const text = el.textContent;
  el.style.fontSize = el.style.marginLeft = "";
  const style = getComputedStyle(el);
  const tallest = parseFloat(style.fontSize);
  const tracking = parseFloat(style.letterSpacing) / tallest;

  const pen = document.createElement("canvas").getContext("2d");

  el.style.fontSize = PROBE + "px";
  const cuts = WIDTHS.map(({ stretch, keyword, weight }) => {
    // Space the font leaves around the first and last digits, so the ink lines up with the text above and below.
    pen.font = weight + " " + keyword + " " + PROBE + "px " + style.fontFamily;
    const last = pen.measureText(text[text.length - 1]);
    const before = -pen.measureText(text[0]).actualBoundingBoxLeft / PROBE;
    const after = (last.width - last.actualBoundingBoxRight) / PROBE;
    el.style.fontStretch = stretch + "%";
    el.style.fontWeight = weight;
    // Ink width of the number at 1px
    return { stretch, weight, before, ink: el.getBoundingClientRect().width / PROBE - tracking - before - after };
  });

  const wanted = room / tallest;
  const [narrow, normal, wide] = cuts;
  const [a, b] = wanted < normal.ink ? [narrow, normal] : [normal, wide];
  const t = Math.min(1, Math.max(0, (wanted - a.ink) / (b.ink - a.ink)));
  const size = Math.min(tallest, room / mix(a.ink, b.ink, t));

  el.style.fontSize = size + "px";
  el.style.fontStretch = mix(a.stretch, b.stretch, t) + "%";
  el.style.fontWeight = Math.round(mix(a.weight, b.weight, t));
  el.style.marginLeft = -mix(a.before, b.before, t) * size + "px";
}
