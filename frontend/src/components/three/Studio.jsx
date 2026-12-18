import { Environment, Lightformer } from "@react-three/drei";

// The photo studio the glass and metal reflect, drawn once per theme: a
// cool key strip, a violet rim strip and a warm bounce from below. By day,
// dark flags give the glass edges something to show against the bright room.
function Studio({ dark, resolution = 512 }) {
  return (
    <Environment key={dark ? "dark" : "light"} resolution={resolution} frames={1}>
      <color attach="background" args={[dark ? "#0a0f2c" : "#2f55d4"]} />
      <Lightformer intensity={dark ? 13 : 16} color="#e6fbff" position={[-3.2, 1.2, 4]} scale={[0.28, 6, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={4} color="#7dd3fc" position={[-5, 0.5, -1]} scale={[1.1, 7, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={6} color="#a573ff" position={[4.6, 0.8, 0.5]} scale={[0.7, 7, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={dark ? 5 : 7} color="#eaf2ff" position={[0.5, 5, 2]} scale={[4, 0.6, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={dark ? 5 : 6} color="#ffb64d" position={[1.8, -4.5, 2.5]} scale={[4, 0.8, 1]} target={[0, 0, 0]} />
      <Lightformer intensity={dark ? 5 : 8} color="#ffffff" position={[2.6, 2.4, 4.6]} scale={[0.35, 3, 1]} target={[0, 0, 0]} />
      {!dark && (
        <>
          <Lightformer intensity={1} color="#0f2a86" position={[-4.4, 0, 3]} scale={[1.4, 8, 1]} target={[0, 0, 0]} />
          <Lightformer intensity={1} color="#1b1f7a" position={[4.2, 0, 3]} scale={[1.4, 8, 1]} target={[0, 0, 0]} />
        </>
      )}
    </Environment>
  );
}

export default Studio;
