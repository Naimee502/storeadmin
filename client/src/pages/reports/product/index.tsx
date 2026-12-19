import React, { useEffect, useState, useMemo } from "react";
import HomeLayout from "../../../layouts/home";
import ReportTable, { type ReportFilterField } from "../../../components/reporttable";
import { formatDateDMY, todayYMD, shiftDaysYMD, normalizeToYMD } from "../../../utils/helper";
import {
  FaFileInvoiceDollar,
  FaUndoAlt,
  FaExchangeAlt,
  FaAdjust,
  FaClipboardList
} from "react-icons/fa";

import { useQuery } from "@apollo/client";
import { useAppSelector, useShownTabs } from "../../../redux/hooks";
import { partyLabel } from "../../../utils/partylabel";
import {
  PRODUCT_REPORT_PRODUCT_OPTIONS,
  PRODUCT_REPORT_SALES_INVOICES,
  PRODUCT_REPORT_SALES_ORDERS,
  PRODUCT_REPORT_PURCHASE_INVOICES,
  PRODUCT_REPORT_SALES_RETURNS,
  PRODUCT_REPORT_PURCHASE_RETURNS,
  PRODUCT_REPORT_TRANSFER_STOCKS,
  PRODUCT_REPORT_BRANCHES,
  PRODUCT_REPORT_STOCK_ADJUSTMENTS,
} from "../../../graphql/queries/reports/product";

const reportTabsObj = [
  { id: "Complete Statement", label: "Complete Statement", icon: <FaClipboardList className="text-xs text-blue-600" /> },
  { id: "Sales Orders", needs: "salesorder", label: "Sales Orders", icon: <FaClipboardList className="text-xs text-amber-600" /> },
  { id: "Sales Invoices", needs: "salesinvoice", label: "Sales Invoices", icon: <FaFileInvoiceDollar className="text-xs text-emerald-600" /> },
  { id: "Purchase Invoices", needs: "purchaseinvoice", label: "Purchase Invoices", icon: <FaFileInvoiceDollar className="text-xs text-violet-600" /> },
  { id: "Sales Returns", needs: "salesreturn", label: "Sales Returns", icon: <FaUndoAlt className="text-xs text-amber-600" /> },
  { id: "Purchase Returns", needs: "purchasereturn", label: "Purchase Returns", icon: <FaUndoAlt className="text-xs text-orange-600" /> },
  { id: "Stock Transfers", needs: "transferstock", label: "Stock Transfers", icon: <FaExchangeAlt className="text-xs text-cyan-600" /> },
  { id: "Stock Adjustments", needs: "stockadjustments", label: "Stock Adjustments", icon: <FaAdjust className="text-xs text-pink-600" /> },
];

// "YYYY-MM-DD" shifted by N days on the local calendar.
const shiftYMD = (ymd: string, days: number): string | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
  if (!m) return null;
  return normalizeToYMD(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
};

// "cash" → "Cash"; "-" when empty.
const cap = (v: any) => (v ? String(v).charAt(0).toUpperCase() + String(v).slice(1) : "-");
// Same document prefixes as the Sales / Purchase reports.
const docNo = (prefix: string, n: any) => (String(n || "").startsWith(`${prefix}-`) ? String(n) : `${prefix}-${n ?? ""}`);

// "Product - Variant × 2 Pcs", as in the Sales / Purchase reports.
const productLine = (name: string, variant: any, qty: any, line?: any) => {
  const unit = line?.salesunitid?.unitname || line?.purchaseunitid?.unitname;
  return `${name}${variant ? ` - ${variant}` : ""} × ${Math.abs(Number(qty) || 0)}${unit ? ` ${unit}` : ""}`;
};

