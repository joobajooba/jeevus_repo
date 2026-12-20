import DataTable, { type Column } from "@/components/DataTable";
import { formatCurrency, formatIsoWeek, formatNumber, formatShortDate } from "@/data/format";
import { PURCHASES, type Purchase } from "@/data/purchases";

const COLUMNS: Column<Purchase>[] = [
  { key: "invoice", header: "Order/Invoice No.", render: (p) => <span className="mono">{p.invoice}</span> },
  { key: "week", header: "Purchase Week", render: (p) => formatIsoWeek(p.date) },
  { key: "day", header: "Purchase Day", render: (p) => formatShortDate(p.date) },
  { key: "first", header: "First Name", render: (p) => p.firstName },
  { key: "last", header: "Last Name", render: (p) => p.lastName },
  {
    key: "tier",
    header: "Tier Purchased",
    render: (p) => <span className={`tier tier--${p.tier.toLowerCase()}`}>{p.tier}</span>,
  },
  { key: "type", header: "Transaction Type", render: (p) => p.type },
  {
    key: "period",
    header: "Billing Period",
    render: (p) => (
      <span className="stack">
        <span>{formatShortDate(p.period[0])} –</span>
        <span>{formatShortDate(p.period[1])}</span>
      </span>
    ),
  },
  { key: "paytype", header: "Payment Type", render: (p) => p.paymentType },
  { key: "paydetails", header: "Payment Details", render: (p) => <span className="mono">{p.paymentDetails}</span> },
  {
    key: "discount",
    header: "Discount Code",
    render: (p) => (p.discountCode ? <span className="mono">{p.discountCode}</span> : <span className="tier--none">N/A</span>),
  },
  { key: "price", header: "Tier Price", numeric: true, render: (p) => formatCurrency(p.price) },
];

export default function DataTables() {
  return (
    <div className="page">
      <section className="glass card" aria-labelledby="purchases-title">
        <div className="card__header">
          <h2 id="purchases-title" className="card__title">
            All Purchases
          </h2>
          <span className="hint">{formatNumber(PURCHASES.length)} most recent purchases · sample data</span>
        </div>
        <DataTable caption="All purchases, most recent first" columns={COLUMNS} rows={PURCHASES} />
      </section>
    </div>
  );
}
