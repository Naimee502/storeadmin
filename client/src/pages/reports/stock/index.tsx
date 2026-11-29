import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import { useAppSelector, useShownTabs } from "../../../redux/hooks";
import { GET_STOCK_MOVES, STOCK_REPORT_PRODUCTS } from "../../../graphql/queries/reports/stock";
import { GET_TRANSFER_STOCKS, GET_DELETED_TRANSFER_STOCKS } from "../../../graphql/queries/transferstock";
import { GET_BRANCHES } from "../../../graphql/queries/branches";
import HomeLayout from "../../../layouts/home";
import ReportTable, { type ReportFilterField } from "../../../components/reporttable";
import { normalizeToYMD, formatDateDMY, todayYMD, shiftDaysYMD, reportLink } from "../../../utils/helper";
import { FaBoxes, FaExclamationTriangle, FaChartLine, FaExchangeAlt, FaListOl, FaArchive } from "react-icons/fa";

const reportTabsObj = [
  { id: "Current Stock", label: "Current Stock", icon: <FaBoxes className="text-xs text-blue-600" /> },
  { id: "Low Stock", label: "Low Stock", icon: <FaExclamationTriangle className="text-xs text-amber-600" /> },
  { id: "Stock Valuation", label: "Stock Valuation", icon: <FaChartLine className="text-xs text-emerald-600" /> },
  { id: "Stock Transfers", needs: "transferstock", label: "Stock Transfers", icon: <FaExchangeAlt className="text-xs text-purple-600" /> },
  { id: "Stock Ledger", label: "Stock Ledger", icon: <FaListOl className="text-xs text-slate-600" /> },
  { id: "Products", label: "Products", icon: <FaArchive className="text-xs text-indigo-600" /> },
];

// What moved the stock, in words.
const DOC_LABEL: Record<string, string> = {
  SalesInvoice: "Sales Invoice", PurchaseInvoice: "Purchase Invoice", SalesReturn: "Sales Return", PurchaseReturn: "Purchase Return",
  DeliveryChallan: "Delivery Challan", TransferStock: "Stock Transfer", StockAdjustment: "Stock Adjustment",
  ProductionEntry: "Production", JobCard: "Job Card", Appointment: "Appointment", Product: "Product", Import: "Import", Opening: "Opening Balance",
};

