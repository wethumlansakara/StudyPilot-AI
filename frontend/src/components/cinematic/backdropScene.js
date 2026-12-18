import { createMesh, createProgram, FULLSCREEN_VERTEX, runStage } from "../../lib/webgl";

// Aurora mesh, a grid running to the horizon, and a glow that follows
// the pointer. Output is premultiplied so the page colour shows through.
const AURORA = `#version 300 es
precision highp float;
uniform vec2 uRes, uPointer;
uniform float uTime, uDark;
out vec4 color;

vec4 over(vec4 base, vec3 tint, float a) {
  a = clamp(a, 0.0, 1.0);
  return vec4(tint * a, a) + base * (1.0 - a);
}

float blob(vec2 p, vec2 at, float tightness) {
  vec2 d = p - at;
  return exp(-tightness * dot(d, d));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  vec2 mouse = vec2(uPointer.x * 0.5 * aspect, uPointer.y * 0.5);
  float t = uTime * 0.22;

  // Bend the plane so the colour fields stretch into ribbons
  vec2 w = p;
  w.x += 0.22 * sin(p.y * 3.0 + t * 1.7) + 0.1 * sin(p.y * 6.0 - t);
  w.y += 0.18 * sin(p.x * 2.1 - t * 1.3) + 0.08 * sin(p.x * 5.0 + t * 1.9);

  float s = max(aspect, 0.8) * 0.5;
  vec4 c = vec4(0.0);
  c = over(c, vec3(0.13, 0.34, 0.94), blob(w, vec2(-s * 0.75, 0.22 + 0.1 * sin(t)), 3.2) * mix(0.3, 0.5, uDark));
  c = over(c, mix(vec3(0.4, 0.62, 1.0), vec3(0.16, 0.36, 0.95), uDark), blob(w, vec2(s * 0.8, 0.05), 3.6) * 0.42);
  c = over(c, vec3(1.0, 0.83, 0.25), blob(w, vec2(s * 0.62, 0.42 + 0.06 * cos(t * 1.4)), 7.0) * mix(0.5, 0.2, uDark));

  float near = blob(p, mouse, 7.0);
  c = over(c, vec3(0.3, 0.52, 1.0), near * mix(0.2, 0.34, uDark));

  float drop = -0.1 - p.y;
  if (drop > 0.0) {
    float z = 0.32 / drop;
    vec2 g = vec2((p.x - uPointer.x * 0.05) * z * 2.6, z * 2.0 + uTime * 0.35);
    vec2 width = fwidth(g) * 1.3;
    vec2 line = 1.0 - smoothstep(vec2(0.0), width, abs(fract(g - 0.5) - 0.5));
    float grid = max(line.x, line.y) * smoothstep(0.02, 0.22, drop);
    c = over(c, mix(vec3(0.13, 0.34, 0.94), vec3(0.5, 0.68, 1.0), uDark), grid * (0.16 + near * 0.6));
  }

  // Settle into the page at the bottom edge
  c *= smoothstep(0.0, 0.16, uv.y);
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = c + c.a * grain / 100.0;
}`;

const SOLID_VERTEX = `#version 300 es
precision highp float;
in vec3 aCenter, aLocal, aNormal, aTint;
in vec2 aSeed; // spin offset, spin speed
uniform vec2 uPointer;
uniform float uTime, uAspect;
out vec3 vNormal, vTint;
out float vDepth;

void main() {
  float a = aSeed.x * 6.283 + uTime * aSeed.y + uPointer.x * 0.5;
  float b = aSeed.x * 12.0 + uTime * aSeed.y * 0.7 - uPointer.y * 0.5;
  mat3 ry = mat3(cos(a), 0, -sin(a), 0, 1, 0, sin(a), 0, cos(a));
  mat3 rx = mat3(1, 0, 0, 0, cos(b), sin(b), 0, -sin(b), cos(b));
  mat3 spin = ry * rx;

  vec3 pos = spin * aLocal * min(1.0, 0.5 + uAspect * 0.35);
  pos += vec3(aCenter.x * 2.5 * uAspect, aCenter.y * 2.5, aCenter.z);
  pos.y += sin(uTime * 0.7 + aSeed.x * 20.0) * 0.12;
  // Nearer solids shift more with the pointer
  pos.xy -= uPointer * (0.12 + (aCenter.z + 3.0) * 0.07);

  float w = 6.0 - pos.z;
  vNormal = spin * aNormal;
  vTint = aTint;
  vDepth = clamp((aCenter.z + 3.0) / 4.5, 0.0, 1.0);
  gl_Position = vec4(pos.x * 2.4 / uAspect, pos.y * 2.4, (w - 5.0) / 5.0 * w, w);
}`;

const SOLID_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vNormal, vTint;
in float vDepth;
uniform float uDark, uAspect;
out vec4 color;

