import source from "./planet.frag";

import { prepareScene } from "@/components/landing/orbit/webgl";

export function createRenderer(canvas: HTMLCanvasElement) {
  const scene = prepareScene(canvas, source);
  if (!scene) return null;
  const { context, program } = scene;
  const texture = context.createTexture();
  if (!texture) {
    context.deleteProgram(program);
    return null;
  }
  context.bindTexture(context.TEXTURE_2D, texture);
  let seed = 4857;
  const pixels = Uint8Array.from({ length: 256 * 256 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  context.texImage2D(
    context.TEXTURE_2D,
    0,
    context.R8,
    256,
    256,
    0,
    context.RED,
    context.UNSIGNED_BYTE,
    pixels,
  );
  context.texParameteri(context.TEXTURE_2D, context.TEXTURE_MIN_FILTER, context.LINEAR);
  const uniform = (name: string) => context.getUniformLocation(program, name);
  const size = uniform("size"),
    angle = uniform("angle"),
    phase = uniform("phase"),
    travel = uniform("travel"),
    blue = uniform("blue");
  return {
    draw(turn: number, tilt: number, start: number, color: number[]) {
      context.viewport(0, 0, canvas.width, canvas.height);
      context.uniform2f(size, canvas.width, canvas.height);
      context.uniform1f(angle, tilt);
      context.uniform1f(phase, start);
      context.uniform1f(travel, turn);
      context.uniform3fv(blue, color);
      context.drawArrays(context.TRIANGLES, 0, 3);
    },
    dispose() {
      context.deleteTexture(texture);
      context.deleteProgram(program);
    },
  };
}
