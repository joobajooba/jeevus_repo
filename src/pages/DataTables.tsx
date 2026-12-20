import DataTable, { type Column } from "@/components/DataTable";
import { formatCurrency, formatIsoWeek, formatShortDate } from "@/data/format";
import { PURCHASES, type Purchase } from "@/data/purchases";

const COLUMNS: Column<Purchase>[] = [
  { key: "invoice", header: "Order/Invoice No.", sort: (p) => p.invoice, text: (p) => p.invoice, render: (p) => <span className="mono">{p.invoice}</span> },
  { key: "week", header: "Purchase Week", sort: (p) => p.date.getTime(), text: (p) => formatIsoWeek(p.date), render: (p) => formatIsoWeek(p.date) },
  { key: "day", header: "Purchase Day", sort: (p) => p.date.getTime(), text: (p) => formatShortDate(p.date), render: (p) => formatShortDate(p.date) },
  { key: "first", header: "First Name", sort: (p) => p.firstName, text: (p) => p.firstName, render: (p) => p.firstName },
  { key: "last", header: "Last Name", sort: (p) => p.lastName, text: (p) => p.lastName, render: (p) => p.lastName },
  {
    key: "tier",
    header: "Tier Purchased",
    sort: (p) => (p.tier === "Basic" ? 0 : 1),
    text: (p) => p.tier,
    render: (p) => <span className={`tier tier--${p.tier.toLowerCase()}`}>{p.tier}</span>,
  },
  { key: "type", header: "Transaction Type", sort: (p) => p.type, text: (p) => p.type, render: (p) => p.type },
  {
    key: "period",
    header: "Billing Period",
    sort: (p) => p.period[0].getTime(),
    text: (p) => `${formatShortDate(p.period[0])} – ${formatShortDate(p.period[1])}`,
    render: (p) => (
      <span className="stack">
        <span>{formatShortDate(p.period[0])} –</span>
        <span>{formatShortDate(p.period[1])}</span>
      </span>
    ),
  },
  { key: "paytype", header: "Payment Type", sort: (p) => p.paymentType, text: (p) => p.paymentType, render: (p) => p.paymentType },
  { key: "paydetails", header: "Payment Details", sort: (p) => p.paymentDetails, text: (p) => p.paymentDetails, render: (p) => <span className="mono">{p.paymentDetails}</span> },
  {
    key: "discount",
    header: "Discount Code",
    sort: (p) => p.discountCode ?? "",
    text: (p) => p.discountCode ?? "N/A",
    render: (p) => (p.discountCode ? <span className="mono">{p.discountCode}</span> : <span className="tier--none">N/A</span>),
  },
  { key: "price", header: "Tier Price", numeric: true, sort: (p) => p.price, text: (p) => formatCurrency(p.price), render: (p) => formatCurrency(p.price) },
];

export default function DataTables() {
  return (
    <div className="page">
      <section className="glass card" aria-label="All Purchases">
        <DataTable caption="All purchases, most recent first" columns={COLUMNS} rows={PURCHASES} />
      </section>
    </div>
  );
}
