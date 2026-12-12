"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import { WORLDS } from "../lib/worlds";

const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// One full-screen pass. Back to front: sky, nebula, stars, aurora, comet, small moon, rings (back),
// the big moon (lit fraction = progress), rings (front), third moon, clouds, sunrise, meteors, ridges, ridge lights.
const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform float uProgress;
uniform float uRise;
uniform vec2 uPointer;
uniform vec3 uPal[16];
uniform float uStreak;
uniform float uSeed;
uniform float uNight;
uniform vec2 uSeason;
uniform float uAurora;
uniform float uEclipse;
uniform float uSunrise;
uniform vec4 uMeteors[8];

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

float stars(vec2 q, float density, float size) {
  vec2 cell = floor(q);
  float h = hash(cell);
  if (h > density) return 0.0;
  vec2 offset = vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5;
  float d = length(fract(q) - 0.5 - offset * 0.7);
  float twinkle = 0.55 + 0.45 * sin(uTime * (0.6 + 2.4 * hash(cell + 5.0)) + 6.283 * h);
  return smoothstep(size * (0.5 + hash(cell + 1.3)), 0.0, d) * twinkle;
}

float nearRidgeAt(float x) {
  return 0.05 + 0.085 * fbm(vec2(x * 2.3 + 20.0, 1.0)) + 0.012 * noise(vec2(x * 16.0, 4.0));
}

