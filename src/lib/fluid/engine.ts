/*
 * Fluid — a typed WebGL2 stable-fluids simulation on the GPU.
 *
 * The solver, step by step: curl → vorticity confinement →
 * divergence → pressure (clear × PRESSURE, then Jacobi × ITERATIONS) →
 * gradient subtract → advect velocity → advect dye; then bloom, sunrays and
 * the display pass over the stage colour. Half-float
 * targets (RGBA16F dye, RG16F velocity, R16F scalars) with
 * fallbacks (R16F → RG16F → RGBA16F; MANUAL_FILTERING and no post when
 * linear filtering of float textures is missing).
 *
 * Around the solver (not in it):
 *   - a palette instead of random hues: each splat takes a palette colour,
 *     picked at random or in order, at `colorSpeed` changes per second;
 *   - "ambient": emitters that splat along a path so a hero stays alive with
 *     no cursor (orbit / figure-8 / wave / rise / bursts);
 *   - cursor modes (hover stirs, drag stirs, off) and an intensity;
 *   - the "paint" blend: the dye as opaque ink, for light stages;
 *   - every numeric knob, the stage colour and the toggles ease toward their
 *     target (τ = 0.25 s), so a look change cross-fades instead of snapping;
 *   - a palette change washes the old dye out (0.35 s) and splashes the new in;
 *   - a DPR cap and a 4 MP backing-store budget, a coarse-pointer dye cap,
 *     off-screen / hidden-tab pause, prefers-reduced-motion (a slow ambient
 *     drift, no cursor splats), and an exact PNG capture.
 *
 * Self-contained: it imports only `./shaders`.
 */

import {
  ADVECTION,
  BASE_VERTEX,
  BLOOM_BLUR,
  BLOOM_FINAL,
  BLOOM_PREFILTER,
  BLUR,
  BLUR_VERTEX,
  CLEAR,
  COLOR,
  COPY,
  CURL,
  DISPLAY,
  DIVERGENCE,
  GRADIENT_SUBTRACT,
  PRESSURE,
  SPLAT,
  SUNRAYS,
  SUNRAYS_MASK,
  VORTICITY,
} from "./shaders";

// ── Settings ──────────────────────────────────────────────────────────

export const AMBIENT_PATHS = ["orbit", "figure8", "wave", "rise", "bursts"] as const;
export type FluidAmbientPath = (typeof AMBIENT_PATHS)[number];

export const CURSOR_MODES = ["hover", "drag", "off"] as const;
export type FluidCursorMode = (typeof CURSOR_MODES)[number];

export const COLOR_MODES = ["random", "cycle"] as const;
export type FluidColorMode = (typeof COLOR_MODES)[number];

export const BLENDS = ["light", "paint"] as const;
export type FluidBlend = (typeof BLENDS)[number];

export const SIM_RESOLUTIONS = [32, 64, 128, 256] as const;
export const DYE_RESOLUTIONS = [128, 256, 512, 1024] as const;

/** Every knob of a look. Names in comments are the matching `config` keys. */
export interface FluidSettings {
  // Colour
  /** 2–5 hex colours the splats take. */
  palette: string[];
  /** Random pick from the palette, or the palette in order. */
  colorMode: FluidColorMode;
  /** Colour changes per second (COLOR_UPDATE_SPEED, 10). */
  colorSpeed: number;
  /** Dye per splat, × the base 0.15. */
  brightness: number;
  /** Stage colour (BACK_COLOR), hex. */
  background: string;
  /** No stage colour: the canvas is transparent over the page (TRANSPARENT). */
  transparent: boolean;
  /** "light" = the additive glow; "paint" = opaque ink (light stages). */
  blend: FluidBlend;
  // Physics
  /** SIM_RESOLUTION — 32 | 64 | 128 | 256. */
  simResolution: number;
  /** DYE_RESOLUTION — 128 | 256 | 512 | 1024. */
  dyeResolution: number;
  /** DENSITY_DISSIPATION, 0–4: how fast the dye fades. */
  densityDissipation: number;
  /** VELOCITY_DISSIPATION, 0–4: how fast the motion dies. */
  velocityDissipation: number;
  /** PRESSURE, 0–1. */
  pressure: number;
  /** PRESSURE_ITERATIONS. */
  pressureIterations: number;
  /** CURL (vorticity), 0–50. */
  curl: number;
  /** SPLAT_RADIUS, 0.01–1. */
  splatRadius: number;
  /** SPLAT_FORCE (6000). */
  splatForce: number;
  // Motion
  /** Emitters keep splatting along `path` with no cursor. */
  ambient: boolean;
  path: FluidAmbientPath;
  /** 1–4 emitters. */
  emitters: number;
  /** Path speed, × 1. */
  ambientSpeed: number;
  /** Emitter push, × SPLAT_FORCE. */
  ambientForce: number;
  cursor: FluidCursorMode;
  /** Cursor push and dye, × 1. */
  cursorIntensity: number;
  // Light / post
  /** SHADING. */
  shading: boolean;
  /** BLOOM, BLOOM_INTENSITY 0.1–2, BLOOM_THRESHOLD 0–1, BLOOM_SOFT_KNEE. */
  bloom: boolean;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomSoftKnee: number;
  /** SUNRAYS, SUNRAYS_WEIGHT 0.3–1. */
  sunrays: boolean;
  sunraysWeight: number;
  /** Device-pixel-ratio cap for the canvas. */
  maxDpr: number;
}

export interface FluidOptions {
  /** prefers-reduced-motion: a slow ambient drift, no cursor splats. */
  reducedMotion?: boolean;
}

// ── Constants (the base config, where it is not a knob) ───────────────

const BLOOM_ITERATIONS = 8;
const BLOOM_RESOLUTION = 256;
const SUNRAYS_RESOLUTION = 196;
const DYE_PER_SPLAT = 0.15;
/** Paint coverage = 1 − e^(−density × INK_DENSITY); one splat ≈ 0.15 density. */
const INK_DENSITY = 9;
/** An emitter splats every frame, a cursor only while it moves: its dye is
 *  scaled down so a hero doesn't fill up with colour. */
const AMBIENT_DYE = 0.2;
/** The cursor splats once per frame while it moves, so at full dye a few
 *  seconds of hovering flooded the whole stage with colour and left a
 *  washed-out haze (owner, 2026-11-30: "why is the background purple?").
 *  Its dye is scaled down and by how fast it moves: a slow drift leaves a
 *  wisp, a flick a full stroke. */
const CURSOR_DYE = 0.35;
/** Cursor travel per frame (in texcoords) that earns the full stroke. */
const CURSOR_DYE_SPEED = 0.02;
/** The least share of the stroke a barely-moving cursor leaves. */
const CURSOR_DYE_MIN = 0.15;
/** The opening (and context-restore) seed. A plain burst splats 5–24 random
 *  bursts at 10× dye; on a bright look (Neon, brightness 1.8) that saturated
 *  the whole stage, and while the page was still loading — few frames, the
 *  sim clamped to 1/60 s per frame — the wash took seconds to clear (owner,
 *  2026-12-04: "the first few seconds are a purple screen"). A fixed, lighter
 *  seed whose dye is divided by the look's brightness opens on the look's
 *  own colours over its own ground instead. The Splash button keeps the
 *  plain burst. */
