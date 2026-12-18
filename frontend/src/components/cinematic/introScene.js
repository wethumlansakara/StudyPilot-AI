import { createMesh, createProgram, FULLSCREEN_VERTEX, runStage } from "../../lib/webgl";

// The dark stage of the intro: aurora curtains, and dust that swirls in
// and becomes the compass emblem two seconds after the start.

const AURORA = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime, uExit;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float t = uTime * 0.55;
  vec3 c = vec3(0.012, 0.018, 0.042);

  for (int n = 0; n < 4; n++) {
    float i = float(n);
    float bend = sin(p.x * 1.5 + t + i * 1.9) * 0.2 + sin(p.x * 3.3 - t * 0.7 + i) * 0.07;
    float y = p.y - bend - (i - 1.5) * 0.17;
    float streak = 0.35 + 0.9 * noise(vec2(p.x * 9.0 + i * 13.0 + t, t * 0.5));
    // A bright hem with light drifting up from it, like a curtain
    float curtain = (y > 0.0 ? exp(-y * 4.6) : exp(y * 15.0)) + exp(-abs(y) * 60.0) * 0.8;
    vec3 tint = n == 2 ? vec3(1.0, 0.78, 0.22) * 0.5 : mix(vec3(0.07, 0.2, 0.95), vec3(0.3, 0.55, 1.0), i / 3.0);
    c += tint * curtain * streak * 0.5;
  }

  // Keep the middle darker so the emblem and the words stay crisp
  c *= smoothstep(0.05, 0.75, length(p * vec2(0.8, 1.0))) * 0.75 + 0.25;
  c *= smoothstep(0.0, 0.7, uTime) * (1.0 - uExit * 0.6);
  c += (hash(gl_FragCoord.xy + uTime) - 0.5) / 128.0;
  color = vec4(c, 1.0);
}`;

const DUST_VERTEX = `#version 300 es
precision highp float;
in vec3 aStart, aTarget;
in vec4 aSeed; // delay, size, hue, 1 = orbits the emblem
uniform vec2 uRes, uCenter;
uniform float uTime, uExit, uUnit, uDpr;
out vec4 vColor;

mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

void main() {
  float k = smoothstep(0.0, 1.0, uTime - 0.25 - aSeed.x * 0.75);

  vec3 from = aStart;
  from.xz *= turn(uTime * 0.5 + 2.0 - length(aStart.xz) * 0.2);
  from.yz *= turn(0.5);

  vec3 to = aTarget;
  if (aSeed.w > 0.5) {
    to.xz *= turn(uTime * (1.1 + aSeed.x * 0.7));
    // Two rings, tipped toward the viewer so they clear the emblem
    to.yz *= turn(0.95);
    to.xy *= turn(aSeed.z > 0.45 ? 0.5 : -0.5);
  } else {
    to.xz *= turn((1.0 - smoothstep(0.9, 2.2, uTime)) * 3.2);
  }

  vec3 pos = mix(from, to, k);
  pos.xy *= turn((1.0 - k) * k * 5.0);
  pos.xy *= 1.0 + uExit * uExit * 2.5;
  pos.z += uExit * (3.0 + aSeed.x * 4.0);

  float depth = 6.5 - pos.z;
  float scale = 6.5 / max(depth, 0.1);
  vec2 px = uCenter + pos.xy * uUnit * scale;

  // Emblem dust hands over to the solid emblem, orbiters stay lit
  float glow = aSeed.w > 0.5 ? 1.0 : 1.0 - smoothstep(2.0, 2.5, uTime) * 0.9;
  float twinkle = 0.65 + 0.35 * sin(uTime * 6.0 + aSeed.x * 60.0);
  float alpha = smoothstep(0.0, 0.4, uTime) * glow * twinkle * (1.0 - uExit * 0.5);

  gl_Position = depth < 0.3 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = min((2.6 + aSeed.y * 7.0) * 1.5 * scale * uDpr, 42.0 * uDpr);
  vColor = vec4(aSeed.z > 0.45 ? vec3(1.0, 0.84, 0.3) : vec3(0.4, 0.62, 1.0), alpha);
}`;

const DUST_FRAGMENT = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 color;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float white = 1.0 - smoothstep(0.0, 0.35, d);
  float light = (1.0 - smoothstep(0.0, 0.45, d)) + 0.35 * (1.0 - smoothstep(0.0, 1.0, d));
  color = vec4(mix(vColor.rgb, vec3(1.0), white * 0.6), light * vColor.a);
}`;

