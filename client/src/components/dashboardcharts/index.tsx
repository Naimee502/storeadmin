import React, { useState, useEffect } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
  Title,
} from "chart.js";
import { Bar, Doughnut } from "react-chartjs-2";
import { FaChartLine, FaChartBar, FaClipboardCheck, FaUserClock } from "react-icons/fa";
import { useNavigate } from "react-router";
import { useAppSelector } from "../../redux/hooks";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";

import MonthlySalesChart from "./monthlysaleschart";
import RevenueAndSalesChart from "./revenuevssaleschart";
import StockInOutDoughnutChart from "./stockinoutdoughnutchart";
import ProfitLossChart from "./profilevslosschart";
import ItemProfitChart from "./itemprofitchart";
import PurchaseTrendChart from "./purchasetrendchart";
import DailySalesChart from "./dailysaleschart";
import TargetVsSalesChart from "./targetsvssaleschart";
import CategoryWiseSalesChart from "./categorywisesaleschart";
import SalesmenWiseSalesChart from "./salesmenwisesaleschart";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
  Title
);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11" → "Nov 2026" */
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1] || ""} ${ym.slice(0, 4)}`;

/** "2026-11-20" → "20 Nov"; read from the text so the day never shifts by time zone. */
export const dayLabel = (ymd: string) => `${ymd.slice(8, 10)} ${MONTHS[Number(ymd.slice(5, 7)) - 1] || ""}`;

export const allZero = (values: number[]) => !values.some((v) => Number(v) !== 0);

export const money = (n: any) => `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

export const ChartCard: React.FC<{
  title: string;
  /** Report that lists the figures behind this chart. */
  link?: string;
  subtitle?: string;
  right?: React.ReactNode;
  empty?: boolean;
  loading?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, link, subtitle, right, empty, loading, footer, children }) => {
  const navigate = useNavigate();
  return (
  <div
    onClick={link ? () => navigate(link) : undefined}
    title={link ? "Open report" : undefined}
    className={`rounded-md border border-slate-200 bg-white p-3 font-sans flex flex-col justify-between h-64 sm:h-72 ${link ? "cursor-pointer transition-colors hover:border-indigo-400" : ""}`}
  >
    <div>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[12px] font-semibold text-slate-900 truncate">{title}</h3>
        {right}
      </div>
      {subtitle && <p className="text-[10.5px] text-slate-500 mb-1">{subtitle}</p>}
    </div>
    <div className="flex-1 relative min-h-[120px]">
      {loading || empty ? (
        <div className="absolute inset-0 flex items-center justify-center text-[12px] text-slate-400">
          {loading ? "Loading…" : "No data for this period"}
        </div>
      ) : (
        children
      )}
    </div>
    {footer}
  </div>
  );
};

export interface DashboardChartsProps {
  summary?: any;
  loading?: boolean;
}

