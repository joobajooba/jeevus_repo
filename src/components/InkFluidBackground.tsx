import { useEffect, useRef } from "react";
import { createFluid, type FluidEngine, type FluidSettings } from "@/lib/fluid/engine";
import { SETTINGS } from "./InkFluidBackground.settings";

/**
 * A full-bleed fluid background. Make it the first child of a positioned
 * section; the content after it goes on top (z-index 1+).
 * The pointer stirs the fluid anywhere over the section (read on the section,
 * so it works under the content).
 */
export default function InkFluidBackground({
  settings,
  paused = false,
}: {
  settings?: Partial<FluidSettings>;
  /** Freeze the animation (the user's pause control). */
  paused?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<FluidEngine | null>(null);
  // The baked look, with any `settings` prop on top — the engine and the
  // background div read the same merged values.
  const merged: FluidSettings = { ...SETTINGS, ...settings };
  const mergedRef = useRef(merged);
  const pausedRef = useRef(paused);
  useEffect(() => {
    mergedRef.current = merged;
  });

  useEffect(() => {
    const box = boxRef.current;
    // The section, not the background div: that div is pointer-events: none,
    // so listeners on it never fire (a rebuild from this prompt, 2026-11-18).
    const surface = box?.parentElement;
    if (!box || !surface) return;
    // A fresh canvas per mount: dispose() loses its WebGL context on purpose, so a
    // remount (React StrictMode in development) must never reuse the old canvas.
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%";
    box.appendChild(canvas);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const engine = createFluid(surface, canvas, mergedRef.current, { reducedMotion });
    if (typeof engine === "string") {
      canvas.remove(); // no WebGL2 / float targets: the CSS background stays
      return;
    }
    engineRef.current = engine;
    engine.setPaused(pausedRef.current);
    // Drag-to-stir on touch screens: the section must not pan the page.
    const touchAction = surface.style.touchAction;
    if (mergedRef.current.cursor === "drag") surface.style.touchAction = "none";
    return () => {
      engine.dispose();
      engineRef.current = null;
      canvas.remove();
      surface.style.touchAction = touchAction;
    };
  }, []);

  // A later `settings` prop streams into the running simulation. Keyed on the prop's
  // content on purpose: an inline object is a new reference every render.
  const key = JSON.stringify(settings ?? {});
  useEffect(() => {
    engineRef.current?.setSettings(mergedRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on `key` above
  }, [key]);

  useEffect(() => {
    pausedRef.current = paused;
    engineRef.current?.setPaused(paused);
  }, [paused]);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        background: merged.transparent ? "transparent" : merged.background,
        pointerEvents: "none",
      }}
    />
  );
}
