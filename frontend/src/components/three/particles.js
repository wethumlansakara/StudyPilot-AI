import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SrcAlphaFactor,
} from "three";

// A point of light with a long feathered edge
function glowTexture() {
  const canvas = document.createElement("canvas");
  const size = 128;

  canvas.width = size;
  canvas.height = size;

  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);

  [[0, 1], [0.08, 0.92], [0.2, 0.5], [0.38, 0.18], [0.65, 0.04], [1, 0]].forEach(([stop, alpha]) =>
    gradient.addColorStop(stop, `rgb(255 255 255 / ${alpha})`)
  );
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  return new CanvasTexture(canvas);
}

const GLOW = glowTexture();

const TRAILS = 3;

// Each ring carries a few trails, bright at the head and thinning out
// behind it, plus loose stardust that drifts at its own pace. A ring is
// { color, light, radius, tilt: [x, z], pace }; `light` is its daytime colour.
export function buildSparks(perRing, rings) {
  const orbit = [];
  const tilt = [];
  const color = [];
  const lightColor = [];
  const look = [];

  rings.forEach((ring) => {
    for (let index = 0; index < perRing; index += 1) {
      const dust = index % 4 === 0;
      const behind = Math.random() ** 1.5;
      const head = ((index % TRAILS) / TRAILS) * Math.PI * 2;
      const scatter = dust ? 0.3 : 0.02 + behind * 0.13;

      orbit.push(
        dust ? Math.random() * Math.PI * 2 : head - Math.sign(ring.pace) * behind * 1.7,
        ring.radius + (Math.random() - 0.5) * scatter,
        dust ? ring.pace * (0.5 + Math.random() * 0.7) : ring.pace,
        (Math.random() - 0.5) * scatter
      );
      tilt.push(...ring.tilt);
      color.push(...ring.color.toArray());
      lightColor.push(...ring.light.toArray());
      // Size, opacity
      look.push(
        dust ? 0.05 + Math.random() * 0.05 : 0.06 + (1 - behind) ** 2 * 0.09 + Math.random() ** 8 * 0.16,
        dust ? 0.5 : 0.3 + (1 - behind) * 0.7
      );
    }
  });

  return {
    count: look.length / 2,
    orbit: new Float32Array(orbit),
    tilt: new Float32Array(tilt),
    color: new Float32Array(color),
    lightColor: new Float32Array(lightColor),
    look: new Float32Array(look),
    // Positions come from the shader; three only needs the count
    position: new Float32Array((look.length / 2) * 3),
  };
}

// At night glows add light. By day they tint, which has to be spelled out
// for the layers drawn among the solid objects (the ones the glass refracts).
export const LAYER = {
  dark: { blending: AdditiveBlending, depthWrite: false },
  light: {
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    depthWrite: false,
  },
};

export function sparkUniforms(behind) {
  return {
    uMap: { value: GLOW },
    uBehind: { value: behind ? 1 : 0 },
    uPhase: { value: 0 },
    uTime: { value: 0 },
    uSpread: { value: 1 },
    uPixels: { value: 1 },
    uGlow: { value: 0 },
    uTint: { value: 0 },
    uDark: { value: 1 },
    uMood: { value: new Color() },
  };
}
