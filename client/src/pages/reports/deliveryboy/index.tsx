import React, { useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import {
  Chart as ChartJS, CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, Filler,
} from "chart.js";
import { Chart, Doughnut } from "react-chartjs-2";
import HomeLayout from "../../../layouts/home";
import ReportTable, { type ReportColumn } from "../../../components/reporttable";
import Modal from "../../../components/modal";
import LiveTrackingMap from "../../../components/livetrackingmap";
import FormField from "../../../components/formfiled";
import { useStaffQuery } from "../../../graphql/hooks/staffaccounts";
import { GET_LATEST_LOCATIONS, GET_LOCATION_PINGS, GET_TRAVEL_SUMMARY } from "../../../graphql/queries/locationping";
import { GET_DELIVERY_REPORT } from "../../../graphql/queries/salesmanreport";
import { useAppSelector } from "../../../redux/hooks";
import { formatDateDMY, formatDateTimeDMY, todayYMD, shiftDaysYMD } from "../../../utils/helper";
import { partyLabel } from "../../../utils/partylabel";
import { FaChartBar, FaTruck, FaMapMarkedAlt } from "react-icons/fa";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, Filler);

// Delivery Boy Report: Summary + Deliveries; figures come from getDeliveryReport, same as the delivery app.

const TABS = [
  { id: "summary", label: "Summary", icon: <FaChartBar className="text-[12px] text-indigo-500" /> },
  { id: "detail", label: "Deliveries", icon: <FaTruck className="text-[12px] text-emerald-500" /> },
];

const STATUS: Record<string, { label: string; cls: string }> = {
  delivered: { label: "Delivered", cls: "bg-green-100 text-green-800" },
  out: { label: "Out for delivery", cls: "bg-sky-100 text-sky-800" },
  pending: { label: "Pending", cls: "bg-amber-100 text-amber-800" },
};
const STATUS_FILTERS = [
  { value: "all", label: "All bills" },
  { value: "delivered", label: "Delivered" },
  { value: "open", label: "Not delivered yet" },
  { value: "out", label: "Out for delivery" },
  { value: "pending", label: "Pending" },
];

