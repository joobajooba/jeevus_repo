import PackageCard from "@/components/PackageCard";
import { PACKAGES } from "@/data/packages";

export default function Packages() {
  return (
    <main id="main" className="glass panel" tabIndex={-1}>
      <h1 className="card__title">Packages</h1>
      <div className="packages">
        {PACKAGES.map((p) => (
          <PackageCard key={p.id} href={`#/checkout/${p.id}`} {...p} />
        ))}
      </div>
    </main>
  );
}
