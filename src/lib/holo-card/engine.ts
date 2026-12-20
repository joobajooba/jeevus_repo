/**
 * Holo Card — the live card: pointer, springs, gyro, the look's cross-fades
 * and the render loop around {@link HoloRenderer}.
 *
 * The tilt is a real under-damped spring integrated at a fixed step (so it
 * overshoots and settles the same at any frame rate). The key light is placed
 * each frame so its reflection lands under the pointer given the current tilt
 * — a glare that follows the cursor and still comes from the geometry.
 */

import {
  foilIndex,
  sameSilhouette,
  shapeOf,
  type HoloSettings,
  type HoloTemplate,
} from "@/data/holo-card-presets";
import type { CardShape } from "./geometry";
import type { CardSheets } from "./compose";
import { HoloRenderer, type FrameState, type LookColors, type LookKnobs, type Rgb } from "./renderer";

const srgbToLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const hexLinear = (hex: string): Rgb => [
  srgbToLinear(parseInt(hex.slice(1, 3), 16) / 255),
  srgbToLinear(parseInt(hex.slice(3, 5), 16) / 255),
  srgbToLinear(parseInt(hex.slice(5, 7), 16) / 255),
];

export const knobsOf = (s: HoloSettings): LookKnobs => ({
  foilGain: s.foilGain,
  foilScale: s.foilScale,
  hue: s.hue,
  chroma: s.chroma,
  sparkle: s.sparkle,
  artFoil: s.artFoil,
  frameFoil: s.frameFoil,
  glare: s.glare,
  softness: s.softness,
  ambient: s.ambient,
  bloom: s.bloom,
  relief: s.relief,
  glow: s.glow,
});

export const colorsOf = (s: HoloSettings): LookColors => ({
  foilTint: hexLinear(s.foilTint),
  light: hexLinear(s.lightColor),
  edge: hexLinear(s.edge),
  background: hexLinear(s.background),
  glow: hexLinear(s.glowColor),
});

/** Device pixels: never past 2×, and never past about 4 MP. */
const MAX_DPR = 2;
const MAX_PIXELS = 4.2e6;
/** Fixed spring step. */
const STEP = 1 / 240;
/** A horizontal drag this many card-widths turns the card by π. */
const FLIP_DRAG = 1.1;
/** The face's slight bow, as in the shader (`BOW`). */
const CARD_BOW = 0.3;
/** Below this (px) a press is a click, not a drag. */
const DRAG_SLOP = 5;

interface Spring {
  x: number;
  v: number;
}