float disc(vec2 q, float px) {
  return smoothstep(1.0 + px, 1.0 - px, length(q));
}

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  vec2 halfSize = 0.5 * uRes / m;
  float k = clamp(uProgress, 0.0, 1.0);
  float d1 = hash(vec2(uSeed, 1.7));
  float d2 = hash(vec2(uSeed, 8.3));
  float d3 = hash(vec2(uSeed, 3.9));
  float d4 = hash(vec2(uSeed, 6.1));
  float d5 = hash(vec2(uSeed, 11.0));

  vec3 zenith = mix(uPal[0], uPal[1], k);
  vec3 low = mix(uPal[2], uPal[3], k);
  vec3 dawn = uPal[5];
  vec3 halo = mix(uPal[10], uPal[11], k);
  vec3 col = mix(low, zenith, smoothstep(0.0, 0.85, uv.y));
  col += mix(uPal[4], dawn, k) * exp(-uv.y * mix(5.5, 3.2, k)) * mix(0.32, 0.75, k);
  col += vec3(1.0, 0.86, 0.52) * exp(-uv.y * 14.0) * k * k * 0.35;
  // Local daytime washes the night paler; it never becomes day.
  col = mix(col, col * 1.35 + low * 0.3, (1.0 - uNight) * 0.55);
  vec3 skyBase = col;

  // Nebula: its place, tilt and colour change with the date.
  vec2 np = p * 1.4 + uPointer * 0.02 + vec2(d1 * 7.0, d2 * 5.0);
  float n = fbm(np * 1.6 + vec2(uTime * 0.012, -uTime * 0.008));
  float band = exp(-pow((p.y - (0.32 + 0.5 * (d2 - 0.5)) * p.x - 0.2 - 0.3 * (d1 - 0.5) + 0.28 * (n - 0.5)) * 2.4, 2.0));
  float neb = band * smoothstep(0.32, 0.86, fbm(np * 3.1 - vec2(uTime * 0.018, 0.0)));
  col += neb * mix(uPal[6], uPal[7], clamp(n + (d3 - 0.5) * 0.6, 0.0, 1.0)) * 0.38 * (1.0 - 0.45 * k);

  float starVis = smoothstep(0.06, 0.5, uv.y) * (1.0 - 0.65 * k) * mix(0.4, 1.0, uNight) * (1.0 - uSunrise);
  float density = 0.7 + 0.6 * d4;
  vec2 sp = p + uPointer * 0.006;
  col += vec3(0.82, 0.86, 1.0) * stars(sp * 95.0, 0.14 * density, 0.16) * starVis * 0.8;
  col += vec3(1.0, 0.93, 0.98) * stars(sp * 34.0 + 17.0, 0.07 * density, 0.11) * starVis;

  if (uAurora > 0.001) {
    float base = 0.04 + 0.22 * fbm(vec2(p.x * 1.3 + uTime * 0.03, 2.0));
    float rays = 0.45 + 0.55 * noise(vec2(p.x * 38.0 + uTime * 0.5, uTime * 0.2));
    float curtain = smoothstep(base - 0.01, base + 0.04, p.y) * exp(-max(p.y - base, 0.0) * 3.2) * rays;
    col += mix(uPal[11], uPal[7], clamp((p.y - base) * 2.0, 0.0, 1.0)) * curtain * uAurora * 0.6;
  }

  if (uStreak >= 2.0) {
    vec2 v = p - vec2(-0.55 * halfSize.x, 0.62 * halfSize.y) - uPointer * 0.008;
    vec2 tail = normalize(vec2(-0.75, 0.4));
    float along = dot(v, tail);
    float perp = length(v - tail * along);
    float plume = step(0.0, along) * exp(-along * 4.5) * exp(-perp * perp / (0.00002 + along * along * 0.012));
    col += mix(uPal[11], vec3(0.9, 0.95, 1.0), 0.5) * (plume * 0.35 + exp(-length(v) * m * 0.25) * 0.9);
  }

  // A small, farther moon crosses the top of the sky over the 31 days, passing behind the big one.
  vec2 sc = vec2(mix(-0.78, 0.78, k) * halfSize.x, halfSize.y * (0.76 + 0.08 * sin(k * 3.14159))) + uPointer * 0.01;
  vec2 sq = (p - sc) / 0.028;
  float sr = length(sq);
  float sdisk = disc(sq, 1.5 / (m * 0.028));
  float slit = max(dot(vec3(sq, sqrt(max(0.0, 1.0 - sr * sr))), normalize(vec3(0.8, 0.25, 0.55))), 0.0);
  col = mix(col, vec3(0.9, 0.86, 1.0) * (0.08 + 0.75 * slit), sdisk);
  col += halo * exp(-max(sr - 1.0, 0.0) * 1.2) * 0.05 * (1.0 - sdisk);

  // The big moon rises from behind the ridges on arrival, then holds.
  vec2 mc = vec2(0.0, 0.07 - 0.42 * (1.0 - uRise)) + uPointer * 0.014;
  float R = 0.36;
  vec2 mq = (p - mc) / R;
  float r = length(mq);
  float disk = disc(mq, 1.5 / (m * R));

  // Rings join the sky after the first completed run.
  float ringBack = 0.0;
  float ringFront = 0.0;
  if (uStreak >= 1.0) {
    vec2 rq = vec2(0.96 * mq.x + 0.28 * mq.y, -0.28 * mq.x + 0.96 * mq.y);
    float e = length(vec2(rq.x, rq.y / 0.2));
    float ring = smoothstep(1.32, 1.38, e) * smoothstep(1.9, 1.82, e) * (0.65 + 0.35 * sin(e * 55.0));
    ringBack = ring * step(0.0, rq.y);
    ringFront = ring * step(rq.y, 0.0);
  }
  vec3 ringCol = mix(uPal[8], uPal[9], k) * (0.22 + 0.4 * k);
  col += ringCol * ringBack * 0.6;

  if (r < 1.05) {
    // The alien sun sits behind the moon on day 1 (new) and behind the viewer on day 31 (full).
    float phi = acos(1.0 - 2.0 * mix(0.012, 1.0, k));
    vec3 L = normalize(vec3(sin(phi), 0.16 * sin(phi), -cos(phi)));
    float z = sqrt(max(0.0, 1.0 - r * r));
    float lit = dot(vec3(mq, z), L);
    float terminator = smoothstep(-0.03, 0.1, lit);
    float maria = smoothstep(0.42, 0.72, fbm(mq * 1.7 + 4.0));
    float albedo = (0.8 - 0.34 * maria) * (0.8 + 0.32 * fbm(mq * 6.5 + 11.0));
    vec3 surface = mix(uPal[8], uPal[9], k) * albedo;
    vec3 moon = surface * (0.12 + 0.88 * max(lit, 0.0)) * terminator * mix(0.55, 1.0, pow(z, 0.4)) * 0.6;
    moon += uPal[12] * albedo * (0.55 + 0.45 * z) * (1.0 - terminator);
    // A restart turns the moon copper and dark before it waxes again.
    moon = mix(moon, moon * vec3(1.0, 0.36, 0.22) * 0.75 + vec3(0.07, 0.014, 0.01) * albedo, uEclipse);
    moon += mix(halo, vec3(1.0, 0.45, 0.3), uEclipse * 0.7) * smoothstep(0.9, 1.0, r) * 0.16;
    col = mix(col, moon + skyBase * 0.12, disk);
  }
  col += mix(halo, vec3(1.0, 0.45, 0.3), uEclipse * 0.7) * exp(-max(r - 1.0, 0.0) * 6.5) * 0.15 * mix(0.25, 1.0, max(k, uEclipse)) * (1.0 - disk);
  col = mix(col, ringCol * 1.1, ringFront * 0.55);

  if (uStreak >= 3.0) {
    vec2 tq = (p - vec2(0.72 * halfSize.x, 0.5 * halfSize.y) - uPointer * 0.02) / 0.045;
    float tr = length(tq);
    float tl = max(dot(vec3(tq, sqrt(max(0.0, 1.0 - tr * tr))), normalize(vec3(-0.6, 0.3, 0.6))), 0.0);
    col = mix(col, mix(uPal[8], vec3(1.0, 0.85, 0.75), 0.4) * (0.06 + 0.6 * tl) * (0.85 + 0.3 * noise(tq * 4.0)), disc(tq, 1.5 / (m * 0.045)));
  }

  // Some days are cloudy.
  float cloudAmt = smoothstep(0.5, 0.95, d5);
  if (cloudAmt > 0.0) {
    float c = fbm(vec2(p.x * 1.1 + uTime * 0.006, p.y * 3.2 + d1 * 9.0));
    float cover = smoothstep(0.52, 0.78, c) * smoothstep(0.12, 0.3, uv.y) * smoothstep(0.75, 0.45, uv.y) * cloudAmt;
    col = mix(col, mix(low, zenith, 0.4) * 0.85 + halo * 0.06 * k, cover * 0.85);
  }

  // The finale: an alien sun crests the ridges and floods the sky.
  if (uSunrise > 0.001) {
    vec2 sunAt = (vec2(0.7, mix(0.02, 0.3, uSunrise)) * uRes - 0.5 * uRes) / m;
    float sd = length(p - sunAt);
    col = mix(col, dawn * 1.1 + vec3(0.25, 0.2, 0.1), uSunrise * 0.55 * (1.0 - uv.y * 0.6));
    col += vec3(1.0, 0.92, 0.75) * (exp(-sd * 7.0) * 0.8 + smoothstep(0.05, 0.045, sd)) * uSunrise;
  }

  for (int i = 0; i < 8; i++) {
    vec4 mt = uMeteors[i];
    float age = (uTime - mt.w) / 0.9;
    if (age < 0.0 || age > 1.0) continue;
    vec2 dir = vec2(cos(mt.z), sin(mt.z));
    vec2 head = mt.xy + dir * age;
    float len = 0.3 * smoothstep(0.0, 0.25, age);
    vec2 rel = p - head;
    float along = clamp(dot(rel, -dir), 0.0, len);
    float dist = length(rel + dir * along);
    float fade = (1.0 - along / max(len, 0.001)) * smoothstep(1.0, 0.7, age) * smoothstep(0.0, 0.08, age);
    col += vec3(0.95, 0.97, 1.0) * (exp(-dist * m * 0.9) * 0.9 + exp(-dist * m * 0.15) * 0.12) * fade;
  }

  float py = 1.5 / uRes.y;
  // Seasons follow the real calendar: snow on the upper slopes in winter, haze in summer.
  float farRidge = 0.12 + 0.075 * fbm(vec2((p.x + uPointer.x * 0.01) * 1.5 + 3.0, 0.5));
  vec3 snow = mix(uPal[8], uPal[9], k) * 0.62 * (0.22 + 0.3 * k + 0.2 * (1.0 - uNight) + 0.4 * uSunrise);
  vec3 farCol = mix(uPal[13], uPal[14], k) + low * 0.25;
  float farSnow = uSeason.x * smoothstep(farRidge - 0.035, farRidge - 0.005, uv.y) * smoothstep(0.4, 0.62, noise(vec2(p.x * 14.0, uv.y * 40.0)));
  col = mix(col, mix(farCol, snow, farSnow * 0.55), smoothstep(farRidge + py, farRidge - py, uv.y));
  col = mix(col, low * 1.25 + mix(uPal[4], dawn, k) * 0.15, uSeason.y * 0.35 * exp(-max(uv.y - 0.05, 0.0) * 7.0));
  float nearX = p.x + uPointer.x * 0.025;
  float nearRidge = nearRidgeAt(nearX);
  col += mix(uPal[4], dawn, k) * smoothstep(5.0 * py, 0.0, abs(uv.y - nearRidge)) * mix(0.08, 0.3, max(k, uSunrise));
  float nearSnow = uSeason.x * smoothstep(nearRidge - 0.025, nearRidge - 0.003, uv.y) * smoothstep(0.4, 0.65, noise(vec2(p.x * 45.0, uv.y * 120.0)));
  col = mix(col, mix(uPal[15], snow * 0.7, nearSnow * 0.6), smoothstep(nearRidge + py, nearRidge - py, uv.y));

  // One light on the near ridge for every finished day of the run.
  float lights = floor(k * 31.0 + 0.0001);
  if (uv.y < 0.3 && lights > 0.0) {
    float left = -halfSize.x * 0.94;
    float spacing = halfSize.x * 1.88 / 31.0;
    float slot = floor((nearX - left) / spacing);
    for (int j = -1; j <= 1; j++) {
      float s = slot + float(j);
      if (s < 0.0 || s >= lights) continue;
      float lx = left + (s + 0.2 + 0.6 * hash(vec2(s, 4.2))) * spacing;
      float ly = nearRidgeAt(lx) - 0.01 - 0.02 * hash(vec2(s, 9.1));
      float dd = length(vec2((nearX - lx) * m, (uv.y - ly) * uRes.y));
      float flicker = 0.85 + 0.15 * sin(uTime * (2.0 + 3.0 * hash(vec2(s, 2.0))) + s);
      col += vec3(1.0, 0.78, 0.42) * (exp(-dd * 0.9) * 1.2 + exp(-dd * 0.12) * 0.12) * flicker;
    }
  }

  col *= 1.0 - 0.32 * pow(length(uv - 0.5) * 1.25, 2.0);
  col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

