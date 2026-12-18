import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import {
  ACESFilmicToneMapping,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  MathUtils,
  Vector3,
} from "three";
import { ConvexGeometry } from "three/addons/geometries/ConvexGeometry.js";

import FirstFrame from "../three/FirstFrame";
import { buildSparks, LAYER, sparkUniforms } from "../three/particles";
import { FOG_FRAGMENT, FOG_VERTEX, PLANE_VERTEX, SOFT_FRAGMENT } from "../three/shaders";
import SparkLayer from "../three/SparkLayer";
import Studio from "../three/Studio";
import { usePointer } from "../three/usePointer";

// The live stage behind sign in and sign up: a cut crystal of optical glass
// with the StudyPilot compass needle inside it, lit like a product shot.
// The needle points at the cursor, and `mode` (what the form is doing) sets
// the mood.

const { damp } = MathUtils;

const INDIGO = new Color("#6366f1");
const CYAN = new Color("#22d3ee");
const VIOLET = new Color("#a855f7");
const EMERALD = new Color("#34d399");
const ROSE = new Color("#fb3b6b");

// Pale colours vanish on a bright backdrop, so light mode uses deep ones
const LIGHT_HALO = new Color("#3f66f0");
const LIGHT_MOODS = {
  idle: new Color("#0891b2"),
  typing: new Color("#0891b2"),
  password: new Color("#7c3aed"),
  submitting: new Color("#2563eb"),
  success: new Color("#059669"),
  error: new Color("#e11d48"),
};

// What the glass does to light passing through it
const GLASS_TINT = { dark: new Color("#8fa2ff"), light: new Color("#7398ff") };

// speed: orbit, spin: crystal, glow: light, spread: ring size,
// tint: how far the colour takes over, shield: the password cage
const MOODS = {
  idle: { speed: 0.35, spin: 0.22, glow: 0.5, spread: 1, tint: 0, shield: 0, color: CYAN },
  typing: { speed: 1.15, spin: 0.4, glow: 0.75, spread: 1.04, tint: 0.15, shield: 0, color: CYAN },
  password: { speed: 0.6, spin: -0.5, glow: 0.7, spread: 0.94, tint: 0.85, shield: 1, color: VIOLET },
  submitting: { speed: 3.2, spin: 2.6, glow: 1.15, spread: 0.9, tint: 0.35, shield: 0, color: CYAN },
  success: { speed: 4.5, spin: 5, glow: 2, spread: 1.75, tint: 0.8, shield: 0, color: EMERALD },
  error: { speed: 0.3, spin: 0.1, glow: 1.1, spread: 1.06, tint: 1, shield: 0, color: ROSE },
};

const LEVELS = ["speed", "spin", "glow", "spread", "tint", "shield"];

/* ---------- Geometry ---------- */

// Moves every corner of a flat polygon inward by `inset`
function shrinkFace(corners, inset) {
  return corners.map((corner, index) => {
    const before = corners.at(index - 1).clone().sub(corner).normalize();
    const after = corners[(index + 1) % corners.length].clone().sub(corner).normalize();
    const sinHalf = Math.sqrt((1 - before.dot(after)) / 2);

    return before.add(after).normalize().multiplyScalar(inset / sinHalf).add(corner);
  });
}

// A cut stone from stacked rings, [height, radius] from the bottom, with a
// polished bevel on every edge. Each face is shrunk and the gaps are
// bridged. Corners keep their own face's normal, so faces stay perfectly
// flat while the bevels curve from one to the next and catch the light.
function cutStone(rings, sides, bevel) {
  const point = ([y, radius], index) => {
    const angle = (index / sides) * Math.PI * 2;

    return new Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  };
  const ringPoints = rings.map((ring) =>
    ring[1] === 0 ? [point(ring, 0)] : Array.from({ length: sides }, (_, index) => point(ring, index))
  );
  const faces = [ringPoints[0], ringPoints.at(-1)].filter((ring) => ring.length > 1);

  for (let ring = 0; ring < rings.length - 1; ring += 1) {
    const low = ringPoints[ring];
    const high = ringPoints[ring + 1];

    for (let side = 0; side < sides; side += 1) {
      const next = (side + 1) % sides;

      // A ring of radius 0 is a tip: one corner, not two
      faces.push([
        ...(low.length > 1 ? [low[side], low[next]] : low),
        ...(high.length > 1 ? [high[next], high[side]] : high),
      ]);
    }
  }

  const middle = new Vector3(0, (rings[0][0] + rings.at(-1)[0]) / 2, 0);
  const corners = faces.flatMap((face) => {
    const normal = face[1].clone().sub(face[0]).cross(face[2].clone().sub(face[0])).normalize();

    if (normal.dot(face[0].clone().sub(middle)) < 0) {
      normal.negate();
    }

    return shrinkFace(face, bevel).map((position) => ({ position, normal }));
  });

  const geometry = new ConvexGeometry(corners.map((corner) => corner.position));
  const { position } = geometry.attributes;
  const normals = [];
  const uvs = [];
  const vertex = new Vector3();

  for (let index = 0; index < position.count; index += 1) {
    vertex.fromBufferAttribute(position, index);

    const { normal } = corners.find((corner) => corner.position.distanceToSquared(vertex) < 1e-9);

    normals.push(normal.x, normal.y, normal.z);
    uvs.push(vertex.x + vertex.z, vertex.y);
  }

  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  // The brushed metal takes its grain direction from these
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));

  return geometry;
}