const lerpColor = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** Rotate a colour around the grey axis (the glow follows the foil's sweep). */
const rotateHue = (c: Rgb, a: number): Rgb => {
  const k = 0.57735;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dot = (c[0] + c[1] + c[2]) * k * (1 - cos);
  return [
    Math.max(0, c[0] * cos + (k * c[2] - k * c[1]) * sin + k * dot),
    Math.max(0, c[1] * cos + (k * c[0] - k * c[2]) * sin + k * dot),
    Math.max(0, c[2] * cos + (k * c[1] - k * c[0]) * sin + k * dot),
  ];
};

export class HoloCard {
  readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly renderer: HoloRenderer;
  private readonly reducedMotion: boolean;
  private readonly isStatic: boolean;

  private settings: HoloSettings;
  private template: HoloTemplate;
  private shape: CardShape;
  private shapeKey = "";

  // Pose.
  private readonly yaw: Spring = { x: 0, v: 0 };
  private readonly pitch: Spring = { x: 0, v: 0 };
  private readonly flip: Spring = { x: 0, v: 0 };
  private readonly pop: Spring = { x: 1, v: 0 };
  private flipTarget = 0;
  private motion = 0;
  private idleClock = 0;

  // Input.
  private readonly pointer = { x: 0, y: 0, over: false, lastMove: -1e9 };
  /** The virtual pointer the light follows, card-relative in −1…1. */
  private readonly aim = { x: 0.15, y: 0.4 };
  private drag: { id: number; startX: number; startFlip: number; moved: boolean } | null = null;
  private gyro: { x: number; y: number; baseBeta: number | null; baseGamma: number } | null = null;
  private gyroAsked = false;
  private readonly gyroAim = { x: 0, y: 0 };
  /** A pose held for a capture (thumbnails, card still): overrides the input. */
  private held: { yaw: number; pitch: number } | null = null;

  // Look.
  private readonly knobs: LookKnobs;
  private colors: LookColors;
  private fade: { start: number; dur: number; knobs: LookKnobs; colors: LookColors } | null = null;
  private foilA: number;
  private foilB: number;
  private foilMix = 1;
  private foilFadeFrom = 0;
  private sheetMix = 1;
  private sheetFade: { start: number; dur: number } | null = null;
  /** A print waiting for the spin's edge-on moment. */
  private pending: { sheets: CardSheets; shape: CardShape; template: HoloTemplate; at: number } | null = null;

  // Loop.
  private raf = 0;
  private last = performance.now();
  /** When the loop last put a frame on screen (0: not yet). */
  private lastDrawn = 0;
  private visible = true;
  private disposed = false;
  private camera = 3;
  private cameraTarget = 3;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private adaptive = 1;
  private frameTimes = 0;
  private frameCount = 0;
  private readonly resizeObserver: ResizeObserver;
  private readonly intersectionObserver: IntersectionObserver;

  /**
   * `reducedMotion` — no sway, spin or gyro. Default: the visitor's
   * `prefers-reduced-motion`; a host that ignores the OS setting passes its
   * own flag.
   */
  constructor(
    container: HTMLElement,
    canvas: HTMLCanvasElement,
    settings: HoloSettings,
    isStatic = false,
    reducedMotion?: boolean,
  ) {
    this.container = container;
    this.canvas = canvas;
    this.settings = settings;
    this.isStatic = isStatic;
    this.template = settings.template;
    this.shape = shapeOf(settings.template, settings.radius, settings.thickness);
    this.knobs = knobsOf(settings);
    this.colors = colorsOf(settings);
    this.foilA = foilIndex(settings.foil);
    this.foilB = this.foilA;
    this.reducedMotion =
      reducedMotion ?? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

    this.renderer = new HoloRenderer(canvas);
    // A software renderer starts at the governor's floor instead of stepping
    // down to it frame by frozen frame.
    if (this.renderer.software) this.adaptive = 0.5;
    this.renderer.setShape(this.shape);
    this.shapeKey = this.keyOf(settings);

    container.addEventListener("pointermove", this.onMove);
    container.addEventListener("pointerdown", this.onDown);
    container.addEventListener("pointerup", this.onUp);
    container.addEventListener("pointercancel", this.onUp);
    container.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("webglcontextlost", this.onLost);
    canvas.addEventListener("webglcontextrestored", this.onRestored);
    if (!this.reducedMotion) window.addEventListener("deviceorientation", this.onOrientation);

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    });
    this.intersectionObserver.observe(container);

    this.resize();
    this.camera = this.cameraTarget;
    this.wake();
  }

  /** Replace the knobs. Numbers and colours ease on their own; a new foil fades. */
  setSettings(settings: HoloSettings): void {
    this.settings = settings;
    const nextFoil = foilIndex(settings.foil);
    if (nextFoil !== this.foilB) {
      this.foilA = this.foilMix >= 0.5 ? this.foilB : this.foilA;
      this.foilB = nextFoil;
      this.foilMix = 0;
      this.foilFadeFrom = performance.now();
    }
    // A radius or thickness edit is a geometry rebuild, immediately.
    const key = this.keyOf(settings);
    if (key !== this.shapeKey && !this.pending && settings.template === this.template) {
      this.shape = shapeOf(settings.template, settings.radius, settings.thickness);
      this.shapeKey = key;
      this.renderer.setShape(this.shape);
      this.updateCamera();
    }
    this.wake();
  }

  /**
   * Cross-fade to the settings set next (a look switch): colours and knobs ease
   * from what is on screen over `seconds`, on one smoothstep, instead of the
   * quick direct-edit ease.
   */
  fadeLook(seconds: number): void {
    this.fade = {
      start: performance.now(),
      dur: Math.max(1, seconds * 1000),
      knobs: { ...this.knobs },
      colors: { ...this.colors },
    };
    this.wake();
  }

  /**
   * Show a new print. A different silhouette spins the card and swaps while it
   * is edge-on; the same silhouette cross-fades over `fade` seconds.
   */
  setSheets(
    sheets: CardSheets,
    opts: { settings: HoloSettings; fade: number },
  ): void {
    const next = opts.settings.template;
    const shape = shapeOf(next, opts.settings.radius, opts.settings.thickness);
    const spin = !sameSilhouette(this.template, next);
    if (spin && !this.reducedMotion && !this.isStatic && !this.neverPrinted) {
      // Keep the side facing us; a full turn brings it back around.
      if (this.pending) {
        // Already turning: this print just takes the waiting one's place.
        this.pending = { ...this.pending, sheets, shape, template: next };
      } else {
        this.pending = { sheets, shape, template: next, at: this.flipTarget + Math.PI / 2 };
        this.flipTarget += Math.PI * 2;
        this.flip.v += 7;
      }
      this.wake();
      return;
    }
    this.pending = null;
    this.printNow(sheets, shape, next, this.neverPrinted ? 0 : opts.fade);
    this.neverPrinted = false;
    this.wake();
  }

  private neverPrinted = true;

  private printNow(sheets: CardSheets, shape: CardShape, template: HoloTemplate, fade: number): void {
    this.template = template;
    this.shape = shape;
    this.shapeKey = this.keyOf(this.settings);
    this.renderer.setShape(shape);
    if (fade > 0) {
      this.renderer.setSheets(sheets);
      this.sheetMix = 0;
      this.sheetFade = { start: performance.now(), dur: fade * 1000 };
    } else {
      this.renderer.setSheetsNoFade(sheets);
      this.sheetMix = 1;
      this.sheetFade = null;
    }
    this.updateCamera();
  }

  /** Flip to the other side on a spring. */
  flipOver(): void {
    this.flipTarget += Math.PI;
    this.wake();
  }

  /** Hold a pose (a capture); `null` hands it back to the pointer. */
  holdPose(pose: { yaw: number; pitch: number } | null): void {
    this.held = pose;
    this.wake();
  }

  /** WebGL runs in software here (see `HoloRenderer.software`). */
  get software(): boolean {
    return this.renderer.software;
  }

  /** Draw one frame at a size, in this task — for a PNG grab. */
  capture(
    width: number,
    height: number,
    target: CanvasRenderingContext2D,
    transparent: boolean,
  ): void {
    const renderer = this.renderer;
    // A grab lands in this task, so the programs finish now if they haven't.
    renderer.finishNow();
    const prev = { w: this.canvas.width, h: this.canvas.height };
    renderer.resize(width, height);
    const cam = renderer.fitDistance(this.shape, width / height);
    renderer.draw(this.frameState(transparent), cam);
    target.drawImage(this.canvas, 0, 0, target.canvas.width, target.canvas.height);
    renderer.resize(prev.w, prev.h);
    this.renderNow();
  }

  /** Draw one frame now, without advancing time. */
  renderNow(): void {
    this.renderer.draw(this.frameState(false), this.camera);
  }

  dispose(): void {
    this.disposed = true;
    this.visible = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    const c = this.container;
    c.removeEventListener("pointermove", this.onMove);
    c.removeEventListener("pointerdown", this.onDown);
    c.removeEventListener("pointerup", this.onUp);
    c.removeEventListener("pointercancel", this.onUp);
    c.removeEventListener("pointerleave", this.onLeave);
    this.canvas.removeEventListener("webglcontextlost", this.onLost);
    this.canvas.removeEventListener("webglcontextrestored", this.onRestored);
    window.removeEventListener("deviceorientation", this.onOrientation);
    this.renderer.dispose();
  }

  // ── internals ──────────────────────────────────────────────────────

  private keyOf(s: HoloSettings): string {
    return `${s.template}:${s.radius}:${s.thickness}`;
  }

  private wake(): void {
    if (this.disposed || this.raf || !this.visible) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  private readonly resize = (): void => {
    const rect = this.container.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    const dpr = Math.min(
      window.devicePixelRatio || 1,
      MAX_DPR,
      Math.sqrt(MAX_PIXELS / (this.width * this.height)),
    );
    this.dpr = Math.max(0.75, dpr * this.adaptive);
    this.renderer.resize(this.width * this.dpr, this.height * this.dpr);
    this.updateCamera();
    if (this.camera === 3) this.camera = this.cameraTarget;
    this.renderNow();
    this.wake();
  };

  private updateCamera(): void {
    this.cameraTarget = this.renderer.fitDistance(this.shape, this.width / this.height);
  }

  /** Where the pointer is relative to the card's rest box (−1…1, y up). */
  private cardRelative(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.container.getBoundingClientRect();
    const px = clientX - rect.left - rect.width / 2;
    const py = -(clientY - rect.top - rect.height / 2);
    // World half-height at z = 0 → the card's half-size in CSS px.
    const pxPerUnit = (4.33 * (rect.height / 2)) / this.camera;
    return {
      x: px / ((this.shape.width / 2) * pxPerUnit),
      y: py / ((this.shape.height / 2) * pxPerUnit),
    };
  }

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.cardRelative(e.clientX, e.clientY);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    this.pointer.over = true;
    this.pointer.lastMove = performance.now();
    if (this.drag && e.pointerId === this.drag.id) {
      const dx = e.clientX - this.drag.startX;
      if (Math.abs(dx) > DRAG_SLOP) this.drag.moved = true;
      if (this.drag.moved) {
        const rect = this.container.getBoundingClientRect();
        const pxPerUnit = (4.33 * (rect.height / 2)) / this.camera;
        const cardPx = this.shape.width * pxPerUnit;
        this.flipTarget = this.drag.startFlip + (dx / (cardPx * FLIP_DRAG)) * Math.PI;
      }
    }
    this.wake();
  };

  private readonly onDown = (e: PointerEvent): void => {
    this.askGyro();
    const p = this.cardRelative(e.clientX, e.clientY);
    if (Math.abs(p.x) > 1.06 || Math.abs(p.y) > 1.06) return;
    this.drag = { id: e.pointerId, startX: e.clientX, startFlip: this.flipTarget, moved: false };
    this.container.setPointerCapture?.(e.pointerId);
    this.pop.v -= 0.9;
    this.wake();
  };

  private readonly onUp = (e: PointerEvent): void => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    this.container.releasePointerCapture?.(e.pointerId);
    if (d.moved) {
      // Land on the nearest side, carrying the throw.
      const throwAhead = this.flipTarget + this.flip.v * 0.09;
      this.flipTarget = Math.round(throwAhead / Math.PI) * Math.PI;
    } else {
      // A click kicks the card away from where it was pressed.
      this.yaw.v += this.pointer.x * 3.2;
      this.pitch.v -= this.pointer.y * 3.2;
    }
    this.wake();
  };

  private readonly onLeave = (): void => {
    if (this.drag) return;
    this.pointer.over = false;
    this.pointer.lastMove = performance.now();
    this.wake();
  };

  private askGyro(): void {
    if (this.gyroAsked || this.reducedMotion || !this.settings.gyro) return;
    this.gyroAsked = true;
    const request = (
      window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }
    )?.requestPermission;
    if (request) void request().catch(() => "denied");
  }

  private readonly onOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null || !this.settings.gyro) return;
    if (!this.gyro) this.gyro = { x: 0, y: 0, baseBeta: e.beta, baseGamma: e.gamma };
    const base = this.gyro.baseBeta ?? e.beta;
    this.gyroAim.x = Math.max(-1, Math.min(1, (e.gamma - this.gyro.baseGamma) / 24));
    this.gyroAim.y = Math.max(-1, Math.min(1, -(e.beta - base) / 24));
    this.gyro.x = this.gyroAim.x;
    this.gyro.y = this.gyroAim.y;
    this.wake();
  };

  private readonly onLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  };

  private readonly onRestored = (): void => {
    this.renderer.setup();
    this.wake();
  };

  /** Advance one spring by the fixed step. */
  private integrate(s: Spring, target: number, omega: number, zeta: number): void {
    const a = -2 * zeta * omega * s.v - omega * omega * (s.x - target);
    s.v += a * STEP;
    s.x += s.v * STEP;
  }

  private stepPhysics(dt: number): void {
    const s = this.settings;
    const maxTilt = (s.tilt * Math.PI) / 180;
    const untouched = !this.pointer.over && !this.drag;
    const quietFor = performance.now() - this.pointer.lastMove;

    let aimX = 0;
    let aimY = 0;
    const live = !this.reducedMotion && !this.isStatic;
    if (this.held) {
      aimX = this.held.yaw / (maxTilt || 1);
      aimY = this.held.pitch / (maxTilt || 1);
    } else if (!untouched) {
      aimX = Math.max(-1.25, Math.min(1.25, this.pointer.x));
      aimY = Math.max(-1.25, Math.min(1.25, this.pointer.y));
    } else if (this.gyro && s.gyro) {
      aimX = this.gyroAim.x;
      aimY = this.gyroAim.y;
    } else if (live && s.sway > 0 && quietFor > 500) {
      // Idle: a slow Lissajous, so the foil never sits dead.
      this.idleClock += dt;
      const t = this.idleClock;
      const fade = Math.min(1, (quietFor - 500) / 1400);
      aimX = Math.sin(t * 0.62) * 0.8 * s.sway * fade;
      aimY = Math.sin(t * 0.94 + 1.1) * 0.7 * s.sway * fade;
    }

    // Light chases the aim a little behind the card, off the same input.
    const aimEase = 1 - Math.exp(-dt * 9);
    this.aim.x += (aimX - this.aim.x) * aimEase;
    this.aim.y += (aimY - this.aim.y) * aimEase;

    const bounce = live ? s.bounce : 0;
    const zeta = 0.98 - bounce * 0.72;
    const omega = 13 - bounce * 3;
    const steps = Math.min(40, Math.round(dt / STEP));
    const targetYaw = aimX * maxTilt;
    const targetPitch = aimY * maxTilt;
    const popTarget = this.pointer.over || this.drag ? 1.035 : 1;
    const dragging = this.drag?.moved ?? false;
    for (let i = 0; i < steps; i++) {
      this.integrate(this.yaw, targetYaw, omega, zeta);
      this.integrate(this.pitch, targetPitch, omega, zeta);
      this.integrate(this.flip, this.flipTarget, dragging ? 22 : 8.5, dragging ? 0.9 : Math.max(0.5, zeta));
      this.integrate(this.pop, popTarget, 16, 0.5 + (1 - bounce) * 0.4);
    }

    const speed = Math.hypot(this.yaw.v, this.pitch.v) + Math.abs(this.flip.v) * 0.4;
    const moved = Math.min(1, speed * 0.5);
    this.motion += (moved - this.motion) * (1 - Math.exp(-dt * (moved > this.motion ? 14 : 3)));

    // Swap at the edge-on moment of a spin.
    if (this.pending && this.flip.x >= this.pending.at) {
      const p = this.pending;
      this.pending = null;
      this.printNow(p.sheets, p.shape, p.template, 0);
    }
  }

  private stepLook(now: number, dt: number): void {
    const target = knobsOf(this.settings);
    const colors = colorsOf(this.settings);
    if (this.fade) {
      const t = Math.min(1, (now - this.fade.start) / this.fade.dur);
      const k = easeInOut(t);
      for (const key of Object.keys(target) as (keyof LookKnobs)[]) {
        this.knobs[key] = this.fade.knobs[key] + (target[key] - this.fade.knobs[key]) * k;
      }
      this.colors = {
        foilTint: lerpColor(this.fade.colors.foilTint, colors.foilTint, k),
        light: lerpColor(this.fade.colors.light, colors.light, k),
        edge: lerpColor(this.fade.colors.edge, colors.edge, k),
        background: lerpColor(this.fade.colors.background, colors.background, k),
        glow: lerpColor(this.fade.colors.glow, colors.glow, k),
      };
      if (t >= 1) this.fade = null;
    } else {
      const e = 1 - Math.exp(-dt * 16);
      for (const key of Object.keys(target) as (keyof LookKnobs)[]) {
        this.knobs[key] += (target[key] - this.knobs[key]) * e;
      }
      this.colors = {
        foilTint: lerpColor(this.colors.foilTint, colors.foilTint, e),
        light: lerpColor(this.colors.light, colors.light, e),
        edge: lerpColor(this.colors.edge, colors.edge, e),
        background: lerpColor(this.colors.background, colors.background, e),
        glow: lerpColor(this.colors.glow, colors.glow, e),
      };
    }
    if (this.foilMix < 1) {
      const t = Math.min(1, (now - this.foilFadeFrom) / 700);
      this.foilMix = easeInOut(t);
      if (t >= 1) {
        this.foilMix = 1;
        this.foilA = this.foilB;
      }
    }
    if (this.sheetFade) {
      const t = Math.min(1, (now - this.sheetFade.start) / this.sheetFade.dur);
      this.sheetMix = t;
      if (t >= 1) this.sheetFade = null;
    }
    this.camera += (this.cameraTarget - this.camera) * (1 - Math.exp(-dt * 6));
  }

  private frameState(transparent: boolean): FrameState {
    // Tilt toward the pointer: +yaw turns the face to +x, −pitch turns it up.
    const yaw = this.yaw.x + this.flip.x;
    const pitch = -this.pitch.x;
    // The key's reflection lands under the aim for the current tilt: the
    // reflected ray at card point c leaves toward 2·n + c/D (the plane z = 1).
    const nx = Math.tan(this.yaw.x);
    const ny = Math.tan(this.pitch.x);
    const dist = Math.max(0.5, this.camera);
    const glareX = this.aim.x * (this.shape.width / 2);
    const glareY = this.aim.y * (this.shape.height / 2);
    const keyX = 2 * nx + glareX * (1 / dist + 2 * CARD_BOW);
    const keyY = 2 * ny + glareY * (1 / dist + 2 * CARD_BOW);

    // A slight drift, not a rainbow: gold must stay gold.
    const faceAngle = (this.yaw.x + this.pitch.x * 0.7) * 0.8;
    const glow = rotateHue(this.colors.glow, faceAngle * Math.min(1, this.knobs.chroma));
    const colors: LookColors = { ...this.colors, glow };
    return {
      yaw,
      pitch,
      roll: 0,
      scale: this.pop.x,
      keyX,
      keyY,
      motion: this.motion,
      foilA: this.foilA,
      foilB: this.foilB,
      foilMix: this.foilMix,
      sheetMix: this.sheetMix,
      knobs: this.knobs,
      colors,
      transparent,
    };
  }

  /** Lower the resolution if the machine can't hold the frame rate. */
  private watchFrameRate(dt: number): void {
    if (this.adaptive <= 0.5) return;
    this.frameTimes += dt;
    this.frameCount++;
    if (this.frameCount < 45) return;
    const mean = this.frameTimes / this.frameCount;
    this.frameTimes = 0;
    this.frameCount = 0;
    if (mean > 1 / 34) {
      this.adaptive = Math.max(0.5, this.adaptive * 0.8);
      this.resize();
    }
  }

  private settled(): boolean {
    const quiet =
      Math.abs(this.yaw.v) < 0.002 &&
      Math.abs(this.pitch.v) < 0.002 &&
      Math.abs(this.flip.v) < 0.002 &&
      Math.abs(this.flip.x - this.flipTarget) < 0.0005 &&
      Math.abs(this.pop.v) < 0.002 &&
      this.motion < 0.002;
    const faded = !this.fade && this.foilMix >= 1 && !this.sheetFade && !this.pending;
    const swayless = this.reducedMotion || this.isStatic || this.settings.sway <= 0;
    return quiet && faded && swayless && Math.abs(this.camera - this.cameraTarget) < 0.001;
  }

  private readonly tick = (now: number): void => {
    this.raf = 0;
    if (this.disposed || !this.visible || this.renderer.contextLost) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.stepPhysics(dt);
    this.stepLook(now, dt);
    // False while the programs compile in the background, or while the GPU
    // is still on the frame before last: keep polling. The governor reads the
    // time between frames actually drawn, so a slow GPU lowers the resolution.
    const drawn = this.renderer.drawPaced(this.frameState(false), this.camera);
    if (drawn) {
      this.watchFrameRate(this.lastDrawn ? Math.min(0.25, (now - this.lastDrawn) / 1000) : dt);
      this.lastDrawn = now;
    }
    if (!drawn || !this.settled()) this.raf = requestAnimationFrame(this.tick);
  };
}

