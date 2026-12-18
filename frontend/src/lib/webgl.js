// Small WebGL2 helpers shared by the intro and the landing backdrop.

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  return shader;
}

// Returns the linked program with its uniform locations, or null.
export function createProgram(gl, vertexSource, fragmentSource) {
  const handle = gl.createProgram();

  gl.attachShader(handle, compileShader(gl, gl.VERTEX_SHADER, vertexSource));
  gl.attachShader(handle, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource));
  gl.linkProgram(handle);

  if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
    return null;
  }

  const uniforms = {};
  const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS);

  for (let index = 0; index < count; index += 1) {
    const { name } = gl.getActiveUniform(handle, index);

    uniforms[name] = gl.getUniformLocation(handle, name);
  }

  return { handle, uniforms };
}

// One interleaved float buffer. `layout` is [[attributeName, size], ...].
export function createMesh(gl, program, data, layout) {
  const vao = gl.createVertexArray();
  const stride = layout.reduce((sum, [, size]) => sum + size, 0);
  let offset = 0;

  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

  for (const [name, size] of layout) {
    const location = gl.getAttribLocation(program.handle, name);

    if (location >= 0) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset * 4);
    }

    offset += size;
  }

  gl.bindVertexArray(null);

  return { vao, count: data.length / stride };
}

// Three vertices that cover the screen, no buffer needed
export const FULLSCREEN_VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// Keeps the canvas at the right resolution and calls `draw` every frame,
// but only while it is on screen. `still` draws once per resize instead.
export function runStage(canvas, gl, { draw, still = false, maxDpr = 1.5, isPaused = () => false }) {
  let frame = 0;

  function render(now) {
    if (!gl.isContextLost()) {
      draw(now / 1000);
    }
  }

  function loop(now) {
    frame = requestAnimationFrame(loop);

    if (!isPaused()) {
      render(now);
    }
  }

  const resizer = new ResizeObserver(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    render(still ? 0 : performance.now());
  });

  const watcher = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);

    if (entry.isIntersecting && !still) {
      frame = requestAnimationFrame(loop);
    }
  });

  resizer.observe(canvas);
  watcher.observe(canvas);

  return () => {
    cancelAnimationFrame(frame);
    resizer.disconnect();
    watcher.disconnect();
  };
}
