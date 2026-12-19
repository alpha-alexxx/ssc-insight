import { earthShader } from "./earth-shader";
import { prepareScene } from "./webgl";

const layers = ["day", "clouds", "night", "ocean"] as const;
export type Maps = Record<(typeof layers)[number] | "moon", string>;

export async function createEarth(canvas: HTMLCanvasElement, maps: Maps, signal: AbortSignal) {
  const images = await Promise.all(
    layers.map(async (name) => {
      const image = new Image();
      image.src = maps[name];
      await image.decode();
      return image;
    }),
  );
  if (signal.aborted) return;
  const scene = prepareScene(canvas, earthShader);
  if (!scene) return;
  const { context, program } = scene;
  const location = (name: string) => context.getUniformLocation(program, name);
  const textures = images.map((image, index) => {
    const texture = context.createTexture();
    context.activeTexture(context.TEXTURE0 + index);
    context.bindTexture(context.TEXTURE_2D, texture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGB,
      context.RGB,
      context.UNSIGNED_BYTE,
      image,
    );
    context.texParameteri(context.TEXTURE_2D, context.TEXTURE_WRAP_T, context.CLAMP_TO_EDGE);
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR_MIPMAP_LINEAR,
    );
    context.generateMipmap(context.TEXTURE_2D);
    context.uniform1i(location(layers[index]), index);
    return texture;
  });
  const size = location("viewport"),
    radius = location("radius"),
    horizon = location("horizon"),
    time = location("seconds");
  signal.addEventListener(
    "abort",
    () => {
      for (const texture of textures) context.deleteTexture(texture);
      context.deleteProgram(program);
      delete canvas.dataset.ready;
    },
    { once: true },
  );
  if (context.getError() !== context.NO_ERROR) return;
  return (elapsed: number, top: number, globe: number) => {
    context.viewport(0, 0, canvas.width, canvas.height);
    context.uniform2f(size, canvas.width, canvas.height);
    context.uniform1f(radius, globe);
    context.uniform1f(horizon, top);
    context.uniform1f(time, elapsed);
    context.drawArrays(context.TRIANGLES, 0, 3);
    canvas.dataset.ready = "true";
  };
}
