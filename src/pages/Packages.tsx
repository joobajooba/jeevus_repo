import PackageCard from "@/components/PackageCard";
import type { HoloSettings, HoloText } from "@/data/holo-card-presets";
import type { PackageFeature } from "@/lib/package-card/back";

/** The holo card look, as given (Trading layout, fox art, chrome foil). */
const BASE: HoloSettings = {
  template: "trading",
  art: "fox",
  foil: "chrome",
  foilGain: 0.7,
  foilScale: 1,
  hue: 0,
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
  tilt: 22,
  bounce: 0.55,
  sway: 0.6,
  gyro: true,
  stock: "#141019",
  ink: "#fff1dc",
  edge: "#2a1a22",
  finish: "foil",
  radius: 0.042,
  thickness: 0.016,
  relief: 1,
  artZoom: 1,
  artX: 0,
  artY: 0,
  background: "#07070c",
  glowColor: "#ff7a3c",
  glow: 0.8,
};

const EXTRAS = ["Option 6", "Option 7", "Option 8"];

const PACKAGES: {
  settings: HoloSettings;
  text: HoloText;
  price: string;
  features: PackageFeature[];
}[] = [
  {
    settings: BASE,
    text: { eyebrow: "Jeevus · Package", title: "Basic Package", subtitle: "£50.00 per month", number: "£50.00/mo" },
    price: "£50.00 per month",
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
    // Premium: the same card in gold leaf with a warm gold glow.
    settings: { ...BASE, foil: "gold", glowColor: "#ffc24a" },
    text: { eyebrow: "Jeevus · Package", title: "Premium Package", subtitle: "£120.00 per month", number: "£120.00/mo" },
    price: "£120.00 per month",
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