const CRYSTAL = cutStone([[-1.62, 0], [-0.74, 0.98], [0.74, 0.98], [1.62, 0]], 6, 0.028);
const NEEDLE_HALF = cutStone([[0, 0.17], [0.74, 0]], 4, 0.01);

/* ---------- Particles ---------- */

const RINGS = [
  { color: new Color("#38bdf8"), light: new Color("#0891b2"), radius: 1.62, tilt: [0.5, 0.28], pace: 1.06 },
  { color: VIOLET, light: new Color("#7c3aed"), radius: 1.86, tilt: [0.95, -0.55], pace: -0.94 },
  { color: new Color("#6f9dff"), light: new Color("#1d4ed8"), radius: 2.08, tilt: [0.28, -0.12], pace: 1 },
];

const SMALL_SPARKS = buildSparks(150, RINGS);
const FULL_SPARKS = buildSparks(320, RINGS);

/* ---------- Shaders ---------- */

// The password shield: a bubble that only shows where it curves away
const SHIELD_VERTEX = `
varying vec3 vNormal, vView, vPosition;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-view.xyz);
  vPosition = position;
  gl_Position = projectionMatrix * view;
}`;

const SHIELD_FRAGMENT = `
uniform vec3 uColor;
uniform float uGlow, uTime;
varying vec3 vNormal, vView, vPosition;
void main() {
  float rim = pow(1.0 - abs(dot(normalize(vNormal), vView)), 3.2);
  float sweep = pow(0.5 + 0.5 * sin(vPosition.y * 2.4 - uTime * 2.0), 10.0);
  gl_FragColor = vec4(uColor, (rim * 0.85 + sweep * 0.1) * uGlow);
  #include <colorspace_fragment>
}`;

/* ---------- Pieces ---------- */

// Brushed gold toward the cursor, satin titanium away from it
function Needle({ ref, dark }) {
  return (
    <group ref={ref}>
      <mesh geometry={NEEDLE_HALF} scale={[1, 1, 0.55]}>
        <meshPhysicalMaterial color={dark ? "#f59e0b" : "#f2960a"} metalness={0.95} roughness={0.18} anisotropy={0.5} envMapIntensity={2.2} emissive="#f08c00" emissiveIntensity={dark ? 0.9 : 0.75} />
      </mesh>
      <mesh geometry={NEEDLE_HALF} scale={[1, 1, 0.55]} rotation={[0, 0, Math.PI]}>
        <meshPhysicalMaterial color={dark ? "#94a3b8" : "#1e293b"} metalness={0.85} roughness={0.22} anisotropy={0.5} envMapIntensity={dark ? 2 : 1.5} />
      </mesh>
      <mesh scale={[1, 1, 1.5]}>
        <sphereGeometry args={[0.07, 32, 24]} />
        <meshPhysicalMaterial color="#f5b94a" metalness={0.95} roughness={0.15} envMapIntensity={2} />
      </mesh>
    </group>
  );
}