const DashboardCharts: React.FC<DashboardChartsProps> = ({ summary, loading }) => {
  const [activeTab, setActiveTab] = useState<string>("core");

  const fullState = useAppSelector((state: any) => state);
  const isAllowed = (moduleId: string) => selectIsModuleAllowed(fullState, moduleId);

  const waiting = !!loading && !summary;
  const s = summary || {};
  const months: any[] = s.months ?? [];
  // Report for the same period, when this login may open it.
  const reportUrl = (module: string, path: string, tab: string) =>
    isAllowed(module) && s.from && s.to ? `${path}?${new URLSearchParams({ tab, from: s.from, to: s.to }).toString()}` : undefined;
  const salesLink = reportUrl("reports.sales", "/reports/sales", "Sales Invoice");
  const days: any[] = s.days ?? [];
  const monthLabels = months.map((m) => monthLabel(m.month));

  // Tab 3: Orders & Returns

  const soPending = s.salesOrders?.pending ?? 0;
  const soConverted = s.salesOrders?.converted ?? 0;
  const poPending = s.purchaseOrders?.pending ?? 0;
  const poConverted = s.purchaseOrders?.converted ?? 0;

  const orderFunnelData = {
    labels: ["Sales Orders", "Purchase Orders"],
    datasets: [
      {
        label: "Pending Fulfillment",
        data: [soPending, poPending],
        backgroundColor: "#f59e0b",
        borderColor: "#d97706",
        borderWidth: 1,
      },
      {
        label: "Converted / Invoiced",
        data: [soConverted, poConverted],
        backgroundColor: "#10b981",
        borderColor: "#059669",
        borderWidth: 1,
      },
    ],
  };

  const orderOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const, labels: { font: { size: 10 } } },
    },
    scales: {
      y: { beginAtZero: true, ticks: { font: { size: 10 }, precision: 0 } },
      x: { grid: { display: false }, ticks: { font: { size: 10 } } },
    },
  };

  const soReturnVal = s.salesReturns?.amount ?? 0;
  const poReturnVal = s.purchaseReturns?.amount ?? 0;

  const returnsValuationData = {
    labels: ["Credit Notes", "Debit Notes"],
    datasets: [
      {
        data: [soReturnVal, poReturnVal],
        backgroundColor: ["#ef4444", "#3b82f6"],
        borderColor: ["#dc2626", "#2563eb"],
        borderWidth: 1,
      },
    ],
  };

  const returnValuationOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom" as const, labels: { boxWidth: 12, font: { size: 10 } } },
      tooltip: { callbacks: { label: (c: any) => `${c.label}: ${money(c.parsed)}` } },
    },
  };

  const salesReturnSeries = months.map((m) => m.salesReturns);
  const purchaseReturnSeries = months.map((m) => m.purchaseReturns);

  const monthlySRData = {
    labels: monthLabels,
    datasets: [
      {
        label: "Sales Returns (₹)",
        data: salesReturnSeries,
        backgroundColor: "rgba(239, 68, 68, 0.8)",
        borderColor: "#ef4444",
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  const monthlyPRData = {
    labels: monthLabels,
    datasets: [
      {
        label: "Purchase Returns (₹)",
        data: purchaseReturnSeries,
        backgroundColor: "rgba(59, 130, 246, 0.8)",
        borderColor: "#3b82f6",
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  const trendOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" as const, labels: { font: { size: 10 } } },
    },
    scales: {
      y: { beginAtZero: true, ticks: { font: { size: 10 } } },
      x: { ticks: { font: { size: 10 } } },
    },
  };

  // Tab 4: HR & Attendance

  const present = s.attendance?.present ?? 0;
  const absent = s.attendance?.absent ?? 0;
  const halfDay = s.attendance?.halfDay ?? 0;
  const leave = s.attendance?.leave ?? 0;
  const late = s.attendance?.late ?? 0;

  const attendanceChartData = {
    labels: ["Present", "Absent", "Half Day", "On Leave"],
    datasets: [
      {
        data: [present, absent, halfDay, leave],
        backgroundColor: ["#10b981", "#ef4444", "#f59e0b", "#3b82f6"],
        borderWidth: 1,
      },
    ],
  };

  const activeStaffCount = s.staffActive ?? 0;
  const inactiveStaffCount = s.staffInactive ?? 0;

  const staffStatusData = {
    labels: ["Active Roster", "Inactive Accounts"],
    datasets: [
      {
        data: [activeStaffCount, inactiveStaffCount],
        backgroundColor: ["#6366f1", "#94a3b8"],
        borderColor: ["#4f46e5", "#64748b"],
        borderWidth: 1,
      },
    ],
  };

  const approvedLeaves = s.leaves?.approved ?? 0;
  const pendingLeaves = s.leaves?.pendingInRange ?? 0;
  const rejectedLeaves = s.leaves?.rejected ?? 0;

  const leaveBreakdownData = {
    labels: ["Approved", "Pending", "Rejected"],
    datasets: [
      {
        label: "Leave Applications",
        data: [approvedLeaves, pendingLeaves, rejectedLeaves],
        backgroundColor: ["#10b981", "#f59e0b", "#ef4444"],
        borderWidth: 1,
      },
    ],
  };

  const onTime = Math.max(present + halfDay - late, 0);
  const punctualityData = {
    labels: ["On Time", "Late Arrival"],
    datasets: [
      {
        data: [onTime, late],
        backgroundColor: ["#10b981", "#f59e0b"],
        borderWidth: 1,
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "bottom" as const, labels: { boxWidth: 12, font: { size: 10 } } },
    },
  };

  const countOptions = {
    ...trendOptions,
    scales: { ...trendOptions.scales, y: { beginAtZero: true, ticks: { font: { size: 10 }, precision: 0 } } },
  };

  const rawTabs = [
    { id: "core", label: "Core Financial Analytics", icon: <FaChartLine className="text-emerald-500" />, check: () => isAllowed("salesinvoice") || isAllowed("purchaseinvoice") || isAllowed("transactions") },
    { id: "sales", label: "Sales & Target Performance", icon: <FaChartBar className="text-blue-500" />, check: () => isAllowed("salesinvoice") || isAllowed("salesorder") },
    { id: "orders", label: "Order & Returns Valuation", icon: <FaClipboardCheck className="text-amber-500" />, check: () => isAllowed("salesorder") || isAllowed("purchaseorder") || isAllowed("salesreturn") || isAllowed("purchasereturn") },
    { id: "attendance", label: "Staff Attendance Breakdown", icon: <FaUserClock className="text-purple-500" />, check: () => isAllowed("attendance") || isAllowed("staffaccounts") },
  ];

  const allowedTabs = rawTabs.filter((t) => t.check());

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((t) => t.id === activeTab)) {
      setActiveTab(allowedTabs[0].id);
    }
  }, [fullState, activeTab]);

  if (allowedTabs.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 font-sans">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-slate-200 pb-2 mb-2">
        <div className="min-w-0 lg:flex-1">
          <h2 className="text-[13px] font-semibold text-slate-900">Comprehensive Module Analytics</h2>
          <p className="truncate text-[11px] text-slate-500">Interactive charts covering financial ledgers, inventory movement, orders, and staff</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1 lg:flex-nowrap">
          {allowedTabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[12px] font-medium transition-colors ${
                activeTab === t.id
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className="text-[11px]">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        {activeTab === "core" && (
          // Four charts in view; the rest scroll sideways.
          <div className="grid grid-flow-col auto-cols-[100%] md:auto-cols-[calc((100%_-_0.5rem)/2)] lg:auto-cols-[calc((100%_-_1.5rem)/4)] gap-2 items-stretch overflow-x-auto snap-x pb-1 [&>*]:snap-start">
            <MonthlySalesChart months={months} loading={waiting} link={salesLink} />
            <RevenueAndSalesChart days={days} loading={waiting} link={salesLink} />
            <StockInOutDoughnutChart
              purchasedIn={s.purchasedIn ?? 0}
              soldOut={s.soldOut ?? 0}
              transferredOut={s.transferredOut ?? 0}
              currentStock={s.currentStock ?? 0}
              loading={waiting}
              link={reportUrl("reports.stock", "/reports/stock", "Stock Ledger")}
            />
            <ProfitLossChart months={months} profit={s.profit ?? 0} costMissing={s.costMissing ?? 0} loading={waiting}
              link={reportUrl("reports.accounting", "/reports/accounting", "Profit & Loss")} />
            <ItemProfitChart months={months} profit={s.itemProfit ?? 0} loading={waiting}
              link={reportUrl("reports.accounting", "/reports/accounting", "Product Profit")} />
            <PurchaseTrendChart months={months} loading={waiting}
              link={reportUrl("reports.purchase", "/reports/purchase", "Purchase Invoice")} />
          </div>
        )}

        {activeTab === "sales" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 items-stretch">
            <DailySalesChart days={days} loading={waiting} link={salesLink} />
            <TargetVsSalesChart months={months} monthlyTarget={s.monthlyTarget ?? 0} loading={waiting} link={salesLink} />
            <CategoryWiseSalesChart categories={s.categories ?? []} loading={waiting} />
            <SalesmenWiseSalesChart salesmen={s.salesmen ?? []} loading={waiting} />
          </div>
        )}

        {activeTab === "orders" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 items-stretch">
            <ChartCard title="Order Conversion" subtitle="Orders dated in the period" loading={waiting} empty={allZero([soPending, soConverted, poPending, poConverted])}>
              <Bar data={orderFunnelData} options={orderOptions} />
            </ChartCard>
            <ChartCard title="Return Shipments Share" subtitle="Credit notes vs Debit notes value" loading={waiting} empty={allZero([soReturnVal, poReturnVal])}>
              <Doughnut data={returnsValuationData} options={returnValuationOptions} />
            </ChartCard>
            <ChartCard title="Sales Returns Trend" subtitle="Monthly customer credit note value" loading={waiting} empty={allZero(salesReturnSeries)}>
              <Bar data={monthlySRData} options={trendOptions} />
            </ChartCard>
            <ChartCard title="Purchase Returns Trend" subtitle="Monthly supplier debit note value" loading={waiting} empty={allZero(purchaseReturnSeries)}>
              <Bar data={monthlyPRData} options={trendOptions} />
            </ChartCard>
          </div>
        )}

        {activeTab === "attendance" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 items-stretch">
            <ChartCard title="Today's Attendance" subtitle="Staff presence marked today" loading={waiting} empty={allZero([present, absent, halfDay, leave])}>
              <Doughnut data={attendanceChartData} options={doughnutOptions} />
            </ChartCard>
            <ChartCard title="Staff Roster Status" subtitle="Active vs inactive personnel accounts" loading={waiting} empty={allZero([activeStaffCount, inactiveStaffCount])}>
              <Doughnut data={staffStatusData} options={doughnutOptions} />
            </ChartCard>
            <ChartCard title="Leave Applications" subtitle="Leaves starting in the period" loading={waiting} empty={allZero([approvedLeaves, pendingLeaves, rejectedLeaves])}>
              <Bar data={leaveBreakdownData} options={countOptions} />
            </ChartCard>
            <ChartCard title="Punctuality Share" subtitle="On-time arrivals vs late, today" loading={waiting} empty={allZero([onTime, late])}>
              <Doughnut data={punctualityData} options={doughnutOptions} />
            </ChartCard>
          </div>
        )}
      </div>
    </div>
  );
};

export default DashboardCharts;
