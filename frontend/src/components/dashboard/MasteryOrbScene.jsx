import { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import {
  ACESFilmicToneMapping,
  CanvasTexture,
  Color,
  Curve,
  DoubleSide,
  MathUtils,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from "three";

import FirstFrame from "../three/FirstFrame";
import { usePointer } from "../three/usePointer";
import { PLANE_VERTEX } from "../three/shaders";
import { ARC_COLORS, HALOS, MAIN_RADIUS, NODE_COLORS } from "./orbits";

// Quiz mastery as a small system of thought: three thin glass halos turning
// round a soft light, with the things you know travelling along them. The
// halo that faces you carries the progress arc. It only sways, so the arc
// always starts at twelve o'clock. The canvas is see-through and the number
// is ordinary text on top.

const { damp, degToRad } = MathUtils;

const FOV = 18;
const DISTANCE = 11;
// A radius of 1 is 90% of the way from the middle to the edge of the box
const SCALE = DISTANCE * Math.tan(degToRad(FOV / 2)) * 0.9;

const ARC_THICKNESS = 0.03;
const STEPS = 360;
const SIDES = 20;

const GLASS = {
  light: { tint: new Color("#5f86ee"), shine: new Color("#ffffff"), body: 0.2, line: 0.5 },
  dark: { tint: new Color("#6f9dff"), shine: new Color("#dcebff"), body: 0.13, line: 0.5 },
};

// Beads and arc: lit mostly from inside and left out of the tone mapping,
// which would bleach the colours. The little shading left makes them round.
const SHADE = 0.26;
const FINISH = { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 0.35, emissiveIntensity: 0.84, toneMapped: false };

const shaded = (color) => new Color(color).multiplyScalar(SHADE);

function Bead({ size, color, ...props }) {
  const body = useMemo(() => shaded(color), [color]);

  return (
    <mesh {...props}>
      <sphereGeometry args={[size, 32, 24]} />
      <meshPhysicalMaterial color={body} emissive={color} {...FINISH} />
    </mesh>
  );
}

/* ---------- Glass halos ---------- */

const HALO_VERTEX = `
varying vec2 vFlat;
varying vec3 vPlace;
void main() {
  vFlat = position.xy;
  // Where it is in the scene, so the light stays put while the halo turns
  vPlace = (modelMatrix * vec4(position, 1.0)).xyz / ${SCALE.toFixed(4)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const HALO_FRAGMENT = `
uniform vec3 uTint, uShine;
uniform float uRadius, uWidth, uBody, uLine, uTail;
uniform float uNodes[3];
varying vec2 vFlat;
varying vec3 vPlace;
void main() {
  float across = (length(vFlat) - uRadius) / uWidth;
  float soft = fwidth(across);
  float inside = 1.0 - smoothstep(1.0 - soft * 1.5, 1.0, abs(across));
  // Cut edges of the glass: a hair of light on either side
  float rim = smoothstep(1.0 - max(soft * 3.0, 0.16), 1.0 - soft, abs(across));

  // A trail fades out behind each node
  float turn = atan(vFlat.y, vFlat.x) / 6.2831853;
  float trail = 0.0;
  for (int i = 0; i < 3; i++) {
    trail += exp(-fract((uNodes[i] - turn) * sign(uTail)) * 9.0) * step(-0.5, uNodes[i]);
  }

  // The lamp is up and to the left; the far side of the halo is dimmer
  float lamp = pow(max(dot(normalize(vPlace.xy), normalize(vec2(-0.6, 0.8))), 0.0), 5.0);
  float near = mix(0.45, 1.0, smoothstep(-0.7, 0.5, vPlace.z));

  vec3 color = mix(uTint, uShine, clamp(lamp * 0.75 + rim * 0.2, 0.0, 1.0));
  float alpha = (uBody + rim * uLine + lamp * 0.35 + min(trail, 1.0) * 0.5 * abs(uTail)) * near * inside;
  gl_FragColor = vec4(color, min(alpha, 0.95));
  #include <colorspace_fragment>
}`;

// `nodes` are where on the halo things sit, in turns. `tail` is 1 or -1, for
// which way the trail points, or 0 for none.
function Glass({ radius, width, dark, nodes = [], tail = 0 }) {
  const look = dark ? GLASS.dark : GLASS.light;
  const uniforms = useMemo(
    () => ({
      uTint: { value: look.tint },
      uShine: { value: look.shine },
      uBody: { value: look.body },
      uLine: { value: look.line },
      uRadius: { value: radius },
      uWidth: { value: width },
      uTail: { value: tail },
      uNodes: { value: [0, 1, 2].map((index) => nodes[index] ?? -1) },
    }),
    [look, radius, width, tail, nodes]
  );

  return (
    <mesh renderOrder={1}>
      <ringGeometry args={[radius - width, radius + width, 256, 1]} />
      <shaderMaterial
        key={dark ? "dark" : "light"}
        vertexShader={HALO_VERTEX}
        fragmentShader={HALO_FRAGMENT}
        uniforms={uniforms}
        side={DoubleSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

// One idea: a small bead of coloured glass
function Node({ radius, turn, size, color }) {
  const angle = turn * Math.PI * 2;

  return <Bead position={[Math.cos(angle) * radius, Math.sin(angle) * radius, 0]} size={size} color={color} />;
}

// A tilted halo. Its nodes run round it while the tilt itself slowly swings
// round the middle, so the two halos keep crossing in new places.
function Halo({ halo, dark }) {
  const swing = useRef(null);
  const spin = useRef(null);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);

    swing.current.rotation.z += delta * halo.swing;
    spin.current.rotation.z += delta * halo.spin;
  });

  return (
    <group ref={swing} rotation-z={degToRad(halo.lean)}>
      <group rotation-x={degToRad(halo.tilt)}>
        <group ref={spin}>
          <Glass radius={halo.radius} width={halo.width} dark={dark} nodes={halo.nodes} tail={Math.sign(halo.spin)} />
          {halo.nodes.map((turn, index) => (
            <Node key={turn} radius={halo.radius} turn={turn} size={halo.sizes[index]} color={NODE_COLORS[halo.colors[index]]} />
          ))}
        </group>
      </group>
    </group>
  );
}

/* ---------- The progress arc ---------- */

// Clockwise from twelve o'clock
class ArcPath extends Curve {
  getPoint(t, target = new Vector3()) {
    const angle = t * Math.PI * 2;

    return target.set(Math.sin(angle) * MAIN_RADIUS, Math.cos(angle) * MAIN_RADIUS, 0);
  }
}

const ARC_PATH = new ArcPath();
const ARC_SHADE = shaded("#ffffff");

// Blue to gold along the part that's lit, however long that is
function arcTexture() {
  const canvas = document.createElement("canvas");

  canvas.width = 512;
  canvas.height = 1;

  const pen = canvas.getContext("2d");
  const ramp = pen.createLinearGradient(0, 0, 512, 0);

  ARC_COLORS.forEach(([at, color]) => ramp.addColorStop(at, color));
  pen.fillStyle = ramp;
  pen.fillRect(0, 0, 512, 1);

  const texture = new CanvasTexture(canvas);

  texture.colorSpace = SRGBColorSpace;

  return texture;
}

// The light it gives off
const GLOW_FRAGMENT = `
uniform float uShare, uStrength, uTight;
uniform sampler2D uRamp;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.4;
  float turn = fract(atan(p.x, p.y) / 6.2831853);
  float off = length(p) - ${MAIN_RADIUS.toFixed(3)};
  // Past either end the light falls off with distance, not along a cut
  float past = min(max(turn - uShare, 0.0), 1.0 - turn) * 6.2831853 * ${MAIN_RADIUS.toFixed(3)};
  float light = exp(-(off * off + past * past) * uTight);
  float along = turn > uShare + (1.0 - uShare) * 0.5 ? 0.0 : turn / max(uShare, 0.001);
  gl_FragColor = vec4(texture2D(uRamp, vec2(clamp(along, 0.004, 0.996), 0.5)).rgb, light * uStrength);
  #include <colorspace_fragment>
}`;

function Arc({ share, dark }) {
  const lit = useRef(null);
  const tube = useRef(null);
  const tip = useRef(null);
  const glow = useRef(null);
  // The flat drawing it replaces already shows this much
  const shown = useRef(share);

  const geometry = useMemo(() => new TubeGeometry(ARC_PATH, STEPS, ARC_THICKNESS, SIDES, false), []);
  const ramp = useMemo(() => arcTexture(), []);
  // The glow reads the whole ramp; the tube needs its own, stretched
  const tubeRamp = useMemo(() => arcTexture(), []);
  const uniforms = useMemo(
    () => ({ uShare: { value: 0 }, uStrength: { value: 0 }, uTight: { value: 190 }, uRamp: { value: ramp } }),
    [ramp]
  );

  useFrame(({ clock }, delta) => {
    shown.current = damp(shown.current, share, 2.4, Math.min(delta, 0.05));

    // Whole steps of the tube, with the round tip hiding the cut
    const steps = Math.round(shown.current * STEPS);

    geometry.setDrawRange(0, steps * SIDES * 6);
    lit.current.visible = steps > 0;
    glow.current.visible = steps > 0;
    ARC_PATH.getPoint(steps / STEPS, tip.current.position);
    tube.current.material.map.repeat.x = STEPS / Math.max(steps, 1);

    const light = glow.current.material.uniforms;

    light.uShare.value = steps / STEPS;
    // On a pale page a wide glow only looks like a smudge
    light.uTight.value = dark ? 190 : 420;
    light.uStrength.value = (dark ? 0.6 : 0.4) + Math.sin(clock.elapsedTime * 1.1) * 0.08;
  });

  return (
    <>
      <mesh ref={glow} position={[0, 0, -0.05]} renderOrder={0}>
        <planeGeometry args={[2.4, 2.4]} />
        <shaderMaterial vertexShader={PLANE_VERTEX} fragmentShader={GLOW_FRAGMENT} uniforms={uniforms} transparent depthWrite={false} />
      </mesh>

      <group ref={lit}>
        <mesh ref={tube} geometry={geometry}>
          <meshPhysicalMaterial color={ARC_SHADE} map={tubeRamp} emissiveMap={tubeRamp} emissive="#ffffff" {...FINISH} />
        </mesh>
        <Bead position={[0, MAIN_RADIUS, 0]} size={ARC_THICKNESS} color={ARC_COLORS[0][1]} />
        {/* Where you've got to: the arc ends in a bead like the others */}
        <Bead ref={tip} size={ARC_THICKNESS * 1.6} color={ARC_COLORS[ARC_COLORS.length - 1][1]} />
      </group>
    </>
  );
}

/* ---------- The light in the middle ---------- */

// Bright by day and deep blue by night, so the number always reads. Two faint
// colours drift round inside it.
const CORE_FRAGMENT = `
uniform float uTime, uDark;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float angle = atan(p.y, p.x);
  float drift = 0.5 + 0.5 * sin(angle + uTime * 0.35 + r * 2.5);
  float other = 0.5 + 0.5 * sin(angle * 2.0 - uTime * 0.27);
  float breath = 1.0 + 0.04 * sin(uTime * 0.8);
  float body = exp(-pow(r * breath / 0.56, 2.4));
  float edge = body * smoothstep(0.1, 0.62, r);

  vec3 day = mix(vec3(1.0), mix(vec3(0.66, 0.82, 1.0), vec3(0.83, 0.78, 1.0), drift), edge);
  day = mix(day, vec3(1.0, 0.9, 0.7), edge * other * 0.35);
  vec3 night = mix(vec3(0.07, 0.13, 0.36), mix(vec3(0.1, 0.32, 0.85), vec3(0.34, 0.24, 0.86), drift), edge);
  night = mix(night, vec3(0.75, 0.5, 0.2), edge * other * 0.14);

  float alpha = body * mix(0.95, 0.72, uDark) * (1.0 - smoothstep(0.82, 1.0, r));
  gl_FragColor = vec4(mix(day, night, uDark), alpha);
}`;

// Behind even the far side of the halos
const CORE_DEPTH = 1.2;

function Core({ dark }) {
  const mesh = useRef(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uDark: { value: dark ? 1 : 0 } }), [dark]);

  useFrame(({ clock }) => {
    mesh.current.material.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    // Right at the back, and that much larger to look the same size
    <mesh ref={mesh} position={[0, 0, -CORE_DEPTH]} scale={1 + (CORE_DEPTH * SCALE) / DISTANCE} renderOrder={-1}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        key={dark ? "dark" : "light"}
        vertexShader={PLANE_VERTEX}
        fragmentShader={CORE_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

/* ---------- Putting it together ---------- */

// Soft boxes for the beads and the arc to reflect
function Studio({ dark }) {
  return (
    <Environment key={dark ? "dark" : "light"} resolution={256} frames={1}>
      <color attach="background" args={[dark ? "#22305c" : "#c9d6f2"]} />
      <Lightformer intensity={5} color="#ffffff" position={[-2, 4.5, 4]} scale={[4, 1.6, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={2.5} color="#cfe2ff" position={[-5, 0, 3]} scale={[1.2, 5, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={1.6} color="#ffe6b8" position={[4, -3, 4]} scale={[3, 1, 1]} target={[0, 0, 0]} />
    </Environment>
  );
}

function Orbits({ share, dark }) {
  const pointer = usePointer();
  const all = useRef(null);
  const main = useRef(null);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const time = clock.elapsedTime;
    const { rotation } = all.current;

    // Everything leans towards the mouse a little
    rotation.y = damp(rotation.y, pointer.current.x * 0.16, 3, delta);
    rotation.x = damp(rotation.x, -pointer.current.y * 0.14, 3, delta);

    // The main halo rolls like a coin settling, without ever turning over
    main.current.rotation.x = Math.sin(time * 0.5) * 0.3;
    main.current.rotation.y = Math.cos(time * 0.5) * 0.3;
  });

  return (
    <group scale={SCALE}>
      <Core dark={dark} />
      <group ref={all}>
        {HALOS.map((halo) => (
          <Halo key={halo.radius} halo={halo} dark={dark} />
        ))}
        <group ref={main}>
          <Glass radius={MAIN_RADIUS} width={0.04} dark={dark} />
          <Arc share={share} dark={dark} />
        </group>
      </group>
    </group>
  );
}

function MasteryOrbScene({ share, dark, paused, onReady }) {
  const [sharpness, setSharpness] = useState(2);

  return (
    <Canvas
      dpr={[1, sharpness]}
      camera={{ position: [0, 0, DISTANCE], fov: FOV }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      frameloop={paused ? "demand" : "always"}
    >
      <FirstFrame onReady={onReady} />
      {/* Only a device that really struggles trades sharpness for speed */}
      <PerformanceMonitor bounds={() => [24, 50]} onDecline={() => setSharpness((current) => Math.max(1, current - 0.5))} />
      <directionalLight position={[-3, 5, 6]} intensity={dark ? 1.4 : 1} />
      <Studio dark={dark} />
      <Orbits share={share} dark={dark} />
    </Canvas>
  );
}

export default MasteryOrbScene;
