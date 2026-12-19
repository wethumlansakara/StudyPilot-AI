import { createProgram, FULLSCREEN_VERTEX, runStage } from "../../lib/webgl";

// The slow light behind every signed-in page. By day, folds of pale silk; by
// night, currents of light in a black sky. It's all soft, so it is drawn at
// half the screen's resolution at most and the browser smooths it.

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uTime, uDark, uDrift;
out vec4 color;

float noise(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 silk(vec2 p, float t) {
  // Waves that bend each other, like cloth in slow air
  vec2 q = p + 0.22 * vec2(sin(p.y * 2.1 + t * 0.31), cos(p.x * 1.7 - t * 0.27));
  float a = sin(q.x * 1.5 + q.y * 2.1 + t * 0.36 + 1.3 * sin(q.y * 1.6 - t * 0.23));
  float b = sin(q.x * 2.2 - q.y * 1.5 - t * 0.3 + 1.5 * sin(q.x * 1.1 + t * 0.2 + a * 0.7));
  float w = sin(q.x * 1.2 + q.y * 2.6 - t * 0.25 + b * 1.1 + 2.0);
  float fold = 0.5 + 0.5 * sin((a + b) * 2.3 + q.x * 1.4 - q.y * 1.1 + t * 0.28);

  vec3 c = vec3(0.972, 0.978, 0.992);
  c = mix(c, vec3(0.826, 0.937, 1.0), 0.9 * smoothstep(-0.35, 1.0, a));
  c = mix(c, vec3(0.92, 0.897, 1.0), 0.85 * smoothstep(-0.1, 1.0, b));
  c = mix(c, vec3(1.0, 0.946, 0.838), 0.85 * smoothstep(0.35, 1.0, w) * (1.0 - smoothstep(-0.5, 0.6, a)));
  // The crest of each fold catches the light in a thin line of sheen
  c = mix(c, vec3(1.0), 0.6 * pow(fold, 3.0) + 0.3 * pow(fold, 18.0));
  return c - 0.014 * pow(1.0 - fold, 4.0);
}

// One curtain of light: bright along its lower edge, fading upwards
float current(vec2 p, float height, float reach, float t, float seed) {
  float edge = height + 0.17 * sin(p.x * 1.6 + t * 0.34 + seed) + 0.08 * sin(p.x * 3.4 - t * 0.27 + seed * 2.0);
  float up = p.y - edge;
  float body = smoothstep(-0.12, 0.05, up) * exp(-max(up, 0.0) / reach);
  // Rays inside the curtain, drifting along it
  float rays = 0.66 + 0.22 * sin(p.x * 8.0 + 2.4 * sin(p.x * 2.3 + t * 0.4 + seed) + up * 2.0)
    + 0.12 * sin(p.x * 19.0 - t * 0.55 + seed * 4.0 + up * 5.0);
  return body * rays * (0.65 + 0.35 * sin(p.x * 1.1 - t * 0.3 + seed * 3.0));
}

// The higher curtains drift further as you scroll, so they spread apart
vec3 aurora(vec2 p, float t, float drift) {
  vec3 c = mix(vec3(0.014, 0.025, 0.064), vec3(0.026, 0.044, 0.108), p.y);
  c += vec3(0.094, 0.07, 0.25) * current(p, 0.58 + drift * 1.2, 0.4, t, 0.4);
  c += vec3(0.014, 0.092, 0.3) * current(p, 0.26 + drift, 0.32, t * 1.15, 2.7);
  c += vec3(0.115, 0.07, 0.016) * current(p, 0.02 + drift * 0.8, 0.2, t * 0.9, 5.1);
  return c;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uSize;
  // A phone sees a slice of the same waves, not all of them squeezed in
  vec2 p = vec2(uv.x * max(uSize.x / uSize.y, 0.8), uv.y);
  vec3 c = uDark > 0.5 ? aurora(p, uTime, uDrift) : silk(p - vec2(0.0, uDrift), uTime);
  // Grain finer than a shade, so the gradients never show steps
  color = vec4(c + (noise(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
}`;

// Frames this slow (in seconds), this many times running, mean the device has
// better things to do. The picture then stays still for a while.
const SLOW_FRAME = 0.05;
const PATIENCE = 45;
const REST = 20;

// Scrolling carries the light along, far slower than the page and only so far
const DRIFT = 0.26;
const driftAt = (scroll) => DRIFT * (1 - Math.exp(-scroll / (window.innerHeight * 1.4)));

// Returns a function that stops it, or null without WebGL2. `still` draws one
// frame. The browser itself stops the loop while the tab is hidden.
export function createAmbientScene(canvas, { dark, still }) {
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, powerPreference: "low-power" });
  const program = gl && createProgram(gl, FULLSCREEN_VERTEX, FRAGMENT);

  if (!program) {
    return null;
  }

  const { handle, uniforms } = program;
  let last = 0;
  let drift = still ? 0 : driftAt(window.scrollY);
  let slow = 0;
  let restUntil = 0;

  function draw(time) {
    const gap = time - last;

    // A long gap is a tab coming back, not a slow frame
    if (gap < 0.5) {
      slow = gap > SLOW_FRAME ? slow + 1 : 0;
    }

    if (slow > PATIENCE) {
      slow = 0;
      restUntil = time + REST;
    }

    last = time;

    // Follows softly, so a flick of the wheel or a new page never jolts it
    if (!still) {
      drift += (driftAt(window.scrollY) - drift) * (1 - Math.exp(-Math.min(gap, 0.1) * 5));
    }

    gl.useProgram(handle);
    gl.uniform2f(uniforms.uSize, canvas.width, canvas.height);
    // Starts somewhere in the middle, where the folds are already formed
    gl.uniform1f(uniforms.uTime, time + 40);
    gl.uniform1f(uniforms.uDark, dark ? 1 : 0);
    gl.uniform1f(uniforms.uDrift, drift);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // It also holds still during an exam (useExamFocus)
  const isPaused = () =>
    performance.now() / 1000 < restUntil || document.documentElement.hasAttribute("data-calm");

  const stop = runStage(canvas, gl, { draw, still, maxDpr: 0.5, isPaused });

  return () => {
    stop();
    gl.deleteProgram(handle);
  };
}
