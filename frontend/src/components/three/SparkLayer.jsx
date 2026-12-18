import { LAYER } from "./particles";
import { SPARK_FRAGMENT, SPARK_VERTEX } from "./shaders";

// Half of a particle field: `behind` is the part on the far side of the
// glass. `uniforms` come from sparkUniforms().
function SparkLayer({ ref, data, theme, uniforms, behind }) {
  return (
    <points key={data.count} renderOrder={behind ? -4 : 2} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.position, 3]} />
        <bufferAttribute attach="attributes-aOrbit" args={[data.orbit, 4]} />
        <bufferAttribute attach="attributes-aTilt" args={[data.tilt, 2]} />
        <bufferAttribute attach="attributes-aColor" args={[data.color, 3]} />
        <bufferAttribute attach="attributes-aLightColor" args={[data.lightColor, 3]} />
        <bufferAttribute attach="attributes-aLook" args={[data.look, 2]} />
      </bufferGeometry>
      <shaderMaterial
        key={theme}
        ref={ref}
        vertexShader={SPARK_VERTEX}
        fragmentShader={SPARK_FRAGMENT}
        uniforms={uniforms}
        transparent={!behind}
        {...LAYER[theme]}
      />
    </points>
  );
}

export default SparkLayer;
