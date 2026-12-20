import type { HoloCard } from "@/lib/holo-card/engine";

/**
 * Draw the live card without its dark stage, so the page gradient shows behind
 * it (the card and its glow keep their alpha). Uses the engine's own export
 * mode; the verbatim engine is left untouched.
 */
export function dropStage(card: HoloCard): void {
  const c = card as unknown as { frameState: (transparent: boolean) => unknown };
  const frameState = c.frameState.bind(card);
  c.frameState = () => frameState(true);
  card.renderNow();
}
