export function prepareScene(canvas: HTMLCanvasElement, shader: string) {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    premultipliedAlpha: false,
    depth: false,
  });
  if (!context) return null;
  const program = context.createProgram();
  if (!program) return null;
  const vertex = `#version 300 es
void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);}`;
  for (const [kind, code] of [
    [context.VERTEX_SHADER, vertex],
    [context.FRAGMENT_SHADER, shader],
  ] as const) {
    const stage = context.createShader(kind);
    if (!stage) {
      context.deleteProgram(program);
      return null;
    }
    context.shaderSource(stage, code);
    context.compileShader(stage);
    context.attachShader(program, stage);
    context.deleteShader(stage);
  }
  context.linkProgram(program);
  if (!context.getProgramParameter(program, context.LINK_STATUS)) {
    console.warn(context.getProgramInfoLog(program));
    context.deleteProgram(program);
    return null;
  }
  context.useProgram(program);
  return { context, program };
}
