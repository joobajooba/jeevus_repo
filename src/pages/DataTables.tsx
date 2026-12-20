import DataTable, { type Column } from "@/components/DataTable";
import { formatIsoWeek, formatNumber, formatPercent } from "@/data/format";
import { TRAFFIC, type TrafficRow } from "@/data/traffic";

const COLUMNS: Column<TrafficRow>[] = [
  { key: "week", header: "Week", render: (r) => formatIsoWeek(r.weekStart) },
  { key: "source", header: "Source", render: (r) => r.source },
  { key: "channel", header: "Channel", render: (r) => r.channel },
  { key: "sessions", header: "Sessions", numeric: true, render: (r) => formatNumber(r.sessions) },
  { key: "conversions", header: "Conversions", numeric: true, render: (r) => formatNumber(r.conversions) },
  { key: "rate", header: "Conv. Rate", numeric: true, render: (r) => formatPercent(r.conversions / r.sessions) },
];

export default function DataTables() {
  return (
    <div className="page">
      <section className="glass card" aria-labelledby="traffic-title">
        <div className="card__header">
          <h2 id="traffic-title" className="card__title">
            Traffic by Source
          </h2>
          <span className="hint">{formatNumber(TRAFFIC.length)} rows · sample data</span>
        </div>
        <DataTable caption="Traffic by source, per week" columns={COLUMNS} rows={TRAFFIC} />
      </section>
    </div>
  );
}
