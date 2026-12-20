import { useEffect, useRef } from "react";
import { HoloCard } from "@/lib/holo-card/engine";
import { composeCard, prepareFonts, type CardSheets, type SheetSide } from "@/lib/holo-card/compose";
import { shapeOf, type HoloSettings, type HoloText } from "@/data/holo-card-presets";
import { drawPackageBack, type PackageFeature } from "@/lib/package-card/back";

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
 * horizontal drag or the "Show Contents" button. Front: name and price.
 * Back: the package contents.
 */
export default function PackageCard({
  settings,
  text,
  price,
  features,
}: {
  settings: HoloSettings;
  text: HoloText;
  price: string;
  features: PackageFeature[];
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HoloCard | null>(null);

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
        front: copySide(front),
        back: drawPackageBack(front.albedo.width, front.albedo.height, {
          title: text.title,
          price,
          features,
          stock: settings.stock,
          ink: settings.ink,
        }),
      };
      card.setSheets(sheets, { settings, fade: 0 });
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

  return (
    <figure className="package">
      <div ref={stageRef} className="package__stage" aria-hidden="true" />
      <figcaption className="package__caption">
        <span className="card__title">{text.title}</span>
        <span className="package__price">{price}</span>
        <button className="btn" type="button" onClick={() => cardRef.current?.flipOver()}>
          Flip Card
        </button>
      </figcaption>
      {/* The canvas can't be read by screen readers: the same contents as text. */}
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
