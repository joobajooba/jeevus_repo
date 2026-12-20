/**
 * Holo Card — the WebGL2 renderer: draws one frame of a posed card. It owns
 * the GL objects and nothing about time or input (see `engine.ts`), so the
 * tile thumbnails can use it directly on an off-screen canvas.
 *
 * Why raw WebGL2 and not three: all the light is in one custom shader, so a
 * scene graph and its PBR chunks would be weight without a job.
 */

import { buildCardMesh, VERTEX_STRIDE, type CardMesh, type CardShape } from "./geometry";
import type { CardSheets, SheetSide } from "./compose";
import {
  BRIGHT_FRAGMENT,
  CARD_FRAGMENT,
  CARD_VERTEX,
  COMPOSITE_FRAGMENT,
  DOWN_FRAGMENT,
  FULLSCREEN_VERTEX,
  MASK_FRAGMENT,
  STAGE_FRAGMENT,
  UP_FRAGMENT,
} from "./shaders";

export type Rgb = readonly [number, number, number];

/** Every number the shaders read that is not the pose. */
export interface LookKnobs {
  foilGain: number;
  foilScale: number;
  hue: number;
  chroma: number;
  sparkle: number;
  artFoil: number;
  frameFoil: number;
  glare: number;
  softness: number;
  ambient: number;
  bloom: number;
  relief: number;
  glow: number;
}

export interface LookColors {
  foilTint: Rgb;
  light: Rgb;
  edge: Rgb;
  background: Rgb;
  glow: Rgb;
}

export interface FrameState {
  yaw: number;
  pitch: number;
  roll: number;
  scale: number;
  /** The key light, on the plane z = 1. */
  keyX: number;
  keyY: number;
  /** 0…1, how fast the card is turning. */
  motion: number;
  foilA: number;
  foilB: number;
  foilMix: number;
  sheetMix: number;
  knobs: LookKnobs;
  colors: LookColors;
  /** Drop the stage (export): only the card and its glow have alpha. */
  transparent: boolean;
}

/** About a 26° vertical field of view: long enough to read as an object. */
const FOCAL = 4.33;
/** How much room the card leaves around it. */
const FRAME_MARGIN = 1.2;
const BLOOM_LEVELS = 4;
/** The silhouette's blur pyramid: quarter size down to 1/128 (the stage reads the sum). */
const MASK_LEVELS = 6;
/** How far below the card its shadow falls, in card heights (on screen). */
const SHADOW_DROP = 0.045;

interface Slot {
  width: number;
  height: number;
  front: { albedo: WebGLTexture; maps: WebGLTexture };
  back: { albedo: WebGLTexture; maps: WebGLTexture };
}

interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;
interface Program {
  program: WebGLProgram;
  u: Uniforms;
  /** The uniform names read into `u` once the program has linked. */
  names: string[];
}

/**
 * Where the programs are: `waiting` (two frames, so the new canvas's first
 * frame is out before any compile is queued), `linking` (the driver compiles them in the
 * background), `warming` (one off-screen frame behind a fence builds every
 * pipeline), `ready` (the frame loop draws to the screen).
 */
type Phase = "waiting" | "linking" | "warming" | "ready" | "failed";

const CARD_UNIFORMS = [
  "uRot", "uOffset", "uScale", "uFocal", "uCam", "uAlbA", "uMapA", "uAlbB", "uMapB",
  "uSheetMix", "uFoilA", "uFoilB", "uFoilMix", "uPart", "uCardSize", "uTexel", "uKey", "uKeyColor",
  "uFoilTint", "uEdgeColor", "uFoilGain", "uFoilScale", "uHue", "uChroma", "uSparkle", "uArtFoil",
  "uFrameFoil", "uGlare", "uSoft", "uAmbient", "uRelief", "uMotion",
];

/** Feature check by a throwaway context. The site's stage and tiles don't call
 *  it (a context is a synchronous GPU round trip, seconds on a software GPU):
 *  they construct a renderer and catch its error instead. */
export const supportsHoloCard = (): boolean => {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
};

