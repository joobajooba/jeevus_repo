import { useMemo } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import { formatNumber, formatShortDate } from "@/data/format";
import type { Filters } from "@/data/sample";
import { USERS, type User } from "@/data/users";

const COLUMNS: Column<User>[] = [
  { key: "region", header: "Region", render: (u) => u.region },
  { key: "location", header: "Location", render: (u) => u.location },
  { key: "first", header: "First Name", render: (u) => u.firstName },
  { key: "last", header: "Last Name", render: (u) => u.lastName },
  { key: "email", header: "Email", render: (u) => u.email },
  { key: "age", header: "Age", numeric: true, render: (u) => u.age },
  { key: "created", header: "Account Created", render: (u) => formatShortDate(u.accountCreated) },
  { key: "member", header: "Membership Sign-up", render: (u) => formatShortDate(u.memberSince) },
  {
    key: "tier",
    header: "Membership Tier",
    render: (u) => <span className={`tier tier--${u.tier === "N/A" ? "none" : u.tier.toLowerCase()}`}>{u.tier}</span>,
  },
];

export default function Audience({ filters }: { filters: Filters }) {
  const rows = useMemo(() => USERS.filter((u) => filters.regions.includes(u.region)), [filters.regions]);
  return (
    <div className="page">
      <section className="glass card" aria-labelledby="users-title">
        <div className="card__header">
          <h2 id="users-title" className="card__title">
            All Users
          </h2>
          <span className="hint" aria-live="polite">
            {formatNumber(rows.length)} of {formatNumber(USERS.length)} users · sample data
          </span>
        </div>
        <DataTable caption="Users" columns={COLUMNS} rows={rows} />
      </section>
    </div>
  );
}
