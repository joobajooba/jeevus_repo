import { useMemo } from "react";
import DataTable, { type Column } from "@/components/DataTable";
import { formatShortDate } from "@/data/format";
import type { Filters } from "@/data/sample";
import { USERS, type User } from "@/data/users";

const COLUMNS: Column<User>[] = [
  { key: "region", header: "Region", sort: (u) => u.region, text: (u) => u.region, render: (u) => u.region },
  { key: "location", header: "Location", sort: (u) => u.location, text: (u) => u.location, render: (u) => u.location },
  { key: "first", header: "First Name", sort: (u) => u.firstName, text: (u) => u.firstName, render: (u) => u.firstName },
  { key: "last", header: "Last Name", sort: (u) => u.lastName, text: (u) => u.lastName, render: (u) => u.lastName },
  { key: "email", header: "Email", sort: (u) => u.email, text: (u) => u.email, render: (u) => u.email },
  { key: "age", header: "Age", numeric: true, sort: (u) => u.age, text: (u) => String(u.age), render: (u) => u.age },
  { key: "created", header: "Account Created", sort: (u) => u.accountCreated?.getTime() ?? 0, text: (u) => formatShortDate(u.accountCreated), render: (u) => formatShortDate(u.accountCreated) },
  { key: "member", header: "Membership Sign-up", sort: (u) => u.memberSince?.getTime() ?? 0, text: (u) => formatShortDate(u.memberSince), render: (u) => formatShortDate(u.memberSince) },
  {
    key: "tier",
    header: "Membership Tier",
    sort: (u) => ["N/A", "Basic", "Premium"].indexOf(u.tier),
    text: (u) => u.tier,
    render: (u) => <span className={`tier tier--${u.tier === "N/A" ? "none" : u.tier.toLowerCase()}`}>{u.tier}</span>,
  },
];

export default function Audience({ filters }: { filters: Filters }) {
  const rows = useMemo(() => USERS.filter((u) => filters.regions.includes(u.region)), [filters.regions]);
  return (
    <div className="page">
      <section className="glass card" aria-label="All Users">
        <DataTable caption="Users" columns={COLUMNS} rows={rows} />
      </section>
    </div>
  );
}