function buildProgram(gl) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("Sky shader failed to compile.", gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

const METEOR_SLOTS = 8;
const METEOR_LIFE = 0.9;
const IDLE_MS = 120000;
const LOW_BATTERY_IDLE_MS = 15000;
const ease = t => 1 - Math.pow(1 - t, 4);
const easeInOut = t => (t < 0.5 ? 8 * t ** 4 : 1 - Math.pow(-2 * t + 2, 4) / 2);
// 0 → 1 → 0 over an event's span.
const swell = (event, t) => (event && t > event.start && t < event.start + event.span ? Math.sin(((t - event.start) / event.span) * Math.PI) : 0);

// Clock-derived inputs: local time of day, today's seed, and the season.
function calendar(date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const dayOfYear = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5;
  const localDay = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 864e5);
  // shortcut: seasons assume the Northern Hemisphere; flip winter and summer by latitude if visitors are south of the equator.
  const wave = Math.cos(((dayOfYear - 15) / 365.25) * 2 * Math.PI);
  return {
    night: 0.5 + 0.5 * Math.cos((hour / 24) * 2 * Math.PI),
    seed: localDay % 997,
    winter: Math.min(1, Math.max(0, wave * 1.6 - 0.2)),
    summer: Math.min(1, Math.max(0, -wave * 1.6 - 0.2))
  };
}

