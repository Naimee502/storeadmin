import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import {
  FaFileInvoiceDollar,
  FaClipboardList,
  FaUndoAlt,
  FaExchangeAlt,
  FaMoneyCheckAlt,
  FaCalendarCheck,
} from "react-icons/fa";
import DataTable from "../datatable";
import { useAppSelector } from "../../redux/hooks";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";
import { formatDateDMY } from "../../utils/helper";
import { paymentPartyLabel, partyLabel } from "../../utils/partylabel";
import { useServerTable, useServerPaging } from "../../hooks/useservertable";
import { useSalesInvoicesPageQuery } from "../../graphql/hooks/salesinvoice";
import { usePurchaseInvoicesPageQuery } from "../../graphql/hooks/purchaseinvoice";
import { useSalesOrdersPageQuery } from "../../graphql/hooks/salesorder";
import { usePurchaseOrdersPageQuery } from "../../graphql/hooks/purchaseorder";
import { useSalesReturnsPageQuery } from "../../graphql/hooks/salesreturn";
import { usePurchaseReturnsPageQuery } from "../../graphql/hooks/purchasereturn";
import { useTransferStocksPageQuery, useTransferStockBranchesQuery } from "../../graphql/hooks/transferstock";
import { useExpenseNotesPageQuery } from "../../graphql/hooks/expensenote";
import { usePaymentsPageQuery } from "../../graphql/hooks/payments";
import { useAccountsLiteQuery } from "../../graphql/hooks/accounts";
import { GET_TRANSFER_STOCK_PRODUCTS } from "../../graphql/queries/transferstock";
import { GET_LEAVE_REQUESTS } from "../../graphql/queries/attendance";

type TabProps = { onTotal: (n: number) => void };

const READ_ONLY = {
  showAdd: false,
  showDeleted: false,
  showImport: false,
  showExport: false,
  showPrint: false,
  showView: false,
  showEdit: false,
  showDelete: false,
  showActionsColumn: false,
  defaultEntriesPerPage: 5,
  entriesOptions: [5, 10, 25, 50],
};

const CATEGORY_LABEL: Record<string, string> = { general: "General", tada: "TA/DA", salary: "Salary", other: "Other" };

const capitalizeFirst = (text?: string | null) =>
  text ? text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() : "-";
const money = (n: any) => `₹${Number(n ?? 0).toFixed(2)}`;
const qtyOf = (lines?: any[]) => (lines || []).reduce((s: number, p: any) => s + (p.qty || 0), 0);
const dateOfTs = (v: any) => {
  if (!v) return "-";
  const dt = new Date(Number(v));
  return isNaN(dt.getTime()) ? "-" : formatDateDMY(dt);
};

const stackedCell = (items: any[], render: (item: any) => any) => (
  <div className="flex flex-col gap-0">
    {(items || []).map((it, i) => (
      <div key={i} className="py-0.5 border-b border-gray-50 last:border-0 border-dashed">
        {render(it)}
      </div>
    ))}
  </div>
);

/** Latest rows of one module, paged on the server; the dashboard keeps no column filters of its own. */
const usePagedTab = (key: string) => useServerTable(`dashboard:${key}`, [], 5);

const Paged: React.FC<TabProps & { title: string; columns: any[]; rows: any[]; table: ReturnType<typeof usePagedTab>; total: number; loading: boolean }> = ({
  title, columns, rows, table, total, loading, onTotal,
}) => {
  const serverPaging = useServerPaging(table, total, loading);
  useEffect(() => onTotal(total), [total]);
  return <DataTable title={title} columns={columns} data={rows} serverPaging={serverPaging} {...READ_ONLY} />;
};

const billColumns = (dateLabel: string, noLabel: string) => [
  { label: "Seq Number", key: "seqNo" },
  { label: "Payment Type", key: "paymenttype" },
  { label: "Party A/c", key: "partyacc" },
  { label: "Total Items", key: "totalitem" },
  { label: "Total Qty", key: "totalqty" },
  { label: dateLabel, key: "billdate" },
  { label: noLabel, key: "billtype_billnumber" },
  { label: "Total Amount", key: "totalamountFormatted" },
  { label: "Created By", key: "createdby_name" },
  { label: "Status", key: "status" },
];

