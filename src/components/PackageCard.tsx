import { useEffect, useRef } from "react";
import { HoloCard } from "@/lib/holo-card/engine";
import { composeCard, prepareFonts, type CardSheets, type SheetSide } from "@/lib/holo-card/compose";
import { shapeOf, type HoloSettings, type HoloText } from "@/data/holo-card-presets";
import { drawPackageBack, type PackageFeature } from "@/lib/package-card/back";
import { printPrice } from "@/lib/package-card/front";
import { dropStage } from "@/lib/package-card/transparent";

/** compose.ts reuses its canvases between calls; two cards on a page need their own copies. */
const copy = (c: HTMLCanvasElement) => {
  const out = document.createElement("canvas");
  out.width = c.width;
  out.height = c.height;
  out.getContext("2d")?.drawImage(c, 0, 0);
  return out;
};
const copySide = (s: SheetSide): SheetSide => ({ albedo: copy(s.albedo), maps: copy(s.maps) });

/**
 * A holographic package card (WebGL2): tilts toward the cursor, turns over on a
 * horizontal drag. Front: name and big price. Back: the package contents.
 * A click (not a drag) opens the package's checkout page.
 */
/** Pointer travel (px) above which a press counts as a drag, not a click. */
const CLICK_SLOP = 6;

export default function PackageCard({
  href,
  settings,
  text,
  price,
  per,
  features,
}: {
  /** Where a click on the card goes (its checkout page). */
  href: string;
  settings: HoloSettings;
  /** Card text; `number` is left empty (the price takes its place). */
  text: HoloText;
  /** Big price on the front, e.g. "£50.00". */
  price: string;
  /** Small label after it, e.g. "per month". */
  per: string;
  features: PackageFeature[];
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HoloCard | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    let card: HoloCard | null = null;
    let canvas: HTMLCanvasElement | null = null;
    void (async () => {
      await prepareFonts();
      if (cancelled) return;
      canvas = document.createElement("canvas"); // a fresh canvas per mount (StrictMode-safe)
      canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y";
      stage.appendChild(canvas);
      try {
        card = new HoloCard(stage, canvas, settings);
      } catch {
        canvas.remove();
        canvas = null;
        stage.textContent = "This card needs WebGL2.";
        return;
      }
      cardRef.current = card;
      const shape = shapeOf(settings.template, settings.radius, settings.thickness);
      const { front } = composeCard({ settings, text, upload: null, frontOnly: true }, shape);
      const sheets: CardSheets = {
        front: printPrice(copySide(front), { price, per, stock: settings.stock, ink: settings.ink }),
        back: drawPackageBack(front.albedo.width, front.albedo.height, {
          title: text.title,
          price: `${price} ${per}`,
          features,
          stock: settings.stock,
          ink: settings.ink,
        }),
      };
      card.setSheets(sheets, { settings, fade: 0 });
      dropStage(card);
    })().catch((error: unknown) => console.error("Package card:", error));
    return () => {
      cancelled = true;
      cardRef.current = null;
      card?.dispose();
      canvas?.remove();
    };
    // The card is built once per mount; settings are constants.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = () => {
    window.location.hash = href;
  };

  return (
    <figure className="package">
      <div
        ref={stageRef}
        className="package__stage"
        role="link"
        tabIndex={0}
        aria-label={`Buy ${text.title}, ${price} ${per}`}
        title={`Buy ${text.title}`}
        onPointerDown={(e) => (downAt.current = { x: e.clientX, y: e.clientY })}
        onClick={(e) => {
          const d = downAt.current;
          if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_SLOP) return; // a drag or flip
          open();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") open();
        }}
      />
      {/* The canvas can't be read by screen readers: the same contents as text. */}
      <figcaption className="sr-only">
        {text.title}, {price} {per}
      </figcaption>
      <ul className="sr-only">
        {features.map((f) => (
          <li key={f.label}>
            {f.label}: {f.included ? "included" : "not included"}
          </li>
        ))}
      </ul>
    </figure>
  );
}
