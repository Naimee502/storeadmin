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
import { GET_SALESMAN_REPORT } from "../../../graphql/queries/salesmanreport";
import { useAppSelector } from "../../../redux/hooks";
import { formatDateDMY, formatDateTimeDMY, todayYMD, shiftDaysYMD } from "../../../utils/helper";
import { partyLabel } from "../../../utils/partylabel";
import { FaChartBar, FaListAlt, FaMapMarkedAlt } from "react-icons/fa";

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ArcElement, Tooltip, Legend, Filler);

// Salesman Report: Summary + Orders & Visits; figures come from getSalesmanReport, same as the salesman app.

const TABS = [
  { id: "summary", label: "Summary", icon: <FaChartBar className="text-[12px] text-indigo-500" /> },
  { id: "detail", label: "Orders & Visits", icon: <FaListAlt className="text-[12px] text-emerald-500" /> },
];

const RESULT: Record<string, { label: string; cls: string }> = {
  order: { label: "Order", cls: "bg-green-100 text-green-800" },
  noorder: { label: "No order", cls: "bg-amber-100 text-amber-800" },
  missed: { label: "Missed", cls: "bg-red-100 text-red-700" },
  pending: { label: "Pending", cls: "bg-slate-100 text-slate-600" },
  partyorder: { label: "Party order", cls: "bg-sky-100 text-sky-800" },
};

const RESULT_FILTERS = [
  { value: "visits", label: "Orders & no-order visits" },
  { value: "order", label: "Orders only" },
  { value: "phone", label: "Phone orders" },
  { value: "noorder", label: "No order" },
  { value: "missed", label: "Missed" },
  { value: "pending", label: "Pending today" },
  { value: "partyorder", label: "Party's own orders (not in sales)" },
  { value: "all", label: "Everything" },
];

const inr = (n: any) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });
const n2 = (n: any) => Number(n || 0).toFixed(2);
const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const dayLabel = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;

/** Where the order / call was made; text is what exports carry. */
const placeText = (e: any) => {
  switch (e.location) {
    case "atshop": return `At shop (${km(e.distanceM)})`;
    case "away": return `Away from shop (${km(e.distanceM)})`;
    case "phone": return "Phone order";
    case "noshop": return "Shop location not saved";
    case "nogps": return "No GPS";
    default: return "—";
  }
};
const PLACE_CLS: Record<string, string> = {
  atshop: "text-green-700", away: "text-red-600 font-semibold", phone: "text-sky-700", noshop: "text-amber-700", nogps: "text-slate-400",
};

const Tile: React.FC<{ label: string; value: string; sub?: string; tone?: string }> = ({ label, value, sub, tone }) => (
  <div className="rounded-md border border-slate-200 bg-white px-3 py-2 min-w-0">
    <div className="text-[11px] text-slate-500 truncate">{label}</div>
    <div className={`text-[17px] font-semibold leading-tight truncate ${tone || "text-slate-800"}`}>{value}</div>
    <div className="text-[11px] text-slate-400 truncate h-4">{sub || " "}</div>
  </div>
);

const Progress: React.FC<{ pct: number }> = ({ pct }) => {
  const color = pct >= 100 ? "#16a34a" : pct >= 60 ? "#4f46e5" : pct >= 30 ? "#f59e0b" : "#dc2626";
  return (
    <div className="flex items-center gap-2 min-w-[120px]">
      <div className="flex-1 h-1.5 rounded bg-slate-200 overflow-hidden">
        <div style={{ width: `${Math.max(0, Math.min(pct, 100))}%`, background: color }} className="h-1.5" />
      </div>
      <span className="text-[12px] font-semibold w-10 text-right">{pct.toFixed(0)}%</span>
    </div>
  );
};