const ProductStatementReport: React.FC = () => {
  const tabs = useShownTabs(reportTabsObj);
  const [activeTab, setActiveTab] = useState(tabs[0]?.id || "");
  // A module switched off moves the page to the first tab still shown.
  useEffect(() => { if (tabs.length && !tabs.some((t) => t.id === activeTab)) setActiveTab(tabs[0].id); }, [tabs, activeTab]);
  const [filters, setFilters] = useState({});
  const [appliedFilters, setAppliedFilters] = useState({} as any);

  // Same adminid/branchid scoping as the existing hooks.
  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);
  const adminid = type === 'admin' ? admin?.id : type === 'branch' ? branch?.admin?.id : type === 'staff' ? staff?.admin?.id : undefined;
  const branchid = type === 'admin' ? selectedBranchId : type === 'branch' ? branch?.id : type === 'staff' ? staff?.branchid?.id : undefined;

  // Load only the picker until a product is chosen, then only the active tab's sources.
  const selected = !!appliedFilters.product;
  const all = activeTab === "Complete Statement";
  const need = (tab: string) => selected && (all || activeTab === tab);

  const { data: productData } = useQuery(PRODUCT_REPORT_PRODUCT_OPTIONS, {
    variables: { filter: { adminid, branchid, status: true }, limit: 0, offset: 0 },
    skip: !adminid,
    fetchPolicy: "cache-and-network",
  });
  // Include cancelled bills: a cancellation is a stock movement. No server date filter on invoices.
  const { data: salesData } = useQuery(PRODUCT_REPORT_SALES_INVOICES, {
    variables: { filter: { adminid, branchid } },
    skip: !need("Sales Invoices"),
  });
  const { data: purchaseData } = useQuery(PRODUCT_REPORT_PURCHASE_INVOICES, {
    variables: { filter: { adminid, branchid } },
    skip: !need("Purchase Invoices"),
  });
  // Returns ranged server-side a day wider; exact range applied below.
  const retFrom = appliedFilters.fromDate ? shiftYMD(appliedFilters.fromDate, -1) : null;
  const retToDay = appliedFilters.toDate ? shiftYMD(appliedFilters.toDate, 1) : null;
  const retRange = {
    ...(retFrom ? { returndateFrom: retFrom } : {}),
    ...(retToDay ? { returndateTo: `${retToDay}\uffff` } : {}),
  };
  const { data: salesReturnData } = useQuery(PRODUCT_REPORT_SALES_RETURNS, {
    variables: { filter: { adminid, branchid, ...retRange } },
    skip: !need("Sales Returns"),
    fetchPolicy: "cache-and-network",
  });
  const { data: purchaseReturnData } = useQuery(PRODUCT_REPORT_PURCHASE_RETURNS, {
    variables: { filter: { adminid, branchid, ...retRange } },
    skip: !need("Purchase Returns"),
    fetchPolicy: "cache-and-network",
  });
  // Orders don't move stock, so they get their own tab and stay out of the statement.
  const { data: salesOrderData } = useQuery(PRODUCT_REPORT_SALES_ORDERS, {
    variables: {
      filter: {
        adminid, branchid, includeConverted: true,
        ...(retFrom ? { billdateFrom: retFrom } : {}),
        ...(retToDay ? { billdateTo: `${retToDay}\uffff` } : {}),
      },
    },
    skip: !selected || activeTab !== "Sales Orders",
    fetchPolicy: "cache-and-network",
  });
  const { data: transferData } = useQuery(PRODUCT_REPORT_TRANSFER_STOCKS, {
    variables: { adminId: adminid, frombranchid: branchid },
    skip: !need("Stock Transfers"),
  });
  const { data: branchData } = useQuery(PRODUCT_REPORT_BRANCHES, {
    variables: { adminId: adminid },
    skip: !adminid || !need("Stock Transfers"),
  });
  // Scoped to this admin/branch like every other source on the page.
  const { data: adjustmentData } = useQuery(PRODUCT_REPORT_STOCK_ADJUSTMENTS, {
    variables: { filter: { adminid, branchid, status: true }, limit: 0, offset: 0 },
    skip: !need("Stock Adjustments"),
  });

  const products: any[] = productData?.getProductServices || [];
  const salesInvoices = useMemo(() => [...(salesData?.getSalesInvoices || [])].reverse(), [salesData]);
  const salesOrders = useMemo(() => [...(salesOrderData?.getSalesOrders || [])].reverse(), [salesOrderData]);
  const purchaseInvoices = useMemo(() => [...(purchaseData?.getPurchaseInvoices || [])].reverse(), [purchaseData]);
  const salesReturns = useMemo(() => [...(salesReturnData?.getSalesReturns || [])].reverse(), [salesReturnData]);
  const purchaseReturns = useMemo(() => [...(purchaseReturnData?.getPurchaseReturns || [])].reverse(), [purchaseReturnData]);
  const transfers = useMemo(() => [...(transferData?.getTransferStocks || [])].reverse(), [transferData]);
  const adjustments = useMemo(() => [...(adjustmentData?.getStockAdjustments || [])].reverse(), [adjustmentData]);
  const branchNames = useMemo(() => {
    const m = new Map<string, string>();
    (branchData?.getBranches || []).forEach((b: any) => m.set(b.id, b.branchname));
    return m;
  }, [branchData]);
  const productName = useMemo(
    () => products.find((x: any) => x.id === appliedFilters.product)?.name || "Product",
    [products, appliedFilters.product]
  );
  // Variant names, since transfer/adjustment lines only carry the variant id.
  const variantNames = useMemo(() => {
    const m = new Map<string, string>();
    const p = products.find((x: any) => x.id === appliedFilters.product);
    (p?.productvariants || []).forEach((v: any) => m.set(v.id, v.name));
    return m;
  }, [products, appliedFilters.product]);

  useEffect(() => {
    const to = todayYMD();
    const from = shiftDaysYMD(-365);
    setFilters({ fromDate: from, toDate: to });
    setAppliedFilters({ fromDate: from, toDate: to });
  }, []);

  const productOptions = products.map((p: any) => ({
    label: p.name,
    value: p.id,
  }));

  const productSalesInvoices = useMemo(() => {
    if (!appliedFilters.product) return [];
    return salesInvoices
      .filter((inv: any) => {
        const hasProduct = (inv.productservice || []).some((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return hasProduct;
      })
      .flatMap((inv: any) => {
        // Every line of this product (one per variant), not only the first.
        const productItems = (inv.productservice || []).filter((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return productItems.flatMap((productItem: any) => {
          const cancelled = inv.cancelStatus === "cancelled";
          const rows = [{
            transactionType: "Sales Invoice",
            invoiceNo: docNo("INV", inv.billnumber),
            date: formatDateDMY(inv.billdate),
            dateYMD: normalizeToYMD(inv.billdate),
            party: partyLabel(inv.partyacc) || "-",
            paymentType: cap(inv.paymenttype),
            quantity: productItem.qty || 0,
            rate: productItem.rate || 0,
            discount: productItem.discount || 0,
            amount: productItem.amount || 0,
            product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
            status: cancelled ? "Cancelled" : "Active",
            remarks: cancelled ? "Cancelled — see reversal below" : "-",
          }];
          // Cancellation gets its own row, dated when it happened.
          if (cancelled) {
            // Negative so the sale and its reversal net to zero in totals.
            rows.push({
              transactionType: "Sales Invoice Cancelled",
              invoiceNo: docNo("INV", inv.billnumber),
              date: formatDateDMY(inv.cancelledAt || inv.billdate),
              dateYMD: normalizeToYMD(inv.cancelledAt || inv.billdate),
              party: partyLabel(inv.partyacc) || "-",
              paymentType: cap(inv.paymenttype),
              quantity: -(productItem.qty || 0),
              rate: productItem.rate || 0,
              discount: -(productItem.discount || 0),
              amount: -(productItem.amount || 0),
              product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
              status: "Cancelled",
              remarks: `Stock returned${inv.cancelReason ? ` — ${inv.cancelReason}` : ""}`,
            });
          }
          return rows;
        });
      });
  }, [salesInvoices, appliedFilters.product, productName]);

  const productSalesOrders = useMemo(() => {
    if (!appliedFilters.product) return [];
    return salesOrders.flatMap((o: any) =>
      (o.productservice || [])
        .filter((ps: any) => ps.productserviceid?.id === appliedFilters.product)
        .map((ps: any) => {
          const st = o.orderStatus || "pending";
          return {
            invoiceNo: `SO-${o.billnumber}`,
            date: formatDateDMY(o.billdate),
            dateYMD: normalizeToYMD(o.billdate),
            party: partyLabel(o.partyacc) || "-",
            paymentType: cap(o.paymenttype),
            quantity: ps.qty || 0,
            rate: ps.rate || 0,
            discount: ps.discount || 0,
            amount: ps.amount || 0,
            product: productLine(productName, ps.variantid?.name, ps.qty, ps),
            status: st.charAt(0).toUpperCase() + st.slice(1),
            invoiceRef: o.isConverted && o.invoicenumber ? o.invoicenumber : "-",
            remarks: st === "cancelled" && o.cancelReason ? o.cancelReason : "-",
          };
        })
    );
  }, [salesOrders, appliedFilters.product, productName]);

  const productPurchaseInvoices = useMemo(() => {
    if (!appliedFilters.product) return [];
    return purchaseInvoices
      .filter((inv: any) => {
        const hasProduct = (inv.productservice || []).some((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return hasProduct;
      })
      .flatMap((inv: any) => {
        // Every line of this product (one per variant), not only the first.
        const productItems = (inv.productservice || []).filter((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return productItems.flatMap((productItem: any) => {
          const cancelled = inv.cancelStatus === "cancelled";
          const rows = [{
            transactionType: "Purchase Invoice",
            invoiceNo: docNo("INV", inv.billnumber),
            date: formatDateDMY(inv.billdate),
            dateYMD: normalizeToYMD(inv.billdate),
            party: partyLabel(inv.partyacc) || "-",
            paymentType: cap(inv.paymenttype),
            quantity: productItem.qty || 0,
            rate: productItem.rate || 0,
            discount: productItem.discount || 0,
            amount: productItem.amount || 0,
            product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
            status: cancelled ? "Cancelled" : "Active",
            remarks: cancelled ? "Cancelled — see reversal below" : "-",
          }];
          // Purchase cancellation: the goods went back out.
          if (cancelled) {
            // Signed so the pair nets to zero in totals.
            rows.push({
              transactionType: "Purchase Invoice Cancelled",
              invoiceNo: docNo("INV", inv.billnumber),
              date: formatDateDMY(inv.cancelledAt || inv.billdate),
              dateYMD: normalizeToYMD(inv.cancelledAt || inv.billdate),
              party: partyLabel(inv.partyacc) || "-",
              paymentType: cap(inv.paymenttype),
              quantity: -(productItem.qty || 0),
              rate: productItem.rate || 0,
              discount: -(productItem.discount || 0),
              amount: -(productItem.amount || 0),
              product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
              status: "Cancelled",
              remarks: `Stock reversed${inv.cancelReason ? ` — ${inv.cancelReason}` : ""}`,
            });
          }
          return rows;
        });
      });
  }, [purchaseInvoices, appliedFilters.product, productName]);

  const productSalesReturns = useMemo(() => {
    if (!appliedFilters.product) return [];
    return salesReturns
      .filter((ret: any) => {
        const hasProduct = (ret.productservice || []).some((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return hasProduct;
      })
      .flatMap((ret: any) => {
        // Every line of this product (one per variant), not only the first.
        const productItems = (ret.productservice || []).filter((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return productItems.flatMap((productItem: any) => {
          return [{
            transactionType: "Sales Return",
            invoiceNo: docNo("CN", ret.returnNumber || ret.billnumber || ret.id),
            date: formatDateDMY(ret.returnDate || ret.returndate || ret.createdAt),
            dateYMD: normalizeToYMD(ret.returnDate || ret.returndate || ret.createdAt),
            party: partyLabel(ret.partyacc) || "-",
            paymentType: cap(ret.paymenttype),
            quantity: productItem.qty || 0,
            rate: productItem.rate || 0,
            discount: productItem.discount || 0,
            amount: productItem.amount || 0,
            product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
            status: "Active",
            remarks: ret.remarks || ret.reason || "-",
          }];
        });
      });
  }, [salesReturns, appliedFilters.product, productName]);

  const productPurchaseReturns = useMemo(() => {
    if (!appliedFilters.product) return [];
    return purchaseReturns
      .filter((ret: any) => {
        const hasProduct = (ret.productservice || []).some((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return hasProduct;
      })
      .flatMap((ret: any) => {
        // Every line of this product (one per variant), not only the first.
        const productItems = (ret.productservice || []).filter((ps: any) => ps.productserviceid?.id === appliedFilters.product);
        return productItems.flatMap((productItem: any) => {
          return [{
            transactionType: "Purchase Return",
            invoiceNo: docNo("DN", ret.returnNumber || ret.billnumber || ret.id),
            date: formatDateDMY(ret.returnDate || ret.returndate || ret.createdAt),
            dateYMD: normalizeToYMD(ret.returnDate || ret.returndate || ret.createdAt),
            party: partyLabel(ret.partyacc) || "-",
            paymentType: cap(ret.paymenttype),
            quantity: productItem.qty || 0,
            rate: productItem.rate || 0,
            discount: productItem.discount || 0,
            amount: productItem.amount || 0,
            product: productLine(productName, productItem.variantid?.name, productItem.qty, productItem),
            status: "Active",
            remarks: ret.remarks || ret.reason || "-",
          }];
        });
      });
  }, [purchaseReturns, appliedFilters.product, productName]);

  const productTransfers = useMemo(() => {
    if (!appliedFilters.product) return [];
    // One row per matching transfer item.
    return transfers.flatMap((t: any) =>
      (t.items || [])
        .filter((it: any) => it.productid === appliedFilters.product)
        .map((it: any) => ({
          transactionType: "Stock Transfer",
          invoiceNo: t.vouchernumber || t.id,
          date: formatDateDMY(t.transferdate),
          dateYMD: normalizeToYMD(t.transferdate),
          party: `${branchNames.get(t.frombranchid) || t.frombranchid} → ${branchNames.get(t.tobranchid) || t.tobranchid}`,
          quantity: it.transferqty || 0,
          paymentType: "-",
          rate: it.rate ?? "-",
          discount: "-",
          amount: it.amount ?? "-",
          status: "-",
          product: productLine(productName, it.variantid && (variantNames.get(it.variantid) || it.variantid), it.transferqty),
          remarks: t.narration || "-",
        }))
    );
  }, [transfers, appliedFilters.product, branchNames, variantNames, productName]);

  const productAdjustments = useMemo(() => {
    if (!appliedFilters.product) return [];
    // One row per line, signed (Excess in, Shortage out) so the total is net change.
    return adjustments.flatMap((adj: any) => {
      const sign = adj.type === "Shortage" ? -1 : 1;
      return (adj.items || [])
        .filter((it: any) => it?.productid?.id === appliedFilters.product)
        .map((it: any) => ({
          transactionType: `Stock Adjustment${adj.type ? ` (${adj.type})` : ""}`,
          invoiceNo: adj.vouchernumber || adj.id,
          date: formatDateDMY(adj.adjustmentdate || adj.createdAt),
          dateYMD: normalizeToYMD(adj.adjustmentdate || adj.createdAt),
          party: "-",
          paymentType: "-",
          quantity: sign * (it.quantity || 0),
          rate: it.rate ?? "-",
          discount: "-",
          status: "-",
          amount: sign * (it.amount || 0),
          product: productLine(productName, it.variantid && (variantNames.get(it.variantid) || it.variantid), it.quantity),
          remarks: [adj.type, adj.reason].filter(Boolean).join(" — ") || "-",
        }));
    });
  }, [adjustments, appliedFilters.product, variantNames, productName]);

  const completeStatement = useMemo(() => {
    const combined = [
      ...productSalesInvoices,
      ...productPurchaseInvoices,
      ...productSalesReturns,
      ...productPurchaseReturns,
      ...productTransfers,
      ...productAdjustments,
    ];
    return combined.filter((item: any) => {
      const from = appliedFilters.fromDate;
      const to = appliedFilters.toDate;
      if (from && item.dateYMD && item.dateYMD < from) return false;
      if (to && item.dateYMD && item.dateYMD > to) return false;
      return true;
    }).sort((a: any, b: any) => {
      if (a.dateYMD === b.dateYMD) return 0;
      return a.dateYMD > b.dateYMD ? -1 : 1;
    });
  }, [productSalesInvoices, productPurchaseInvoices, productSalesReturns, productPurchaseReturns, productTransfers, productAdjustments, appliedFilters.fromDate, appliedFilters.toDate]);

  const filterByDateRange = (data: any[]) => {
    return data.filter((item: any) => {
      const from = appliedFilters.fromDate;
      const to = appliedFilters.toDate;
      if (from && item.dateYMD && item.dateYMD < from) return false;
      if (to && item.dateYMD && item.dateYMD > to) return false;
      return true;
    });
  };

  let tableData: any[] = [];
  let columns: any[] = [];
  let filterFields: ReportFilterField[] = [];

  switch (activeTab) {
    case "Complete Statement":
      tableData = completeStatement;
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Type", key: "transactionType" },
        { label: "Invoice/Ref No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
        { label: "Remarks", key: "remarks" },
      ];
      break;
    case "Sales Orders":
      tableData = filterByDateRange(productSalesOrders);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Order No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
        { label: "Invoice No", key: "invoiceRef" },
        { label: "Remarks", key: "remarks" },
      ];
      break;
    case "Sales Invoices":
      tableData = filterByDateRange(productSalesInvoices);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Bill No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party A/c", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
      ];
      break;
    case "Purchase Invoices":
      tableData = filterByDateRange(productPurchaseInvoices);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Bill No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party A/c", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
      ];
      break;
    case "Sales Returns":
      tableData = filterByDateRange(productSalesReturns);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "CN No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
        { label: "Remarks", key: "remarks" },
      ];
      break;
    case "Purchase Returns":
      tableData = filterByDateRange(productPurchaseReturns);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "DN No", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Party", key: "party" },
        { label: "Payment Type", key: "paymentType" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Rate (₹)", key: "rate", numeric: true },
        { label: "Discount (₹)", key: "discount", numeric: true },
        { label: "Amount (₹)", key: "amount", numeric: true },
        { label: "Status", key: "status" },
        { label: "Remarks", key: "remarks" },
      ];
      break;
    case "Stock Transfers":
      tableData = filterByDateRange(productTransfers);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Transfer ID", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Branch Transfer", key: "party" },
        { label: "Product", key: "product" },
        { label: "Qty", key: "quantity", numeric: true },
        { label: "Remarks", key: "remarks" },
      ];
      break;
    case "Stock Adjustments":
      tableData = filterByDateRange(productAdjustments);
      columns = [
        { label: "Seq No", key: "seqNo" },
        { label: "Adjustment ID", key: "invoiceNo" },
        { label: "Date", key: "date" },
        { label: "Product", key: "product" },
        { label: "Adjustment Qty", key: "quantity", numeric: true },
        { label: "Reason", key: "remarks" },
      ];
      break;
  }

  tableData = tableData.map((r, i) => ({ ...r, seqNo: i + 1 }));

  filterFields = [
    { name: "product", label: "Select Product", type: "select", options: productOptions, searchable: true, required: true },
    { name: "fromDate", label: "From Date", type: "date" },
    { name: "toDate", label: "To Date", type: "date" },
  ];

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
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
        <ReportTable
          moduleId="reports.product"
          title="Product Statement Report"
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
          exportFileName="ProductStatementReport"
          showTotals
        />
      </div>
    </HomeLayout>
  );
};

export default ProductStatementReport;
