import React, { useState } from "react";
import { useNavigate } from "react-router";
import {
  FaUsers,
  FaDollarSign,
  FaBoxes,
  FaArchive,
  FaExclamationTriangle,
  FaUserTie,
  FaUndoAlt,
  FaMoneyCheckAlt,
  FaReceipt,
  FaFileInvoiceDollar,
  FaCalendarCheck,
  FaExchangeAlt,
  FaClipboardList,
  FaChartLine,
} from "react-icons/fa";
import { useAppSelector } from "../../redux/hooks";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";
import { todayYMD } from "../../utils/helper";

interface StatsCardsProps {
  summary?: any;
  loading?: boolean;
}

const money = (n: any) => `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const qty = (n: any) => (Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const StatsCards: React.FC<StatsCardsProps> = ({ summary, loading }) => {
  const navigate = useNavigate();
  const [activeCategory, setActiveCategory] = useState<string>("all");

  const fullState = useAppSelector((state: any) => state);
  const isAllowed = (moduleId: string) => selectIsModuleAllowed(fullState, moduleId);

  const s = summary || {};
  // First load: keep the cards in place with a placeholder value.
  const wait = !summary && loading;
  const show = (v: string | number) => (wait ? "…" : v);

  const netCash = (Number(s.cashIn) || 0) - (Number(s.cashOut) || 0);
  const profit = Number(s.profit) || 0;
  const so = s.salesOrders || {};
  const po = s.purchaseOrders || {};
  const att = s.attendance || {};

  // Period tiles open the report tab for the same dates, when the user may open that report.
  const report = (module: string, path: string, tab: string, fallback: string) => {
    if (!isAllowed(module)) return fallback;
    if (!s.from || !s.to) return path;
    return `${path}?${new URLSearchParams({ tab, from: s.from, to: s.to }).toString()}`;
  };
  // Pending orders are counted whatever their date, so the report opens on every date with Status = Active.
  const pendingReport = (module: string, path: string, tab: string, fallback: string) => {
    if (!isAllowed(module)) return fallback;
    const today = todayYMD();
    const to = s.to && s.to > today ? s.to : today;
    return `${path}?${new URLSearchParams({ tab, from: "2000-01-01", to, status: "active" }).toString()}`;
  };

  const rawStats = [
    // Financial
    { moduleId: "salesinvoice", category: "financial", label: "Invoiced Sales", value: show(money(s.sales?.amount)), sub: `${s.sales?.count ?? 0} Invoices`, icon: <FaFileInvoiceDollar />, path: report("reports.sales", "/reports/sales", "Sales Invoice", "/salesinvoice"), color: "text-emerald-600", bgIcon: "bg-emerald-50", borderHover: "hover:border-emerald-400" },
    { moduleId: "purchaseinvoice", category: "financial", label: "Purchase Bills", value: show(money(s.purchases?.amount)), sub: `${s.purchases?.count ?? 0} Bills`, icon: <FaReceipt />, path: report("reports.purchase", "/reports/purchase", "Purchase Invoice", "/purchaseinvoice"), color: "text-blue-600", bgIcon: "bg-blue-50", borderHover: "hover:border-blue-400" },
    { moduleId: "expensenote", category: "financial", label: "Expenses Total", value: show(money(s.expenses?.amount)), sub: `${s.expenses?.count ?? 0} Entries`, icon: <FaMoneyCheckAlt />, path: report("reports.accounting", "/reports/accounting", "Expense Notes", "/expensenote"), color: "text-amber-600", bgIcon: "bg-amber-50", borderHover: "hover:border-amber-400" },
    { moduleId: "transactions", category: "financial", label: "Net Cashflow", value: show(money(netCash)), sub: `In ${money(s.cashIn)} · Out ${money(s.cashOut)}`, icon: <FaDollarSign />, path: report("reports.accounting", "/reports/accounting", "Cash Flow Statement", "/transactions"), color: netCash >= 0 ? "text-emerald-600" : "text-rose-600", bgIcon: netCash >= 0 ? "bg-emerald-50" : "bg-rose-50", borderHover: netCash >= 0 ? "hover:border-emerald-400" : "hover:border-rose-400" },
    { moduleId: "salesinvoice", category: "financial", label: "Gross Profit", value: show(money(profit)), sub: "Sales − cost − expenses", icon: <FaChartLine />, path: report("reports.analytical", "/reports/analytical", "Gross Profit", "/reports/analytical"), color: profit >= 0 ? "text-emerald-600" : "text-rose-600", bgIcon: profit >= 0 ? "bg-emerald-50" : "bg-rose-50", borderHover: profit >= 0 ? "hover:border-emerald-400" : "hover:border-rose-400" },

    // Orders & Returns
    { moduleId: "salesorder", category: "orders", label: "Pending SO", value: show(so.pendingNow ?? 0), sub: `${(so.pending ?? 0) + (so.converted ?? 0)} in period`, icon: <FaClipboardList />, path: pendingReport("reports.sales", "/reports/sales", "Sales Order", "/salesorder"), color: "text-amber-600", bgIcon: "bg-amber-50", borderHover: "hover:border-amber-400" },
    { moduleId: "purchaseorder", category: "orders", label: "Pending PO", value: show(po.pendingNow ?? 0), sub: `${(po.pending ?? 0) + (po.converted ?? 0)} in period`, icon: <FaClipboardList />, path: pendingReport("reports.purchase", "/reports/purchase", "Purchase Order", "/purchaseorder"), color: "text-purple-600", bgIcon: "bg-purple-50", borderHover: "hover:border-purple-400" },
    { moduleId: "salesreturn", category: "orders", label: "Sales Returns", value: show(money(s.salesReturns?.amount)), sub: `${s.salesReturns?.count ?? 0} Cr Notes`, icon: <FaUndoAlt />, path: report("reports.sales", "/reports/sales", "Sales Return (CN)", "/salesreturn"), color: "text-rose-600", bgIcon: "bg-rose-50", borderHover: "hover:border-rose-400" },
    { moduleId: "purchasereturn", category: "orders", label: "Purchase Returns", value: show(money(s.purchaseReturns?.amount)), sub: `${s.purchaseReturns?.count ?? 0} Dr Notes`, icon: <FaUndoAlt />, path: report("reports.purchase", "/reports/purchase", "Purchase Return (DN)", "/purchasereturn"), color: "text-cyan-600", bgIcon: "bg-cyan-50", borderHover: "hover:border-cyan-400" },

    // Inventory & Stock
    { moduleId: "products", category: "inventory", label: "Total Products", value: show(s.products ?? 0), sub: "Catalog Items", icon: <FaArchive />, path: report("reports.stock", "/reports/stock", "Products", "/products"), color: "text-emerald-600", bgIcon: "bg-emerald-50", borderHover: "hover:border-emerald-400" },
    { moduleId: "products", category: "inventory", label: "Stock Units", value: show(qty(s.currentStock)), sub: "Total Stock Qty", icon: <FaBoxes />, path: report("reports.stock", "/reports/stock", "Current Stock", "/products"), color: "text-blue-600", bgIcon: "bg-blue-50", borderHover: "hover:border-blue-400" },
    { moduleId: "products", category: "inventory", label: "Low Stock Alert", value: show(s.lowStock ?? 0), sub: "Items Below Minimum", icon: <FaExclamationTriangle />, path: report("reports.stock", "/reports/stock", "Low Stock", "/products?filter=lowstock"), color: "text-rose-600", bgIcon: "bg-rose-50", borderHover: "hover:border-rose-400" },
    { moduleId: "transferstock", category: "inventory", label: "Stock Transfers", value: show(qty(s.transferredOut)), sub: `${s.transfers ?? 0} Shipments`, icon: <FaExchangeAlt />, path: report("reports.stock", "/reports/stock", "Stock Transfers", "/transferstock"), color: "text-orange-600", bgIcon: "bg-orange-50", borderHover: "hover:border-orange-400" },

    // HR & Operations
    { moduleId: "accounts", category: "hr", label: "Party Accounts", value: show(s.parties ?? 0), sub: "Debtors / Creditors", icon: <FaUsers />, path: "/accounts", color: "text-slate-600", bgIcon: "bg-slate-50", borderHover: "hover:border-slate-400" },
    { moduleId: "staffaccounts", category: "hr", label: "Staff Accounts", value: show(s.staffActive ?? 0), sub: `${(s.staffActive ?? 0) + (s.staffInactive ?? 0)} Registered`, icon: <FaUserTie />, path: "/staffaccounts", color: "text-indigo-600", bgIcon: "bg-indigo-50", borderHover: "hover:border-indigo-400" },
    { moduleId: "attendance", category: "hr", label: "Present Today", value: show(`${(att.present ?? 0) + (att.halfDay ?? 0)} Staff`), sub: `${att.late ?? 0} Late · ${att.absent ?? 0} Absent`, icon: <FaCalendarCheck />, path: "/attendance", color: "text-emerald-600", bgIcon: "bg-emerald-50", borderHover: "hover:border-emerald-400" },
    { moduleId: "attendance", category: "hr", label: "Pending Leaves", value: show(s.leaves?.pending ?? 0), sub: "Awaiting Approval", icon: <FaCalendarCheck />, path: "/attendance", color: "text-amber-600", bgIcon: "bg-amber-50", borderHover: "hover:border-amber-400" },
  ];

  const allowedStats = rawStats.filter(s => isAllowed(s.moduleId));

  if (allowedStats.length === 0) return null;

  const rawCategories = [
    { id: "all", label: "All Modules", icon: <FaBoxes className="text-blue-500" /> },
    { id: "financial", label: "Financial & Accounting", icon: <FaDollarSign className="text-emerald-500" /> },
    { id: "orders", label: "Orders & Returns", icon: <FaClipboardList className="text-amber-500" /> },
    { id: "inventory", label: "Inventory & Stock", icon: <FaArchive className="text-purple-500" /> },
    { id: "hr", label: "HR & Party Operations", icon: <FaUsers className="text-indigo-500" /> },
  ];

  const allowedCategories = rawCategories.filter(c => {
    if (c.id === "all") return allowedStats.length > 0;
    return allowedStats.some(s => s.category === c.id);
  });

  const displayedStats = activeCategory === "all" ? allowedStats : allowedStats.filter((s) => s.category === activeCategory);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 font-sans">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-slate-200 pb-2 mb-2">
        <div className="min-w-0 lg:flex-1">
          <h2 className="text-[13px] font-semibold text-slate-900">Module Status Overview</h2>
          <p className="truncate text-[11px] text-slate-500">Key metrics across accounting, orders, inventory, and staff</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1 lg:flex-nowrap">
          {allowedCategories.map((c) => {
            const isActive = activeCategory === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setActiveCategory(c.id)}
                className={`inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[12px] font-medium transition-colors ${
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span className="text-[11px]">{c.icon}</span>
                {c.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-1.5">
        {displayedStats.map((item) => (
          <div
            key={item.label}
            onClick={() => navigate(item.path)}
            className={`rounded-md border border-slate-200 bg-white px-2 py-1.5 cursor-pointer transition-colors duration-150 flex items-center justify-between gap-1.5 ${item.borderHover}`}
          >
            <div className="min-w-0 flex-1 pr-1">
              <p className="text-[10.5px] font-medium text-slate-500 capitalize leading-tight truncate">{item.label}</p>
              <p className="text-[14px] font-semibold text-slate-900 truncate leading-tight">{item.value}</p>
              <p className="text-[10px] text-slate-400 truncate leading-tight">{item.sub}</p>
            </div>
            <div className={`h-6 w-6 inline-flex items-center justify-center rounded text-[11px] flex-shrink-0 ${item.color} ${item.bgIcon}`}>
              {item.icon}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default StatsCards;
