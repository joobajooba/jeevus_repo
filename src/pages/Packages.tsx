import PackageCard from "@/components/PackageCard";
import type { HoloSettings, HoloText } from "@/data/holo-card-presets";
import type { PackageFeature } from "@/lib/package-card/back";

/** The holo card look, as given (Badge layout, peaks art, spectrum foil). */
const BASE: HoloSettings = {
  template: "badge",
  art: "peaks",
  foil: "spectrum",
  foilGain: 1,
  foilScale: 1,
  hue: 300,
  chroma: 1,
  sparkle: 0.7,
  artFoil: 0.8,
  frameFoil: 1,
  foilTint: "#ffffff",
  glare: 1,
  softness: 0.5,
  ambient: 0.9,
  bloom: 0.7,
  lightColor: "#ffffff",
  tilt: 20,
  bounce: 0.55,
  sway: 0.6,
  gyro: true,
  stock: "#07131a",
  ink: "#e9fff8",
  edge: "#123a3a",
  finish: "foil",
  radius: 0.042,
  thickness: 0.016,
  relief: 1,
  artZoom: 1,
  artX: 0,
  artY: 0,
  background: "#07070c",
  glowColor: "#44e7b0",
  glow: 0.8,
};

/** Basic: plain silver, no rainbow and little sparkle, so it reads as the common card. */
const SILVER: HoloSettings = {
  ...BASE,
  foil: "chrome",
  chroma: 0,
  foilGain: 0.55,
  sparkle: 0.15,
  artFoil: 0.35,
  foilTint: "#e6ebf0",
  bloom: 0.4,
  glowColor: "#c9d2db",
  glow: 0,
};

const EXTRAS = ["Option 6", "Option 7", "Option 8"];

const PACKAGES: {
  settings: HoloSettings;
  text: HoloText;
  price: string;
  per: string;
  features: PackageFeature[];
}[] = [
  {
    settings: SILVER,
    text: { eyebrow: "Jeevus", title: "Basic Package", subtitle: "Monthly subscription", number: "" },
    price: "£50.00",
    per: "per month",
    features: [
      { label: "Max 2 Bots at once", included: true },
      { label: "UK Sites only", included: true },
      { label: "Option 3", included: true },
      { label: "Option 4", included: true },
      { label: "Option 5", included: true },
      ...EXTRAS.map((label) => ({ label, included: false })),
    ],
  },
  {
    // Premium: the full rainbow foil, with a warm gold glow.
    settings: { ...BASE, glowColor: "#ffc24a", glow: 0 },
    text: { eyebrow: "Jeevus", title: "Premium Package", subtitle: "Monthly subscription", number: "" },
    price: "£120.00",
    per: "per month",
    features: [
      { label: "Max 10 Bots at once", included: true },
      { label: "No region lock", included: true },
      { label: "Option 3", included: true },
      { label: "Option 4", included: true },
      { label: "Option 5", included: true },
      ...EXTRAS.map((label) => ({ label, included: true })),
    ],
  },
];

export default function Packages() {
  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <h1 className="card__title">Packages</h1>
      <div className="packages">
        {PACKAGES.map((p) => (
          <PackageCard key={p.text.title} {...p} />
        ))}
      </div>
    </main>
  );
}