const SalesmanFieldReport: React.FC = () => {
  const [tab, setTab] = useState("summary");
  const [view, setView] = useState<"order" | "product">("order");
  const [mapOpen, setMapOpen] = useState(false);
  const [mapSel, setMapSel] = useState({ date: todayYMD(), salesmanid: "" });
  const { type, admin, branch, staff } = useAppSelector((s: any) => s.auth);
  const adminId = type === "admin" ? admin?.id : type === "branch" ? branch?.admin?.id : staff?.admin?.id;

  const { data: staffData } = useStaffQuery();
  const salesmen = [...(staffData?.getStaffAccounts || [])].filter((s: any) => s.role?.toLowerCase() === "salesman");

  const blank = { fromDate: todayYMD().slice(0, 8) + "01", toDate: todayYMD(), salesmanid: "" };
  const [draft, setDraft] = useState(blank);
  const [applied, setApplied] = useState(blank);
  // Party / product / result narrow what is already loaded, so they apply at once.
  const [partyid, setPartyid] = useState("");
  const [category, setCategory] = useState("");
  const [productid, setProductid] = useState("");
  const [unit, setUnit] = useState("");
  const [groupBy, setGroupBy] = useState<"product" | "category" | "unit">("product");
  const [result, setResult] = useState("visits");

  const { data: live, previousData, loading } = useQuery(GET_SALESMAN_REPORT, {
    variables: { dateFrom: applied.fromDate, dateTo: applied.toDate, salesmanid: applied.salesmanid || undefined },
    skip: !adminId || !applied.fromDate || !applied.toDate,
    fetchPolicy: "cache-and-network",
  });
  const rep: any = (live ?? previousData)?.getSalesmanReport;
  const rows: any[] = rep?.rows || [];
  const entries: any[] = rep?.entries || [];
  const lines: any[] = rep?.lines || [];
  const daily: any[] = rep?.daily || [];

  const totals = useMemo(() => {
    const t: any = { orders: 0, orderValue: 0, netSales: 0, collections: 0, visitsDone: 0, plannedVisits: 0, target: 0, phone: 0, away: 0, atShop: 0, noOrder: 0, missed: 0, km: 0, partyOrders: 0, partyValue: 0 };
    rows.forEach((r) => {
      t.orders += r.orders; t.orderValue += r.orderValue; t.netSales += r.netSales; t.collections += r.collections;
      t.visitsDone += r.visitsDone; t.plannedVisits += r.plannedVisits; t.target += r.target;
      t.phone += r.phoneOrders; t.away += r.awayOrders; t.atShop += r.atShopOrders; t.noOrder += r.noOrder; t.missed += r.missed; t.km += r.km || 0; t.partyOrders += r.partyOrders || 0; t.partyValue += r.partyOrderValue || 0;
    });
    t.targetPct = t.target ? (t.netSales / t.target) * 100 : 0;
    return t;
  }, [rows]);

  const salesmanLabel = useMemo(() => {
    const m = new Map<string, string>(rows.map((r) => [r.salesmanid, partyLabel({ name: r.salesmanname, mobile: r.mobile })]));
    return (id: string, name: string) => m.get(id) || name;
  }, [rows]);
  const unitOf = (l: any) => l.unitname || l.baseunitname || "";
  const lineFilterOn = !!(category || productid || unit);
  const lineMatch = useMemo(() => (l: any) =>
    (!partyid || l.partyid === partyid) && (!category || (l.categoryname || "Uncategorised") === category) &&
    (!productid || l.productid === productid) && (!unit || unitOf(l) === unit), [partyid, category, productid, unit]);
  // Each order's final amount is shared over its lines, so product totals equal the order value.
  const lineValue = useMemo(() => {
    const orderAmt = new Map<string, number>(entries.filter((e) => e.orderid).map((e) => [e.orderid, e.amount]));
    const base = new Map<string, number>();
    lines.forEach((l) => base.set(l.orderid, (base.get(l.orderid) || 0) + (l.amount || 0)));
    return (l: any) => {
      const b = base.get(l.orderid) || 0;
      return b ? ((orderAmt.get(l.orderid) ?? b) * (l.amount || 0)) / b : 0;
    };
  }, [entries, lines]);
  // Lines of each order that pass the category / product / unit filter.
  const linesOf = useMemo(() => {
    const m = new Map<string, any[]>();
    lines.filter(lineMatch).forEach((l) => m.set(l.orderid, [...(m.get(l.orderid) || []), l]));
    return m;
  }, [lines, lineMatch]);
  const lineText = (l: any) => `${l.productname}${l.variantname ? ` (${l.variantname})` : ""} × ${+Number(l.qty).toFixed(2)} ${unitOf(l)}`.trim();

  // ── Summary ──
  const summaryRows = useMemo(() => [...rows].sort((a, b) => b.netSales - a.netSales).map((r) => ({
    ...r,
    salesman: partyLabel({ name: r.salesmanname, mobile: r.mobile }),
    visits: `${r.visitsDone} / ${r.plannedVisits}`,
    orderValueF: n2(r.orderValue), returnsF: n2(r.returns), netSalesF: n2(r.netSales), collectionsF: n2(r.collections), targetF: n2(r.target),
    achieved: `${r.targetPct.toFixed(0)}%`,
    kmF: n2(r.km),
    partyOwn: r.partyOrders ? `${r.partyOrders} · ₹${n2(r.partyOrderValue)}` : "—",
    where: [r.atShopOrders && `${r.atShopOrders} at shop`, r.awayOrders && `${r.awayOrders} away`, r.phoneOrders && `${r.phoneOrders} phone`].filter(Boolean).join(" · ") || "—",
  })), [rows]);

  const openSalesman = (id: string) => {
    const d = { ...applied, salesmanid: id };
    setDraft(d); setApplied(d); setResult("visits"); setTab("detail");
  };

  const summaryColumns: ReportColumn[] = [
    { label: "Salesman", key: "salesman", render: (r: any) => (
      <button type="button" className="text-left leading-tight" onClick={() => openSalesman(r.salesmanid)}>
        <div className="font-medium text-indigo-600 hover:underline">{r.salesmanname}</div>
        {!!r.mobile && <div className="text-[11px] text-slate-500">{r.mobile}</div>}
      </button>
    ) },
    { label: "Working Days", key: "workingDays", numeric: true },
    { label: "Distance (KM)", key: "kmF", numeric: true },
    { label: "Visits (Done / Planned)", key: "visits" },
    { label: "Orders", key: "orders", numeric: true },
    { label: "Order Value (₹)", key: "orderValueF", numeric: true },
    { label: "Returns (₹)", key: "returnsF", numeric: true },
    { label: "Net Sales (₹)", key: "netSalesF", numeric: true },
    { label: "Collection (₹)", key: "collectionsF", numeric: true },
    { label: "Target (₹)", key: "targetF", numeric: true },
    { label: "Achieved", key: "achieved", render: (r: any) => <Progress pct={r.targetPct} /> },
    { label: "Order Location", key: "where" },
    { label: "Party's Own Orders", key: "partyOwn" },
  ];

  const trendData = useMemo(() => ({
    labels: daily.map((d) => dayLabel(d.date)),
    datasets: [
      { type: "bar" as const, label: "Order value (₹)", data: daily.map((d) => d.orderValue), backgroundColor: "rgba(79, 70, 229, 0.75)", borderRadius: 3, order: 2 },
      { type: "line" as const, label: "Collection (₹)", data: daily.map((d) => d.collections), borderColor: "#10b981", backgroundColor: "rgba(16, 185, 129, 0.15)", fill: true, tension: 0.3, pointRadius: 2, order: 1 },
      { type: "line" as const, label: "Daily target (₹)", data: daily.map((d) => d.target), borderColor: "#f59e0b", borderDash: [5, 4], pointRadius: 0, fill: false, order: 0 },
    ],
  }), [daily]);
  const trendOptions: any = {
    responsive: true, maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: { legend: { position: "top", labels: { font: { size: 11 }, boxWidth: 12 } },
      tooltip: { callbacks: { label: (c: any) => `${c.dataset.label}: ${inr(c.parsed.y)}` } } },
    scales: { y: { beginAtZero: true, ticks: { font: { size: 10 }, callback: (v: any) => inr(v) } }, x: { ticks: { font: { size: 10 } } } },
  };
  const visitData = {
    labels: ["Order", "No order", "Missed"],
    datasets: [{ data: [rows.reduce((a, r) => a + r.productive, 0), totals.noOrder, totals.missed], backgroundColor: ["#16a34a", "#f59e0b", "#dc2626"], borderWidth: 0 }],
  };
  const placeData = {
    labels: ["At shop", "Away from shop", "Phone order", "No GPS"],
    datasets: [{ data: [totals.atShop, totals.away, totals.phone, Math.max(0, totals.orders - totals.atShop - totals.away - totals.phone)], backgroundColor: ["#16a34a", "#dc2626", "#0ea5e9", "#cbd5e1"], borderWidth: 0 }],
  };
  const ringOptions: any = { responsive: true, maintainAspectRatio: false, cutout: "68%", plugins: { legend: { position: "right", labels: { font: { size: 11 }, boxWidth: 12 } } } };

  // ── Orders & Visits ──
  const detailRows = useMemo(() => entries
    .filter((e) => !partyid || e.partyid === partyid)
    .filter((e) => !lineFilterOn || (e.orderid && linesOf.has(e.orderid)))
    .filter((e) => result === "all" ? true
      : result === "visits" ? e.result === "order" || e.result === "noorder"
      : result === "phone" ? e.location === "phone"
      : e.result === result)
    .map((e) => {
      const ls = e.orderid ? linesOf.get(e.orderid) || [] : [];
      // With a category / product / unit filter the amount is only those lines' share of the order.
      const amount = lineFilterOn ? ls.reduce((t, l) => t + lineValue(l), 0) : e.amount;
      return {
        ...e,
        when: `${formatDateDMY(e.date)}${e.time ? " " + new Date(e.time).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}`,
        salesman: salesmanLabel(e.salesmanid, e.salesmanname),
        party: partyLabel({ name: e.partyname, mobile: e.partymobile, city: e.partycity }),
        products: ls.map(lineText),
        route: e.routename || "—",
        resultLabel: RESULT[e.result]?.label + (e.reason ? ` (${e.reason})` : ""),
        order: e.orderNo || "—",
        amountF: e.result === "order" || e.result === "partyorder" ? n2(amount) : "",
        place: placeText(e),
      };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [entries, partyid, lineFilterOn, linesOf, lineValue, result, salesmanLabel]);

  const detailColumns: ReportColumn[] = [
    { label: "Date & Time", key: "when" },
    { label: "Salesman", key: "salesman" },
    { label: "Party", key: "party" },
    { label: "Route", key: "route" },
    { label: "Result", key: "resultLabel", render: (r: any) => (
      <span className={`px-2 py-0.5 rounded text-[12px] font-semibold ${RESULT[r.result]?.cls || ""}`} title={r.reason || ""}>{RESULT[r.result]?.label}</span>
    ) },
    { label: "Order No", key: "order" },
    { label: "Products (Qty Unit)", key: "products" },
    { label: "Amount (₹)", key: "amountF", numeric: true },
    { label: "Order Location", key: "place", render: (r: any) => (
      <span className={`text-[12px] ${PLACE_CLS[r.location] || "text-slate-400"}`}>
        {r.place}
        {r.latitude != null && r.longitude != null && (
          <a className="ml-1.5 text-indigo-600 hover:underline" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`}>Map</a>
        )}
      </span>
    ) },
  ];

  // Qty per sold unit ("4 Box, 6 Pkt"); different units are never added together.
  const qtyText = (byUnit: Map<string, number>) => Array.from(byUnit, ([u, q]) => `${+q.toFixed(2)} ${u}`.trim()).join(", ");
  const productRows = useMemo(() => {
    const keyOf = (l: any) => groupBy === "product" ? l.productid : groupBy === "category" ? l.categoryname || "Uncategorised" : unitOf(l) || "—";
    const m = new Map<string, any>();
    lines.filter(lineMatch).forEach((l) => {
      const k = keyOf(l);
      const x = m.get(k) || { name: groupBy === "product" ? l.productname : k, category: l.categoryname || "Uncategorised", base: l.baseunitname || "",
        baseQty: 0, byUnit: new Map<string, number>(), value: 0, orders: new Set(), parties: new Set(), products: new Set() };
      x.byUnit.set(unitOf(l), (x.byUnit.get(unitOf(l)) || 0) + (Number(l.qty) || 0));
      x.baseQty += Number(l.baseqty ?? l.qty) || 0;
      x.value += lineValue(l);
      x.orders.add(l.orderid); x.products.add(l.productid); if (l.partyid) x.parties.add(l.partyid);
      m.set(k, x);
    });
    const all = Array.from(m.values());
    const total = all.reduce((t, x) => t + x.value, 0) || 1;
    return all.sort((a, b) => b.value - a.value).map((x, i) => ({
      rank: i + 1, name: x.name, category: x.category, products: x.products.size, qty: qtyText(x.byUnit),
      baseQty: `${+x.baseQty.toFixed(2)} ${x.base}`.trim(),
      orders: x.orders.size, parties: x.parties.size, valueF: n2(x.value), share: `${((x.value / total) * 100).toFixed(1)}%`,
    }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, lineMatch, lineValue, groupBy]);
  const productColumns: ReportColumn[] = [
    { label: "Rank", key: "rank" },
    { label: groupBy === "product" ? "Product" : groupBy === "category" ? "Category" : "Unit", key: "name" },
    ...(groupBy === "product" ? [{ label: "Category", key: "category" }] : [{ label: "Products", key: "products", numeric: true }]),
    { label: "Qty Sold (by Unit)", key: "qty" },
    ...(groupBy === "product" ? [{ label: "Total in Base Unit", key: "baseQty" }] : []),
    { label: "Orders", key: "orders", numeric: true },
    { label: "Parties", key: "parties", numeric: true },
    { label: "Value (₹)", key: "valueF", numeric: true },
    { label: "Share", key: "share" },
  ];

  const partyOptions = useMemo(() => {
    const m = new Map<string, string>();
    entries.forEach((e) => e.partyid && m.set(e.partyid, partyLabel({ name: e.partyname, mobile: e.partymobile, city: e.partycity })));
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [entries]);
  const productOptions = useMemo(() => {
    const m = new Map<string, string>();
    lines.filter((l) => !category || (l.categoryname || "Uncategorised") === category).forEach((l) => m.set(l.productid, l.productname));
    return Array.from(m, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
  }, [lines, category]);
  const listOf = (vals: string[]) => Array.from(new Set(vals.filter(Boolean))).sort().map((v) => ({ value: v, label: v }));
  const categoryOptions = useMemo(() => listOf(lines.map((l) => l.categoryname || "Uncategorised")), [lines]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const unitOptions = useMemo(() => listOf(lines.filter((l) => !productid || l.productid === productid).map(unitOf)), [lines, productid]);

  // ── Map: everyone's current location, or one salesman's full route and KM for a day ──
  const locFilter = { adminid: adminId, role: "salesman", staffid: mapSel.salesmanid || undefined, dateFrom: mapSel.date, dateTo: mapSel.date };
  const { data: locData } = useQuery(GET_LATEST_LOCATIONS, { variables: { filter: locFilter }, skip: !mapOpen || !adminId, fetchPolicy: "cache-and-network" });
  const { data: trailData } = useQuery(GET_LOCATION_PINGS, { variables: { filter: locFilter }, skip: !mapOpen || !adminId || !mapSel.salesmanid, fetchPolicy: "cache-and-network" });
  const { data: travelData } = useQuery(GET_TRAVEL_SUMMARY, { variables: { filter: locFilter }, skip: !mapOpen || !adminId, fetchPolicy: "cache-and-network" });
  const travel: any[] = (travelData as any)?.getTravelSummary || [];
  const trip = mapSel.salesmanid ? travel.find((t) => t.staffid === mapSel.salesmanid) : null;
  const openMap = () => { setMapSel({ date: applied.toDate, salesmanid: applied.salesmanid }); setMapOpen(true); };

  const [tf, setTf] = useState<{ [k: string]: any }>({});
  const [taf, setTaf] = useState<{ [k: string]: any }>({});
  const tableProps = { filters: tf, setFilters: setTf, appliedFilters: taf, setAppliedFilters: setTaf, showExport: true, showCsv: true, showPdf: true, moduleId: "reports.salesmanfield" };
  const salesmanName = salesmen.find((s: any) => s.id === applied.salesmanid)?.name;
  const period = `${formatDateDMY(applied.fromDate)} to ${formatDateDMY(applied.toDate)}${salesmanName ? ` · ${salesmanName}` : ""}`;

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
            <label className="text-[12px] font-medium text-slate-600">Salesman
              <FormField label="" name="salesman" type="select" searchable placeholder="All salesmen" value={draft.salesmanid}
                options={salesmen.map((s: any) => ({ value: s.id, label: s.name }))} onChange={(e: any) => setDraft({ ...draft, salesmanid: e.target.value || "" })} />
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
                onClick={() => { setDraft(blank); setApplied(blank); setPartyid(""); setCategory(""); setProductid(""); setUnit(""); setResult("visits"); }}>Reset</button>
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
          <Tile label="Orders" value={String(totals.orders)} sub={[totals.phone && `${totals.phone} by phone`, totals.partyOrders && `+${totals.partyOrders} by party ${inr(totals.partyValue)}`].filter(Boolean).join(" · ") || "Booked by salesmen"} />
          <Tile label="Order Value" value={inr(totals.orderValue)} tone="text-indigo-700" sub="With GST" />
          <Tile label="Net Sales" value={inr(totals.netSales)} sub="After returns" />
          <Tile label="Collection" value={inr(totals.collections)} tone="text-emerald-700" sub="Received" />
          <Tile label="Visits" value={`${totals.visitsDone} / ${totals.plannedVisits}`} sub={`${totals.missed} missed on working days`} />
          <Tile label="Distance" value={`${totals.km.toFixed(1)} km`} sub="Travelled (GPS)" />
          <Tile label="Target Achieved" value={`${totals.targetPct.toFixed(0)}%`} tone={totals.targetPct >= 100 ? "text-green-700" : "text-slate-800"} sub={`of ${inr(totals.target)}`} />
        </div>

        {tab === "summary" && (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
              <div className="lg:col-span-2 rounded-md border border-slate-200 bg-white p-3">
                <div className="text-[13px] font-semibold text-slate-800">Daily order value vs collection</div>
                <div className="text-[11px] text-slate-500 mb-2">Bars: orders booked · Green: money received · Dashed: target per day</div>
                <div className="h-64"><Chart type="bar" data={trendData as any} options={trendOptions} /></div>
              </div>
              <div className="grid grid-rows-2 gap-3">
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[13px] font-semibold text-slate-800 mb-1">Visit result</div>
                  <div className="h-24"><Doughnut data={visitData} options={ringOptions} /></div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white p-3">
                  <div className="text-[13px] font-semibold text-slate-800 mb-1">Where orders were taken</div>
                  <div className="h-24"><Doughnut data={placeData} options={ringOptions} /></div>
                </div>
              </div>
            </div>
            <ReportTable title="Salesman Summary" columns={summaryColumns} data={summaryRows} isLoading={loading && !rep}
              exportFileName="SalesmanSummary" pdfSubtitle={[period]} showTotals {...tableProps} />
            <p className="text-[11px] text-slate-500 mt-2">
              Working days come from attendance or field activity; missed visits count only on those days. Party's own orders (party app, website or office) are shown apart and are not in the salesman's sales or target. Target is the monthly target for the days in the range. Click a salesman to see his orders and visits.
            </p>
          </>
        )}

        {tab === "detail" && (
          <>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <div className="inline-flex rounded-md border border-slate-300 overflow-hidden">
                {[{ k: "order", l: "Order-wise" }, { k: "product", l: "Product-wise" }].map((v) => (
                  <button key={v.k} type="button" onClick={() => setView(v.k as any)}
                    className={`h-8 px-3 text-[13px] font-medium ${view === v.k ? "bg-indigo-600 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}>{v.l}</button>
                ))}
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
              {view === "order" && (
                <div className="min-w-[220px]">
                  <FormField label="" name="result" type="select" searchable value={result} options={RESULT_FILTERS}
                    onChange={(e: any) => setResult(e.target.value || "visits")} />
                </div>
              )}
            </div>
            {view === "order" ? (
              <ReportTable key={`o|${result}|${partyid}|${category}|${productid}|${unit}`} title="Orders & Visits" columns={detailColumns} data={detailRows}
                isLoading={loading && !rep} exportFileName="SalesmanOrdersVisits" pdfSubtitle={[period]} showTotals {...tableProps} />
            ) : (
              <ReportTable key={`p|${groupBy}|${partyid}|${category}|${productid}|${unit}`} title={groupBy === "product" ? "Product-wise Sales" : groupBy === "category" ? "Category-wise Sales" : "Unit-wise Sales"} columns={productColumns} data={productRows}
                isLoading={loading && !rep} exportFileName="SalesmanProductSales" pdfSubtitle={[period]} showTotals {...tableProps} />
            )}
          </>
        )}

        <Modal isOpen={mapOpen} onClose={() => setMapOpen(false)} title={mapSel.salesmanid ? "Salesman Route" : "Current Location of Salesmen"} size="xl">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end mb-2">
            <label className="text-[12px] font-medium text-slate-600">Date
              <input type="date" className={inputCls} value={mapSel.date} onChange={(e) => setMapSel({ ...mapSel, date: e.target.value })} />
            </label>
            <label className="text-[12px] font-medium text-slate-600 sm:col-span-2">Salesman
              <FormField label="" name="mapSalesman" type="select" searchable placeholder="All salesmen (current location)" value={mapSel.salesmanid}
                options={salesmen.map((s: any) => ({ value: s.id, label: s.name }))} onChange={(e: any) => setMapSel({ ...mapSel, salesmanid: e.target.value || "" })} />
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            {mapSel.salesmanid ? (
              <>
                <Tile label="Distance" value={`${(trip?.km ?? 0).toFixed(2)} km`} sub="Whole day" />
                <Tile label="Started" value={trip?.firstAt ? formatDateTimeDMY(trip.firstAt) : "—"} sub="First location" />
                <Tile label="Last Seen" value={trip?.lastAt ? formatDateTimeDMY(trip.lastAt) : "—"} sub="Current location" />
                <Tile label="GPS Points" value={String(trip?.points ?? 0)} />
              </>
            ) : (
              <>
                <Tile label="Salesmen on Map" value={String(((locData as any)?.getLatestLocations || []).length)} />
                <Tile label="Total Distance" value={`${travel.reduce((a, t) => a + (t.km || 0), 0).toFixed(2)} km`} sub="All salesmen, this day" />
              </>
            )}
          </div>
          <LiveTrackingMap latest={(locData as any)?.getLatestLocations || []} trail={mapSel.salesmanid ? (trailData as any)?.getLocationPings || [] : []} height={440} />
          {!mapSel.salesmanid && travel.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-slate-600">
              {travel.map((t) => (
                <button key={t.staffid} type="button" className="hover:text-indigo-600" onClick={() => setMapSel({ ...mapSel, salesmanid: t.staffid })}>
                  {t.staffname}: <b>{Number(t.km || 0).toFixed(2)} km</b>
                </button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-500 mt-2">Green pin = start of the day, blue = current location, line = route taken. GPS is recorded only while the salesman is punched in with the app open.</p>
        </Modal>
      </div>
    </HomeLayout>
  );
};

export default SalesmanFieldReport;