function Stage({ mode, dark }) {
  const pointer = usePointer();
  const size = useThree((state) => state.size);
  const viewport = useThree((state) => state.viewport);

  const theme = dark ? "dark" : "light";
  const compact = size.width < 1024;
  const place = compact
    ? { x: 0, y: -0.42, scale: 0.86 }
    : { x: -viewport.width * 0.235, y: 0.55, scale: Math.min(0.92, viewport.width / 9.5) };

  const stage = useRef(null);
  const crystal = useRef(null);
  const glass = useRef(null);
  const needle = useRef(null);
  const shield = useRef(null);
  const farSparks = useRef(null);
  const nearSparks = useRef(null);
  const halo = useRef(null);
  const shadow = useRef(null);
  const fog = useRef(null);

  const live = useRef({ ...MOODS.idle, color: CYAN.clone(), phase: 0, turn: 0.35, heading: 0, since: 0, mode: "idle" });

  const sparkData = compact ? SMALL_SPARKS : FULL_SPARKS;

  const uniforms = useMemo(
    () => ({
      fog: {
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uDark: { value: 1 },
        uGlow: { value: 0 },
        uTint: { value: 0 },
        uFocus: { value: [0, 0] },
        uMood: { value: CYAN.clone() },
      },
      halo: { uColor: { value: INDIGO.clone() }, uGlow: { value: 0 } },
      shadow: { uColor: { value: new Color("#1a2c7c") }, uGlow: { value: 0 } },
      shield: { uColor: { value: VIOLET.clone() }, uGlow: { value: 0 }, uTime: { value: 0 } },
      farSparks: sparkUniforms(true),
      nearSparks: sparkUniforms(false),
    }),
    []
  );

  useFrame((state, rawDelta) => {
    // A tab coming back from the background mustn't jump
    const delta = Math.min(rawDelta, 0.05);
    const now = state.clock.elapsedTime;
    const mood = MOODS[mode] || MOODS.idle;
    const moodColor = dark ? mood.color : LIGHT_MOODS[mode] || LIGHT_MOODS.idle;
    const current = live.current;

    if (current.mode !== mode) {
      current.mode = mode;
      current.since = now;
    }

    const age = now - current.since;

    for (const level of LEVELS) {
      current[level] = damp(current[level], mood[level], mode === "success" ? 7 : 3.6, delta);
    }

    current.color.lerp(moodColor, 1 - Math.exp(-9 * delta));
    current.phase += current.speed * delta;
    current.turn += current.spin * delta;

    // Rose heartbeat and a short shake when something is wrong
    const beat = mode === "error" ? 0.55 + 0.45 * Math.sin(age * 9) : 1;
    const shake = mode === "error" ? Math.sin(age * 46) * 0.12 * Math.exp(-age * 5) : 0;
    const pop = mode === "success" ? Math.sin(Math.min(age * 5, Math.PI)) * 0.16 : 0;
    const glow = current.glow * beat;

    const { x, y } = pointer.current;
    const group = stage.current;

    group.position.x = place.x + shake;
    group.position.y = place.y + Math.sin(now * 0.9) * 0.07;
    group.rotation.y = damp(group.rotation.y, x * 0.42, 4, delta);
    group.rotation.x = damp(group.rotation.x, -y * 0.3, 4, delta);
    group.scale.setScalar(place.scale * (1 + pop));

    crystal.current.rotation.y = current.turn;
    crystal.current.rotation.z = 0.2 + Math.sin(now * 0.5) * 0.04;

    // The needle: at the cursor, or at the form while it's being filled in
    const scale = viewport.width / 2;
    const towards =
      mode === "typing" || mode === "password"
        ? compact ? Math.PI : -Math.PI / 2
        : Math.atan2(-(x * scale - place.x), y * (viewport.height / 2) - place.y);
    const turn = Math.atan2(Math.sin(towards - current.heading), Math.cos(towards - current.heading));

    if (mode === "submitting" || mode === "success") {
      current.heading -= delta * 11;
    } else {
      current.heading += turn * (1 - Math.exp(-5 * delta));
    }

    needle.current.rotation.z = current.heading + (mode === "error" ? Math.sin(age * 30) * 0.25 : 0);

    // The glass takes on the mood from within
    const tint = glass.current;

    tint.attenuationColor.copy(GLASS_TINT[theme]).lerp(current.color, current.tint * 0.9);
    tint.emissive.copy(INDIGO).lerp(current.color, current.tint);
    tint.emissiveIntensity = (dark ? 0.05 : 0) + current.tint * glow * (dark ? 0.26 : 0.34);

    const bubble = shield.current;

    bubble.visible = current.shield > 0.01;
    bubble.scale.setScalar(1.1 + (1 - current.shield) * 0.7);
    bubble.material.uniforms.uTime.value = now;
    bubble.material.uniforms.uGlow.value = current.shield;
    bubble.material.uniforms.uColor.value.copy(dark ? VIOLET : LIGHT_MOODS.password);

    for (const layer of [farSparks, nearSparks]) {
      const spark = layer.current.uniforms;

      spark.uPhase.value = current.phase;
      spark.uTime.value = now;
      spark.uSpread.value = current.spread;
      spark.uPixels.value = size.height * state.viewport.dpr * 1.6;
      spark.uGlow.value = glow;
      spark.uTint.value = current.tint * 0.85;
      spark.uDark.value = dark ? 1 : 0;
      spark.uMood.value.copy(current.color);
    }

    halo.current.uniforms.uColor.value.copy(dark ? INDIGO : LIGHT_HALO).lerp(current.color, Math.max(dark ? 0.2 : 0, current.tint));
    halo.current.uniforms.uGlow.value = dark ? glow * 0.3 : 0.6 + glow * 0.25;

    if (shadow.current) {
      // Tighter and darker as the crystal dips toward it
      const height = Math.sin(now * 0.9);

      shadow.current.position.set(place.x + shake, place.y - 1.98 * place.scale, 0);
      shadow.current.scale.set((2.9 + height * 0.2) * place.scale, 0.42 * place.scale, 1);
      shadow.current.material.uniforms.uGlow.value = 0.5 - height * 0.07;
    }

    const air = fog.current.uniforms;

    air.uTime.value = now;
    air.uAspect.value = size.width / size.height;
    air.uDark.value = dark ? 1 : 0;
    air.uGlow.value = glow;
    air.uTint.value = current.tint;
    air.uFocus.value = [place.x / scale, place.y / (viewport.height / 2)];
    air.uMood.value.copy(current.color);
  });

  return (
    <>
      <mesh frustumCulled={false} renderOrder={-10}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={fog}
          vertexShader={FOG_VERTEX}
          fragmentShader={FOG_FRAGMENT}
          uniforms={uniforms.fog}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      {!dark && (
        <mesh ref={shadow} renderOrder={-5}>
          <planeGeometry args={[1, 1]} />
          <shaderMaterial vertexShader={PLANE_VERTEX} fragmentShader={SOFT_FRAGMENT} uniforms={uniforms.shadow} {...LAYER.light} />
        </mesh>
      )}

      <group ref={stage}>
        <mesh position={[0, 0, -1.4]} scale={7} renderOrder={-6}>
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            key={theme}
            ref={halo}
            vertexShader={PLANE_VERTEX}
            fragmentShader={SOFT_FRAGMENT}
            uniforms={uniforms.halo}
            {...LAYER[theme]}
          />
        </mesh>

        <SparkLayer ref={farSparks} data={sparkData} theme={theme} uniforms={uniforms.farSparks} behind />

        <Needle ref={needle} dark={dark} />

        <group ref={crystal}>
          <mesh geometry={CRYSTAL}>
            <meshPhysicalMaterial
              ref={glass}
              color="#ffffff"
              transmission={dark ? 0.94 : 0.92}
              thickness={1.8}
              roughness={0.08}
              ior={1.52}
              dispersion={2.5}
              iridescence={0.6}
              iridescenceIOR={1.3}
              iridescenceThicknessMinimum={180}
              iridescenceThicknessMaximum={420}
              clearcoat={1}
              clearcoatRoughness={0.05}
              specularIntensity={1}
              attenuationDistance={dark ? 5 : 4.2}
              envMapIntensity={dark ? 1.1 : 1.25}
              // The far facets show through the near ones. Phones skip that.
              side={compact ? FrontSide : DoubleSide}
            />
          </mesh>
        </group>

        <mesh ref={shield} visible={false} renderOrder={1}>
          <sphereGeometry args={[1.62, 64, 48]} />
          <shaderMaterial
            key={theme}
            vertexShader={SHIELD_VERTEX}
            fragmentShader={SHIELD_FRAGMENT}
            uniforms={uniforms.shield}
            transparent
            {...LAYER[theme]}
          />
        </mesh>

        <SparkLayer ref={nearSparks} data={sparkData} theme={theme} uniforms={uniforms.nearSparks} />
      </group>
    </>
  );
}

function AuthScene3D({ mode, dark, paused, onReady }) {
  const [sharpness, setSharpness] = useState(2);

  return (
    <Canvas
      dpr={[1, sharpness]}
      camera={{ position: [0, 0, 9], fov: 35 }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      // While the intro covers the page, draw only what's needed
      frameloop={paused ? "demand" : "always"}
    >
      <FirstFrame onReady={onReady} />
      {/* Only a device that really struggles trades sharpness for speed */}
      <PerformanceMonitor bounds={() => [24, 50]} onDecline={() => setSharpness((current) => Math.max(1, current - 0.5))} />
      <directionalLight position={[-3, 5, 6]} intensity={1.6} />
      <Studio dark={dark} />
      <Stage mode={mode} dark={dark} />
    </Canvas>
  );
}

export default AuthScene3D;
