import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { ACESFilmicToneMapping, Color, Curve, MathUtils, TubeGeometry, Vector3 } from "three";

import { buildSparks, LAYER, sparkUniforms } from "../three/particles";
import { FOG_FRAGMENT, FOG_VERTEX, PLANE_VERTEX, SOFT_FRAGMENT } from "../three/shaders";
import SparkLayer from "../three/SparkLayer";
import Studio from "../three/Studio";
import { usePointer } from "../three/usePointer";

// Fills the dashboard hero: a ball of optical glass with a metal ring
// inside that closes as quiz mastery grows. The orb sits wherever the
// page's empty `slotRef` box is, so the number printed there lines up.

const { damp } = MathUtils;

// A long lens, so the orb stays round near the edge of a wide hero
const FOV = 12;
const PIXELS_PER_UNIT = 1 / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));

const HALO = { dark: new Color("#4f6bff"), light: new Color("#4a78f5") };

const RINGS = [
  { color: new Color("#38bdf8"), light: new Color("#0891b2"), radius: 1.3, tilt: [0.34, 0.3], pace: 1 },
  { color: new Color("#a855f7"), light: new Color("#7c3aed"), radius: 1.44, tilt: [0.5, -0.42], pace: -0.85 },
];
const SPARKS = buildSparks(170, RINGS);

/* ---------- The ring ---------- */

// The ball magnifies it to about 0.65
const RING_RADIUS = 0.5;
const STEPS = 240;

// Clockwise from twelve o'clock, like a clock face
class Dial extends Curve {
  getPoint(t, target = new Vector3()) {
    const angle = t * Math.PI * 2;

    return target.set(Math.sin(angle) * RING_RADIUS, Math.cos(angle) * RING_RADIUS, 0);
  }
}

const DIAL = new Dial();
const TRACK = new TubeGeometry(DIAL, STEPS, 0.024, 20, false);

function Ring({ share, dark }) {
  const fill = useRef(null);
  const tip = useRef(null);
  const shown = useRef(0);
  // Its own copy: only part of it gets drawn
  const geometry = useMemo(() => new TubeGeometry(DIAL, STEPS, 0.052, 28, false), []);

  useFrame((_, delta) => {
    shown.current = damp(shown.current, share, 2.4, Math.min(delta, 0.05));

    // Whole steps of the tube, with the round tip hiding the cut
    const steps = Math.round(shown.current * STEPS);

    geometry.setDrawRange(0, steps * 28 * 6);
    fill.current.visible = steps > 0;
    DIAL.getPoint(steps / STEPS, tip.current.position);
  });

  const gold = (
    <meshPhysicalMaterial
      color="#f5a30f"
      emissive="#f08c00"
      emissiveIntensity={dark ? 0.55 : 0.45}
      metalness={0.95}
      roughness={0.2}
      anisotropy={0.5}
      envMapIntensity={2}
    />
  );

  return (
    <>
      <mesh geometry={TRACK}>
        <meshPhysicalMaterial
          color={dark ? "#64748b" : "#8fa3c8"}
          metalness={0.85}
          roughness={0.24}
          anisotropy={0.5}
          envMapIntensity={1.4}
        />
      </mesh>
      <group ref={fill}>
        <mesh geometry={geometry}>{gold}</mesh>
        <mesh position={[0, RING_RADIUS, 0]}>
          <sphereGeometry args={[0.052, 24, 16]} />
          {gold}
        </mesh>
        <mesh ref={tip}>
          <sphereGeometry args={[0.07, 32, 24]} />
          {gold}
        </mesh>
      </group>
    </>
  );
}

/* ---------- The stage ---------- */