// progress (0-1) sets the moon's phase and the dawn; null keeps the sky dark until it is known.
// The ref exposes meteors(count, overSeconds), aurora(seconds) and eclipse() for the page's moments.
// Without WebGL the canvas stays empty and the body's CSS gradient is the sky.
export default function Sky({ progress, world = "night", streak = 0, sunrise = false, ref }) {
  const canvasRef = useRef(null);
  const inputs = useRef({ progress, world, streak, sunrise });
  const api = useRef(null);

  useImperativeHandle(ref, () => ({
    meteors: (count, over) => api.current?.meteors(count, over),
    aurora: seconds => api.current?.event("aurora", seconds),
    eclipse: () => api.current?.event("eclipse", 4)
  }), []);

  useEffect(() => {
    inputs.current.progress = progress;
    if (api.current?.still) api.current.redraw();
  }, [progress]);

  useEffect(() => {
    Object.assign(inputs.current, { world, streak, sunrise });
    api.current?.wake();
  }, [world, streak, sunrise]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    const program = gl && buildProgram(gl);
    if (!program) return;

    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const name of ["uRes", "uTime", "uProgress", "uRise", "uPointer", "uPal", "uStreak", "uSeed", "uNight", "uSeason", "uAurora", "uEclipse", "uSunrise", "uMeteors"]) {
      u[name] = gl.getUniformLocation(program, name);
    }

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const pointer = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    const meteors = new Float32Array(METEOR_SLOTS * 4).fill(-100);
    const pending = [];
    const events = {};
    let shown = null;
    let palette = null; // the colours on screen, easing toward the chosen world's
    let paletteMoving = false;
    let riseStart = null;
    let sunriseStart = null;
    let frame = 0;
    let last = 0;
    let lastDraw = 0;
    let lastActive = performance.now();
    let lowBattery = false;
    let running = false;
    let lost = false;

    const seconds = now => (now - start) / 1000;

    function spawn(birth) {
      const size = Math.min(canvas.clientWidth, canvas.clientHeight) || 1;
      const halfX = (0.5 * canvas.clientWidth) / size;
      const halfY = (0.5 * canvas.clientHeight) / size;
      const x = (Math.random() * 1.6 - 0.8) * halfX;
      // Fall towards the middle of the sky.
      const angle = x > 0 ? Math.PI + 0.35 + Math.random() * 0.35 : -0.35 - Math.random() * 0.35;
      pending.push({ x, y: (0.25 + Math.random() * 0.7) * halfY, angle, birth });
    }

    function draw(now) {
      if (lost) return;
      const target = inputs.current.progress;
      if (target == null) return;
      riseStart ??= now;
      const t = still ? 40 : seconds(now);
      const dt = lastDraw ? Math.min(0.25, (now - lastDraw) / 1000) : 1;
      lastDraw = now;
      // Ease the moon between phases; slower through an eclipse so the waning reads.
      const tau = events.eclipse && t < events.eclipse.start + events.eclipse.span ? 1.2 : 0.35;
      shown = shown === null || still ? target : shown + (target - shown) * (1 - Math.exp(-dt / tau));

      if (inputs.current.sunrise) sunriseStart ??= t;
      const sunriseLevel = sunriseStart === null ? 0 : still ? 1 : easeInOut(Math.min(1, (t - sunriseStart) / 5.5));

      for (let slot = 0; slot < METEOR_SLOTS; slot++) {
        if (t - meteors[slot * 4 + 3] <= METEOR_LIFE) continue;
        const next = pending.findIndex(meteor => meteor.birth <= t);
        if (next === -1) break;
        const meteor = pending.splice(next, 1)[0];
        meteors.set([meteor.x, meteor.y, meteor.angle, t], slot * 4);
      }

      // The sky is soft, so it renders below device resolution to stay cool on phones.
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(canvas.clientWidth * scale);
      const height = Math.round(canvas.clientHeight * scale);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
      }
      eased.x += (pointer.x - eased.x) * 0.05;
      eased.y += (pointer.y - eased.y) * 0.05;
      const sky = calendar(new Date());
      const colours = (WORLDS.find(world => world.id === inputs.current.world) ?? WORLDS[0]).palette.flat();
      // Crossfade worlds over about a second. dt is capped because waking from idle reports a long gap.
      const step = 1 - Math.exp(-Math.min(dt, 0.04) / 0.3);
      paletteMoving = false;
      if (palette === null || still) palette = Float32Array.from(colours);
      else
        for (let i = 0; i < colours.length; i++) {
          palette[i] += (colours[i] - palette[i]) * step;
          if (Math.abs(colours[i] - palette[i]) > 0.002) paletteMoving = true;
        }

      gl.uniform2f(u.uRes, width, height);
      gl.uniform1f(u.uTime, t);
      gl.uniform1f(u.uProgress, shown);
      gl.uniform1f(u.uRise, still ? 1 : ease(Math.min(1, (now - riseStart) / 3400)));
      gl.uniform2f(u.uPointer, eased.x, eased.y);
      gl.uniform3fv(u.uPal, palette);
      gl.uniform1f(u.uStreak, inputs.current.streak);
      gl.uniform1f(u.uSeed, sky.seed);
      gl.uniform1f(u.uNight, sky.night);
      gl.uniform2f(u.uSeason, sky.winter, sky.summer);
      gl.uniform1f(u.uAurora, swell(events.aurora, t));
      gl.uniform1f(u.uEclipse, swell(events.eclipse, t));
      gl.uniform1f(u.uSunrise, sunriseLevel);
      gl.uniform4fv(u.uMeteors, meteors);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.opacity = "1";
    }

    // Something is still moving, so the low-power pause has to wait.
    function busy(now) {
      const t = seconds(now);
      const target = inputs.current.progress;
      return (
        pending.length > 0 ||
        meteors.some((value, i) => i % 4 === 3 && t - value < METEOR_LIFE) ||
        Object.values(events).some(event => t < event.start + event.span) ||
        paletteMoving ||
        (sunriseStart !== null && t - sunriseStart < 6) ||
        (riseStart !== null && now - riseStart < 3400) ||
        (target != null && shown !== null && Math.abs(target - shown) > 1e-4)
      );
    }

    function loop(now) {
      // Low-power sky: freeze after a quiet spell (sooner on low battery) until the next touch.
      if (now - lastActive > (lowBattery ? LOW_BATTERY_IDLE_MS : IDLE_MS) && !busy(now)) {
        running = false;
        return;
      }
      frame = window.requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30fps is plenty for a sky that drifts
      last = now;
      draw(now);
    }

    function redraw() {
      draw(performance.now());
    }

    function wake() {
      if (still) return redraw();
      if (running || lost) return;
      running = true;
      last = 0;
      lastDraw = 0;
      frame = window.requestAnimationFrame(loop);
    }

    function active() {
      lastActive = performance.now();
      wake();
    }

    api.current = {
      still,
      wake,
      redraw,
      meteors(count, over) {
        if (still) return;
        const t = seconds(performance.now());
        for (let i = 0; i < count; i++) spawn(t + Math.random() * over);
        pending.sort((a, b) => a.birth - b.birth);
        active();
      },
      event(name, span) {
        if (still) return;
        events[name] = { start: seconds(performance.now()), span };
        active();
      }
    };

    // Press and hold on open sky for a meteor shower.
    let holdTimer = 0;
    let showerTimer = 0;
    const stopShower = () => {
      window.clearTimeout(holdTimer);
      window.clearInterval(showerTimer);
    };
    const onPointerDown = event => {
      active();
      if (still || event.button > 0 || event.target.closest?.("a, button, input, label, select, textarea, [role='slider']")) return;
      stopShower();
      holdTimer = window.setTimeout(() => {
        showerTimer = window.setInterval(() => api.current?.meteors(1, 0.05), 140);
      }, 350);
    };
    const onPointerMove = event => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = 0.5 - event.clientY / window.innerHeight;
      active();
    };
    // shortcut: a lost context falls back to the CSS sky until reload; rebuild the program here if that proves common.
    const onLost = event => {
      event.preventDefault();
      lost = true;
      canvas.style.opacity = "0";
    };

    let battery = null;
    const checkBattery = () => {
      lowBattery = !battery.charging && battery.level <= 0.2;
    };
    navigator.getBattery?.().then(result => {
      battery = result;
      checkBattery();
      battery.addEventListener("levelchange", checkBattery);
      battery.addEventListener("chargingchange", checkBattery);
    }, () => {});

    canvas.addEventListener("webglcontextlost", onLost);
    window.addEventListener("resize", wake);
    window.addEventListener("keydown", active);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopShower);
    window.addEventListener("pointercancel", stopShower);
    wake();

    return () => {
      api.current = null;
      stopShower();
      window.cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("resize", wake);
      window.removeEventListener("keydown", active);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopShower);
      window.removeEventListener("pointercancel", stopShower);
      battery?.removeEventListener("levelchange", checkBattery);
      battery?.removeEventListener("chargingchange", checkBattery);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        opacity: 0,
        transition: "opacity 2.4s cubic-bezier(0.16, 1, 0.3, 1)"
      }}
    />
  );
}