// A point on the compass emblem: a disc of radius 1 facing the viewer
function emblemPoint() {
  const part = Math.random();
  const angle = Math.random() * Math.PI * 2;

  if (part < 0.5) {
    return [Math.cos(angle), Math.sin(angle), (Math.random() - 0.5) * 0.22];
  }

  if (part < 0.68) {
    return [Math.cos(angle) * 0.6, Math.sin(angle) * 0.6, 0.12];
  }

  if (part < 0.88) {
    // The needle, a thin diamond pointing north-east
    const along = Math.random() * 2 - 1;
    const across = (Math.random() * 2 - 1) * 0.14 * (1 - Math.abs(along));

    return [along * 0.33 + across, along * 0.33 - across, 0.16];
  }

  const radius = Math.sqrt(Math.random());

  return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0.1];
}

function buildDust(count) {
  const data = [];

  for (let index = 0; index < count; index += 1) {
    const orbits = Math.random() < 0.16;
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.6 + Math.random() ** 0.7 * 5;
    const orbit = 1.6 + Math.random() ** 2 * 0.3;

    data.push(
      Math.cos(angle) * radius,
      (Math.random() - 0.5) * (0.7 + radius * 0.35),
      Math.sin(angle) * radius,
      ...(orbits
        ? [Math.cos(angle) * orbit, (Math.random() - 0.5) * 0.05, Math.sin(angle) * orbit]
        : emblemPoint()),
      Math.random(),
      Math.random() ** 3,
      Math.random(),
      orbits ? 1 : 0
    );
  }

  return data;
}

// `emblem` is the element the dust lines up with, and `getExit` gives 0..1
// as the camera flies through. Returns a stop function, or null where
// WebGL2 isn't available.
export function startIntroScene(canvas, emblem, getExit) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false });
  const aurora = gl && createProgram(gl, FULLSCREEN_VERTEX, AURORA);
  const dust = gl && createProgram(gl, DUST_VERTEX, DUST_FRAGMENT);

  if (!aurora || !dust) {
    return null;
  }

  const empty = gl.createVertexArray();
  const particles = createMesh(gl, dust, buildDust(window.innerWidth < 700 ? 3200 : 6500), [
    ["aStart", 3],
    ["aTarget", 3],
    ["aSeed", 4],
  ]);
  const startedAt = performance.now() / 1000;

  function draw(now) {
    const time = Math.max(0, now - startedAt);
    const exit = getExit();
    const { width, height } = canvas;
    const dpr = width / Math.max(1, canvas.clientWidth);

    gl.disable(gl.BLEND);
    gl.useProgram(aurora.handle);
    gl.uniform2f(aurora.uniforms.uRes, width, height);
    gl.uniform1f(aurora.uniforms.uTime, time);
    gl.uniform1f(aurora.uniforms.uExit, exit);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(dust.handle);
    gl.uniform2f(dust.uniforms.uRes, width, height);
    gl.uniform2f(
      dust.uniforms.uCenter,
      (emblem.offsetLeft + emblem.offsetWidth / 2) * dpr,
      height - (emblem.offsetTop + emblem.offsetHeight / 2) * dpr
    );
    gl.uniform1f(dust.uniforms.uUnit, (emblem.offsetWidth / 2) * dpr);
    gl.uniform1f(dust.uniforms.uDpr, dpr);
    gl.uniform1f(dust.uniforms.uTime, time);
    gl.uniform1f(dust.uniforms.uExit, exit);
    gl.bindVertexArray(particles.vao);
    gl.drawArrays(gl.POINTS, 0, particles.count);
  }

  return runStage(canvas, gl, { draw });
}
