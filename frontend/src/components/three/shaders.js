// Shared by the 3D scenes

// Fills the viewport behind everything, whatever the camera does
export const FOG_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.9999, 1.0);
}`;

export const FOG_FRAGMENT = `
uniform float uTime, uAspect, uDark, uGlow, uTint;
uniform vec2 uFocus;
uniform vec3 uMood;
varying vec2 vUv;

float blob(vec2 p, vec2 at, float k) { vec2 d = p - at; return exp(-k * dot(d, d)); }

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
  vec2 focus = vec2(uFocus.x * uAspect, uFocus.y) * 0.5;
  float t = uTime * 0.16;
  vec2 w = p + vec2(0.16 * sin(p.y * 3.2 + t * 1.7), 0.13 * sin(p.x * 2.6 - t * 1.3));

  vec3 base = mix(vec3(0.925, 0.94, 1.0), vec3(0.018, 0.022, 0.046), uDark);
  vec3 indigo = mix(vec3(0.66, 0.69, 1.0), vec3(0.17, 0.15, 0.56), uDark);
  vec3 cyan = mix(vec3(0.6, 0.9, 1.0), vec3(0.02, 0.27, 0.38), uDark);
  vec3 violet = mix(vec3(0.86, 0.74, 1.0), vec3(0.24, 0.08, 0.42), uDark);
  vec3 mood = mix(mix(vec3(1.0), uMood, 0.45), uMood * 0.5, uDark);

  vec3 c = base;
  c = mix(c, indigo, blob(w, focus + vec2(-0.1, 0.12), 3.0) * 0.8);
  c = mix(c, cyan, blob(w, focus + vec2(0.34 * cos(t), -0.36), 5.5) * 0.65);
  c = mix(c, violet, blob(w, vec2(uAspect * 0.4, 0.36 + 0.08 * sin(t * 1.6)), 4.0) * 0.75);
  c = mix(c, cyan, blob(w, vec2(uAspect * 0.3, -0.5), 5.0) * 0.5);
  c = mix(c, mood, blob(p, focus, 5.0) * uTint * min(uGlow, 1.2) * 0.6);
  // Depth: the edges fall away
  c = mix(c, base, smoothstep(0.35, 1.25, length(p * vec2(0.9, 1.25))) * 0.75);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 120.0;
  // Mixed by eye in screen colours; the glass needs linear ones to refract
  gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0);
  #include <colorspace_fragment>
}`;

export const PLANE_VERTEX = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// A soft round patch: the light behind the crystal, and its shadow
export const SOFT_FRAGMENT = `
uniform vec3 uColor;
uniform float uGlow;
varying vec2 vUv;
void main() {
  float d = min(length(vUv - 0.5) * 2.0, 1.0);
  float falloff = exp(-4.5 * d * d) * (1.0 - d * d);
  gl_FragColor = vec4(uColor, falloff * uGlow);
  #include <colorspace_fragment>
}`;

export const SPARK_VERTEX = `
attribute vec4 aOrbit; // angle, radius, pace, drift
attribute vec2 aTilt, aLook;
attribute vec3 aColor, aLightColor;
uniform float uPhase, uTime, uSpread, uPixels, uGlow, uTint, uDark, uBehind;
uniform vec3 uMood;
varying vec4 vColor;

void main() {
  float a = aOrbit.x + uPhase * aOrbit.z;
  float r = aOrbit.y * uSpread;
  vec3 p = vec3(cos(a) * r, aOrbit.w * (0.6 + 0.4 * sin(uTime + aOrbit.x * 5.0)) * uSpread, sin(a) * r);
  float cx = cos(aTilt.x), sx = sin(aTilt.x), cz = cos(aTilt.y), sz = sin(aTilt.y);
  p.yz = mat2(cx, sx, -sx, cx) * p.yz;
  p.xy = mat2(cz, sz, -sz, cz) * p.xy;

  vec4 view = modelViewMatrix * vec4(p, 1.0);
  float depth = view.z - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
  gl_Position = projectionMatrix * view;
  gl_PointSize = max(aLook.x * (0.85 + uGlow * 0.4) * uPixels / -view.z, 3.0);

  // The far half is drawn before the glass so it can be seen through it,
  // the near half after. Each pass throws the other's away.
  if ((depth < 0.0) != (uBehind > 0.5)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);

  float twinkle = 0.82 + 0.18 * sin(uTime * 2.2 + aOrbit.x * 23.0);
  float near = smoothstep(-2.1, 1.6, depth);
  vColor = vec4(mix(mix(aLightColor, aColor, uDark), uMood, uTint), aLook.y * twinkle * mix(0.4, 1.0, near));
}`;

export const SPARK_FRAGMENT = `
uniform sampler2D uMap;
uniform float uDark;
varying vec4 vColor;
void main() {
  float light = texture2D(uMap, gl_PointCoord).a;
  // At night the heart of a spark burns white
  gl_FragColor = vec4(mix(vColor.rgb, vec3(1.0), light * light * 0.65 * uDark), light * vColor.a);
  #include <colorspace_fragment>
}`;