const OPENING_SPLATS = 8;
const OPENING_DYE = 3.5;
/** Knob easing time constant, seconds. */
const EASE_TAU = 0.25;
/** A palette change washes the old dye out this fast (s), then splashes
 *  the new palette in — so a look reads as picked at once (owner, 2026-11-15). */
const FLUSH_S = 0.35;
/** Extra dye dissipation while washing (≈ 4 % of the old dye is left). */
const FLUSH_DISSIPATION = 10;
/** Backing store budget, pixels. */
const MAX_PIXELS = 4e6;
/** Dye cap on coarse-pointer (touch) devices — a mobile cap. */
const COARSE_DYE_CAP = 512;
/** Canvas pixels per CSS pixel on a software renderer. */
const SOFTWARE_DPR = 0.5;

// ── Small maths ───────────────────────────────────────────────────────

type Rgb = { r: number; g: number; b: number };
/** A dye colour: rgb plus its ink density `a` (rgb / a = the palette colour). */
type Dye = Rgb & { a: number };

/** "#rrggbb" (or "#rgb") → 0–1 channels; bad input → black. */
export const hexToRgb01 = (hex: string): Rgb => {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0;
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
};

const wrap = (value: number, min: number, max: number): number => {
  const range = max - min;
  if (range === 0) return min;
  return ((value - min) % range) + min;
};

const TAU = Math.PI * 2;

// ── GL plumbing ───────────────────────────────────────────────────────

interface Format {
  internalFormat: number;
  format: number;
}

interface Ext {
  formatRGBA: Format;
  formatRG: Format;
  formatR: Format;
  halfFloatTexType: number;
  supportLinearFiltering: boolean;
  /** WebGL runs in software (no usable GPU): the context was refused with
   *  `failIfMajorPerformanceCaveat`. The canvas and the dye then run at
   *  {@link SOFTWARE_DPR} / {@link COARSE_DYE_CAP}. */
  software: boolean;
}

interface Fbo {
  texture: WebGLTexture;
  fbo: WebGLFramebuffer;
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  attach: (id: number) => number;
}

interface DoubleFbo {
  width: number;
  height: number;
  texelSizeX: number;
  texelSizeY: number;
  read: Fbo;
  write: Fbo;
  swap: () => void;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

class Program {
  readonly program: WebGLProgram;
  readonly uniforms: Uniforms;
  private readonly gl: WebGL2RenderingContext;

  // Plain fields, not parameter properties: the pasted file must compile
  // under `erasableSyntaxOnly` (the stock Vite template).
  constructor(gl: WebGL2RenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) {
    this.gl = gl;
    this.program = createProgram(gl, vertexShader, fragmentShader);
    this.uniforms = getUniforms(gl, this.program);
  }

  bind(): void {
    this.gl.useProgram(this.program);
  }
}

const createProgram = (gl: WebGL2RenderingContext, vs: WebGLShader, fs: WebGLShader): WebGLProgram => {
  const program = gl.createProgram();
  if (!program) throw new Error("fluid: createProgram failed");
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "aPosition");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`fluid: link failed — ${gl.getProgramInfoLog(program) ?? ""}`);
  }
  return program;
};

const getUniforms = (gl: WebGL2RenderingContext, program: WebGLProgram): Uniforms => {
  const uniforms: Uniforms = {};
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(program, i);
    if (info) uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }
  return uniforms;
};

const compileShader = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
  keywords: readonly string[] | null = null,
): WebGLShader => {
  const full = (keywords ?? []).map((k) => `#define ${k}\n`).join("") + source;
  const shader = gl.createShader(type);
  if (!shader) throw new Error("fluid: createShader failed");
  gl.shaderSource(shader, full);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(`fluid: shader compile failed — ${gl.getShaderInfoLog(shader) ?? ""}`);
  }
  return shader;
};

const supportRenderTextureFormat = (
  gl: WebGL2RenderingContext,
  internalFormat: number,
  format: number,
  type: number,
): boolean => {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(texture);
  return ok;
};

const getSupportedFormat = (
  gl: WebGL2RenderingContext,
  internalFormat: number,
  format: number,
  type: number,
): Format | null => {
  if (!supportRenderTextureFormat(gl, internalFormat, format, type)) {
    switch (internalFormat) {
      case gl.R16F:
        return getSupportedFormat(gl, gl.RG16F, gl.RG, type);
      case gl.RG16F:
        return getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type);
      default:
        return null;
    }
  }
  return { internalFormat, format };
};

/** Why a canvas can't run the simulation, or null when it can. */
export type FluidUnsupported = "no-webgl2" | "no-float-targets";

const getWebGLContext = (
  canvas: HTMLCanvasElement,
): { gl: WebGL2RenderingContext; ext: Ext } | FluidUnsupported => {
  const params: WebGLContextAttributes = {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    preserveDrawingBuffer: false,
    premultipliedAlpha: true,
  };
  // A hardware context first; refused means software WebGL (same canvas,
  // ~1 ms either way), which then runs at a lower resolution.
  const hardware = canvas.getContext("webgl2", { ...params, failIfMajorPerformanceCaveat: true });
  const gl = hardware ?? canvas.getContext("webgl2", params);
  if (!gl) return "no-webgl2";

  // Rendering to half floats needs one of these in WebGL2.
  const colorBufferFloat =
    gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
  const supportLinearFiltering = Boolean(gl.getExtension("OES_texture_float_linear"));
  gl.clearColor(0.0, 0.0, 0.0, 1.0);

  const halfFloatTexType = gl.HALF_FLOAT;
  const formatRGBA = colorBufferFloat ? getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatTexType) : null;
  const formatRG = colorBufferFloat ? getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatTexType) : null;
  const formatR = colorBufferFloat ? getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatTexType) : null;
  if (!formatRGBA || !formatRG || !formatR) return "no-float-targets";

  return { gl, ext: { formatRGBA, formatRG, formatR, halfFloatTexType, supportLinearFiltering, software: !hardware } };
};

/** A small tiling noise texture for the bloom dither (a blue-noise PNG
 *  would do the same; at ±1/255 of the bloom the difference is invisible). */
const createDitherTexture = (gl: WebGL2RenderingContext): { texture: WebGLTexture; width: number; height: number } => {
  const size = 64;
  const data = new Uint8Array(size * size * 3);
  let seed = 0x2545f491;
  for (let i = 0; i < data.length; i++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    data[i] = (seed >>> 0) & 255;
  }
  const texture = gl.createTexture();
  if (!texture) throw new Error("fluid: createTexture failed");
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, size, size, 0, gl.RGB, gl.UNSIGNED_BYTE, data);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  return { texture, width: size, height: size };
};

// ── Eased knobs ───────────────────────────────────────────────────────

/** The knobs drawn eased toward their target (a look change cross-fades). */
interface Shown {
  densityDissipation: number;
  velocityDissipation: number;
  pressure: number;
  curl: number;
  splatRadius: number;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomSoftKnee: number;
  sunraysWeight: number;
  shading: number;
  bloom: number;
  sunrays: number;
  paint: number;
  /** Stage opacity: 1 = the stage colour, 0 = transparent. */
  stage: number;
  bgR: number;
  bgG: number;
  bgB: number;
}