void main() {
  vec3 n = normalize(vNormal);
  float key = max(dot(n, normalize(vec3(-0.5, 0.8, 0.6))), 0.0);
  float rim = pow(1.0 - abs(n.z), 2.0);
  // Squaring the tint keeps shaded sides colourful instead of grey
  vec3 lit = mix(vTint * mix(vec3(0.85), vTint, 0.5), vTint * 1.06, key);
  vec3 c = mix(lit, vTint * (vec3(0.26, 0.31, 0.46) + key * 0.8) + rim * 0.22, uDark);
  // On a phone the words fill the width, so the solids step back
  float a = mix(0.35, 1.0, vDepth) * mix(0.3, 1.0, smoothstep(0.5, 1.3, uAspect));
  color = vec4(min(c, 1.0) * a, a);
}`;

const BLUE = [0.13, 0.34, 0.94];
const SKY = [0.56, 0.73, 1];
const YELLOW = [1, 0.85, 0.27];
const PAPER = [0.88, 0.93, 1];

// x and y run -1..1 across the hero; the middle is left for the words
const SOLIDS = [
  { at: [-0.74, 0.52, 0.6], size: 0.4, shape: "gem", tint: YELLOW },
  { at: [0.82, 0.46, 0.5], size: [0.4, 0.52, 0.04], shape: "box", tint: PAPER },
  { at: [-0.76, -0.36, 0.7], size: [0.42, 0.56, 0.04], shape: "box", tint: PAPER },
  { at: [0.76, -0.46, 0.4], size: 0.46, shape: "gem", tint: BLUE },
  { at: [0.62, 0.8, -0.8], size: [0.2, 0.2, 0.2], shape: "box", tint: BLUE },
  { at: [-0.56, 0.86, -1], size: [0.28, 0.18, 0.03], shape: "box", tint: SKY },
  { at: [-0.58, -0.82, -0.6], size: 0.22, shape: "gem", tint: SKY },
  { at: [0.5, -0.88, -1], size: [0.28, 0.18, 0.03], shape: "box", tint: YELLOW },
  { at: [1.02, -0.02, -1.6], size: 0.26, shape: "gem", tint: SKY },
  { at: [-1.04, 0.04, -1.4], size: [0.2, 0.2, 0.2], shape: "box", tint: BLUE },
  { at: [0.1, 0.96, -2.2], size: 0.16, shape: "gem", tint: YELLOW },
  { at: [-0.2, -0.98, -2.2], size: [0.14, 0.14, 0.14], shape: "box", tint: BLUE },
];

// Flat-shaded triangles as [corner, corner, corner, normal]
function gemFaces(size) {
  const faces = [];

  for (const x of [-1, 1]) {
    for (const y of [-1, 1]) {
      for (const z of [-1, 1]) {
        const normal = [x, y, z].map((value) => value / Math.sqrt(3));

        faces.push([[x * size, 0, 0], [0, y * size * 1.25, 0], [0, 0, z * size], normal]);
      }
    }
  }

  return faces;
}

function boxFaces(half) {
  const faces = [];

  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      const corner = (u, v) => {
        const point = [0, 0, 0];

        point[axis] = side * half[axis];
        point[(axis + 1) % 3] = u * half[(axis + 1) % 3];
        point[(axis + 2) % 3] = v * half[(axis + 2) % 3];

        return point;
      };
      const normal = [0, 0, 0];

      normal[axis] = side;
      faces.push([corner(-1, -1), corner(1, -1), corner(1, 1), normal]);
      faces.push([corner(-1, -1), corner(1, 1), corner(-1, 1), normal]);
    }
  }

  return faces;
}

function buildSolids() {
  // Far ones first, so translucent ones blend in the right order
  return [...SOLIDS]
    .sort((a, b) => a.at[2] - b.at[2])
    .flatMap(({ at, size, shape, tint }, index) => {
      const seed = [(index * 0.37) % 1, 0.25 + ((index * 0.61) % 1) * 0.3];
      const faces = shape === "gem" ? gemFaces(size) : boxFaces(size);

      return faces.flatMap(([a, b, c, normal]) =>
        [a, b, c].flatMap((corner) => [...at, ...corner, ...normal, ...tint, ...seed])
      );
    });
}

// Returns a stop function, or null where WebGL2 isn't available.
export function startBackdrop(canvas, { dark, still }) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  const aurora = gl && createProgram(gl, FULLSCREEN_VERTEX, AURORA);
  const solid = gl && createProgram(gl, SOLID_VERTEX, SOLID_FRAGMENT);

  if (!aurora || !solid) {
    return null;
  }

  const empty = gl.createVertexArray();
  const solids = createMesh(gl, solid, buildSolids(), [
    ["aCenter", 3],
    ["aLocal", 3],
    ["aNormal", 3],
    ["aTint", 3],
    ["aSeed", 2],
  ]);

  const pointer = { x: 0.3, y: 0.2 };
  const target = { ...pointer };

  function handlePointer(event) {
    const box = canvas.getBoundingClientRect();

    target.x = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1));
    target.y = Math.max(-1, Math.min(1, 1 - ((event.clientY - box.top) / box.height) * 2));
  }

  function draw(time) {
    const { width, height } = canvas;

    pointer.x += (target.x - pointer.x) * 0.07;
    pointer.y += (target.y - pointer.y) * 0.07;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(aurora.handle);
    gl.uniform2f(aurora.uniforms.uRes, width, height);
    gl.uniform2f(aurora.uniforms.uPointer, pointer.x, pointer.y);
    gl.uniform1f(aurora.uniforms.uTime, time);
    gl.uniform1f(aurora.uniforms.uDark, dark ? 1 : 0);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(solid.handle);
    gl.uniform2f(solid.uniforms.uPointer, pointer.x, pointer.y);
    gl.uniform1f(solid.uniforms.uTime, time);
    gl.uniform1f(solid.uniforms.uAspect, width / height);
    gl.uniform1f(solid.uniforms.uDark, dark ? 1 : 0);
    gl.bindVertexArray(solids.vao);
    gl.drawArrays(gl.TRIANGLES, 0, solids.count);
  }

  if (!still) {
    window.addEventListener("pointermove", handlePointer, { passive: true });
  }

  const stop = runStage(canvas, gl, {
    draw,
    still,
    // The intro covers the page and needs the graphics card to itself
    isPaused: () => document.documentElement.hasAttribute("data-intro"),
  });

  return () => {
    stop();
    window.removeEventListener("pointermove", handlePointer);
  };
}