const inr = (n: any) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const n2 = (n: any) => Number(n || 0).toFixed(2);
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const dayLabel = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
const duration = (min?: number | null) => min == null ? "—" : min < 60 ? `${min} min` : min < 1440 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${Math.floor(min / 1440)} d ${Math.floor((min % 1440) / 60)} h`;
const placeText = (e: any) => {
  switch (e.location) {
    case "atshop": return `At shop (${km(e.distanceM)})`;
    case "away": return `Away from shop (${km(e.distanceM)})`;
    case "noshop": return "Shop location not saved";
    case "nogps": return "No GPS";
    default: return "—";
  }
};
const PLACE_CLS: Record<string, string> = { atshop: "text-green-700", away: "text-red-600 font-semibold", noshop: "text-amber-700", nogps: "text-slate-400" };

const Tile: React.FC<{ label: string; value: string; sub?: string; tone?: string }> = ({ label, value, sub, tone }) => (
  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 min-w-0">
    <div className="text-[11px] text-slate-500 truncate">{label}</div>
    <div className={`text-[17px] font-semibold leading-tight truncate ${tone || "text-slate-800"}`}>{value}</div>
    <div className="text-[11px] text-slate-400 truncate h-4">{sub || " "}</div>
  </div>
);

const DeliveryBoyReport: React.FC = () => {
  const [tab, setTab] = useState("summary");
  const [view, setView] = useState<"bill" | "product">("bill");
  const [groupBy, setGroupBy] = useState<"product" | "category" | "unit">("product");
  const [mapOpen, setMapOpen] = useState(false);
  const [mapSel, setMapSel] = useState({ date: todayYMD(), staffid: "" });
  const { type, admin, branch, staff } = useAppSelector((s: any) => s.auth);
  const adminId = type === "admin" ? admin?.id : type === "branch" ? branch?.admin?.id : staff?.admin?.id;

  const { data: staffData } = useStaffQuery();
  const boys = [...(staffData?.getStaffAccounts || [])].filter((s: any) => s.role?.toLowerCase() === "deliveryboy");

  const blank = { fromDate: todayYMD().slice(0, 8) + "01", toDate: todayYMD(), deliveryboyid: "" };
  const [draft, setDraft] = useState(blank);
  const [applied, setApplied] = useState(blank);
  const [partyid, setPartyid] = useState("");
  const [category, setCategory] = useState("");
  const [productid, setProductid] = useState("");
  const [unit, setUnit] = useState("");
  const [status, setStatus] = useState("all");

  const { data: live, previousData, loading } = useQuery(GET_DELIVERY_REPORT, {
    variables: { dateFrom: applied.fromDate, dateTo: applied.toDate, deliveryboyid: applied.deliveryboyid || undefined },
    skip: !adminId || !applied.fromDate || !applied.toDate,
    fetchPolicy: "cache-and-network",
  });
  const rep: any = (live ?? previousData)?.getDeliveryReport;
  const rows: any[] = rep?.rows || [];
  const entries: any[] = rep?.entries || [];
  const lines: any[] = rep?.lines || [];
  const daily: any[] = rep?.daily || [];

  const totals = useMemo(() => {
    const t: any = { delivered: 0, value: 0, out: 0, pending: 0, openValue: 0, collections: 0, km: 0, atShop: 0, away: 0, mins: 0 };
    rows.forEach((r) => {
      t.delivered += r.delivered; t.value += r.deliveredValue; t.out += r.out; t.pending += r.pending; t.openValue += r.openValue;
      t.collections += r.collections; t.km += r.km; t.atShop += r.atShop; t.away += r.away; t.mins += r.avgMinutes * r.delivered;
    });
    t.avg = t.delivered ? Math.round(t.mins / t.delivered) : null;
    return t;
  }, [rows]);

  const boyLabel = useMemo(() => {
    const m = new Map<string, string>(rows.map((r) => [r.deliveryboyid, partyLabel({ name: r.deliveryboyname, mobile: r.mobile })]));
    return (id: string, name: string) => m.get(id) || name;
  }, [rows]);
  const unitOf = (l: any) => l.unitname || l.baseunitname || "";
  const lineFilterOn = !!(category || productid || unit);
  const lineMatch = useMemo(() => (l: any) =>
    (!partyid || l.partyid === partyid) && (!category || (l.categoryname || "Uncategorised") === category) &&
    (!productid || l.productid === productid) && (!unit || unitOf(l) === unit), [partyid, category, productid, unit]);
  // Each bill's final amount is shared over its lines, so product totals equal the bill value.
  const lineValue = useMemo(() => {
    const billAmt = new Map<string, number>(entries.map((e) => [e.invoiceid, e.amount]));
    const base = new Map<string, number>();
    lines.forEach((l) => base.set(l.orderid, (base.get(l.orderid) || 0) + (l.amount || 0)));
    return (l: any) => {
      const b = base.get(l.orderid) || 0;
      return b ? ((billAmt.get(l.orderid) ?? b) * (l.amount || 0)) / b : 0;
    };
  }, [entries, lines]);
  const linesOf = useMemo(() => {
    const m = new Map<string, any[]>();
    lines.filter(lineMatch).forEach((l) => m.set(l.orderid, [...(m.get(l.orderid) || []), l]));
    return m;
  }, [lines, lineMatch]);
  const lineText = (l: any) => `${l.productname}${l.variantname ? ` (${l.variantname})` : ""} × ${+Number(l.qty).toFixed(2)} ${unitOf(l)}`.trim();

  // ── Summary ──
  const openBoy = (id: string) => {
    const d = { ...applied, deliveryboyid: id };
    setDraft(d); setApplied(d); setStatus("all"); setTab("detail");
  };
  const summaryRows = useMemo(() => [...rows].sort((a, b) => b.deliveredValue - a.deliveredValue).map((r) => ({
    ...r,
    boy: partyLabel({ name: r.deliveryboyname, mobile: r.mobile }),
    kmF: n2(r.km), valueF: n2(r.deliveredValue), openValueF: n2(r.openValue), collectionsF: n2(r.collections),
    open: `${r.out} out · ${r.pending} pending`,
    avg: r.delivered ? duration(r.avgMinutes) : "—",
    where: [r.atShop && `${r.atShop} at shop`, r.away && `${r.away} away`, r.delivered - r.atShop - r.away > 0 && `${r.delivered - r.atShop - r.away} no GPS`].filter(Boolean).join(" · ") || "—",
  })), [rows]);
  const summaryColumns: ReportColumn[] = [
    { label: "Delivery Boy", key: "boy", render: (r: any) => (
      <button type="button" className="text-left leading-tight" onClick={() => openBoy(r.deliveryboyid)}>
        <div className="font-medium text-indigo-600 hover:underline">{r.deliveryboyname}</div>
        {!!r.mobile && <div className="text-[11px] text-slate-500">{r.mobile}</div>}
      </button>
    ) },
    { label: "Working Days", key: "workingDays", numeric: true },
    { label: "Distance (KM)", key: "kmF", numeric: true },
    { label: "Delivered", key: "delivered", numeric: true },
    { label: "Delivered Value (₹)", key: "valueF", numeric: true },
    { label: "Not Delivered Yet", key: "open" },
    { label: "Pending Value (₹)", key: "openValueF", numeric: true },
    { label: "Collection (₹)", key: "collectionsF", numeric: true },
    { label: "Avg Delivery Time", key: "avg" },
    { label: "Delivery Location", key: "where" },
  ];

  const trendData = useMemo(() => ({
    labels: daily.map((d) => dayLabel(d.date)),
    datasets: [
      { type: "bar" as const, label: "Delivered value (₹)", data: daily.map((d) => d.deliveredValue), backgroundColor: "rgba(79, 70, 229, 0.75)", borderRadius: 3, yAxisID: "y", order: 2 },
      { type: "line" as const, label: "Collection (₹)", data: daily.map((d) => d.collections), borderColor: "#10b981", backgroundColor: "rgba(16, 185, 129, 0.15)", fill: true, tension: 0.3, pointRadius: 2, yAxisID: "y", order: 1 },
      { type: "line" as const, label: "Bills delivered", data: daily.map((d) => d.delivered), borderColor: "#f59e0b", pointRadius: 2, fill: false, tension: 0.3, yAxisID: "y1", order: 0 },
    ],
  }), [daily]);
  const trendOptions: any = {
    responsive: true, maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
    plugins: { legend: { position: "top", labels: { font: { size: 11 }, boxWidth: 12 } },
      tooltip: { callbacks: { label: (c: any) => c.dataset.yAxisID === "y1" ? `${c.dataset.label}: ${c.parsed.y}` : `${c.dataset.label}: ${inr(c.parsed.y)}` } } },
    scales: {
      y: { beginAtZero: true, ticks: { font: { size: 10 }, callback: (v: any) => inr(v) } },
      y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { font: { size: 10 }, precision: 0 } },
      x: { ticks: { font: { size: 10 } } },
    },
  };
  const statusData = {
    labels: ["Delivered", "Out for delivery", "Pending"],
    datasets: [{ data: [totals.delivered, totals.out, totals.pending], backgroundColor: ["#16a34a", "#0ea5e9", "#f59e0b"], borderWidth: 0 }],
  };
  const placeData = {
    labels: ["At shop", "Away from shop", "No GPS"],
    datasets: [{ data: [totals.atShop, totals.away, Math.max(0, totals.delivered - totals.atShop - totals.away)], backgroundColor: ["#16a34a", "#dc2626", "#cbd5e1"], borderWidth: 0 }],
  };
  const ringOptions: any = { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { position: "right", labels: { font: { size: 11 }, boxWidth: 12 } } } };

  // ── Deliveries ──
  const detailRows = useMemo(() => entries
    .filter((e) => !partyid || e.partyid === partyid)
    .filter((e) => !lineFilterOn || linesOf.has(e.invoiceid))
    .filter((e) => status === "all" ? true : status === "open" ? e.status !== "delivered" : e.status === status)
    .map((e) => {
      const ls = linesOf.get(e.invoiceid) || [];
      const amount = lineFilterOn ? ls.reduce((t, l) => t + lineValue(l), 0) : e.amount;
      return {
        ...e,
        billDate: formatDateDMY(e.billdate),
        deliveredOn: e.deliveredAt ? formatDateTimeDMY(e.deliveredAt) : "—",
        boy: boyLabel(e.deliveryboyid, e.deliveryboyname),
        party: partyLabel({ name: e.partyname, mobile: e.partymobile, city: e.partycity }),
        invoice: e.invoiceNo || "—",
        products: ls.map(lineText),
        amountF: n2(amount),
        payment: e.paymenttype ? e.paymenttype.toUpperCase() : "—",
        took: duration(e.minutes),
        statusLabel: STATUS[e.status]?.label,
        place: placeText(e),
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [entries, partyid, lineFilterOn, linesOf, lineValue, status, boyLabel]);
  const detailColumns: ReportColumn[] = [
    { label: "Bill Date", key: "billDate" },
    { label: "Delivered On", key: "deliveredOn" },
    { label: "Delivery Boy", key: "boy" },
    { label: "Party", key: "party" },
    { label: "Invoice No", key: "invoice" },
    { label: "Products (Qty Unit)", key: "products" },
    { label: "Amount (₹)", key: "amountF", numeric: true },
    { label: "Payment", key: "payment" },
    { label: "Time Taken", key: "took" },
    { label: "Status", key: "statusLabel", render: (r: any) => (
      <span className={`px-2 py-0.5 rounded text-[12px] font-semibold ${STATUS[r.status]?.cls || ""}`}>{r.statusLabel}</span>
    ) },
    { label: "Delivery Location", key: "place", render: (r: any) => (
      <span className={`text-[12px] ${PLACE_CLS[r.location] || "text-slate-400"}`}>
        {r.place}
        {r.latitude != null && r.longitude != null && (
          <a className="ml-1.5 text-indigo-600 hover:underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`}>Map</a>
        )}
      </span>
    ) },
  ];

  // Qty per unit ("4 Box, 6 Pkt"); different units are never added together.
  const qtyText = (byUnit: Map<string, number>) => Array.from(byUnit, ([u, q]) => `${+q.toFixed(2)} ${u}`.trim()).join(", ");
  const productRows = useMemo(() => {
    const keyOf = (l: any) => groupBy === "product" ? l.productid : groupBy === "category" ? l.categoryname || "Uncategorised" : unitOf(l) || "—";
    const deliveredIds = new Set(entries.filter((e) => status === "all" ? true : status === "open" ? e.status !== "delivered" : e.status === status).map((e) => e.invoiceid));
    const m = new Map<string, any>();
    lines.filter((l) => deliveredIds.has(l.orderid) && lineMatch(l)).forEach((l) => {
      const k = keyOf(l);
      const x = m.get(k) || { name: groupBy === "product" ? l.productname : k, category: l.categoryname || "Uncategorised", base: l.baseunitname || "",
        baseQty: 0, byUnit: new Map<string, number>(), value: 0, bills: new Set(), parties: new Set(), products: new Set() };
      x.byUnit.set(unitOf(l), (x.byUnit.get(unitOf(l)) || 0) + (Number(l.qty) || 0));
      x.baseQty += Number(l.baseqty ?? l.qty) || 0;
      x.value += lineValue(l);
      x.bills.add(l.orderid); x.products.add(l.productid); if (l.partyid) x.parties.add(l.partyid);
      m.set(k, x);
    });
    const all = Array.from(m.values());
    const total = all.reduce((t, x) => t + x.value, 0) || 1;
    return all.sort((a, b) => b.value - a.value).map((x, i) => ({
      rank: i + 1, name: x.name, category: x.category, products: x.products.size, qty: qtyText(x.byUnit),
      baseQty: `${+x.baseQty.toFixed(2)} ${x.base}`.trim(),
      bills: x.bills.size, parties: x.parties.size, valueF: n2(x.value), share: `${((x.value / total) * 100).toFixed(1)}%`,
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, lines, lineMatch, lineValue, groupBy, status]);
  const productColumns: ReportColumn[] = [
    { label: "Rank", key: "rank" },
    { label: groupBy === "product" ? "Product" : groupBy === "category" ? "Category" : "Unit", key: "name" },
    ...(groupBy === "product" ? [{ label: "Category", key: "category" }] : [{ label: "Products", key: "products", numeric: true }]),
    { label: "Qty (by Unit)", key: "qty" },
    ...(groupBy === "product" ? [{ label: "Total in Base Unit", key: "baseQty" }] : []),
    { label: "Bills", key: "bills", numeric: true },
    { label: "Parties", key: "parties", numeric: true },
    { label: "Value (₹)", key: "valueF", numeric: true },
    { label: "Share", key: "share" },
  ];

  const partyOptions = useMemo(() => {
    const m = new Map<string, string>();
    entries.forEach((e) => e.partyid && m.set(e.partyid, partyLabel({ name: e.partyname, mobile: e.partymobile, city: e.partycity })));
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [entries]);
  const listOf = (vals: string[]) => Array.from(new Set(vals.filter(Boolean))).sort().map((v) => ({ value: v, label: v }));
  const categoryOptions = useMemo(() => listOf(lines.map((l) => l.categoryname || "Uncategorised")), [lines]);
  const productOptions = useMemo(() => {
    const m = new Map<string, string>();
    lines.filter((l) => !category || (l.categoryname || "Uncategorised") === category).forEach((l) => m.set(l.productid, l.productname));
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [lines, category]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const unitOptions = useMemo(() => listOf(lines.filter((l) => !productid || l.productid === productid).map(unitOf)), [lines, productid]);

  // ── Map: everyone's current location, or one delivery boy's full route and KM for a day ──
  const locFilter = { adminid: adminId, role: "deliveryboy", staffid: mapSel.staffid || undefined, dateFrom: mapSel.date, dateTo: mapSel.date };
  const { data: locData } = useQuery(GET_LATEST_LOCATIONS, { variables: { filter: locFilter }, skip: !mapOpen || !adminId, fetchPolicy: "cache-and-network" });
  const { data: trailData } = useQuery(GET_LOCATION_PINGS, { variables: { filter: locFilter }, skip: !mapOpen || !adminId || !mapSel.staffid, fetchPolicy: "cache-and-network" });
  const { data: travelData } = useQuery(GET_TRAVEL_SUMMARY, { variables: { filter: locFilter }, skip: !mapOpen || !adminId, fetchPolicy: "cache-and-network" });
  const travel: any[] = (travelData as any)?.getTravelSummary || [];
  const trip = mapSel.staffid ? travel.find((t) => t.staffid === mapSel.staffid) : null;
  const openMap = () => { setMapSel({ date: applied.toDate, staffid: applied.deliveryboyid }); setMapOpen(true); };

  const [tf, setTf] = useState<{ [k: string]: any }>({});
  const [taf, setTaf] = useState<{ [k: string]: any }>({});
  const tableProps = { filters: tf, setFilters: setTf, appliedFilters: taf, setAppliedFilters: setTaf, showExport: true, showCsv: true, showPdf: true, moduleId: "reports.delivery" };
  const boyName = boys.find((s: any) => s.id === applied.deliveryboyid)?.name;
  const period = `${formatDateDMY(applied.fromDate)} to ${formatDateDMY(applied.toDate)}${boyName ? ` · ${boyName}` : ""}`;
  const inputCls = "h-8 rounded-md border border-slate-300 bg-white px-2 text-[13px] w-full";
  const chip = (on: boolean) => `inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] font-medium ${on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`;
  const lastMonthEnd = shiftDaysYMD(-Number(todayYMD().slice(8, 10)));

  return (
    <HomeLayout>
      <div className="w-full p-4 font-sans text-[13px]">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {TABS.map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium ${tab === t.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {t.icon}<span>{t.label}</span>
            </button>
          ))}
          <button type="button" onClick={openMap}
            className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50">
            <FaMapMarkedAlt className="text-emerald-500" /> Map
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-3 mb-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-2 items-end">
            <label className="text-[12px] font-medium text-slate-600">From Date
              <input type="date" className={inputCls} value={draft.fromDate} onChange={(e) => setDraft({ ...draft, fromDate: e.target.value })} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">To Date
              <input type="date" className={inputCls} value={draft.toDate} onChange={(e) => setDraft({ ...draft, toDate: e.target.value })} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">Delivery Boy
              <FormField label="" name="deliveryboy" type="select" searchable placeholder="All delivery boys" value={draft.deliveryboyid}
                options={boys.map((s: any) => ({ value: s.id, label: s.name }))} onChange={(e: any) => setDraft({ ...draft, deliveryboyid: e.target.value || "" })} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">Party
              <FormField label="" name="party" type="select" searchable placeholder="All parties" value={partyid}
                options={partyOptions} onChange={(e: any) => setPartyid(e.target.value || "")} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">Category
              <FormField label="" name="category" type="select" searchable placeholder="All categories" value={category}
                options={categoryOptions} onChange={(e: any) => { setCategory(e.target.value || ""); setProductid(""); }} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">Product
              <FormField label="" name="product" type="select" searchable placeholder="All products" value={productid}
                options={productOptions} onChange={(e: any) => { setProductid(e.target.value || ""); setUnit(""); }} />
            </label>
            <label className="text-[12px] font-medium text-slate-600">Unit
              <FormField label="" name="unit" type="select" searchable placeholder="All units" value={unit}
                options={unitOptions} onChange={(e: any) => setUnit(e.target.value || "")} />
            </label>
            <div className="flex gap-2">
              <button type="button" className="inline-flex h-8 items-center rounded-md bg-indigo-600 px-3.5 text-[13px] font-semibold text-white hover:bg-indigo-700" onClick={() => setApplied(draft)}>Apply</button>
              <button type="button" className="inline-flex h-8 items-center rounded-md border border-slate-300 bg-white px-3 text-[13px] font-medium text-slate-700 hover:bg-slate-50"
                onClick={() => { setDraft(blank); setApplied(blank); setPartyid(""); setCategory(""); setProductid(""); setUnit(""); setStatus("all"); }}>Reset</button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[
              { l: "Today", f: todayYMD(), t: todayYMD() },
              { l: "Yesterday", f: shiftDaysYMD(-1), t: shiftDaysYMD(-1) },
              { l: "Last 7 Days", f: shiftDaysYMD(-6), t: todayYMD() },
              { l: "This Month", f: todayYMD().slice(0, 8) + "01", t: todayYMD() },
              { l: "Last Month", f: lastMonthEnd.slice(0, 8) + "01", t: lastMonthEnd },
            ].map((q) => (
              <button key={q.l} type="button" className={chip(applied.fromDate === q.f && applied.toDate === q.t)}
                onClick={() => { const d = { ...draft, fromDate: q.f, toDate: q.t }; setDraft(d); setApplied(d); }}>{q.l}</button>
            ))}
            {loading && <span className="text-[12px] text-slate-500 self-center ml-2">Updating…</span>}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2 mb-3">
          <Tile label="Delivered" value={String(totals.delivered)} sub="Bills delivered" tone="text-green-700" />
          <Tile label="Delivered Value" value={inr(totals.value)} tone="text-indigo-700" sub="With GST" />
          <Tile label="Not Delivered Yet" value={String(totals.out + totals.pending)} sub={`${inr(totals.openValue)} pending`} tone={totals.out + totals.pending ? "text-amber-600" : "text-slate-800"} />
          <Tile label="Collection" value={inr(totals.collections)} tone="text-emerald-700" sub="Received" />
          <Tile label="Avg Delivery Time" value={duration(totals.avg)} sub="Hand-over to delivered" />
          <Tile label="At Shop" value={`${totals.atShop} / ${totals.delivered}`} sub={totals.away ? `${totals.away} away from shop` : "GPS checked"} />
          <Tile label="Distance" value={`${totals.km.toFixed(1)} km`} sub="Travelled (GPS)" />
        </div>

        {tab === "summary" && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
              <div className="lg:col-span-2 rounded-md border border-slate-200 bg-white p-3">
                <div className="text-[13px] font-semibold text-slate-800 mb-2">Daily deliveries and collection</div>
                <div className="h-64"><Chart type="bar" data={trendData as any} options={trendOptions} /></div>
              </div>
              <div className="grid grid-rows-2 gap-3">
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[13px] font-semibold text-slate-800 mb-1">Bill status</div>
                  <div className="h-24"><Doughnut data={statusData} options={ringOptions} /></div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[13px] font-semibold text-slate-800 mb-1">Where bills were delivered</div>
                  <div className="h-24"><Doughnut data={placeData} options={ringOptions} /></div>
                </div>
              </div>
            </div>
            <ReportTable title="Delivery Boy Summary" columns={summaryColumns} data={summaryRows} isLoading={loading && !rep}
              exportFileName="DeliveryBoySummary" pdfSubtitle={[period]} showTotals {...tableProps} />
          </>
        )}

        {tab === "detail" && (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="inline-flex rounded-md border border-slate-300 overflow-hidden">
                {[{ k: "bill", l: "Bill-wise" }, { k: "product", l: "Product-wise" }].map((v) => (
                  <button key={v.k} type="button" onClick={() => setView(v.k as any)}
                    className={`h-8 px-3 text-[13px] font-medium ${view === v.k ? "bg-indigo-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}>{v.l}</button>
                ))}
              </div>
              <div className="min-w-[200px]">
                <FormField label="" name="status" type="select" searchable value={status} options={STATUS_FILTERS} onChange={(e: any) => setStatus(e.target.value || "all")} />
              </div>
              {view === "product" && (
                <div className="inline-flex items-center gap-1.5 text-[12px] text-slate-600">
                  Group by
                  {(["product", "category", "unit"] as const).map((g) => (
                    <button key={g} type="button" onClick={() => setGroupBy(g)} className={chip(groupBy === g)}>
                      {g === "product" ? "Product" : g === "category" ? "Category" : "Unit"}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {view === "bill" ? (
              <ReportTable key={`b|${status}|${partyid}|${category}|${productid}|${unit}`} title="Deliveries" columns={detailColumns} data={detailRows}
                isLoading={loading && !rep} exportFileName="DeliveryBoyBills" pdfSubtitle={[period]} showTotals {...tableProps} />
            ) : (
              <ReportTable key={`p|${groupBy}|${status}|${partyid}|${category}|${productid}|${unit}`}
                title={groupBy === "product" ? "Product-wise Deliveries" : groupBy === "category" ? "Category-wise Deliveries" : "Unit-wise Deliveries"}
                columns={productColumns} data={productRows} isLoading={loading && !rep} exportFileName="DeliveryBoyProducts" pdfSubtitle={[period]} showTotals {...tableProps} />
            )}
          </>
        )}

        <Modal isOpen={mapOpen} onClose={() => setMapOpen(false)} title={mapSel.staffid ? "Delivery Boy Route" : "Current Location of Delivery Boys"} size="xl">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end mb-2">
            <label className="text-[12px] font-medium text-slate-600">Date
              <input type="date" className={inputCls} value={mapSel.date} onChange={(e) => setMapSel({ ...mapSel, date: e.target.value })} />
            </label>
            <label className="text-[12px] font-medium text-slate-600 sm:col-span-2">Delivery Boy
              <FormField label="" name="mapBoy" type="select" searchable placeholder="All delivery boys (current location)" value={mapSel.staffid}
                options={boys.map((s: any) => ({ value: s.id, label: s.name }))} onChange={(e: any) => setMapSel({ ...mapSel, staffid: e.target.value || "" })} />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            {mapSel.staffid ? (
              <>
                <Tile label="Distance" value={`${(trip?.km ?? 0).toFixed(2)} km`} sub="Whole day" />
                <Tile label="Started" value={trip?.firstAt ? formatDateTimeDMY(trip.firstAt) : "—"} sub="First location" />
                <Tile label="Last Seen" value={trip?.lastAt ? formatDateTimeDMY(trip.lastAt) : "—"} sub="Current location" />
                <Tile label="GPS Points" value={String(trip?.points ?? 0)} />
              </>
            ) : (
              <>
                <Tile label="Delivery Boys on Map" value={String(((locData as any)?.getLatestLocations || []).length)} />
                <Tile label="Total Distance" value={`${travel.reduce((a, t) => a + (t.km || 0), 0).toFixed(2)} km`} sub="All delivery boys, this day" />
              </>
            )}
          </div>
          <LiveTrackingMap latest={(locData as any)?.getLatestLocations || []} trail={mapSel.staffid ? (trailData as any)?.getLocationPings || [] : []} height={440} />
          {!mapSel.staffid && travel.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600">
              {travel.map((t) => (
                <button key={t.staffid} type="button" className="hover:text-indigo-600" onClick={() => setMapSel({ ...mapSel, staffid: t.staffid })}>
                  {t.staffname}: <b>{Number(t.km || 0).toFixed(2)} km</b>
                </button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-500 mt-2">Green pin = start of the day, blue = current location, line = route taken.</p>
        </Modal>
      </div>
    </HomeLayout>
  );
};

export default DeliveryBoyReport;