const targetOf = (s: FluidSettings, linear: boolean): Shown => {
  const bg = hexToRgb01(s.background);
  return {
    densityDissipation: s.densityDissipation,
    velocityDissipation: s.velocityDissipation,
    pressure: s.pressure,
    curl: s.curl,
    splatRadius: s.splatRadius,
    bloomIntensity: s.bloomIntensity,
    bloomThreshold: s.bloomThreshold,
    bloomSoftKnee: s.bloomSoftKnee,
    sunraysWeight: s.sunraysWeight,
    // Shading, bloom and sunrays are off without linear filtering.
    shading: s.shading && linear ? 1 : 0,
    bloom: s.bloom && linear ? 1 : 0,
    sunrays: s.sunrays && linear ? 1 : 0,
    paint: s.blend === "paint" ? 1 : 0,
    stage: s.transparent ? 0 : 1,
    bgR: bg.r,
    bgG: bg.g,
    bgB: bg.b,
  };
};

// ── Pointer ───────────────────────────────────────────────────────────

interface Pointer {
  id: number;
  texcoordX: number;
  texcoordY: number;
  prevTexcoordX: number;
  prevTexcoordY: number;
  deltaX: number;
  deltaY: number;
  down: boolean;
  /** Inside the surface (hover mode). */
  over: boolean;
  moved: boolean;
  color: Dye;
}

const newPointer = (id: number): Pointer => ({
  id,
  texcoordX: 0,
  texcoordY: 0,
  prevTexcoordX: 0,
  prevTexcoordY: 0,
  deltaX: 0,
  deltaY: 0,
  down: false,
  over: false,
  moved: false,
  color: { r: 30, g: 0, b: 300, a: 0 },
});

// ── The engine ────────────────────────────────────────────────────────

export class FluidEngine {
  readonly canvas: HTMLCanvasElement;
  private readonly surface: HTMLElement;
  private readonly gl: WebGL2RenderingContext;
  private ext: Ext;
  private settings: FluidSettings;
  private readonly reducedMotion: boolean;
  private readonly shown: Shown;

  private dye!: DoubleFbo;
  private velocity!: DoubleFbo;
  private divergence!: Fbo;
  private curlFbo!: Fbo;
  private pressureFbo!: DoubleFbo;
  private bloomFbo!: Fbo;
  private readonly bloomFramebuffers: Fbo[] = [];
  private sunraysFbo!: Fbo;
  private sunraysTemp!: Fbo;
  private dither!: { texture: WebGLTexture; width: number; height: number };
  private fboSize = { sim: 0, dye: 0 };

  private blurProgram!: Program;
  private copyProgram!: Program;
  private clearProgram!: Program;
  private colorProgram!: Program;
  private bloomPrefilterProgram!: Program;
  private bloomBlurProgram!: Program;
  private bloomFinalProgram!: Program;
  private sunraysMaskProgram!: Program;
  private sunraysProgram!: Program;
  private splatProgram!: Program;
  private advectionProgram!: Program;
  private divergenceProgram!: Program;
  private curlProgram!: Program;
  private vorticityProgram!: Program;
  private pressureProgram!: Program;
  private gradientSubtractProgram!: Program;
  private displayProgram!: Program;
  private readonly buffers: WebGLBuffer[] = [];
  /** Fences behind the last frames drawn (GPU pacing, see `update`). */
  private inFlight: WebGLSync[] = [];

  private readonly pointers: Pointer[] = [newPointer(-1)];
  private readonly splatStack: number[] = [];
  private colorUpdateTimer = 0;
  private paletteIndex = 0;
  /** Seconds of wash left after a palette change. */
  private flushLeft = 0;
  private time = 0;
  private burstTimer = 0;
  private readonly emitterColors: Dye[] = [];

  private raf = 0;
  private lastUpdateTime = performance.now();
  private onScreen = true;
  private pageVisible = true;
  private externalPause = false;
  private disposed = false;
  /** The context is lost (GPU reset): the loop waits for `webglcontextrestored`. */
  private lost = false;
  private readonly intersection: IntersectionObserver;
  private readonly cleanups: (() => void)[] = [];

  /** Throws when the canvas can't run it — use {@link createFluid}. */
  constructor(surface: HTMLElement, canvas: HTMLCanvasElement, settings: FluidSettings, options: FluidOptions = {}) {
    this.surface = surface;
    this.canvas = canvas;
    this.settings = settings;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.resizeCanvas();

    const ctx = getWebGLContext(canvas);
    if (typeof ctx === "string") throw new Error(ctx);
    this.gl = ctx.gl;
    this.ext = ctx.ext;

    this.initGL();
    this.shown = targetOf(settings, this.ext.supportLinearFiltering);
    this.initFramebuffers();
    this.seed();

    this.bindInput();
    this.intersection = new IntersectionObserver((entries) => {
      this.onScreen = entries.some((e) => e.isIntersecting);
      this.syncLoop();
    });
    this.intersection.observe(surface);
    const onVisibility = () => {
      this.pageVisible = document.visibilityState !== "hidden";
      this.syncLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);
    this.cleanups.push(() => document.removeEventListener("visibilitychange", onVisibility));
    // A lost context (GPU reset, driver update, the browser reclaiming the
    // GPU) pauses the loop; preventDefault lets the browser restore it, and
    // the restore rebuilds every GL object and re-seeds the dye.
    const onLost = (e: Event) => {
      e.preventDefault();
      this.lost = true;
      this.inFlight = [];
      this.syncLoop();
    };
    const onRestored = () => {
      if (this.disposed) return;
      const next = getWebGLContext(canvas);
      if (typeof next === "string") return;
      this.ext = next.ext;
      this.bloomFramebuffers.length = 0;
      this.buffers.length = 0;
      this.initGL();
      this.initFramebuffers(true);
      this.lost = false;
      this.seed();
      this.render(null);
      this.syncLoop();
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    this.cleanups.push(() => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    });

    this.syncLoop();
  }

  /** Programs, the blit quad and the dither texture — at start and after a context restore. */
  private initGL(): void {
    const gl = this.gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, BASE_VERTEX);
    const blurVs = compileShader(gl, gl.VERTEX_SHADER, BLUR_VERTEX);
    const fs = (src: string, keywords: readonly string[] | null = null) =>
      compileShader(gl, gl.FRAGMENT_SHADER, src, keywords);