function Stage({ share, slotRef, dark }) {
  const pointer = usePointer();
  const size = useThree((state) => state.size);
  const viewport = useThree((state) => state.viewport);

  const theme = dark ? "dark" : "light";

  const orb = useRef(null);
  const dial = useRef(null);
  const fog = useRef(null);
  const halo = useRef(null);
  const shadow = useRef(null);
  const farSparks = useRef(null);
  const nearSparks = useRef(null);
  const phase = useRef(0);

  const uniforms = useMemo(
    () => ({
      fog: {
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uDark: { value: 1 },
        uGlow: { value: 0.5 },
        uTint: { value: 0 },
        uFocus: { value: [0, 0] },
        uMood: { value: new Color() },
      },
      halo: { uColor: { value: new Color() }, uGlow: { value: 0 } },
      shadow: { uColor: { value: new Color("#1a2c7c") }, uGlow: { value: 0.45 } },
      farSparks: sparkUniforms(true),
      nearSparks: sparkUniforms(false),
    }),
    []
  );

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const now = state.clock.elapsedTime;
    const slot = slotRef.current;

    if (!slot) {
      return;
    }

    // From the slot's place on the page to a place in the scene
    const unit = viewport.height / size.height;
    const x = (slot.offsetLeft + slot.offsetWidth / 2 - size.width / 2) * unit;
    const y = (size.height / 2 - slot.offsetTop - slot.offsetHeight / 2) * unit;
    const radius = (slot.offsetWidth / 2) * unit * 0.7;

    phase.current += delta * 0.3;

    orb.current.position.set(x, y, 0);
    orb.current.scale.setScalar(radius);
    orb.current.rotation.y = damp(orb.current.rotation.y, pointer.current.x * 0.16, 3, delta);
    orb.current.rotation.x = damp(orb.current.rotation.x, -pointer.current.y * 0.14, 3, delta);
    dial.current.rotation.y = Math.sin(now * 0.6) * 0.16;
    dial.current.rotation.x = Math.sin(now * 0.45 + 1) * 0.12;

    for (const layer of [farSparks, nearSparks]) {
      const spark = layer.current.uniforms;

      spark.uPhase.value = phase.current;
      spark.uTime.value = now;
      spark.uPixels.value = size.height * state.viewport.dpr * PIXELS_PER_UNIT * radius * 0.8;
      spark.uGlow.value = 0.5;
      spark.uDark.value = dark ? 1 : 0;
    }

    halo.current.uniforms.uColor.value.copy(HALO[theme]);
    halo.current.uniforms.uGlow.value = (dark ? 0.34 : 0.62) + Math.sin(now * 0.8) * 0.04;

    if (shadow.current) {
      shadow.current.position.set(x, y - radius * 1.24, 0);
      shadow.current.scale.set(radius * 2.1, radius * 0.28, 1);
    }

    const air = fog.current.uniforms;

    air.uTime.value = now;
    air.uAspect.value = size.width / size.height;
    air.uDark.value = dark ? 1 : 0;
    air.uFocus.value = [(x / viewport.width) * 2, (y / viewport.height) * 2];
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

      <group ref={orb}>
        <mesh position={[0, 0, -1.2]} scale={4.6} renderOrder={-6}>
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

        <SparkLayer ref={farSparks} data={SPARKS} theme={theme} uniforms={uniforms.farSparks} behind />

        <group ref={dial}>
          <Ring share={share} dark={dark} />
        </group>

        <mesh>
          <sphereGeometry args={[1, 96, 72]} />
          <meshPhysicalMaterial
            color="#ffffff"
            transmission={0.95}
            // Thicker, and the ring would bend right out of view
            thickness={0.5}
            roughness={0.04}
            ior={1.5}
            dispersion={2}
            clearcoat={1}
            clearcoatRoughness={0.04}
            iridescence={0.5}
            iridescenceIOR={1.3}
            iridescenceThicknessMinimum={180}
            iridescenceThicknessMaximum={420}
            attenuationColor={dark ? "#9fb0ff" : "#86a8ff"}
            attenuationDistance={dark ? 5 : 3.4}
            envMapIntensity={dark ? 0.5 : 0.6}
          />
        </mesh>

        <SparkLayer ref={nearSparks} data={SPARKS} theme={theme} uniforms={uniforms.nearSparks} />
      </group>
    </>
  );
}

function MasteryOrbScene({ share, slotRef, dark, paused, onReady }) {
  const [sharpness, setSharpness] = useState(2);

  return (
    <Canvas
      dpr={[1, sharpness]}
      camera={{ position: [0, 0, 16], fov: FOV }}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      frameloop={paused ? "demand" : "always"}
      onCreated={onReady}
    >
      {/* Only a device that really struggles trades sharpness for speed */}
      <PerformanceMonitor bounds={() => [24, 50]} onDecline={() => setSharpness((current) => Math.max(1, current - 0.5))} />
      <directionalLight position={[-3, 5, 6]} intensity={1.4} />
      <Studio dark={dark} resolution={256} />
      <Stage share={share} slotRef={slotRef} dark={dark} />
    </Canvas>
  );
}

export default MasteryOrbScene;