const StockReports: React.FC = () => {
  const tabs = useShownTabs(reportTabsObj);
  const [link] = useState(() => reportLink(tabs.map((t) => t.id)));
  const [activeTab, setActiveTab] = useState<string>(link.tab || tabs[0]?.id || "");
  // A module switched off moves the page to the first tab still shown.
  useEffect(() => { if (tabs.length && !tabs.some((t) => t.id === activeTab)) setActiveTab(tabs[0].id); }, [tabs, activeTab]);

  // Same adminid/branchid scoping as the product, transfer and branch hooks.
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);
  const adminId = type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;
  const branchid = type === 'admin' ? selectedBranchId : type === 'branch' ? branch?.id : type === 'staff' ? staff?.branchid?.id : undefined;
  const authAdminId = useAppSelector((state) => state.auth.admin?.id);
  const isTransfers = activeTab === "Stock Transfers";
  const isLedger = activeTab === "Stock Ledger";

  // Lite product/variant stock (active + deleted) — every tab needs these.
  const { data: productData } = useQuery(STOCK_REPORT_PRODUCTS, {
    variables: { filter: { adminid: adminId, branchid, status: true }, limit: 0, offset: 0 },
    skip: !adminId,
    fetchPolicy: "cache-and-network",
  });
  const { data: deletedProductData } = useQuery(STOCK_REPORT_PRODUCTS, {
    variables: { filter: { adminid: adminId, branchid, status: false }, limit: 0, offset: 0 },
    skip: !adminId,
    fetchPolicy: "cache-and-network",
  });
  // Transfers and branch names only on the Stock Transfers tab.
  const { data: transferData } = useQuery(GET_TRANSFER_STOCKS, {
    variables: { adminId, frombranchid: branchid },
    skip: !isTransfers,
  });
  const { data: deletedTransferData } = useQuery(GET_DELETED_TRANSFER_STOCKS, {
    variables: { adminId, frombranchid: branchid },
    skip: !isTransfers,
  });
  const { data: branchData } = useQuery(GET_BRANCHES, {
    variables: authAdminId ? { adminId: authAdminId } : {},
    skip: !isTransfers,
  });

  const products: any[] = useMemo(() => [...(productData?.getProductServices || [])], [productData]);
  const deletedProducts: any[] = useMemo(() => [...(deletedProductData?.getProductServices || [])], [deletedProductData]);
  const transfers: any[] = useMemo(() => [...(transferData?.getTransferStocks || [])].reverse(), [transferData]);
  const deletedTransfers: any[] = useMemo(() => [...(deletedTransferData?.getDeletedTransferStocks || [])].reverse(), [deletedTransferData]);
  const branches: any[] = useMemo(() => branchData?.getBranches || [], [branchData]);
  const [filters, setFilters] = useState<{ [key: string]: any }>({});
  const [appliedFilters, setAppliedFilters] = useState<{ [key: string]: any }>({});

  // Initialize date filter

  useEffect(() => {
    const range = link.range || { fromDate: shiftDaysYMD(-30), toDate: todayYMD() };
    setFilters(range);
    setAppliedFilters(range);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const productOptions = [...products, ...deletedProducts]
    .filter((p: any) => !p.isservice)
    .map((p: any) => ({ label: p.name, value: p.id }));

  // Prepare stock tables

  const allProducts = useMemo(() => [...products, ...deletedProducts], [products, deletedProducts]);
  const currentStock = useMemo(() => {
    const deletedIds = new Set(deletedProducts.map((dp: any) => dp.id));
    return allProducts.flatMap((p: any) =>
    (p.productvariants || []).map((v: any) => ({
      productId: p.id,
      productName: p.name,
      variantName: v.name,
      currentStock: v.currentstock || 0,
      stockValue: v.currentstockamount || 0,
      minimumStock: v.minimumstock,
      reorderLevel: v.reorderlevel,
      rackLocation: v.racklocation,
      status: deletedIds.has(p.id) ? "Inactive" : (v.currentstock > 0 ? "Active" : "Inactive"),
    }))
  );
  }, [allProducts, deletedProducts]);

  // Below minimum, or at / below the reorder level; active products only (same rule as the dashboard tile).
  const deletedSet = useMemo(() => new Set(deletedProducts.map((d: any) => d.id)), [deletedProducts]);
  const lowStock = currentStock.filter((s: any) => {
    if (deletedSet.has(s.productId)) return false;
    const min = Number(s.minimumStock) || 0;
    const reorder = Number(s.reorderLevel) || 0;
    return (min > 0 && s.currentStock < min) || (reorder > 0 && s.currentStock <= reorder);
  });
  const stockValuation = currentStock;

  const stockTransfers = useMemo(() => {
    if (!isTransfers) return [];
    const allTransfers = [...transfers, ...deletedTransfers];
    const deletedIds = new Set(deletedTransfers.map((dt: any) => dt.id));
    // One row per transfer item (older flat records map to one row).
    return allTransfers.flatMap((t: any) => {
      const items: any[] = Array.isArray(t.items) && t.items.length ? t.items : [t];
      const fromBranch = branches.find((b: any) => b.id === t.frombranchid);
      const toBranch = branches.find((b: any) => b.id === t.tobranchid);
      return items.map((it: any) => {
        const product = allProducts.find((p: any) => p.id === it.productid);
        const variant = product?.productvariants?.find((v: any) => v.id === it.variantid);
        return {
          productId: it.productid,
          productName: product?.name || "-",
          variantName: variant?.name || "-",
          fromBranch: fromBranch?.branchname || t.frombranchid,
          toBranch: toBranch?.branchname || t.tobranchid,
          qty: it.transferqty,
          transferDate: formatDateDMY(t.transferdate),
          transferDateYMD: normalizeToYMD(t.transferdate),
          status: deletedIds.has(t.id) ? "Inactive" : "Active",
        };
      });
    });
  }, [isTransfers, transfers, deletedTransfers, branches, allProducts]);

  const handleApplyFilters = () => setAppliedFilters({ ...filters });

  // Ledger rows load on the Stock Ledger tab only, for the applied filters.
  const { data: ledgerData } = useQuery(GET_STOCK_MOVES, {
    variables: { productid: appliedFilters.productId || undefined, branchid: branchid || undefined, from: appliedFilters.fromDate || undefined, to: appliedFilters.toDate || undefined, limit: 500, offset: 0 },
    skip: !isLedger || !adminId,
    fetchPolicy: "cache-and-network",
  });

  // Columns and filters

  let tableData: any[] = [];
  let columns: any[] = [];
  let filterFields: ReportFilterField[] = [];

  const statusFilterOptions = [
    { label: "Active", value: "Active" },
    { label: "Inactive", value: "Inactive" },
  ];

  switch (activeTab) {
    // Active catalog, one row per product: the same items the dashboard's Total Products counts.
    case "Products":
      tableData = products
        .filter((p: any) => {
          if (appliedFilters.productId && appliedFilters.productId !== p.id) return false;
          if (appliedFilters.itemType && appliedFilters.itemType !== (p.isservice ? "Service" : "Goods")) return false;
          if (appliedFilters.categoryId && appliedFilters.categoryId !== p.categoryid?.id) return false;
          return true;
        })
        .map((p: any) => {
          const variants: any[] = p.isservice ? [] : p.productvariants || [];
          return {
            productName: p.name,
            itemType: p.isservice ? "Service" : "Goods",
            category: p.categoryid?.categoryname || "-",
            variants: variants.length,
            currentStock: variants.reduce((t, v) => t + (Number(v.currentstock) || 0), 0),
            stockValue: variants.reduce((t, v) => t + (Number(v.currentstockamount) || 0), 0),
            status: "Active",
          };
        });
      columns = [
        { label: "Product", key: "productName" },
        { label: "Type", key: "itemType" },
        { label: "Category", key: "category" },
        { label: "Variants", key: "variants", numeric: true },
        { label: "Current Stock", key: "currentStock", numeric: true },
        { label: "Stock Value (₹)", key: "stockValue", numeric: true },
        { label: "Status", key: "status" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: products.map((p: any) => ({ label: p.name, value: p.id })), searchable: true },
        { name: "itemType", label: "Type", type: "select", options: [{ label: "Goods", value: "Goods" }, { label: "Service", value: "Service" }] },
        { name: "categoryId", label: "Category", type: "select", searchable: true, options: Array.from(
          new Map(products.filter((p: any) => p.categoryid?.id).map((p: any) => [p.categoryid.id, p.categoryid.categoryname])).entries()
        ).map(([value, label]) => ({ label, value })) },
      ];
      break;

    case "Current Stock":
      tableData = currentStock.filter((s) => {
        if (appliedFilters.productId && appliedFilters.productId !== s.productId) return false;
        if (appliedFilters.status && appliedFilters.status !== s.status) return false;
        return true;
      });
      columns = [
        { label: "Product", key: "productName" },
        { label: "Variant", key: "variantName" },
        { label: "Current Stock", key: "currentStock", numeric: true },
        { label: "Stock Value (₹)", key: "stockValue", numeric: true },
        { label: "Rack Location", key: "rackLocation" },
        { label: "Status", key: "status" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: productOptions, searchable: true },
        { name: "status", label: "Status", type: "select", options: statusFilterOptions },
      ];
      break;

    case "Low Stock":
      tableData = lowStock.filter((s) => {
        if (appliedFilters.productId && appliedFilters.productId !== s.productId) return false;
        if (appliedFilters.status && appliedFilters.status !== s.status) return false;
        return true;
      });
      columns = [
        { label: "Product", key: "productName" },
        { label: "Variant", key: "variantName" },
        { label: "Current Stock", key: "currentStock", numeric: true },
        { label: "Min Stock", key: "minimumStock", numeric: true },
        { label: "Reorder Level", key: "reorderLevel", numeric: true },
        { label: "Rack Location", key: "rackLocation" },
        { label: "Status", key: "status" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: productOptions, searchable: true },
        { name: "status", label: "Status", type: "select", options: statusFilterOptions },
      ];
      break;

    case "Stock Valuation":
      tableData = stockValuation.filter((s) => {
        if (appliedFilters.productId && appliedFilters.productId !== s.productId) return false;
        if (appliedFilters.status && appliedFilters.status !== s.status) return false;
        return true;
      });
      columns = [
        { label: "Product", key: "productName" },
        { label: "Variant", key: "variantName" },
        { label: "Current Stock", key: "currentStock", numeric: true },
        { label: "Stock Value (₹)", key: "stockValue", numeric: true },
        { label: "Status", key: "status" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: productOptions, searchable: true },
        { name: "status", label: "Status", type: "select", options: statusFilterOptions },
      ];
      break;

    case "Stock Ledger":
      tableData = (ledgerData?.getStockMoves?.rows || []).map((r: any) => ({
        date: formatDateDMY(r.date || r.createdAt),
        productName: r.productname,
        document: [DOC_LABEL[r.doctype] || r.doctype, r.docno].filter(Boolean).join(" "),
        qtyIn: r.qty > 0 ? r.qty : "",
        qtyOut: r.qty < 0 ? -r.qty : "",
        balance: r.balance,
        note: r.note || "",
      }));
      columns = [
        { label: "Date", key: "date" },
        { label: "Product", key: "productName" },
        { label: "Document", key: "document" },
        { label: "In", key: "qtyIn", numeric: true },
        { label: "Out", key: "qtyOut", numeric: true },
        { label: "Balance", key: "balance" },
        { label: "Note", key: "note" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: productOptions, searchable: true },
        { name: "fromDate", label: "From Date", type: "date" },
        { name: "toDate", label: "To Date", type: "date" },
      ];
      break;

    case "Stock Transfers":
      tableData = stockTransfers.filter((t) => {
        const from = appliedFilters.fromDate;
        const to = appliedFilters.toDate;
        if (from && t.transferDateYMD && t.transferDateYMD < from) return false;
        if (to && t.transferDateYMD && t.transferDateYMD > to) return false;
        if (appliedFilters.productId && appliedFilters.productId !== t.productId) return false;
        if (appliedFilters.status && appliedFilters.status !== t.status) return false;
        return true;
      });
      columns = [
        { label: "Product", key: "productName" },
        { label: "Variant", key: "variantName" },
        { label: "From Branch", key: "fromBranch" },
        { label: "To Branch", key: "toBranch" },
        { label: "Qty", key: "qty", numeric: true },
        { label: "Transfer Date", key: "transferDate" },
        { label: "Status", key: "status" },
      ];
      filterFields = [
        { name: "productId", label: "Product", type: "select", options: productOptions, searchable: true },
        { name: "fromDate", label: "From Date", type: "date" },
        { name: "toDate", label: "To Date", type: "date" },
        { name: "status", label: "Status", type: "select", options: statusFilterOptions },
      ];
      break;
  }

  return (
    <HomeLayout>
      <div className="w-full p-4 font-sans">
        <div className="flex flex-wrap gap-2 mb-3">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
        <ReportTable moduleId="reports.stock"
          title="Stock Reports"
          columns={columns}
          data={tableData}
          filterFields={filterFields}
          filters={filters}
          setFilters={setFilters}
          appliedFilters={appliedFilters}
          setAppliedFilters={setAppliedFilters}
          showExport
          showCsv
          showPdf
          exportFileName="StockReport"
          showTotals
        />
      </div>
    </HomeLayout>
  );
};

export default StockReports;