    this.blurProgram = new Program(gl, blurVs, fs(BLUR));
    this.copyProgram = new Program(gl, vs, fs(COPY));
    this.clearProgram = new Program(gl, vs, fs(CLEAR));
    this.colorProgram = new Program(gl, vs, fs(COLOR));
    this.bloomPrefilterProgram = new Program(gl, vs, fs(BLOOM_PREFILTER));
    this.bloomBlurProgram = new Program(gl, vs, fs(BLOOM_BLUR));
    this.bloomFinalProgram = new Program(gl, vs, fs(BLOOM_FINAL));
    this.sunraysMaskProgram = new Program(gl, vs, fs(SUNRAYS_MASK));
    this.sunraysProgram = new Program(gl, vs, fs(SUNRAYS));
    this.splatProgram = new Program(gl, vs, fs(SPLAT));
    this.advectionProgram = new Program(
      gl,
      vs,
      fs(ADVECTION, this.ext.supportLinearFiltering ? null : ["MANUAL_FILTERING"]),
    );
    this.divergenceProgram = new Program(gl, vs, fs(DIVERGENCE));
    this.curlProgram = new Program(gl, vs, fs(CURL));
    this.vorticityProgram = new Program(gl, vs, fs(VORTICITY));
    this.pressureProgram = new Program(gl, vs, fs(PRESSURE));
    this.gradientSubtractProgram = new Program(gl, vs, fs(GRADIENT_SUBTRACT));
    this.displayProgram = new Program(gl, vs, fs(DISPLAY));