const billRow = (item: any, idx: number, prefix: string) => ({
  ...item,
  seqNo: idx + 1,
  partyacc: partyLabel(item.partyacc) || "N/A",
  totalitem: (item.productservice || []).length,
  totalqty: qtyOf(item.productservice),
  billdate: item.billdate ? formatDateDMY(item.billdate) : "-",
  billtype_billnumber: `${prefix}-${item.billnumber}`,
  paymenttype: capitalizeFirst(item.paymenttype || "Cash"),
  totalamountFormatted: money(item.totalamount),
  createdby_name: item.createdby_name || "N/A",
  status: item.cancelStatus === "cancelled" ? "Cancelled" : item.status ? "Active" : "Inactive",
});

const SalesInvoicesTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("salesinvoices");
  const { items, total, loading } = useSalesInvoicesPageQuery(table.variables);
  const rows = items.map((it: any, i: number) => billRow(it, table.offset + i, "INV"));
  return <Paged title="Sales Invoices" columns={billColumns("Billing Date", "Billing No")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const PurchaseInvoicesTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("purchaseinvoices");
  const { items, total, loading } = usePurchaseInvoicesPageQuery(table.variables);
  const rows = items.map((it: any, i: number) => billRow(it, table.offset + i, "INV"));
  return <Paged title="Purchase Invoices" columns={billColumns("Billing Date", "Billing No")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const SalesOrdersTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("salesorders");
  const { items, total, loading } = useSalesOrdersPageQuery(table.variables);
  const rows = items.map((it: any, i: number) => billRow(it, table.offset + i, "SO"));
  return <Paged title="Sales Orders" columns={billColumns("Order Date", "Order No")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const PurchaseOrdersTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("purchaseorders");
  const { items, total, loading } = usePurchaseOrdersPageQuery(table.variables);
  const rows = items.map((it: any, i: number) => billRow(it, table.offset + i, "PO"));
  return <Paged title="Purchase Orders" columns={billColumns("Order Date", "Order No")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const returnColumns = (noLabel: string, noKey: string, partyLabelText: string) => [
  { label: "Seq", key: "seqNo" },
  { label: noLabel, key: noKey },
  { label: "Against", key: "sourceBillNumber" },
  { label: "Date", key: "returndate" },
  { label: partyLabelText, key: "partyacc" },
  { label: "Items", key: "totalitem" },
  { label: "Total Qty", key: "totalqty" },
  { label: "Amount", key: "totalamountFormatted" },
  { label: "Refund", key: "refundLabel" },
  { label: "Created By", key: "createdby_name" },
  { label: "Status", key: "statusLabel" },
];

const returnRow = (r: any, idx: number, noKey: string) => ({
  ...r,
  seqNo: idx + 1,
  [noKey]: `${r.billnumber}`,
  sourceBillNumber: r.sourceBillNumber || "N/A",
  returndate: formatDateDMY(r.returndate || r.createdAt) || "-",
  partyacc: partyLabel(r.partyacc) || "N/A",
  totalitem: r.productservice?.length || 0,
  totalqty: qtyOf(r.productservice),
  totalamountFormatted: money(r.totalamount),
  refundLabel: capitalizeFirst(r.refundMode),
  createdby_name: r.createdby_name || "N/A",
  statusLabel: r.status ? "Active" : "Inactive",
});

const SalesReturnsTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("salesreturns");
  const { items, total, loading } = useSalesReturnsPageQuery(table.variables);
  const rows = items.map((r: any, i: number) => returnRow(r, table.offset + i, "cnNo"));
  return <Paged title="Sales Returns" columns={returnColumns("CN No", "cnNo", "Customer")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const PurchaseReturnsTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("purchasereturns");
  const { items, total, loading } = usePurchaseReturnsPageQuery(table.variables);
  const rows = items.map((r: any, i: number) => returnRow(r, table.offset + i, "dnNo"));
  return <Paged title="Purchase Returns" columns={returnColumns("DN No", "dnNo", "Vendor")} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const TransfersTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("transfers");
  const { items, total, loading } = useTransferStocksPageQuery(table.variables);
  const { data: branchesData } = useTransferStockBranchesQuery();
  const adminid = useAppSelector((state: any) => {
    const { type, admin, branch, staff } = state.auth;
    return type === "admin" ? admin?.id : type === "branch" ? branch?.admin?.id : staff?.admin?.id;
  });
  // Names only for the products on this page, not the whole catalogue.
  const ids = useMemo(
    () => Array.from(new Set(items.flatMap((t: any) => (t.items || []).map((it: any) => it.productid)).filter(Boolean))),
    [items]
  );
  const { data: productData } = useQuery(GET_TRANSFER_STOCK_PRODUCTS, {
    variables: { filter: { adminid, ids, status: true } },
    skip: !adminid || !ids.length,
  });
  const branches = branchesData?.getBranches || [];
  const products = productData?.getProductServices || [];

  const variantOf = (item: any) => {
    const product = products.find((p: any) => p.id === item.productid);
    return { product, variant: (product?.productvariants || []).find((v: any) => v.id === item.variantid) };
  };
  const productNameOf = (item: any) => {
    const { product, variant } = variantOf(item);
    if (!product) return "-";
    return variant?.name ? `${product.name} - ${variant.name}` : product.name;
  };
  const unitNameOf = (item: any) => {
    const { variant } = variantOf(item);
    if (!variant) return "";
    const uc = (variant.unitconversions || []).find(
      (u: any) => (typeof u.unitid === "object" ? u.unitid?.id : u.unitid) === item.transferunitid
    );
    if (uc) return typeof uc.unitid === "object" ? uc.unitid?.unitname || "" : "";
    const base = variant.baseunitid;
    if (base && (typeof base === "object" ? base.id : base) === item.transferunitid) {
      return typeof base === "object" ? base.unitname || "" : "";
    }
    return "";
  };

  const columns = [
    { label: "Voucher #", key: "vouchernumber" },
    { label: "From Branch", key: "frombranchname" },
    { label: "To Branch", key: "tobranchname" },
    { label: "Product", key: "productCell" },
    { label: "Qty", key: "qtyCell" },
    { label: "Purchase Rate", key: "rateCell" },
    { label: "Total Value", key: "totalamountFormatted" },
    { label: "Date", key: "transferdate" },
    { label: "Created By", key: "createdby_name" },
    { label: "Status", key: "statusLabel" },
  ];
  const rows = items.map((stock: any, i: number) => {
    const lines = stock.items || [];
    return {
      ...stock,
      seqNo: table.offset + i + 1,
      frombranchname: branches.find((b: any) => b.id === stock.frombranchid)?.branchname || stock.frombranchid || "-",
      tobranchname: branches.find((b: any) => b.id === stock.tobranchid)?.branchname || stock.tobranchid || "-",
      productCell: stackedCell(lines, (it) => productNameOf(it)),
      qtyCell: stackedCell(lines, (it) => `${it.transferqty} ${unitNameOf(it)}`.trim()),
      rateCell: stackedCell(lines, (it) => money(it.rate)),
      transferdate: formatDateDMY(stock.transferdate || stock.createdAt),
      totalamountFormatted: money(stock.totalamount),
      createdby_name: stock.createdby_name || "N/A",
      statusLabel: stock.status ? "Active" : "Inactive",
    };
  });
  return <Paged title="Stock Transfers" columns={columns} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const ExpensesTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("expenses");
  const { items, total, loading } = useExpenseNotesPageQuery(table.variables);
  const columns = [
    { label: "Seq", key: "seqNo" },
    { label: "Expense No", key: "expensenumber" },
    { label: "Date", key: "expensedate" },
    { label: "Category", key: "categoryLabel" },
    { label: "Staff", key: "staffLabel" },
    { label: "Ledger", key: "ledgername" },
    { label: "Payment Type", key: "paymenttype" },
    { label: "Narration", key: "narration" },
    { label: "Total Amount", key: "totalamountFormatted" },
    { label: "Created By", key: "createdby_name" },
    { label: "Status", key: "status" },
  ];
  const rows = items.map((exp: any, i: number) => ({
    ...exp,
    seqNo: table.offset + i + 1,
    expensenumber: exp.expensenumber || "-",
    expensedate: dateOfTs(exp.expensedate),
    categoryLabel: CATEGORY_LABEL[exp.category || "general"] || "General",
    staffLabel: exp.staffid ? `${exp.staffid.name}${exp.staffid.staffcode ? ` (${exp.staffid.staffcode})` : ""}` : "-",
    ledgername: exp.ledgerid?.ledgername || "-",
    paymenttype: capitalizeFirst(exp.paymenttype),
    narration: exp.narration || "-",
    totalamountFormatted: money(exp.totalamount),
    createdby_name: exp.createdby_name || "N/A",
    status: exp.status ? "Active" : "Inactive",
  }));
  return <Paged title="Expense Notes" columns={columns} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const PaymentsTab: React.FC<TabProps> = ({ onTotal }) => {
  const table = usePagedTab("payments");
  const { items, total, loading } = usePaymentsPageQuery(table.variables);
  // Payments keep only the party name; mobile and city come from accounts, as on the Payments list.
  const { data: accountsData } = useAccountsLiteQuery();
  const columns = [
    { label: "Seq", key: "seqNo" },
    { label: "Code", key: "paymentcode" },
    { label: "Type", key: "type" },
    { label: "Party / Ledger", key: "partyDisplay" },
    { label: "Mode", key: "mode" },
    { label: "Date", key: "paymentdate" },
    { label: "Ledger", key: "ledgername" },
    { label: "Amount", key: "amountFormatted" },
    { label: "Unallocated", key: "unallocatedDisplay" },
    { label: "Settlement", key: "settlementDisplay" },
    { label: "Created By", key: "createdby_name" },
    { label: "Status", key: "status" },
  ];
  const rows = items.map((pay: any, i: number) => ({
    ...pay,
    seqNo: table.offset + i + 1,
    paymentcode: pay.paymentcode || "-",
    paymentdate: dateOfTs(pay.paymentdate),
    type: capitalizeFirst(pay.type),
    partyDisplay: paymentPartyLabel(pay, accountsData?.getAccounts),
    mode: capitalizeFirst(pay.mode),
    ledgername: pay.ledgerid?.ledgername || "-",
    amountFormatted: money(pay.amount),
    unallocatedDisplay: Number(pay.unallocatedamount) > 0 ? Number(pay.unallocatedamount).toFixed(2) : "-",
    settlementDisplay:
      pay.allocationmode === "auto_fifo" || pay.allocationmode === "on_account" ? "Direct / On Account" : "Invoice-wise",
    createdby_name: pay.createdby_name || "N/A",
    status: pay.status ? "Active" : "Inactive",
  }));
  return <Paged title="Payments" columns={columns} rows={rows} table={table} total={total} loading={loading} onTotal={onTotal} />;
};

const LeavesTab: React.FC<TabProps> = ({ onTotal }) => {
  const { type, admin, branch, staff } = useAppSelector((state: any) => state.auth);
  const branchId = useAppSelector((state: any) => state.selectedBranch.branchId);
  const adminid = type === "admin" ? admin?.id : type === "branch" ? branch?.admin?.id : type === "staff" ? staff?.admin?.id : undefined;
  const branchid = type === "admin" ? branchId : type === "branch" ? branch?.id : type === "staff" ? staff?.branchid?.id : undefined;
  const { data } = useQuery(GET_LEAVE_REQUESTS, { variables: { filter: { adminid, branchid } }, skip: !adminid });
  const list = Array.isArray(data?.getLeaveRequests) ? data.getLeaveRequests : [];
  useEffect(() => onTotal(list.length), [list.length]);
  const columns = [
    { label: "Seq", key: "seqNo" },
    { label: "Staff", key: "staffName" },
    { label: "Type", key: "typeName" },
    { label: "Dates", key: "range" },
    { label: "Days", key: "totalDays" },
    { label: "Status", key: "status" },
    { label: "Reason", key: "reason" },
  ];
  // Server already returns these newest first.
  const rows = list.map((r: any, idx: number) => ({
    ...r,
    seqNo: idx + 1,
    staffName: capitalizeFirst(r.staffid?.name),
    typeName: capitalizeFirst(r.leavetypeid?.name),
    range: `${formatDateDMY(r.fromDate || r.fromdate)} → ${formatDateDMY(r.toDate || r.todate)}`,
    totalDays: `${r.totalDays ?? r.totaldays ?? 1} Days`,
    status: capitalizeFirst(r.status),
    reason: capitalizeFirst(r.reason),
  }));
  return <DataTable title="Attendance & Leave" columns={columns} data={rows} {...READ_ONLY} />;
};

const TABS = [
  { id: "salesorders", moduleId: "salesorder", label: "Sales Orders", icon: <FaClipboardList className="text-emerald-600" />, View: SalesOrdersTab },
  { id: "salesinvoices", moduleId: "salesinvoice", label: "Sales Invoices", icon: <FaFileInvoiceDollar className="text-blue-600" />, View: SalesInvoicesTab },
  { id: "salesreturns", moduleId: "salesreturn", label: "Sales Returns", icon: <FaUndoAlt className="text-rose-600" />, View: SalesReturnsTab },
  { id: "purchaseorders", moduleId: "purchaseorder", label: "Purchase Orders", icon: <FaClipboardList className="text-amber-600" />, View: PurchaseOrdersTab },
  { id: "purchaseinvoices", moduleId: "purchaseinvoice", label: "Purchase Invoices", icon: <FaFileInvoiceDollar className="text-cyan-700" />, View: PurchaseInvoicesTab },
  { id: "purchasereturns", moduleId: "purchasereturn", label: "Purchase Returns", icon: <FaUndoAlt className="text-indigo-600" />, View: PurchaseReturnsTab },
  { id: "transfers", moduleId: "transferstock", label: "Transfer Stock", icon: <FaExchangeAlt className="text-teal-600" />, View: TransfersTab },
  { id: "expenses", moduleId: "expensenote", label: "Expense Notes", icon: <FaMoneyCheckAlt className="text-purple-600" />, View: ExpensesTab },
  { id: "payments", moduleId: "payments", label: "Payments", icon: <FaMoneyCheckAlt className="text-cyan-600" />, View: PaymentsTab },
  { id: "leaves", moduleId: "attendance", label: "Attendance & Leave", icon: <FaCalendarCheck className="text-orange-600" />, View: LeavesTab },
];

const RecentOrders: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>("salesinvoices");
  const [total, setTotal] = useState<number | null>(null);

  const fullState = useAppSelector((state: any) => state);
  const tabs = TABS.filter((t) => selectIsModuleAllowed(fullState, t.moduleId));

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) setActiveTab(tabs[0].id);
  }, [fullState, activeTab]);

  if (tabs.length === 0) return null;
  const current = tabs.find((t) => t.id === activeTab);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div>
          <h2 className="text-[13px] font-semibold text-slate-900">Multi-Module Activity Records</h2>
          <p className="text-[11px] text-slate-500">Latest active entries across invoices, orders, returns, transfers, expenses, payments, and staff</p>
        </div>
      </div>

      <div className="flex overflow-x-auto pb-2 gap-1.5 scrollbar-none border-b border-slate-200">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              if (tab.id === activeTab) return;
              setTotal(null);
              setActiveTab(tab.id);
            }}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors flex-shrink-0 ${
              activeTab === tab.id
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span className="text-[12px]">{tab.icon}</span>
            {tab.label}
            {activeTab === tab.id && total !== null && (
              <span className="px-1.5 py-0.5 text-[10.5px] rounded font-semibold leading-none bg-white/20 text-white">{total}</span>
            )}
          </button>
        ))}
      </div>

      <div>{current && <current.View key={current.id} onTotal={setTotal} />}</div>
    </div>
  );
};

export default RecentOrders;
