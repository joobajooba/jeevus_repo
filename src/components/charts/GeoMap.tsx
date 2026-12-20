import { useMemo, useState } from "react";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { useSize } from "@/hooks/useSize";
import { formatNumber } from "@/data/format";
import type { CountryPoint } from "@/data/sample";

type Props = { name: string };
const topo = world as unknown as Topology<{ countries: GeometryCollection<Props> }>;
const countries = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, Props>;
countries.features = countries.features.filter((f) => f.properties.name !== "Antarctica");

/** Choropleth: one-hue sequential blue; countries with no data are a dotted texture. */
export default function GeoMap({ data, label }: { data: CountryPoint[]; label: string }) {
  const [ref, { width, height }] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<{ name: string; value: number; x: number; y: number } | null>(null);

  const byName = useMemo(() => new Map(data.map((d) => [d.name, d.value])), [data]);
  const max = Math.max(1, ...data.map((d) => d.value));
  const path = useMemo(() => {
    if (!width || !height) return null;
    return geoPath(geoNaturalEarth1().fitSize([width, height], countries));
  }, [width, height]);

  // sqrt scale so mid-size markets aren't all near-white
  const fill = (v: number) =>
    `color-mix(in oklab, var(--data-seq-high) ${Math.round(Math.sqrt(v / max) * 100)}%, var(--data-seq-low))`;

  return (
    <div ref={ref} className="chart">
      {path && (
        <svg width={width} height={height} role="img" aria-label={`${label} by country, world map`}>
          <defs>
            <pattern id="map-dots" width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.9" style={{ fill: "var(--text-3)" }} />
            </pattern>
          </defs>
          {countries.features.map((f) => {
            const v = byName.get(f.properties.name);
            return (
              <path
                key={f.properties.name}
                className="map__land"
                d={path(f) ?? ""}
                style={{ fill: v === undefined ? "url(#map-dots)" : fill(v) }}
                data-has-value={v === undefined ? undefined : ""}
                onPointerMove={
                  v === undefined
                    ? undefined
                    : (e) => {
                        const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
                        setHover({ name: f.properties.name, value: v, x: e.clientX - box.left, y: e.clientY - box.top });
                      }
                }
                onPointerLeave={() => setHover(null)}
              />
            );
          })}
        </svg>
      )}
      {hover && (
        <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
          <strong>{formatNumber(hover.value)}</strong>
          {hover.name}
        </div>
      )}
      <table className="sr-only">
        <caption>{label} by country</caption>
        <thead>
          <tr>
            <th scope="col">Country</th>
            <th scope="col">{label}</th>
          </tr>
        </thead>
        <tbody>
          {[...data]
            .sort((a, b) => b.value - a.value)
            .map((d) => (
              <tr key={d.name}>
                <td>{d.name}</td>
                <td>{formatNumber(d.value)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