    // The blit quad.
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    if (vbo) this.buffers.push(vbo);
    if (ibo) this.buffers.push(ibo);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    this.dither = createDitherTexture(gl);
  }

  // ── Public API ──────────────────────────────────────────────────────

  /** New settings: knobs ease toward them; resolutions rebuild the targets. */
  setSettings(next: FluidSettings): void {
    const paletteChanged = next.palette.join() !== this.settings.palette.join();
    this.settings = next;
    if (paletteChanged) {
      this.paletteIndex = 0;
      this.emitterColors.length = 0;
      this.pointers.forEach((p) => (p.color = this.generateColor()));
      this.flushLeft = FLUSH_S;
      if (!this.raf) this.syncLoop();
    }
  }

  /** A burst of random splats (the Splash button). */
  splash(amount: number = Math.floor(Math.random() * 20) + 5): void {
    this.splatStack.push(amount);
    if (!this.raf) this.syncLoop();
  }

  /** Wipe the dye and the motion (a blank stage). */
  clear(): void {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    for (const f of [this.dye.read, this.dye.write, this.velocity.read, this.velocity.write, this.pressureFbo.read, this.pressureFbo.write]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Pause from outside (static render mode). */
  setPaused(paused: boolean): void {
    this.externalPause = paused;
    this.syncLoop();
  }

  /**
   * The current frame as straight-alpha RGBA rows (top row first), rendered
   * at `longEdge` px on the canvas's aspect — a screenshot,
   * un-premultiplied for PNG.
   */
  capture(longEdge: number): ImageData | null {
    if (this.disposed || this.lost) return null;
    const gl = this.gl;
    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const w = Math.max(1, Math.round(aspect >= 1 ? longEdge : longEdge * aspect));
    const h = Math.max(1, Math.round(aspect >= 1 ? longEdge / aspect : longEdge));
    // The capture target is RGBA16F, read back as FLOAT (EXT_color_buffer_float).
    const target = this.createFBO(w, h, this.ext.formatRGBA.internalFormat, this.ext.formatRGBA.format, this.ext.halfFloatTexType, gl.NEAREST);
    this.render(target);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    const pixels = new Float32Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.deleteFBO(target);

    const out = new ImageData(w, h);
    const clamp01 = (v: number) => Math.min(Math.max(v, 0), 1);
    let id = 0;
    for (let i = h - 1; i >= 0; i--) {
      for (let j = 0; j < w; j++) {
        const nid = i * w * 4 + j * 4;
        const a = clamp01(pixels[id + 3]);
        const un = a > 0 ? 1 / a : 0;
        out.data[nid + 0] = clamp01(pixels[id + 0] * un) * 255;
        out.data[nid + 1] = clamp01(pixels[id + 1] * un) * 255;
        out.data[nid + 2] = clamp01(pixels[id + 2] * un) * 255;
        out.data[nid + 3] = a * 255;
        id += 4;
      }
    }
    return out;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.intersection.disconnect();
    this.cleanups.forEach((fn) => fn());
    this.cleanups.length = 0;
    // A lost context's objects are already gone.
    if (this.lost) return;
    const gl = this.gl;
    this.inFlight.forEach((f) => gl.deleteSync(f));
    this.inFlight = [];
    [this.dye, this.velocity, this.pressureFbo].forEach((d) => {
      this.deleteFBO(d.read);
      this.deleteFBO(d.write);
    });
    [this.divergence, this.curlFbo, this.bloomFbo, this.sunraysFbo, this.sunraysTemp, ...this.bloomFramebuffers].forEach(
      (f) => this.deleteFBO(f),
    );
    gl.deleteTexture(this.dither.texture);
    this.buffers.forEach((b) => gl.deleteBuffer(b));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // ── Loop ────────────────────────────────────────────────────────────

  private syncLoop(): void {
    const run = !this.disposed && !this.lost && !this.externalPause && this.onScreen && this.pageVisible;
    if (run && !this.raf) {
      this.lastUpdateTime = performance.now();
      this.raf = requestAnimationFrame(this.update);
    } else if (!run && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  private readonly update = (): void => {
    this.raf = 0;
    if (this.disposed || this.lost) return;
    // GPU pacing: at most two frames in flight. While the GPU is still on the
    // frame before last this frame is skipped, so a slow GPU gets frames at
    // its own pace instead of a growing queue (a page presenting the canvas
    // waits for the whole queue — seconds without a GPU).
    if (this.gpuBehind()) {
      this.syncLoop();
      return;
    }
    const dt = this.calcDeltaTime();
    if (this.resizeCanvas()) this.initFramebuffers();
    else this.syncResolution();
    this.ease(dt);
    this.flush(dt);
    this.updateColors(dt);
    this.updateAmbient(dt);
    this.applyInputs();
    this.step(dt);
    this.render(null);
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) this.inFlight.push(fence);
    this.syncLoop();
  };

  private gpuBehind(): boolean {
    const gl = this.gl;
    if (this.inFlight.length < 2) return false;
    const oldest = this.inFlight[0];
    if (gl.getSyncParameter(oldest, gl.SYNC_STATUS) !== gl.SIGNALED) return true;
    gl.deleteSync(oldest);
    this.inFlight.shift();
    return false;
  }

  private calcDeltaTime(): number {
    const now = performance.now();
    const dt = Math.min((now - this.lastUpdateTime) / 1000, 0.016666);
    this.lastUpdateTime = now;
    return dt;
  }

  /** Run the palette-change wash; at its end, splash the new palette in. */
  private flush(dt: number): void {
    if (this.flushLeft <= 0) return;
    this.flushLeft -= dt;
    if (this.flushLeft <= 0) this.splatStack.push(this.reducedMotion ? 4 : 12);
  }

  private ease(dt: number): void {
    const target = targetOf(this.settings, this.ext.supportLinearFiltering);
    const k = 1 - Math.exp(-dt / EASE_TAU);
    for (const key of Object.keys(target) as (keyof Shown)[]) {
      const d = target[key] - this.shown[key];
      this.shown[key] = Math.abs(d) < 1e-4 ? target[key] : this.shown[key] + d * k;
    }
  }

  private pixelRatio(): number {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, Math.max(0.5, this.settings.maxDpr));
    const capped = Math.min(dpr, Math.sqrt(MAX_PIXELS / (w * h)));
    // `ext` is not set yet on the constructor's first sizing (before the context).
    return this.ext?.software ? Math.min(capped, SOFTWARE_DPR) : capped;
  }

  private scaleByPixelRatio(input: number): number {
    return Math.floor(input * this.pixelRatio());
  }

  private resizeCanvas(): boolean {
    const width = Math.max(1, this.scaleByPixelRatio(this.canvas.clientWidth));
    const height = Math.max(1, this.scaleByPixelRatio(this.canvas.clientHeight));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      return true;
    }
    return false;
  }

  /** Rebuild the targets when the sim / dye resolution knob moved. */
  private syncResolution(): void {
    if (this.fboSize.sim !== this.simRes() || this.fboSize.dye !== this.dyeRes()) this.initFramebuffers();
  }

  private simRes(): number {
    return this.settings.simResolution;
  }

  private dyeRes(): number {
    let res = this.settings.dyeResolution;
    if (window.matchMedia?.("(pointer: coarse)").matches || this.ext.software) res = Math.min(res, COARSE_DYE_CAP);
    if (!this.ext.supportLinearFiltering) res = Math.min(res, 512);
    return res;
  }

  // ── Framebuffers ────────────────────────────────────────────────────

  private getResolution(resolution: number): { width: number; height: number } {
    const gl = this.gl;
    let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspectRatio < 1) aspectRatio = 1.0 / aspectRatio;
    const min = Math.round(resolution);
    const max = Math.round(resolution * aspectRatio);
    if (gl.drawingBufferWidth > gl.drawingBufferHeight) return { width: max, height: min };
    return { width: min, height: max };
  }

  /** `fresh` after a context restore: the old targets are gone, build new ones. */
  private initFramebuffers(fresh = false): void {
    const gl = this.gl;
    const simRes = this.getResolution(this.simRes());
    const dyeRes = this.getResolution(this.dyeRes());
    this.fboSize = { sim: this.simRes(), dye: this.dyeRes() };

    const texType = this.ext.halfFloatTexType;
    const rgba = this.ext.formatRGBA;
    const rg = this.ext.formatRG;
    const r = this.ext.formatR;
    const filtering = this.ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    gl.disable(gl.BLEND);

    this.dye = this.dye && !fresh
      ? this.resizeDoubleFBO(this.dye, dyeRes.width, dyeRes.height, rgba.internalFormat, rgba.format, texType, filtering)
      : this.createDoubleFBO(dyeRes.width, dyeRes.height, rgba.internalFormat, rgba.format, texType, filtering);
    this.velocity = this.velocity && !fresh
      ? this.resizeDoubleFBO(this.velocity, simRes.width, simRes.height, rg.internalFormat, rg.format, texType, filtering)
      : this.createDoubleFBO(simRes.width, simRes.height, rg.internalFormat, rg.format, texType, filtering);

    if (this.divergence && !fresh) this.deleteFBO(this.divergence);
    if (this.curlFbo && !fresh) this.deleteFBO(this.curlFbo);
    if (this.pressureFbo && !fresh) {
      this.deleteFBO(this.pressureFbo.read);
      this.deleteFBO(this.pressureFbo.write);
    }
    this.divergence = this.createFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);
    this.curlFbo = this.createFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);
    this.pressureFbo = this.createDoubleFBO(simRes.width, simRes.height, r.internalFormat, r.format, texType, gl.NEAREST);

    this.initBloomFramebuffers(fresh);
    this.initSunraysFramebuffers(fresh);
  }

  private initBloomFramebuffers(fresh = false): void {
    const gl = this.gl;
    const res = this.getResolution(BLOOM_RESOLUTION);
    const texType = this.ext.halfFloatTexType;
    const rgba = this.ext.formatRGBA;
    const filtering = this.ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    if (this.bloomFbo && !fresh) this.deleteFBO(this.bloomFbo);
    this.bloomFramebuffers.forEach((f) => this.deleteFBO(f));
    this.bloomFbo = this.createFBO(res.width, res.height, rgba.internalFormat, rgba.format, texType, filtering);

    this.bloomFramebuffers.length = 0;
    for (let i = 0; i < BLOOM_ITERATIONS; i++) {
      const width = res.width >> (i + 1);
      const height = res.height >> (i + 1);
      if (width < 2 || height < 2) break;
      this.bloomFramebuffers.push(this.createFBO(width, height, rgba.internalFormat, rgba.format, texType, filtering));
    }
  }

  private initSunraysFramebuffers(fresh = false): void {
    const gl = this.gl;
    const res = this.getResolution(SUNRAYS_RESOLUTION);
    const texType = this.ext.halfFloatTexType;
    const r = this.ext.formatR;
    const filtering = this.ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

    if (this.sunraysFbo && !fresh) this.deleteFBO(this.sunraysFbo);
    if (this.sunraysTemp && !fresh) this.deleteFBO(this.sunraysTemp);
    this.sunraysFbo = this.createFBO(res.width, res.height, r.internalFormat, r.format, texType, filtering);
    this.sunraysTemp = this.createFBO(res.width, res.height, r.internalFormat, r.format, texType, filtering);
  }

  private createFBO(w: number, h: number, internalFormat: number, format: number, type: number, param: number): Fbo {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    if (!texture) throw new Error("fluid: createTexture failed");
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

    const fbo = gl.createFramebuffer();
    if (!fbo) throw new Error("fluid: createFramebuffer failed");
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    return {
      texture,
      fbo,
      width: w,
      height: h,
      texelSizeX: 1.0 / w,
      texelSizeY: 1.0 / h,
      attach: (id: number) => {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
    };
  }

  private deleteFBO(target: Fbo): void {
    this.gl.deleteFramebuffer(target.fbo);
    this.gl.deleteTexture(target.texture);
  }

  private createDoubleFBO(w: number, h: number, internalFormat: number, format: number, type: number, param: number): DoubleFbo {
    let fbo1 = this.createFBO(w, h, internalFormat, format, type, param);
    let fbo2 = this.createFBO(w, h, internalFormat, format, type, param);
    return {
      width: w,
      height: h,
      texelSizeX: fbo1.texelSizeX,
      texelSizeY: fbo1.texelSizeY,
      get read() {
        return fbo1;
      },
      set read(value) {
        fbo1 = value;
      },
      get write() {
        return fbo2;
      },
      set write(value) {
        fbo2 = value;
      },
      swap() {
        const temp = fbo1;
        fbo1 = fbo2;
        fbo2 = temp;
      },
    };
  }

  private resizeFBO(target: Fbo, w: number, h: number, internalFormat: number, format: number, type: number, param: number): Fbo {
    const gl = this.gl;
    const newFBO = this.createFBO(w, h, internalFormat, format, type, param);
    this.copyProgram.bind();
    gl.uniform1i(this.copyProgram.uniforms.uTexture, target.attach(0));
    this.blit(newFBO);
    this.deleteFBO(target);
    return newFBO;
  }

  private resizeDoubleFBO(
    target: DoubleFbo,
    w: number,
    h: number,
    internalFormat: number,
    format: number,
    type: number,
    param: number,
  ): DoubleFbo {
    if (target.width === w && target.height === h) return target;
    target.read = this.resizeFBO(target.read, w, h, internalFormat, format, type, param);
    this.deleteFBO(target.write);
    target.write = this.createFBO(w, h, internalFormat, format, type, param);
    target.width = w;
    target.height = h;
    target.texelSizeX = 1.0 / w;
    target.texelSizeY = 1.0 / h;
    return target;
  }

  private blit(target: Fbo | null, clear = false): void {
    const gl = this.gl;
    if (target == null) {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } else {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    }
    if (clear) {
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }

  // ── Colour ──────────────────────────────────────────────────────────

  /** A palette colour × 0.15 × brightness (rather than a random hue × 0.15). */
  private generateColor(): Dye {
    const palette = this.settings.palette.length > 0 ? this.settings.palette : ["#ffffff"];
    let hex: string;
    if (this.settings.colorMode === "cycle") {
      hex = palette[this.paletteIndex % palette.length];
      this.paletteIndex = (this.paletteIndex + 1) % palette.length;
    } else {
      hex = palette[Math.floor(Math.random() * palette.length)];
    }
    const c = hexToRgb01(hex);
    const k = DYE_PER_SPLAT * this.settings.brightness;
    return { r: c.r * k, g: c.g * k, b: c.b * k, a: k };
  }

  private updateColors(dt: number): void {
    if (this.settings.colorSpeed <= 0) return;
    this.colorUpdateTimer += dt * this.settings.colorSpeed;
    if (this.colorUpdateTimer >= 1) {
      this.colorUpdateTimer = wrap(this.colorUpdateTimer, 0, 1);
      this.pointers.forEach((p) => {
        p.color = this.generateColor();
      });
      for (let i = 0; i < this.emitterColors.length; i++) this.emitterColors[i] = this.generateColor();
    }
  }

  // ── Ambient ─────────────────────────────────────────────────────────

  /** Emitter `i` of `n` on the path at time `t`, in texcoords (y up). */
  private pathPoint(path: FluidAmbientPath, i: number, n: number, t: number): [number, number] {
    const phase = i / n;
    switch (path) {
      case "orbit": {
        const a = TAU * (t * 0.12 + phase);
        return [0.5 + 0.28 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)];
      }
      case "figure8": {
        const a = TAU * (t * 0.08 + phase);
        return [0.5 + 0.34 * Math.sin(a), 0.5 + 0.24 * Math.sin(2 * a)];
      }
      case "wave": {
        const x = wrap(t * 0.07 + phase, 0, 1);
        return [x, 0.5 + 0.22 * Math.sin(TAU * (t * 0.11 + phase)) + (i - (n - 1) / 2) * 0.12];
      }
      case "rise":
      default: {
        const x = (i + 0.5) / n + 0.05 * Math.sin(TAU * (t * 0.23 + phase * 1.7));
        return [x, 0.04];
      }
    }
  }

  private updateAmbient(dt: number): void {
    const s = this.settings;
    const on = s.ambient || this.reducedMotion;
    if (!on || dt <= 0) return;
    const speed = this.reducedMotion ? Math.min(s.ambientSpeed, 0.3) : s.ambientSpeed;
    const force = (this.reducedMotion ? Math.min(s.ambientForce, 0.35) : s.ambientForce) * s.splatForce;
    this.time += dt * speed;
    const n = Math.max(1, Math.min(4, Math.round(s.emitters)));
    while (this.emitterColors.length < n) this.emitterColors.push(this.generateColor());

    if (s.path === "bursts") {
      this.burstTimer += dt * speed;
      if (this.burstTimer >= 1.6) {
        this.burstTimer = 0;
        this.multipleSplats(n + 1, force / s.splatForce);
      }
      return;
    }

    // Velocity = the path's derivative over one 60 Hz frame, so the push is
    // frame-rate independent (the cursor's is per event).
    const h = (1 / 60) * speed;
    for (let i = 0; i < n; i++) {
      const [x, y] = this.pathPoint(s.path, i, n, this.time);
      let dx: number;
      let dy: number;
      if (s.path === "rise") {
        const [px] = this.pathPoint(s.path, i, n, this.time - h);
        dx = x - px;
        dy = 0.0035 * speed;
      } else {
        const [px, py] = this.pathPoint(s.path, i, n, this.time - h);
        dx = x - px;
        dy = y - py;
        if (Math.abs(dx) > 0.5) continue; // the wave wrapped
      }
      const c = this.emitterColors[i];
      const k = AMBIENT_DYE;
      this.splat(x, y, this.correctDeltaX(dx) * force, this.correctDeltaY(dy) * force, { r: c.r * k, g: c.g * k, b: c.b * k, a: c.a * k });
    }
  }

  // ── Input ───────────────────────────────────────────────────────────

  private bindInput(): void {
    const el = this.surface;
    const toCanvas = (e: PointerEvent): [number, number] => {
      const rect = this.canvas.getBoundingClientRect();
      return [this.scaleByPixelRatio(e.clientX - rect.left), this.scaleByPixelRatio(e.clientY - rect.top)];
    };
    const pointerFor = (e: PointerEvent): Pointer => {
      if (e.pointerType === "mouse") return this.pointers[0];
      let p = this.pointers.find((q) => q.id === e.pointerId);
      if (!p) {
        p = newPointer(e.pointerId);
        p.color = this.generateColor();
        this.pointers.push(p);
      }
      return p;
    };
    const active = () => !this.reducedMotion && this.settings.cursor !== "off";

    const onDown = (e: PointerEvent) => {
      if (!active()) return;
      const p = pointerFor(e);
      const [x, y] = toCanvas(e);
      this.updatePointerDownData(p, x, y);
    };
    const onMove = (e: PointerEvent) => {
      if (!active()) return;
      const p = pointerFor(e);
      const [x, y] = toCanvas(e);
      const hover = this.settings.cursor === "hover" && e.pointerType === "mouse";
      if (hover && !p.over) {
        // Entering: start the stroke here, so it doesn't jump from the last exit.
        p.over = true;
        this.resetPointer(p, x, y);
        return;
      }
      if (!hover && !p.down) return;
      this.updatePointerMoveData(p, x, y);
    };
    const onUp = (e: PointerEvent) => {
      const p = e.pointerType === "mouse" ? this.pointers[0] : this.pointers.find((q) => q.id === e.pointerId);
      if (p) p.down = false;
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") this.pointers[0].over = false;
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    this.cleanups.push(() => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    });
  }

  private resetPointer(p: Pointer, posX: number, posY: number): void {
    p.texcoordX = posX / this.canvas.width;
    p.texcoordY = 1.0 - posY / this.canvas.height;
    p.prevTexcoordX = p.texcoordX;
    p.prevTexcoordY = p.texcoordY;
    p.deltaX = 0;
    p.deltaY = 0;
    p.moved = false;
  }

  private updatePointerDownData(p: Pointer, posX: number, posY: number): void {
    p.down = true;
    this.resetPointer(p, posX, posY);
    p.color = this.generateColor();
  }

  private updatePointerMoveData(p: Pointer, posX: number, posY: number): void {
    p.prevTexcoordX = p.texcoordX;
    p.prevTexcoordY = p.texcoordY;
    p.texcoordX = posX / this.canvas.width;
    p.texcoordY = 1.0 - posY / this.canvas.height;
    p.deltaX = this.correctDeltaX(p.texcoordX - p.prevTexcoordX);
    p.deltaY = this.correctDeltaY(p.texcoordY - p.prevTexcoordY);
    p.moved = Math.abs(p.deltaX) > 0 || Math.abs(p.deltaY) > 0;
  }

  private correctDeltaX(delta: number): number {
    const aspectRatio = this.canvas.width / this.canvas.height;
    return aspectRatio < 1 ? delta * aspectRatio : delta;
  }

  private correctDeltaY(delta: number): number {
    const aspectRatio = this.canvas.width / this.canvas.height;
    return aspectRatio > 1 ? delta / aspectRatio : delta;
  }

  private applyInputs(): void {
    const amount = this.splatStack.pop();
    if (amount !== undefined) this.multipleSplats(amount);

    this.pointers.forEach((p) => {
      if (p.moved) {
        p.moved = false;
        this.splatPointer(p);
      }
    });
  }

  private splatPointer(p: Pointer): void {
    const k = this.settings.cursorIntensity;
    const dx = p.deltaX * this.settings.splatForce * k;
    const dy = p.deltaY * this.settings.splatForce * k;
    const travel = Math.hypot(p.deltaX, p.deltaY) / CURSOR_DYE_SPEED;
    const dyeK = Math.min(1, Math.max(0.25, k)) * CURSOR_DYE * Math.min(1, Math.max(CURSOR_DYE_MIN, travel));
    const c = p.color;
    this.splat(p.texcoordX, p.texcoordY, dx, dy, { r: c.r * dyeK, g: c.g * dyeK, b: c.b * dyeK, a: c.a * dyeK });
  }

  /** The opening seed: {@link OPENING_SPLATS} bursts, dye scaled to the look's brightness. */
  private seed(): void {
    this.multipleSplats(OPENING_SPLATS, 1, OPENING_DYE / Math.max(1, this.settings.brightness));
  }

  private multipleSplats(amount: number, push = 1, dye = 10): void {
    for (let i = 0; i < amount; i++) {
      const color = this.generateColor();
      color.r *= dye;
      color.g *= dye;
      color.b *= dye;
      color.a *= dye;
      const x = Math.random();
      const y = Math.random();
      const dx = 1000 * (Math.random() - 0.5) * push;
      const dy = 1000 * (Math.random() - 0.5) * push;
      this.splat(x, y, dx, dy, color);
    }
  }

  private splat(x: number, y: number, dx: number, dy: number, color: Dye): void {
    const gl = this.gl;
    const prog = this.splatProgram;
    // Splatting with the last render's blend still on would only be harmless
    // if it wrote alpha 1; here alpha is ink density, so blend off.
    gl.disable(gl.BLEND);
    prog.bind();
    gl.uniform1i(prog.uniforms.uTarget, this.velocity.read.attach(0));
    gl.uniform1f(prog.uniforms.aspectRatio, this.canvas.width / this.canvas.height);
    gl.uniform2f(prog.uniforms.point, x, y);
    gl.uniform3f(prog.uniforms.color, dx, dy, 0.0);
    gl.uniform1f(prog.uniforms.density, 0.0);
    gl.uniform1f(prog.uniforms.radius, this.correctRadius(this.shown.splatRadius / 100.0));
    this.blit(this.velocity.write);
    this.velocity.swap();

    gl.uniform1i(prog.uniforms.uTarget, this.dye.read.attach(0));
    gl.uniform3f(prog.uniforms.color, color.r, color.g, color.b);
    gl.uniform1f(prog.uniforms.density, color.a);
    this.blit(this.dye.write);
    this.dye.swap();
  }

  private correctRadius(radius: number): number {
    const aspectRatio = this.canvas.width / this.canvas.height;
    return aspectRatio > 1 ? radius * aspectRatio : radius;
  }

  // ── Simulation step (fixed pass order) ─────────────────────────────────

  private step(dt: number): void {
    const gl = this.gl;
    const v = this.velocity;
    gl.disable(gl.BLEND);

    this.curlProgram.bind();
    gl.uniform2f(this.curlProgram.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    gl.uniform1i(this.curlProgram.uniforms.uVelocity, v.read.attach(0));
    this.blit(this.curlFbo);

    this.vorticityProgram.bind();
    gl.uniform2f(this.vorticityProgram.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    gl.uniform1i(this.vorticityProgram.uniforms.uVelocity, v.read.attach(0));
    gl.uniform1i(this.vorticityProgram.uniforms.uCurl, this.curlFbo.attach(1));
    gl.uniform1f(this.vorticityProgram.uniforms.curl, this.shown.curl);
    gl.uniform1f(this.vorticityProgram.uniforms.dt, dt);
    this.blit(v.write);
    v.swap();

    this.divergenceProgram.bind();
    gl.uniform2f(this.divergenceProgram.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    gl.uniform1i(this.divergenceProgram.uniforms.uVelocity, v.read.attach(0));
    this.blit(this.divergence);

    this.clearProgram.bind();
    gl.uniform1i(this.clearProgram.uniforms.uTexture, this.pressureFbo.read.attach(0));
    gl.uniform1f(this.clearProgram.uniforms.value, this.shown.pressure);
    this.blit(this.pressureFbo.write);
    this.pressureFbo.swap();

    this.pressureProgram.bind();
    gl.uniform2f(this.pressureProgram.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    gl.uniform1i(this.pressureProgram.uniforms.uDivergence, this.divergence.attach(0));
    const iterations = Math.max(1, Math.round(this.settings.pressureIterations));
    for (let i = 0; i < iterations; i++) {
      gl.uniform1i(this.pressureProgram.uniforms.uPressure, this.pressureFbo.read.attach(1));
      this.blit(this.pressureFbo.write);
      this.pressureFbo.swap();
    }

    this.gradientSubtractProgram.bind();
    gl.uniform2f(this.gradientSubtractProgram.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    gl.uniform1i(this.gradientSubtractProgram.uniforms.uPressure, this.pressureFbo.read.attach(0));
    gl.uniform1i(this.gradientSubtractProgram.uniforms.uVelocity, v.read.attach(1));
    this.blit(v.write);
    v.swap();

    const adv = this.advectionProgram;
    adv.bind();
    gl.uniform2f(adv.uniforms.texelSize, v.texelSizeX, v.texelSizeY);
    if (!this.ext.supportLinearFiltering) gl.uniform2f(adv.uniforms.dyeTexelSize, v.texelSizeX, v.texelSizeY);
    const velocityId = v.read.attach(0);
    gl.uniform1i(adv.uniforms.uVelocity, velocityId);
    gl.uniform1i(adv.uniforms.uSource, velocityId);
    gl.uniform1f(adv.uniforms.dt, dt);
    gl.uniform1f(adv.uniforms.dissipation, this.shown.velocityDissipation);
    this.blit(v.write);
    v.swap();

    if (!this.ext.supportLinearFiltering) gl.uniform2f(adv.uniforms.dyeTexelSize, this.dye.texelSizeX, this.dye.texelSizeY);
    gl.uniform1i(adv.uniforms.uVelocity, v.read.attach(0));
    gl.uniform1i(adv.uniforms.uSource, this.dye.read.attach(1));
    gl.uniform1f(adv.uniforms.dissipation, this.shown.densityDissipation + (this.flushLeft > 0 ? FLUSH_DISSIPATION : 0));
    this.blit(this.dye.write);
    this.dye.swap();
  }

  // ── Render ──────────────────────────────────────────────────────────

  private render(target: Fbo | null): void {
    const gl = this.gl;
    const sh = this.shown;
    // Post passes are skipped once their weight has faded to zero.
    if (sh.bloom > 0.001 && sh.paint < 0.999) this.applyBloom(this.dye.read, this.bloomFbo);
    if (sh.sunrays > 0.001 && sh.paint < 0.999) {
      this.applySunrays(this.dye.read, this.dye.write, this.sunraysFbo);
      this.blur(this.sunraysFbo, this.sunraysTemp, 1);
    }

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.BLEND);
    if (target != null) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    // The stage colour, premultiplied by its opacity (0 = transparent).
    if (sh.stage > 0.001) this.drawColor(target, sh.bgR * sh.stage, sh.bgG * sh.stage, sh.bgB * sh.stage, sh.stage);
    this.drawDisplay(target);
  }

  private drawColor(target: Fbo | null, r: number, g: number, b: number, a: number): void {
    this.colorProgram.bind();
    this.gl.uniform4f(this.colorProgram.uniforms.color, r, g, b, a);
    this.blit(target);
  }

  private drawDisplay(target: Fbo | null): void {
    const gl = this.gl;
    const width = target == null ? gl.drawingBufferWidth : target.width;
    const height = target == null ? gl.drawingBufferHeight : target.height;
    const prog = this.displayProgram;
    const sh = this.shown;
    const postOff = 1 - sh.paint;

    prog.bind();
    gl.uniform2f(prog.uniforms.texelSize, 1.0 / width, 1.0 / height);
    gl.uniform1i(prog.uniforms.uTexture, this.dye.read.attach(0));
    gl.uniform1i(prog.uniforms.uBloom, this.bloomFbo.attach(1));
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.dither.texture);
    gl.uniform1i(prog.uniforms.uDithering, 2);
    gl.uniform2f(prog.uniforms.ditherScale, width / this.dither.width, height / this.dither.height);
    gl.uniform1i(prog.uniforms.uSunrays, this.sunraysFbo.attach(3));
    gl.uniform1f(prog.uniforms.shading, sh.shading);
    gl.uniform1f(prog.uniforms.bloomMix, sh.bloom > 0.001 ? sh.bloom * postOff : 0);
    gl.uniform1f(prog.uniforms.sunraysMix, sh.sunrays > 0.001 ? sh.sunrays * postOff : 0);
    gl.uniform1f(prog.uniforms.paint, sh.paint);
    gl.uniform1f(prog.uniforms.inkDensity, INK_DENSITY);
    this.blit(target);
  }

  private applyBloom(source: DoubleFbo["read"], destination: Fbo): void {
    const gl = this.gl;
    if (this.bloomFramebuffers.length < 2) return;
    let last = destination;
    const sh = this.shown;

    gl.disable(gl.BLEND);
    this.bloomPrefilterProgram.bind();
    const knee = sh.bloomThreshold * sh.bloomSoftKnee + 0.0001;
    const curve0 = sh.bloomThreshold - knee;
    const curve1 = knee * 2;
    const curve2 = 0.25 / knee;
    gl.uniform3f(this.bloomPrefilterProgram.uniforms.curve, curve0, curve1, curve2);
    gl.uniform1f(this.bloomPrefilterProgram.uniforms.threshold, sh.bloomThreshold);
    gl.uniform1i(this.bloomPrefilterProgram.uniforms.uTexture, source.attach(0));
    this.blit(last);

    this.bloomBlurProgram.bind();
    for (const dest of this.bloomFramebuffers) {
      gl.uniform2f(this.bloomBlurProgram.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
      gl.uniform1i(this.bloomBlurProgram.uniforms.uTexture, last.attach(0));
      this.blit(dest);
      last = dest;
    }

    gl.blendFunc(gl.ONE, gl.ONE);
    gl.enable(gl.BLEND);

    for (let i = this.bloomFramebuffers.length - 2; i >= 0; i--) {
      const baseTex = this.bloomFramebuffers[i];
      gl.uniform2f(this.bloomBlurProgram.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
      gl.uniform1i(this.bloomBlurProgram.uniforms.uTexture, last.attach(0));
      gl.viewport(0, 0, baseTex.width, baseTex.height);
      this.blit(baseTex);
      last = baseTex;
    }

    gl.disable(gl.BLEND);
    this.bloomFinalProgram.bind();
    gl.uniform2f(this.bloomFinalProgram.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
    gl.uniform1i(this.bloomFinalProgram.uniforms.uTexture, last.attach(0));
    gl.uniform1f(this.bloomFinalProgram.uniforms.intensity, sh.bloomIntensity);
    this.blit(destination);
  }

  private applySunrays(source: Fbo, mask: Fbo, destination: Fbo): void {
    const gl = this.gl;
    gl.disable(gl.BLEND);
    this.sunraysMaskProgram.bind();
    gl.uniform1i(this.sunraysMaskProgram.uniforms.uTexture, source.attach(0));
    this.blit(mask);

    this.sunraysProgram.bind();
    gl.uniform1f(this.sunraysProgram.uniforms.weight, this.shown.sunraysWeight);
    gl.uniform1i(this.sunraysProgram.uniforms.uTexture, mask.attach(0));
    this.blit(destination);
  }

  private blur(target: Fbo, temp: Fbo, iterations: number): void {
    const gl = this.gl;
    this.blurProgram.bind();
    for (let i = 0; i < iterations; i++) {
      gl.uniform2f(this.blurProgram.uniforms.texelSize, target.texelSizeX, 0.0);
      gl.uniform1i(this.blurProgram.uniforms.uTexture, target.attach(0));
      this.blit(temp);

      gl.uniform2f(this.blurProgram.uniforms.texelSize, 0.0, target.texelSizeY);
      gl.uniform1i(this.blurProgram.uniforms.uTexture, temp.attach(0));
      this.blit(target);
    }
  }
}

/**
 * Mount the simulation on `canvas` (sized by CSS; the engine sizes its
 * backing store), with pointer input read on `surface`. Returns the reason
 * when this browser can't run it (no WebGL2, or no float render targets).
 */
export const createFluid = (
  surface: HTMLElement,
  canvas: HTMLCanvasElement,
  settings: FluidSettings,
  options: FluidOptions = {},
): FluidEngine | FluidUnsupported => {
  try {
    return new FluidEngine(surface, canvas, settings, options);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    return msg === "no-webgl2" ? "no-webgl2" : "no-float-targets";
  }
};
