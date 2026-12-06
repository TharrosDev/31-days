"use client";

import { useEffect, useRef } from "react";

const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

// One full-screen pass: violet night sky, drifting nebula, stars, a colossal moon whose lit
// fraction is the run's progress, a small second moon crossing the sky, and two ridgelines.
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

void main() {
  float m = min(uRes.x, uRes.y);
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / m;
  float k = clamp(uProgress, 0.0, 1.0);

  vec3 dawn = vec3(0.30, 0.88, 0.72);
  vec3 zenith = mix(vec3(0.016, 0.012, 0.058), vec3(0.018, 0.045, 0.105), k);
  vec3 low = mix(vec3(0.125, 0.062, 0.280), vec3(0.085, 0.250, 0.330), k);
  vec3 col = mix(low, zenith, smoothstep(0.0, 0.85, uv.y));
  col += mix(vec3(0.34, 0.11, 0.46), dawn, k) * exp(-uv.y * mix(5.5, 3.2, k)) * mix(0.32, 0.75, k);
  col += vec3(1.0, 0.86, 0.52) * exp(-uv.y * 14.0) * k * k * 0.35;
  vec3 skyBase = col;

  vec2 np = p * 1.4 + uPointer * 0.02;
  float n = fbm(np * 1.6 + vec2(uTime * 0.012, -uTime * 0.008));
  float band = exp(-pow((p.y - 0.32 * p.x - 0.2 + 0.28 * (n - 0.5)) * 2.4, 2.0));
  float neb = band * smoothstep(0.32, 0.86, fbm(np * 3.1 - vec2(uTime * 0.018, 0.0)));
  col += neb * mix(vec3(0.48, 0.14, 0.58), vec3(0.14, 0.52, 0.56), n) * 0.38 * (1.0 - 0.45 * k);

  float starVis = smoothstep(0.06, 0.5, uv.y) * (1.0 - 0.65 * k);
  vec2 sp = p + uPointer * 0.006;
  col += vec3(0.82, 0.86, 1.0) * stars(sp * 95.0, 0.14, 0.16) * starVis * 0.8;
  col += vec3(1.0, 0.93, 0.98) * stars(sp * 34.0 + 17.0, 0.07, 0.11) * starVis;

  vec3 halo = mix(vec3(0.58, 0.38, 0.98), vec3(0.45, 1.0, 0.85), k);
  // A small, farther moon crosses the top of the sky over the 31 days, passing behind the big one.
  vec2 halfSize = 0.5 * uRes / m;
  vec2 sc = vec2(mix(-0.78, 0.78, k) * halfSize.x, halfSize.y * (0.76 + 0.08 * sin(k * 3.14159))) + uPointer * 0.01;
  vec2 sq = (p - sc) / 0.028;
  float sr = length(sq);
  float sdisk = smoothstep(1.0 + 1.5 / (m * 0.028), 1.0 - 1.5 / (m * 0.028), sr);
  float slit = max(dot(vec3(sq, sqrt(max(0.0, 1.0 - sr * sr))), normalize(vec3(0.8, 0.25, 0.55))), 0.0);
  col = mix(col, vec3(0.9, 0.86, 1.0) * (0.08 + 0.75 * slit), sdisk);
  col += halo * exp(-max(sr - 1.0, 0.0) * 1.2) * 0.05 * (1.0 - sdisk);

  // The moon rises from behind the ridges on arrival, then holds.
  vec2 mc = vec2(0.0, 0.07 - 0.42 * (1.0 - uRise)) + uPointer * 0.014;
  float R = 0.36;
  vec2 mq = (p - mc) / R;
  float r = length(mq);
  float aa = 1.5 / (m * R);
  float disk = smoothstep(1.0 + aa, 1.0 - aa, r);
  // The alien sun sits behind the moon on day 1 (new) and behind the viewer on day 31 (full).
  float phi = acos(1.0 - 2.0 * mix(0.012, 1.0, k));
  vec3 L = normalize(vec3(sin(phi), 0.16 * sin(phi), -cos(phi)));
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec3 nrm = vec3(mq, z);
  float lit = dot(nrm, L);
  float terminator = smoothstep(-0.03, 0.1, lit);
  float maria = smoothstep(0.42, 0.72, fbm(mq * 1.7 + 4.0));
  float albedo = (0.8 - 0.34 * maria) * (0.8 + 0.32 * fbm(mq * 6.5 + 11.0));
  vec3 surface = mix(vec3(0.80, 0.80, 0.99), vec3(0.76, 1.0, 0.92), k) * albedo;
  vec3 moon = surface * (0.12 + 0.88 * max(lit, 0.0)) * terminator * mix(0.55, 1.0, pow(z, 0.4)) * 0.6;
  moon += vec3(0.085, 0.055, 0.17) * albedo * (0.55 + 0.45 * z) * (1.0 - terminator);
  moon += halo * smoothstep(0.9, 1.0, r) * 0.16;
  col = mix(col, moon + skyBase * 0.12, disk);
  col += halo * exp(-max(r - 1.0, 0.0) * 6.5) * 0.15 * mix(0.25, 1.0, k) * (1.0 - disk);

  float x = p.x;
  float py = 1.5 / uRes.y;
  float farRidge = 0.12 + 0.075 * fbm(vec2((x + uPointer.x * 0.01) * 1.5 + 3.0, 0.5));
  col = mix(col, mix(vec3(0.07, 0.035, 0.15), vec3(0.04, 0.13, 0.17), k) + low * 0.25, smoothstep(farRidge + py, farRidge - py, uv.y));
  float nearRidge = 0.05 + 0.085 * fbm(vec2((x + uPointer.x * 0.025) * 2.3 + 20.0, 1.0)) + 0.012 * noise(vec2(x * 16.0, 4.0));
  col += mix(vec3(0.3, 0.12, 0.42), dawn, k) * smoothstep(5.0 * py, 0.0, abs(uv.y - nearRidge)) * mix(0.08, 0.3, k);
  col = mix(col, vec3(0.012, 0.008, 0.03), smoothstep(nearRidge + py, nearRidge - py, uv.y));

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

const easeOut = t => 1 - Math.pow(1 - t, 4);

// progress (0-1) sets the moon's phase and how near the dawn is; null keeps the sky dark until it is known.
// Without WebGL the canvas stays empty and the body's CSS gradient is the sky.
export default function Sky({ progress }) {
  const canvasRef = useRef(null);
  const progressRef = useRef(progress);
  const redrawRef = useRef(null);

  useEffect(() => {
    progressRef.current = progress;
    redrawRef.current?.();
  }, [progress]);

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
    const uniform = name => gl.getUniformLocation(program, name);
    const uRes = uniform("uRes");
    const uTime = uniform("uTime");
    const uProgress = uniform("uProgress");
    const uRise = uniform("uRise");
    const uPointer = uniform("uPointer");

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const pointer = { x: 0, y: 0 };
    const eased = { x: 0, y: 0 };
    let riseStart = null;
    let frame = 0;
    let last = 0;
    let lost = false;

    function draw(now) {
      if (lost || progressRef.current == null) return;
      riseStart ??= now;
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
      gl.uniform2f(uRes, width, height);
      gl.uniform1f(uTime, still ? 40 : (now - start) / 1000);
      gl.uniform1f(uProgress, progressRef.current);
      gl.uniform1f(uRise, still ? 1 : easeOut(Math.min(1, (now - riseStart) / 3400)));
      gl.uniform2f(uPointer, eased.x, eased.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.style.opacity = "1";
    }

    function loop(now) {
      frame = window.requestAnimationFrame(loop);
      if (now - last < 33) return; // ~30fps is plenty for a sky that drifts
      last = now;
      draw(now);
    }

    const redraw = () => draw(performance.now());
    const onPointer = event => {
      pointer.x = event.clientX / window.innerWidth - 0.5;
      pointer.y = 0.5 - event.clientY / window.innerHeight;
    };
    // shortcut: a lost context falls back to the CSS sky until reload; rebuild the program here if that proves common.
    const onLost = event => {
      event.preventDefault();
      lost = true;
      canvas.style.opacity = "0";
    };

    canvas.addEventListener("webglcontextlost", onLost);
    if (still) {
      redrawRef.current = redraw;
      window.addEventListener("resize", redraw);
      redraw();
    } else {
      window.addEventListener("pointermove", onPointer);
      frame = window.requestAnimationFrame(loop);
    }

    return () => {
      redrawRef.current = null;
      window.cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("resize", redraw);
      window.removeEventListener("pointermove", onPointer);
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