export class HoloRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;

  private card!: Program;
  private stage!: Program;
  private mask!: Program;
  private bright!: Program;
  private down!: Program;
  private up!: Program;
  private composite!: Program;
  private emptyVao!: WebGLVertexArrayObject;
  private meshVao!: WebGLVertexArrayObject;
  private meshBuffer!: WebGLBuffer;
  private mesh: CardMesh | null = null;
  private shape: CardShape | null = null;
  private slots!: [Slot, Slot];
  private lastSheets: CardSheets | null = null;
  private lastSize = { w: 2, h: 2 };

  private msaaFbo: WebGLFramebuffer | null = null;
  private msaaColor: WebGLRenderbuffer | null = null;
  private msaaDepth: WebGLRenderbuffer | null = null;
  private scene: Target | null = null;
  private chain: Target[] = [];
  private maskChain: Target[] = [];
  private hdrFormat: number = 0x881a; // RGBA16F
  private hdrType: number = 0x140b; // HALF_FLOAT
  private samples = 4;
  private width = 2;
  private height = 2;

  /**
   * The programs link in the background and are never waited on (owner task 6,
   * 2026-12-04): reading a link status, or a uniform, right after compiling
   * blocks until the driver is done — seconds for these seven on a slow GPU.
   * `KHR_parallel_shader_compile` says when they are done; without it, a fence
   * behind the links does. Then one frame is drawn off-screen behind a fence,
   * which builds every pipeline (Metal, Vulkan and SwiftShader do that at the
   * first draw), and only then does the loop draw to the screen. Until then
   * `draw()` returns false and the canvas keeps what it had.
   */
  private phase: Phase = "waiting";
  private waitFrames = 0;
  private fence: WebGLSync | null = null;
  private parallel: { COMPLETION_STATUS_KHR: number } | null = null;
  private warmTarget: { fbo: WebGLFramebuffer; tex: WebGLTexture } | null = null;
  /** Sheets handed in before the programs were linked: uploading a canvas is
   *  a synchronous round trip that would wait behind the compiles, so they go
   *  up once the links are done, before the warm-up. */
  private sheetsQueued = false;
  /** Fences behind the last frames drawn by {@link drawPaced}. */
  private inFlight: WebGLSync[] = [];

  /**
   * True when the browser renders WebGL in software (no usable GPU: the
   * context failed `failIfMajorPerformanceCaveat`). There a frame of the card
   * at full size with 4× MSAA costs seconds of CPU, so MSAA is off and the
   * engine starts at its lowest resolution step.
   */
  readonly software: boolean;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const attrs: WebGLContextAttributes = {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    };
    // Ask for a hardware context first; a refused one leaves the canvas free
    // for a second try, which is then the software renderer (no throwaway
    // canvas, ~1 ms either way).
    let gl = canvas.getContext("webgl2", { ...attrs, failIfMajorPerformanceCaveat: true });
    this.software = !gl;
    gl ??= canvas.getContext("webgl2", attrs);
    if (!gl) throw new Error("WebGL2 is not available.");
    this.gl = gl;
    this.setup();
  }

  /** (Re)create every GL object — on construction and after a context loss. */
  setup(): void {
    const gl = this.gl;
    const hdr =
      gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    if (!hdr) {
      this.hdrFormat = gl.RGBA8;
      this.hdrType = gl.UNSIGNED_BYTE;
    }
    this.samples = this.software ? 0 : Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    this.parallel = gl.getExtension("KHR_parallel_shader_compile") as { COMPLETION_STATUS_KHR: number } | null;
    this.phase = "waiting";
    this.waitFrames = 0;
    this.inFlight = [];
    this.fence = null;
    this.warmTarget = null;

    const empty = gl.createVertexArray();
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    const index = gl.createBuffer();
    if (!empty || !vao || !buffer || !index) throw new Error("Couldn't create the card's buffers.");
    this.emptyVao = empty;
    this.meshVao = vao;
    this.meshBuffer = buffer;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    const stride = VERTEX_STRIDE * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, stride, 24);
    gl.bindVertexArray(null);

    const side = () => ({ albedo: this.texture(), maps: this.texture() });
    this.slots = [
      { width: 1, height: 1, front: side(), back: side() },
      { width: 1, height: 1, front: side(), back: side() },
    ];

    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);

    // After a context restore every old handle belongs to the lost context:
    // forget them all, or allocate() deletes them (INVALID_OPERATION).
    this.scene = null;
    this.chain = [];
    this.maskChain = [];
    this.msaaFbo = null;
    this.msaaColor = null;
    this.msaaDepth = null;
    this.allocate(this.lastSize.w, this.lastSize.h);
    if (this.shape) this.setShape(this.shape);
    this.sheetsQueued = this.lastSheets !== null;
  }

  get contextLost(): boolean {
    return this.gl.isContextLost();
  }

  setShape(shape: CardShape): void {
    this.shape = shape;
    const gl = this.gl;
    this.mesh = buildCardMesh(shape);
    gl.bindVertexArray(this.meshVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.meshBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.vertices, gl.STATIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
  }

  /** Print new sheets on slot B, keeping what was on B in A for a cross-fade. */
  setSheets(sheets: CardSheets): void {
    if (this.phase !== "ready") return this.queueSheets(sheets);
    const [a, b] = this.slots;
    this.slots = [b, a];
    this.uploadSlot(1, sheets);
    this.lastSheets = sheets;
  }

  /** Both slots: no cross-fade source (the first print). */
  setSheetsNoFade(sheets: CardSheets): void {
    if (this.phase !== "ready") return this.queueSheets(sheets);
    this.uploadSlot(0, sheets);
    this.uploadSlot(1, sheets);
    this.lastSheets = sheets;
  }

  /** Before the first frame there is nothing to cross-fade from: keep the
   *  newest sheets and print them on both slots once ready. */
  private queueSheets(sheets: CardSheets): void {
    this.lastSheets = sheets;
    this.sheetsQueued = true;
  }

  private uploadQueued(): void {
    if (!this.sheetsQueued || !this.lastSheets) return;
    this.sheetsQueued = false;
    this.uploadSlot(0, this.lastSheets);
    this.uploadSlot(1, this.lastSheets);
  }

  /** Back buffer size, in device pixels. */
  resize(w: number, h: number): void {
    const width = Math.max(2, Math.round(w));
    const height = Math.max(2, Math.round(h));
    if (width === this.width && height === this.height && this.scene) return;
    // The canvas itself is sized when frames start (see `draw`): a resized
    // canvas is presented, and presenting waits for the GPU's queue — the
    // programs still compiling in it.
    if (this.phase === "ready") this.sizeCanvas(width, height);
    this.allocate(width, height);
  }

  /** The camera's distance for this shape and viewport. */
  fitDistance(shape: CardShape, aspect: number): number {
    return FOCAL * Math.max((shape.height / 2) * FRAME_MARGIN, ((shape.width / 2) * FRAME_MARGIN) / aspect);
  }

  /** True once frames go to the screen (the programs are linked and warm). */
  get ready(): boolean {
    return this.phase === "ready";
  }

  /**
   * Draw one frame to the canvas. Returns false — and draws nothing — while
   * the programs are still compiling (see {@link phase}); call it again on a
   * later frame. The first calls use their frame for the off-screen warm-up.
   */
  draw(f: FrameState, cam: number): boolean {
    if (!this.mesh || !this.shape || !this.scene || this.gl.isContextLost()) return false;
    if (this.phase !== "ready" && !this.advance(f, cam)) return false;
    this.sizeCanvas(this.width, this.height);
    this.render(f, cam, null);
    return true;
  }

  /**
   * {@link draw} for a frame loop, paced by the GPU: at most two frames in
   * flight. While the GPU has not finished the frame before last, the frame is
   * skipped (false). A fast GPU never skips; a slow one (a software renderer,
   * an old laptop) gets frames as fast as it can draw them instead of a queue
   * of them — a page that presents the canvas would wait for that whole queue
   * (seconds), and the frame-rate governor would never see the GPU's real pace.
   */
  drawPaced(f: FrameState, cam: number): boolean {
    const gl = this.gl;
    if (this.inFlight.length >= 2) {
      const oldest = this.inFlight[0];
      if (!gl.isContextLost() && gl.getSyncParameter(oldest, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      if (!gl.isContextLost()) gl.deleteSync(oldest);
      this.inFlight.shift();
    }
    if (!this.draw(f, cam)) return false;
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence) this.inFlight.push(fence);
    return true;
  }

  private sizeCanvas(width: number, height: number): void {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /**
   * Finish the programs in this task, waiting for the driver if it is not done
   * — for a capture that has to land now (a PNG export). The frame loop never
   * calls it.
   */
  finishNow(): void {
    const gl = this.gl;
    if (this.phase === "ready" || this.phase === "failed" || gl.isContextLost()) return;
    if (this.phase === "waiting") this.startLinks();
    if (this.phase === "linking" && !this.link()) return;
    this.dropFence();
    this.dropWarmTarget();
    this.phase = "ready";
    this.uploadQueued();
  }

  /** Resolve once {@link draw} puts frames on screen, polling once a frame
   *  (the warm-up draws `f` off-screen). False on a failed or lost context. */
  whenReady(f: FrameState, cam: number): Promise<boolean> {
    return new Promise((resolve) => {
      const poll = () => {
        if (this.phase === "failed" || this.gl.isContextLost()) return resolve(false);
        if (this.phase === "ready" || (this.mesh && this.scene && this.advance(f, cam))) return resolve(true);
        requestAnimationFrame(poll);
      };
      poll();
    });
  }

  private get programs(): Program[] {
    return [this.card, this.stage, this.mask, this.bright, this.down, this.up, this.composite];
  }

  /**
   * Compile all seven and start their links. Queued behind a canvas's first
   * presented frame: with software compositing that frame is read back, and
   * a read-back waits for everything queued before it.
   */
  private startLinks(): void {
    const gl = this.gl;
    this.card = this.program(CARD_VERTEX, CARD_FRAGMENT, CARD_UNIFORMS);
    this.stage = this.program(FULLSCREEN_VERTEX, STAGE_FRAGMENT, [
      "uStage", "uGlowColor", "uGlow", "uTransparent", "uMask", "uDrop",
    ]);
    this.mask = this.program(CARD_VERTEX, MASK_FRAGMENT, ["uRot", "uOffset", "uScale", "uFocal", "uCam", "uAlb", "uWeight"]);
    this.bright = this.program(FULLSCREEN_VERTEX, BRIGHT_FRAGMENT, ["uTex", "uThreshold"]);
    this.down = this.program(FULLSCREEN_VERTEX, DOWN_FRAGMENT, ["uTex", "uStep"]);
    this.up = this.program(FULLSCREEN_VERTEX, UP_FRAGMENT, ["uTex", "uStep"]);
    this.composite = this.program(FULLSCREEN_VERTEX, COMPOSITE_FRAGMENT, ["uTex", "uBloom", "uBloomGain"]);
    // The driver links in order, so a fence behind the last link signals once
    // all are done (used when the extension is missing).
    if (!this.parallel) {
      this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    }

    this.phase = "linking";
  }

  /** One step of waiting → linking → warming → ready; true once ready. Never blocks. */
  private advance(f: FrameState, cam: number): boolean {
    const gl = this.gl;
    if (this.phase === "failed") return false;
    if (this.phase === "waiting") {
      if (++this.waitFrames >= 2) this.startLinks();
      return false;
    }
    if (this.phase === "linking") {
      const parallel = this.parallel;
      if (parallel) {
        for (const p of this.programs) {
          if (!gl.getProgramParameter(p.program, parallel.COMPLETION_STATUS_KHR)) return false;
        }
      } else if (this.fence) {
        if (gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
        this.dropFence();
      }
      if (!this.link()) return false;
      // The print goes up first (the links are done, so the upload's round
      // trip waits for nothing), so the warm-up samples the real textures: a
      // software GPU builds its sampling code per texture format and filter.
      this.uploadQueued();
      // The warm-up: this frame, drawn into a small off-screen target in
      // place of the canvas, then a fence. Nothing reaches the screen.
      this.warmTarget = this.makeWarmTarget();
      this.render(f, cam, this.warmTarget?.fbo ?? null);
      this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      this.phase = "warming";
      return false;
    }
    if (this.phase === "warming") {
      if (this.fence && gl.getSyncParameter(this.fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
      this.dropFence();
      this.dropWarmTarget();
      this.phase = "ready";
      this.uploadQueued();
    }
    return true;
  }

  /** The link check and the uniform reads — cheap once the driver is done. */
  private link(): boolean {
    const gl = this.gl;
    for (const p of this.programs) {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS) && !gl.isContextLost()) {
        const logs = (gl.getAttachedShaders(p.program) ?? []).map((sh) => gl.getShaderInfoLog(sh)).filter(Boolean);
        console.error(`Holo Card program failed to link: ${gl.getProgramInfoLog(p.program) ?? ""}\n${logs.join("\n")}`);
        this.phase = "failed";
        return false;
      }
      for (const name of p.names) p.u[name] = gl.getUniformLocation(p.program, name);
    }
    return true;
  }

  private dropWarmTarget(): void {
    if (!this.warmTarget) return;
    this.gl.deleteFramebuffer(this.warmTarget.fbo);
    this.gl.deleteTexture(this.warmTarget.tex);
    this.warmTarget = null;
  }

  private dropFence(): void {
    if (this.fence) this.gl.deleteSync(this.fence);
    this.fence = null;
  }

  /** The warm-up's stand-in for the canvas: RGBA8, like the default framebuffer. */
  private makeWarmTarget(): { fbo: WebGLFramebuffer; tex: WebGLTexture } | null {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 4, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex };
  }

  /** One frame; the last pass goes to `out` (null = the canvas). */
  private render(f: FrameState, cam: number, out: WebGLFramebuffer | null): void {
    const gl = this.gl;
    if (!this.mesh || !this.shape || !this.scene) return;
    const { width, height } = this;
    const aspect = width / height;

    const rot = rotationMatrix(f.yaw, f.pitch, f.roll);
    const chain = this.chain;
    const blit = (program: Program, target: Target, source: WebGLTexture) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.w, target.h);
      gl.useProgram(program.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform1i(program.u.uTex, 0);
    };
    /** Down the pyramid, then back up adding every level: one soft falloff. */
    const pyramid = (levels: Target[]) => {
      for (let i = 1; i < levels.length; i++) {
        blit(this.down, levels[i], levels[i - 1].tex);
        gl.uniform2f(this.down.u.uStep, 1 / levels[i - 1].w, 1 / levels[i - 1].h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = levels.length - 1; i > 0; i--) {
        blit(this.up, levels[i - 1], levels[i].tex);
        gl.uniform2f(this.up.u.uStep, 1 / levels[i].w, 1 / levels[i].h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.BLEND);
    };

    // ── Silhouette ──
    // The card's own outline, small, then blurred: the stage's glow and
    // shadow are shaped by it, so they turn with the card and keep its bites.
    const mask = this.maskChain;
    if (mask.length) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, mask[0].fbo);
      gl.viewport(0, 0, mask[0].w, mask[0].h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.mask.program);
      const m = this.mask.u;
      gl.uniformMatrix3fv(m.uRot, false, rot);
      gl.uniform3f(m.uOffset, 0, 0, 0);
      gl.uniform1f(m.uScale, f.scale);
      gl.uniform2f(m.uFocal, FOCAL / aspect, FOCAL);
      gl.uniform1f(m.uCam, cam);
      gl.uniform1f(m.uWeight, 1 / mask.length);
      gl.uniform1i(m.uAlb, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindVertexArray(this.meshVao);
      const { ranges } = this.mesh;
      const print = this.slots[1];
      // Only the side facing the camera, so front and back don't count twice.
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);
      gl.bindTexture(gl.TEXTURE_2D, print.front.albedo);
      gl.drawElements(gl.TRIANGLES, ranges.front.count, gl.UNSIGNED_INT, ranges.front.first * 4);
      gl.drawElements(gl.TRIANGLES, ranges.edge.count, gl.UNSIGNED_INT, ranges.edge.first * 4);
      gl.bindTexture(gl.TEXTURE_2D, print.back.albedo);
      gl.drawElements(gl.TRIANGLES, ranges.back.count, gl.UNSIGNED_INT, ranges.back.first * 4);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(this.emptyVao);
      pyramid(mask);
    }

    // ── Scene ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFbo ?? this.scene.fbo);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Stage and glow.
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.emptyVao);
    gl.useProgram(this.stage.program);
    const s = this.stage.u;
    gl.uniform3fv(s.uStage, f.colors.background);
    gl.uniform3fv(s.uGlowColor, f.colors.glow);
    gl.uniform1f(s.uGlow, f.knobs.glow);
    gl.uniform1f(s.uTransparent, f.transparent ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mask[0]?.tex ?? null);
    gl.uniform1i(s.uMask, 0);
    // The card's height on screen, in uv: the shadow falls a share of it.
    const cardUv = (this.shape.height * f.scale * FOCAL) / cam / 2;
    gl.uniform2f(s.uDrop, 0, cardUv * SHADOW_DROP);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // The card.
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(this.card.program);
    const u = this.card.u;
    gl.uniformMatrix3fv(u.uRot, false, rot);
    gl.uniform3f(u.uOffset, 0, 0, 0);
    gl.uniform1f(u.uScale, f.scale);
    gl.uniform2f(u.uFocal, FOCAL / aspect, FOCAL);
    gl.uniform1f(u.uCam, cam);
    gl.uniform1f(u.uSheetMix, f.sheetMix);
    gl.uniform1i(u.uFoilA, f.foilA);
    gl.uniform1i(u.uFoilB, f.foilB);
    gl.uniform1f(u.uFoilMix, f.foilMix);
    gl.uniform2f(u.uCardSize, this.shape.width, this.shape.height);
    gl.uniform2f(u.uTexel, 1 / this.slots[1].width, 1 / this.slots[1].height);
    gl.uniform2f(u.uKey, f.keyX, f.keyY);
    gl.uniform3fv(u.uKeyColor, f.colors.light);
    gl.uniform3fv(u.uFoilTint, f.colors.foilTint);
    gl.uniform3fv(u.uEdgeColor, f.colors.edge);
    const k = f.knobs;
    gl.uniform1f(u.uFoilGain, k.foilGain);
    gl.uniform1f(u.uFoilScale, k.foilScale);
    gl.uniform1f(u.uHue, (k.hue * Math.PI) / 180);
    gl.uniform1f(u.uChroma, k.chroma);
    gl.uniform1f(u.uSparkle, k.sparkle);
    gl.uniform1f(u.uArtFoil, k.artFoil);
    gl.uniform1f(u.uFrameFoil, k.frameFoil);
    gl.uniform1f(u.uGlare, k.glare);
    gl.uniform1f(u.uSoft, k.softness);
    gl.uniform1f(u.uAmbient, k.ambient);
    gl.uniform1f(u.uRelief, k.relief);
    gl.uniform1f(u.uMotion, f.motion);
    gl.uniform1i(u.uAlbA, 0);
    gl.uniform1i(u.uMapA, 1);
    gl.uniform1i(u.uAlbB, 2);
    gl.uniform1i(u.uMapB, 3);

    gl.bindVertexArray(this.meshVao);
    const face = (part: number, a: SheetSide2, b: SheetSide2, first: number, count: number) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, a.albedo);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, a.maps);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, b.albedo);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, b.maps);
      gl.uniform1i(u.uPart, part);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, first * 4);
    };
    const { ranges } = this.mesh;
    const [sa, sb] = this.slots;
    face(0, sa.front, sb.front, ranges.front.first, ranges.front.count);
    face(1, sa.back, sb.back, ranges.back.first, ranges.back.count);
    face(2, sa.front, sb.front, ranges.edge.first, ranges.edge.count);
    gl.bindVertexArray(this.emptyVao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    // ── Resolve ──
    if (this.msaaFbo) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.fbo);
      gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    // ── Bloom ──
    if (chain.length) {
      blit(this.bright, chain[0], this.scene.tex);
      gl.uniform1f(this.bright.u.uThreshold, this.hdrType === gl.UNSIGNED_BYTE ? 0.88 : 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      pyramid(chain);
    }

    // ── Out ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    if (out) gl.viewport(0, 0, 4, 4);
    else gl.viewport(0, 0, width, height);
    gl.useProgram(this.composite.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, chain[0]?.tex ?? this.scene.tex);
    gl.uniform1i(this.composite.u.uTex, 0);
    gl.uniform1i(this.composite.u.uBloom, 1);
    gl.uniform1f(this.composite.u.uBloomGain, chain.length ? f.knobs.bloom * 0.55 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  // ── internals ──────────────────────────────────────────────────────

  /** Compile and start the link — no status read, no uniform read (see
   *  {@link phase}); {@link link} reads both once the driver is done. */
  private program(vs: string, fs: string, uniforms: string[]): Program {
    const gl = this.gl;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Couldn't create a shader.");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new Error("Couldn't create a program.");
    const v = compile(gl.VERTEX_SHADER, vs);
    const f = compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    // Flagged for deletion; they live (and keep their logs) while attached.
    gl.deleteShader(v);
    gl.deleteShader(f);
    return { program, u: {}, names: uniforms };
  }

  private texture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error("Couldn't create a texture.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return tex;
  }

  private uploadSide(target: { albedo: WebGLTexture; maps: WebGLTexture }, side: SheetSide): void {
    const gl = this.gl;
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
    const put = (tex: WebGLTexture, internal: number, source: HTMLCanvasElement) => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    };
    put(target.albedo, gl.SRGB8_ALPHA8, side.albedo);
    put(target.maps, gl.RGBA8, side.maps);
  }

  private uploadSlot(i: 0 | 1, sheets: CardSheets): void {
    const slot = this.slots[i];
    slot.width = sheets.front.maps.width;
    slot.height = sheets.front.maps.height;
    this.uploadSide(slot.front, sheets.front);
    this.uploadSide(slot.back, sheets.back);
  }

  private target(w: number, h: number): Target {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error("Couldn't create a render target.");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      this.hdrFormat,
      w,
      h,
      0,
      gl.RGBA,
      this.hdrType,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex, w, h };
  }

  private allocate(w: number, h: number): void {
    const gl = this.gl;
    this.width = w;
    this.height = h;
    this.lastSize = { w, h };
    const drop = (t: Target) => {
      gl.deleteTexture(t.tex);
      gl.deleteFramebuffer(t.fbo);
    };
    if (this.scene) drop(this.scene);
    this.chain.forEach(drop);
    this.maskChain.forEach(drop);
    if (this.msaaFbo) gl.deleteFramebuffer(this.msaaFbo);
    if (this.msaaColor) gl.deleteRenderbuffer(this.msaaColor);
    if (this.msaaDepth) gl.deleteRenderbuffer(this.msaaDepth);
    this.msaaFbo = null;
    this.msaaColor = null;
    this.msaaDepth = null;

    this.scene = this.target(w, h);
    this.chain = [];
    let cw = Math.max(2, w >> 2);
    let ch = Math.max(2, h >> 2);
    for (let i = 0; i < BLOOM_LEVELS; i++) {
      this.chain.push(this.target(cw, ch));
      cw = Math.max(2, cw >> 1);
      ch = Math.max(2, ch >> 1);
    }
    this.maskChain = [];
    cw = Math.max(2, w >> 2);
    ch = Math.max(2, h >> 2);
    for (let i = 0; i < MASK_LEVELS; i++) {
      this.maskChain.push(this.target(cw, ch));
      cw = Math.max(2, cw >> 1);
      ch = Math.max(2, ch >> 1);
    }

    const fbo = gl.createFramebuffer();
    const color = gl.createRenderbuffer();
    const depth = gl.createRenderbuffer();
    if (!fbo || !color || !depth) return;
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, this.hdrFormat, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.msaaFbo = fbo;
    this.msaaColor = color;
    this.msaaDepth = depth;
  }
}

type SheetSide2 = { albedo: WebGLTexture; maps: WebGLTexture };

/** Column-major rotation: yaw (y), then pitch (x), then roll (z). */
export const rotationMatrix = (yaw: number, pitch: number, roll: number): Float32Array => {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  // R = Rx(pitch) · Ry(yaw) · Rz(roll)
  const m00 = cy * cr;
  const m01 = -cy * sr;
  const m02 = sy;
  const m10 = sp * sy * cr + cp * sr;
  const m11 = -sp * sy * sr + cp * cr;
  const m12 = -sp * cy;
  const m20 = -cp * sy * cr + sp * sr;
  const m21 = cp * sy * sr + sp * cr;
  const m22 = cp * cy;
  return new Float32Array([m00, m10, m20, m01, m11, m21, m02, m12, m22]);
};

