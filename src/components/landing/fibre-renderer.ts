import { clamp, mix, seededRandom, STORY as S, TUBE_POINTS } from "./fibre-story-core";
import {
  BLUR_FRAGMENT,
  COMPOSITE_FRAGMENT,
  FIBRE_FRAGMENT,
  FIBRE_VERTEX,
  SCREEN_VERTEX,
} from "./fibre-shaders";
type Target = { texture: WebGLTexture; buffer: WebGLFramebuffer; width: number; height: number };
type Uniforms = Record<string, number | number[]>;
export type FibreRenderer = {
  resize: () => void;
  theme: () => void;
  render: (tau: number, intro: number, ambient: number) => void;
  dispose: () => void;
};
export function createFibreRenderer(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
): FibreRenderer | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const programs: WebGLProgram[] = [],
    buffers: WebGLBuffer[] = [],
    arrays: WebGLVertexArrayObject[] = [];
  let targets: Target[] = [];
  let width = 1,
    height = 1,
    dpr = 1,
    halfX = 1,
    halfY = 1;
  const floatTargets = !!gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("OES_texture_float_linear");
  const locations = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  function program(vertex: string, fragment: string) {
    const shaders: WebGLShader[] = [];
    try {
      [vertex, fragment].forEach((source, i) => {
        const shader = gl!.createShader(i ? gl!.FRAGMENT_SHADER : gl!.VERTEX_SHADER)!;
        shaders.push(shader);
        gl!.shaderSource(shader, source);
        gl!.compileShader(shader);
        if (!gl!.getShaderParameter(shader, gl!.COMPILE_STATUS)) {
          const message = gl!.getShaderInfoLog(shader);
          throw new Error(message ?? "Shader compilation failed");
        }
      });
      const p = gl!.createProgram()!;
      shaders.forEach((s) => gl!.attachShader(p, s));
      gl!.linkProgram(p);
      if (!gl!.getProgramParameter(p, gl!.LINK_STATUS)) {
        gl!.deleteProgram(p);
        throw new Error("Fibre program link failed");
      }
      programs.push(p);
      locations.set(p, new Map());
      return p;
    } finally {
      shaders.forEach((s) => gl!.deleteShader(s));
    }
  }
  function location(p: WebGLProgram, name: string) {
    const cache = locations.get(p)!;
    if (!cache.has(name)) cache.set(name, gl!.getUniformLocation(p, name));
    return cache.get(name)!;
  }
  function uniform(p: WebGLProgram, values: Uniforms) {
    for (const [name, value] of Object.entries(values)) {
      const loc = location(p, name);
      if (typeof value === "number") gl!.uniform1f(loc, value);
      else if (value.length === 2) gl!.uniform2fv(loc, value);
      else gl!.uniform3fv(loc, value);
    }
  }
  function geometry(sprites: boolean) {
    const vao = gl!.createVertexArray()!;
    arrays.push(vao);
    gl!.bindVertexArray(vao);
    const strip = sprites
      ? [-1, -1, 1, -1, -1, 1, 1, 1]
      : Array.from({ length: 194 }, (_, i) => [Math.floor(i / 2) / 96, i % 2 ? 1 : -1]).flat();
    const b = gl!.createBuffer()!;
    buffers.push(b);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, b);
    gl!.bufferData(gl!.ARRAY_BUFFER, new Float32Array(strip), gl!.STATIC_DRAW);
    gl!.enableVertexAttribArray(0);
    gl!.vertexAttribPointer(0, 2, gl!.FLOAT, false, 0, 0);
    const random = seededRandom(),
      seeds = Float32Array.from({ length: 720 * 8 }, () => random());
    const seedBuffer = gl!.createBuffer()!;
    buffers.push(seedBuffer);
    gl!.bindBuffer(gl!.ARRAY_BUFFER, seedBuffer);
    gl!.bufferData(gl!.ARRAY_BUFFER, seeds, gl!.STATIC_DRAW);
    for (let i = 1; i <= 2; i++) {
      gl!.enableVertexAttribArray(i);
      gl!.vertexAttribPointer(i, 4, gl!.FLOAT, false, 32, (i - 1) * 16);
      gl!.vertexAttribDivisor(i, 1);
    }
    return vao;
  }
  function destroyTargets() {
    targets.forEach((t) => {
      gl!.deleteTexture(t.texture);
      gl!.deleteFramebuffer(t.buffer);
    });
    targets = [];
  }
  function target(w: number, h: number, floating: boolean): Target {
    const texture = gl!.createTexture()!,
      buffer = gl!.createFramebuffer()!;
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
    gl!.texImage2D(
      gl!.TEXTURE_2D,
      0,
      floating ? gl!.RGBA16F : gl!.RGBA8,
      w,
      h,
      0,
      gl!.RGBA,
      floating ? gl!.HALF_FLOAT : gl!.UNSIGNED_BYTE,
      null,
    );
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, buffer);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0);
    if (gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) !== gl!.FRAMEBUFFER_COMPLETE) {
      gl!.deleteTexture(texture);
      gl!.deleteFramebuffer(buffer);
      throw new Error("Framebuffer unavailable");
    }
    const result = { texture, buffer, width: w, height: h };
    targets.push(result);
    return result;
  }
  let fibre: WebGLProgram, blur: WebGLProgram, composite: WebGLProgram;
  let ribbon: WebGLVertexArrayObject,
    sprite: WebGLVertexArrayObject,
    screen: WebGLVertexArrayObject;
  let palette: Uniforms = {};
  function theme() {
    const probe = document.createElement("span");
    host.append(probe);
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    const read = (value: string) => {
      probe.style.color = value;
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = getComputedStyle(probe).color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data)
        .slice(0, 3)
        .map((v) => (v / 255) ** 2);
    };
    try {
      palette = {
        uGold: read("var(--iris)"),
        uHot: read("var(--sky)"),
        uDeep: read("var(--orchid)"),
        uBackground: read("var(--background)"),
        uInk: read("var(--iris)"),
      };
      palette.uLight = document.documentElement.classList.contains("dark") ? 0 : 1;
    } finally {
      probe.remove();
    }
  }
  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, width < 820 ? 1.15 : 1.6);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    halfY = 6 * Math.tan(Math.PI / 12);
    halfX = (halfY * width) / height;
    destroyTargets();
    const allocate = (floating: boolean) => {
      target(canvas.width, canvas.height, floating);
      for (const scale of [4, 4, 8, 8])
        target(
          Math.max(1, Math.floor(canvas.width / scale)),
          Math.max(1, Math.floor(canvas.height / scale)),
          floating,
        );
    };
    try {
      allocate(floatTargets);
    } catch {
      destroyTargets();
      allocate(false);
    }
  }
  function dispose() {
    destroyTargets();
    programs.forEach((p) => gl!.deleteProgram(p));
    buffers.forEach((b) => gl!.deleteBuffer(b));
    arrays.forEach((a) => gl!.deleteVertexArray(a));
  }
  try {
    fibre = program(FIBRE_VERTEX, FIBRE_FRAGMENT);
    blur = program(SCREEN_VERTEX, BLUR_FRAGMENT);
    composite = program(SCREEN_VERTEX, COMPOSITE_FRAGMENT);
    ribbon = geometry(false);
    sprite = geometry(true);
    screen = gl.createVertexArray()!;
    arrays.push(screen);
    resize();
    theme();
  } catch {
    dispose();
    return null;
  }
  function sample(p: WebGLProgram, name: string, index: number, texture: WebGLTexture) {
    gl!.activeTexture(gl!.TEXTURE0 + index);
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    gl!.uniform1i(location(p, name), index);
  }
  function render(tau: number, intro: number, ambient: number) {
    const portrait = width <= 820 || width < height,
      small = portrait ? 1 : 0;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, targets[0].buffer);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    gl!.useProgram(fibre);
    uniform(fibre, {
      ...palette,
      uResolution: [canvas.width, canvas.height],
      uHalf: [halfX, halfY],
      uTime: ambient,
      uDpr: dpr,
      uPortrait: small,
    });
    gl!.uniform3fv(location(fibre, "uPath[0]"), TUBE_POINTS.flat());
    const defaults: Uniforms = {
      uMode: 0,
      uReveal: 1,
      uSpread: 2.05,
      uLength: halfX * 2.1,
      uDroop: 0.08,
      uWave: 0.1,
      uCurl: 0,
      uOrigin: [1, portrait ? 0.36 : 0.55],
      uDolly: 0,
      uYaw: 0,
      uWidth: 1.3,
      uFocus: 6,
      uDof: 1.2,
      uAlpha: 0.36,
      uWall: 0.47,
      uCut: 0,
      uGlow: 0,
      uRoll: 0,
      uRadius: 0,
      uTwist: 0,
      uHourglass: 0,
      uTube: 0,
      uScale: 1,
      uPush: 0,
      uInner: 0,
      uOuter: 0,
      uDensity: 1,
      uBeads: 0,
      uJourney: 0,
    };
    const draw = (count: number, values: Uniforms, beads = 0) => {
      uniform(fibre, { ...defaults, ...values, uBeads: beads });
      gl!.bindVertexArray(beads ? sprite : ribbon);
      gl!.drawArraysInstanced(
        gl!.TRIANGLE_STRIP,
        0,
        beads ? 4 : 194,
        portrait ? Math.ceil(count * 0.55) : count,
      );
    };
    const dolly = S.dolly(tau),
      thin = S.heroThin(tau);
    const hero: Uniforms = {
      uReveal: S.growth(intro),
      uDensity: S.density(intro) * mix(1, 0.3, thin),
      uOrigin: [
        1 + clamp((tau - 9.2) / 2.4) * 0.75,
        (portrait ? 0.36 : 0.55) + clamp((tau - 3.2) / 1.4) * 0.25,
      ],
      uLength: halfX * 2.1 * (portrait ? 1.5 : 1),
      uSpread: 2.05 * (portrait ? 0.85 : 1) * mix(1, 0.38, thin),
      uDroop: 0.08,
      uWave: S.wave(tau),
      uCurl: clamp((tau - 3.2) / 1.4) * 0.35,
      uDolly: dolly,
      uYaw: clamp((tau - 3.2) / 1.4) * 0.18,
      uFocus: 6 - dolly * 0.9,
      uAlpha: S.heroAlpha(tau) * 0.4,
      uWall: S.wall(tau),
      uCut: S.settle(intro),
      uGlow: clamp((tau - 3.2) / 0.2) * (1 - clamp(tau - 7.2)),
    };
    if (tau < 11.6) {
      draw(300, hero);
      if (tau > 3.2) draw(300, { ...hero, uAlpha: 0.7 }, 1);
    }
    const bokeh = clamp((intro - 0.9) / 0.9) * (1 - clamp((tau - 3.3) / 1.3));
    if (bokeh > 0) draw(30, { uAlpha: bokeh * 0.25, uDolly: clamp(tau - 3.2) * 0.35 }, 2);
    if (tau > 4.15 && tau < 9.2) {
      const lineAlpha = (1 - clamp((tau - 7) / 2.2)) * 0.75;
      draw(1, {
        uMode: -1,
        uOrigin: [1.08, portrait ? 0.35 : 0.5],
        uLength: halfX * 0.95,
        uReveal: S.line(tau),
        uWidth: 2.5,
        uAlpha: lineAlpha,
      });
      if (tau > 4.4)
        draw(
          1,
          {
            uOrigin: [S.brushX(tau), S.brushY(tau) - (portrait ? 0.15 : 0)],
            uAlpha: lineAlpha,
            uGlow: 1,
            uWidth: 8,
          },
          3,
        );
    }
    if (tau > 4.6 && tau < 11.5) {
      const brush: Uniforms = {
        uOrigin: [S.brushX(tau), S.brushY(tau) - (portrait ? 0.14 : 0)],
        uLength: halfX * 1.8 * (portrait ? 1.5 : 1),
        uReveal: S.brush(tau),
        uSpread: S.brushSpread(tau) * (portrait ? 0.85 : 1),
        uDroop: S.brushDroop(tau),
        uWave: 0.12,
        uCurl: 0.18,
        uWidth: mix(2.8, 1.9, S.brushSharp(tau)),
        uFocus: mix(8.8, 6, S.brushSharp(tau)),
        uAlpha: S.brushExit(tau) * 0.28,
        uCut: S.secondCut(tau),
        uWall: S.secondWall(tau),
        uGlow: S.secondGlow(tau),
      };
      draw(460, brush);
      if (tau > 8.55) draw(300, { ...brush, uAlpha: S.brushExit(tau) * 0.8 }, 1);
    }
    if (tau > 9 && tau < 18.6) {
      const hour = S.hourglass(tau),
        soft = clamp((tau - 13.1) / 0.3) * (1 - clamp((tau - 13.5) / 0.6));
      draw(250, {
        uMode: 1,
        uOrigin: [S.beamX(tau), portrait ? 0.32 : 0.5],
        uLength: mix(halfX * 1.7, portrait ? 1.8 : 3.0, hour),
        uReveal: S.beam(tau),
        uRadius: S.radius(tau) * (portrait ? 0.65 : 1),
        uRoll: S.roll(tau),
        uTwist: S.twist(tau),
        uHourglass: hour,
        uTube: S.tube(tau),
        uScale: S.tubeScale(tau),
        uPush: S.tubeZ(tau),
        uWidth: mix(1.5, 2.9, hour),
        uFocus: 6 + soft * 9,
        uDof: 1.1,
        uAlpha: S.tubeAlpha(tau) * mix(0.25, 0.32, S.tube(tau)),
      });
    }
    if (tau > 18.55 && tau < 24)
      draw(720, {
        uMode: 2,
        uInner: S.irisInner(tau) * (portrait ? 0.7 : 1),
        uOuter: S.irisOuter(tau) * (portrait ? 0.75 : 1),
        uAlpha: S.irisIn(tau) * mix(0.25, 0.1, S.dashboard(tau)),
        uWidth: 1.2,
        uWave: 0,
      });
    if (tau >= 22.6) {
      draw(portrait ? 180 : 320, {
        uMode: 3,
        uJourney: tau - 24,
        uAlpha: clamp((tau - 22.6) / 1.4) * (tau > 35 && tau < 38 ? 0.09 : 0.22),
        uReveal: 1,
        uWidth: 1.15,
        uWave: 0,
      });
    }
    gl!.disable(gl!.BLEND);
    gl!.bindVertexArray(screen);
    gl!.useProgram(blur);
    const blurPass = (source: Target, destination: Target, step: number[]) => {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, destination.buffer);
      gl!.viewport(0, 0, destination.width, destination.height);
      sample(blur, "uImage", 0, source.texture);
      uniform(blur, { uStep: step });
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    };
    blurPass(targets[0], targets[1], [1 / targets[1].width, 0]);
    blurPass(targets[1], targets[2], [0, 1 / targets[2].height]);
    blurPass(targets[0], targets[3], [1 / targets[3].width, 0]);
    blurPass(targets[3], targets[4], [0, 1 / targets[4].height]);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.useProgram(composite);
    uniform(composite, palette);
    sample(composite, "uSharp", 0, targets[0].texture);
    sample(composite, "uQuarter", 1, targets[2].texture);
    sample(composite, "uEighth", 2, targets[4].texture);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }
  return { resize, theme, render, dispose };
}
