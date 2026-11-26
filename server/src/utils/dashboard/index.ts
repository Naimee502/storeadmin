import { Types } from "mongoose";
import { SalesInvoice } from "../../models/salesinvoice";
import { PurchaseInvoice } from "../../models/purchaseinvoice";
import { SalesOrder } from "../../models/salesorder";
import { PurchaseOrder } from "../../models/purchaseorder";
import { SalesReturn } from "../../models/salesreturn";
import { PurchaseReturn } from "../../models/purchasereturn";
import { ExpenseNote } from "../../models/expensenote";
import { Payment } from "../../models/payments";
import { TransferStock } from "../../models/transferstock";
import { Account } from "../../models/accounts";
import { StaffAccount } from "../../models/staffaccounts";
import { Category } from "../../models/categories";
import { ProductService } from "../../models/products";
import { Attendance, LeaveRequest } from "../../models/attendance";
import { Transaction } from "../../models/transactions";
import { AccountLedger } from "../../models/accountledgers";
import { AccountGroup } from "../../models/accountgroups";
import { convertToBaseUnit } from "../unitconversation";
import { istDate } from "../ist";
import { TenantError, type TenantScope } from "../tenant";
import { buildProductListQuery, stockLookup } from "../../graphql/resolvers/products";
import { hiddenReturnedInvoiceIds as hiddenSalesIds } from "../../graphql/resolvers/salesinvoice";
import { hiddenReturnedInvoiceIds as hiddenPurchaseIds } from "../../graphql/resolvers/purchaseinvoice";

// Dashboard figures, worked out in Mongo so the browser gets totals, not every bill.

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: any) => Number(v) || 0;
const key = (...parts: any[]) => parts.map((p) => (p ? String(p) : "")).join(":");

/** Low stock, same rule as Stock Reports > Low Stock: below minimum, or at / below the reorder level. */
export const isLowStock = (stock: number, v: any) => {
  const min = Number(v?.minimumstock) || 0;
  const reorder = Number(v?.reorderlevel) || 0;
  return (min > 0 && stock < min) || (reorder > 0 && stock <= reorder);
};

/** Current Indian financial year as YYYY-MM-DD bounds. */
export const currentFy = () => {
  const t = istDate();
  const y = Number(t.slice(0, 4));
  const start = Number(t.slice(5, 7)) >= 4 ? y : y - 1;
  return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
};

const monthsBetween = (from: string, to: string) => {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const ey = Number(to.slice(0, 4));
  const em = Number(to.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
};

// Text dates are stored as YYYY-MM-DD…, so the first 10 characters are the day.
const dayOfText = (field: string) => ({ $substrCP: [{ $ifNull: [{ $toString: field }, ""] }, 0, 10] });
const monthOfDate = (field: string) => ({ $dateToString: { format: "%Y-%m", date: field, timezone: "+05:30" } });

type Line = { d: string; h: boolean; p: any; v: any; u: any; q: number; taxable: number };

/** Bill lines grouped by day, product, variant and unit. */
const linesOf = (model: any, match: any, dateField: string, unitField: string, lineField = "productservice", qtyField = "qty", hidden: any[] = []): Promise<Line[]> =>
  model.aggregate([
    { $match: match },
    { $unwind: `$${lineField}` },
    {
      $group: {
        _id: {
          d: dateField ? dayOfText(`$${dateField}`) : "",
          h: { $in: ["$_id", hidden] },
          p: `$${lineField}.${lineField === "items" ? "productid" : "productserviceid"}`,
          v: `$${lineField}.variantid`,
          u: `$${lineField}.${unitField}`,
        },
        q: { $sum: { $multiply: [{ $ifNull: [`$${lineField}.${qtyField}`, 0] }, { $ifNull: [`$${lineField}.unitqty`, 1] }] } },
        taxable: {
          $sum: {
            $multiply: [
              { $subtract: [{ $ifNull: [`$${lineField}.rate`, 0] }, { $ifNull: [`$${lineField}.discount`, 0] }] },
              { $ifNull: [`$${lineField}.${qtyField}`, 0] },
            ],
          },
        },
      },
    },
  ]).then((rows: any[]) => rows.map((r) => ({ d: r._id.d, h: !!r._id.h, p: r._id.p, v: r._id.v, u: r._id.u, q: num(r.q), taxable: num(r.taxable) })));

/** Bill totals per day: amount with GST, and the GST on items and other charges; h = hidden by the list. */
const billDays = (model: any, match: any, dateField: string, hidden: any[] = []) =>
  model.aggregate([
    { $match: match },
    {
      $group: {
        _id: { d: dayOfText(`$${dateField}`), h: { $in: ["$_id", hidden] } },
        amount: { $sum: { $ifNull: ["$totalamount", 0] } },
        gst: { $sum: { $add: [{ $ifNull: ["$totalgst", 0] }, { $sum: { $ifNull: ["$othercharges.gstamount", []] } }] } },
        count: { $sum: 1 },
      },
    },
  ]).then((rows: any[]) => rows.map((r) => ({ d: String(r._id.d), h: !!r._id.h, amount: num(r.amount), gst: num(r.gst), count: num(r.count) })));

export async function dashboardSummary(scope: TenantScope, context: any, range: { from?: string | null; to?: string | null }) {
  const fy = currentFy();
  const from = range.from && YMD.test(range.from) ? range.from : fy.from;
  const to = range.to && YMD.test(range.to) ? range.to : fy.to;
  if (from > to) throw new TenantError("From date must be on or before To date.", "BAD_USER_INPUT");
  const months = monthsBetween(from, to);
  if (months.length > 36) throw new TenantError("Choose a range of up to 3 years.", "BAD_USER_INPUT");

  const adminid = scope.adminid;
  const branchid = scope.branchid;
  // Same reach as the lists: a staff login only counts what it made.
  const own: any = {};
  if (branchid) own.branchid = branchid;
  if (scope.userType === "staff" && scope.userId) own.createdby_id = scope.userId;

  const textIn = { $gte: from, $lte: `${to}￿` };
  const dateIn = { $gte: new Date(`${from}T00:00:00.000+05:30`), $lte: new Date(`${to}T23:59:59.999+05:30`) };
  const live = { adminid, ...own, status: true, cancelStatus: { $ne: "cancelled" } };

  const siMatch = { ...live, billdate: textIn };
  const piMatch = { ...live, billdate: textIn };
  const srMatch = { adminid, ...own, status: true, returndate: textIn };
  const prMatch = { adminid, ...own, status: true, returndate: textIn };
  // Same rule as the order reports: an order cancelled either way is not live.
  const soLive = { ...live, orderStatus: { $ne: "cancelled" } };
  const poLive = { ...live, orderStatus: { $ne: "cancelled" } };
  const trMatch: any = { admin: adminid, status: true, transferdate: textIn };
  if (branchid) trMatch.frombranchid = branchid;
  if (own.createdby_id) trMatch.createdby_id = own.createdby_id;

  // Bills the invoice lists and reports hide as fully returned: kept for profit and stock, left out of sales totals.
  const [siHidden, piHidden] = await Promise.all([hiddenSalesIds(siMatch), hiddenPurchaseIds(piMatch)]);

  const [
    siDays, srDays, piDays, prDays,
    siLines, srLines, piLines, trLines, trCount,
    expenseMonths, cash,
    soPeriod, poPeriod, soPendingNow, poPendingNow, soMonths,
    siBySalesman, soBySalesman,
  ] = await Promise.all([
    billDays(SalesInvoice, siMatch, "billdate", siHidden),
    billDays(SalesReturn, srMatch, "returndate"),
    billDays(PurchaseInvoice, piMatch, "billdate", piHidden),
    billDays(PurchaseReturn, prMatch, "returndate"),
    linesOf(SalesInvoice, siMatch, "billdate", "salesunitid", "productservice", "qty", siHidden),
    linesOf(SalesReturn, srMatch, "returndate", "salesunitid"),
    linesOf(PurchaseInvoice, piMatch, "", "purchaseunitid"),
    linesOf(TransferStock, trMatch, "", "transferunitid", "items", "transferqty"),
    TransferStock.countDocuments(trMatch),
    ExpenseNote.aggregate([
      { $match: { adminid, ...own, status: true, expensedate: dateIn } },
      { $group: { _id: monthOfDate("$expensedate"), amount: { $sum: { $ifNull: ["$totalamount", 0] } }, gst: { $sum: { $ifNull: ["$totalgst", 0] } }, count: { $sum: 1 } } },
    ]),
    // Old gold taken against a bill is booked as a receipt but is not cash.
    Payment.aggregate([
      { $match: { adminid, ...own, status: true, paymentdate: dateIn } },
      {
        $group: {
          _id: null,
          cashIn: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $and: [{ $eq: ["$type", "receipt"] }, { $not: [{ $and: [{ $eq: ["$mode", "other"] }, { $eq: ["$reference", "Old Gold"] }] }] }] },
                    { $and: [{ $eq: ["$type", "refund"] }, { $in: ["PurchaseReturn", { $ifNull: ["$invoices.invoicemodel", []] }] }] },
                  ],
                },
                { $ifNull: ["$amount", 0] },
                0,
              ],
            },
          },
          cashOut: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ["$type", "payment"] },
                    { $and: [{ $eq: ["$type", "refund"] }, { $in: ["SalesReturn", { $ifNull: ["$invoices.invoicemodel", []] }] }] },
                  ],
                },
                { $ifNull: ["$amount", 0] },
                0,
              ],
            },
          },
        },
      },
    ]),
    SalesOrder.aggregate([
      { $match: { ...soLive, billdate: textIn } },
      { $group: { _id: { $eq: ["$isConverted", true] }, count: { $sum: 1 } } },
    ]),
    PurchaseOrder.aggregate([
      { $match: { ...poLive, billdate: textIn } },
      { $group: { _id: { $eq: ["$isConverted", true] }, count: { $sum: 1 } } },
    ]),
    SalesOrder.countDocuments({ ...soLive, isConverted: { $ne: true } }),
    PurchaseOrder.countDocuments({ ...poLive, isConverted: { $ne: true } }),
    SalesOrder.aggregate([
      { $match: { ...soLive, billdate: textIn } },
      { $group: { _id: { $substrCP: [{ $ifNull: [{ $toString: "$billdate" }, ""] }, 0, 7] }, amount: { $sum: { $ifNull: ["$totalamount", 0] } } } },
    ]),
    SalesInvoice.aggregate([
      { $match: { ...siMatch, _id: { $nin: siHidden } } },
      { $group: { _id: "$salesmenid", amount: { $sum: { $ifNull: ["$totalamount", 0] } } } },
    ]),
    SalesOrder.aggregate([
      { $match: { ...soLive, billdate: textIn } },
      { $group: { _id: "$salesmenid", amount: { $sum: { $ifNull: ["$totalamount", 0] } } } },
    ]),
  ]);

  // Products on these lines, for base units, cost and category.
  const productIds = new Set<string>();
  [siLines, srLines, piLines, trLines].forEach((rows) => rows.forEach((l) => l.p && productIds.add(String(l.p))));
  const products: any[] = productIds.size
    ? await ProductService.find({ _id: { $in: Array.from(productIds).map((x) => new Types.ObjectId(x)) }, adminid })
        .select("isservice categoryid productvariants._id productvariants.baseunitid productvariants.purchaseunitid productvariants.purchaserate productvariants.unitconversions")
        .lean()
    : [];
  const productById = new Map<string, any>(products.map((p) => [String(p._id), p]));
  const variantOf = (l: Line) => {
    const vs: any[] = productById.get(String(l.p))?.productvariants || [];
    if (l.v) return vs.find((v) => String(v._id) === String(l.v));
    return vs.length === 1 ? vs[0] : undefined;
  };
  const baseQty = (l: Line) => convertToBaseUnit(l.q, l.u ? String(l.u) : undefined, variantOf(l) as any);
  const isGoods = (l: Line) => !productById.get(String(l.p))?.isservice;
  // Cost of one base unit at the variant's current purchase rate, like Profit Margin Analysis.
  const costPerBase = (l: Line): number | null => {
    const v: any = variantOf(l);
    const rate = Number(v?.purchaserate);
    if (!v || !Number.isFinite(rate) || rate <= 0) return null;
    const factor = convertToBaseUnit(1, v.purchaseunitid ? String(v.purchaseunitid) : undefined, v);
    return rate / (factor > 0 ? factor : 1);
  };
  const missingCost = new Set<string>();
  const costOf = (l: Line) => {
    if (!isGoods(l)) return 0;
    const c = costPerBase(l);
    if (c === null) { missingCost.add(key(l.p, l.v)); return 0; }
    return baseQty(l) * c;
  };

  // Month rows.
  const blank = () => ({
    sales: 0, salesCount: 0, units: 0, netSales: 0, cogs: 0,
    salesReturns: 0, returnsNet: 0, returnCogs: 0,
    purchases: 0, purchaseReturns: 0, orders: 0, expenses: 0, expensesNet: 0, income: 0, otherExpenses: 0,
  });
  const byMonth = new Map(months.map((m) => [m, blank()]));
  const monthRow = (ymd: string) => byMonth.get(String(ymd).slice(0, 7));
  const days = new Map<string, { sales: number; count: number; units: number }>();
  const dayRow = (d: string) => {
    if (!days.has(d)) days.set(d, { sales: 0, count: 0, units: 0 });
    return days.get(d)!;
  };

  for (const d of siDays) {
    const m = monthRow(d.d);
    if (m) m.netSales += d.amount - d.gst;
    if (d.h) continue;
    if (m) { m.sales += d.amount; m.salesCount += d.count; }
    const day = dayRow(d.d);
    day.sales += d.amount;
    day.count += d.count;
  }
  for (const d of srDays) {
    const m = monthRow(d.d);
    if (m) { m.salesReturns += d.amount; m.returnsNet += d.amount - d.gst; }
  }
  for (const d of piDays) { const m = monthRow(d.d); if (m && !d.h) m.purchases += d.amount; }
  for (const d of prDays) { const m = monthRow(d.d); if (m) m.purchaseReturns += d.amount; }
  for (const e of expenseMonths as any[]) {
    const m = byMonth.get(e._id);
    if (m) { m.expenses += num(e.amount); m.expensesNet += num(e.amount) - num(e.gst); }
  }
  for (const o of soMonths as any[]) { const m = byMonth.get(o._id); if (m) m.orders += num(o.amount); }

  const categoryAmount = new Map<string, number>();
  let soldOut = 0;
  for (const l of siLines) {
    const q = baseQty(l);
    const m = monthRow(l.d);
    if (m) m.cogs += costOf(l);
    if (isGoods(l)) soldOut += q;
    if (l.h) continue;
    if (m) m.units += q;
    dayRow(l.d).units += q;
    const cat = productById.get(String(l.p))?.categoryid;
    const ck = cat ? String(cat) : "";
    categoryAmount.set(ck, (categoryAmount.get(ck) || 0) + l.taxable);
  }
  for (const l of srLines) { const m = monthRow(l.d); if (m) m.returnCogs += costOf(l); }
  const purchasedIn = piLines.filter(isGoods).reduce((s, l) => s + baseQty(l), 0);
  const transferredOut = trLines.reduce((s, l) => s + baseQty(l), 0);

  // Profit & Loss from the ledgers, with the purchase ledgers replaced by the cost of the goods actually sold,
  // so stock bought and still on the shelf is not counted as a loss. GST ledgers are assets / liabilities, so they stay out.
  const jMatch: any = { adminid, status: true, transactiondate: dateIn };
  if (branchid) jMatch.branchid = branchid;
  if (own.createdby_id) jMatch.createdby_id = own.createdby_id;
  const journal: any[] = await Transaction.aggregate([
    { $match: jMatch },
    { $unwind: "$entries" },
    {
      $group: {
        _id: { m: monthOfDate("$transactiondate"), l: "$entries.ledgerid" },
        dr: { $sum: { $ifNull: ["$entries.debit", 0] } },
        cr: { $sum: { $ifNull: ["$entries.credit", 0] } },
      },
    },
  ]);
  const ledgerRows: any[] = journal.length
    ? await AccountLedger.find({ _id: { $in: Array.from(new Set(journal.map((j) => String(j._id.l)))) } }).select("accountgroupid").lean()
    : [];
  const groupRows: any[] = ledgerRows.length
    ? await AccountGroup.find({ _id: { $in: ledgerRows.map((l) => l.accountgroupid).filter(Boolean) } }).select("accountgroupname category").lean()
    : [];
  const groupById = new Map(groupRows.map((g) => [String(g._id), g]));
  const groupOfLedger = new Map(ledgerRows.map((l) => [String(l._id), groupById.get(String(l.accountgroupid))]));
  const pnlGroups = new Map<string, { section: string; group: string; amount: number }>();
  for (const j of journal) {
    const g: any = groupOfLedger.get(String(j._id.l));
    const cat = String(g?.category || "").toLowerCase();
    const name = String(g?.accountgroupname || "");
    if (cat !== "income" && cat !== "expenses") continue;
    if (cat === "expenses" && name.trim().toLowerCase() === "purchase account") continue;
    const amount = cat === "income" ? num(j.cr) - num(j.dr) : num(j.dr) - num(j.cr);
    const m = byMonth.get(j._id.m);
    if (m) {
      if (cat === "income") m.income += amount;
      else m.otherExpenses += amount;
    }
    const key = `${cat}:${name}`;
    if (!pnlGroups.has(key)) pnlGroups.set(key, { section: cat, group: name || "Ungrouped", amount: 0 });
    pnlGroups.get(key)!.amount += amount;
  }

  const monthRows = months.map((month) => {
    const m = byMonth.get(month)!;
    const profit = m.income - (m.cogs - m.returnCogs) - m.otherExpenses;
    return {
      month,
      sales: r2(m.sales), salesCount: m.salesCount, units: r2(m.units), netSales: r2(m.netSales), cogs: r2(m.cogs),
      salesReturns: r2(m.salesReturns), returnsNet: r2(m.returnsNet), returnCogs: r2(m.returnCogs),
      purchases: r2(m.purchases), purchaseReturns: r2(m.purchaseReturns), orders: r2(m.orders),
      expenses: r2(m.expenses), expensesNet: r2(m.expensesNet), income: r2(m.income), otherExpenses: r2(m.otherExpenses), profit: r2(profit),
    };
  });
  const sum = (f: (m: any) => number) => r2(monthRows.reduce((s, m) => s + f(m), 0));
  const countOf = (rows: any[]) => rows.reduce((s, r) => s + num(r.count), 0);
  const amountOf = (rows: any[]) => r2(rows.reduce((s, r) => s + num(r.amount), 0));

  // Names for categories and salesmen.
  const catIds = Array.from(categoryAmount.keys()).filter(Boolean);
  const salesmanIds = Array.from(new Set([...siBySalesman, ...soBySalesman].map((r: any) => r._id).filter(Boolean).map(String)));
  const [cats, salesmen] = await Promise.all([
    catIds.length ? Category.find({ _id: { $in: catIds } }).select("categoryname").lean() : [],
    salesmanIds.length ? StaffAccount.find({ _id: { $in: salesmanIds } }).select("name").lean() : [],
  ]);
  const catName = new Map((cats as any[]).map((c) => [String(c._id), c.categoryname]));
  const staffName = new Map((salesmen as any[]).map((s) => [String(s._id), s.name]));
  const categories = Array.from(categoryAmount.entries())
    .map(([id, amount]) => ({ id: id || null, name: (id && catName.get(id)) || "Uncategorised", sales: r2(amount), orders: 0 }))
    .sort((a, b) => b.sales - a.sales);
  const salesmanRows = new Map<string, { id: string | null; name: string; sales: number; orders: number }>();
  const salesmanRow = (id: any) => {
    const k = id ? String(id) : "";
    if (!salesmanRows.has(k)) salesmanRows.set(k, { id: k || null, name: k ? staffName.get(k) || "Unknown" : "No Salesman", sales: 0, orders: 0 });
    return salesmanRows.get(k)!;
  };
  (siBySalesman as any[]).forEach((r) => (salesmanRow(r._id).sales += num(r.amount)));
  (soBySalesman as any[]).forEach((r) => (salesmanRow(r._id).orders += num(r.amount)));
  const salesmanList = Array.from(salesmanRows.values())
    .map((r) => ({ ...r, sales: r2(r.sales), orders: r2(r.orders) }))
    .sort((a, b) => b.sales - a.sales);

  // Stock as it is now, the same way the products list counts it.
  const { query: productQuery, tenant } = await buildProductListQuery({ branchid: branchid ? String(branchid) : undefined }, context);
  const [productCount, stockRows] = await Promise.all([
    ProductService.countDocuments(productQuery),
    ProductService.find(productQuery).select("_id isservice productvariants._id productvariants.minimumstock productvariants.reorderlevel").lean(),
  ]);
  const goods = (stockRows as any[]).filter((p) => !p.isservice && p.productvariants?.length);
  const stockFor = await stockLookup(goods, tenant.adminid, tenant.branchid);
  const currentStock = goods.reduce(
    (s, p) => s + p.productvariants.reduce((vs: number, v: any) => vs + num(stockFor(p._id, v._id).currentstock), 0),
    0
  );
  const lowStock = goods.reduce(
    (n, p) => n + p.productvariants.filter((v: any) => isLowStock(num(stockFor(p._id, v._id).currentstock), v)).length,
    0
  );

  // People.
  const today = istDate();
  const placeMatch: any = { adminid };
  if (branchid) placeMatch.branchid = branchid;
  const [parties, staffActive, staffInactive, targetRows, attendance, leaveRows, leavePending] = await Promise.all([
    Account.countDocuments({ admin: adminid, status: true }),
    StaffAccount.countDocuments({ admin: adminid, status: true }),
    StaffAccount.countDocuments({ admin: adminid, status: false, cleared: { $ne: true } }),
    StaffAccount.aggregate([{ $match: { admin: adminid, status: true } }, { $group: { _id: null, target: { $sum: { $ifNull: ["$target", 0] } } } }]),
    Attendance.aggregate([
      { $match: { ...placeMatch, date: today, status_active: true } },
      { $group: { _id: "$status", count: { $sum: 1 }, late: { $sum: { $cond: ["$isLate", 1, 0] } } } },
    ]),
    LeaveRequest.aggregate([
      { $match: { ...placeMatch, status_active: true, fromDate: textIn } },
      { $group: { _id: { $toLower: { $ifNull: ["$status", ""] } }, count: { $sum: 1 } } },
    ]),
    LeaveRequest.countDocuments({ ...placeMatch, status_active: true, status: { $regex: /^pending$/i } }),
  ]);
  const att = (s: string) => num((attendance as any[]).find((a) => a._id === s)?.count);
  const leaves = (s: string) => num((leaveRows as any[]).find((a) => a._id === s)?.count);
  const isTrue = (rows: any[], v: boolean) => num(rows.find((r) => r._id === v)?.count);
  const cashRow: any = (cash as any[])[0] || {};

  return {
    from,
    to,
    sales: { amount: sum((m) => m.sales), count: monthRows.reduce((s, m) => s + m.salesCount, 0) },
    salesReturns: { amount: amountOf(srDays), count: countOf(srDays) },
    purchases: { amount: amountOf(piDays.filter((d: any) => !d.h)), count: countOf(piDays.filter((d: any) => !d.h)) },
    purchaseReturns: { amount: amountOf(prDays), count: countOf(prDays) },
    expenses: { amount: sum((m) => m.expenses), count: countOf(expenseMonths as any[]) },
    cashIn: r2(cashRow.cashIn),
    cashOut: r2(cashRow.cashOut),
    profit: sum((m) => m.profit),
    pnl: Array.from(pnlGroups.values())
      .filter((g) => Math.abs(g.amount) >= 0.005)
      .map((g) => ({ ...g, amount: r2(g.amount) }))
      .sort((a, b) => (a.section === b.section ? b.amount - a.amount : a.section === "income" ? -1 : 1)),
    costMissing: missingCost.size,
    salesOrders: { pendingNow: soPendingNow, pending: isTrue(soPeriod, false), converted: isTrue(soPeriod, true) },
    purchaseOrders: { pendingNow: poPendingNow, pending: isTrue(poPeriod, false), converted: isTrue(poPeriod, true) },
    products: productCount,
    currentStock: r2(currentStock),
    lowStock,
    purchasedIn: r2(purchasedIn),
    soldOut: r2(soldOut),
    transferredOut: r2(transferredOut),
    transfers: trCount,
    parties,
    staffActive,
    staffInactive,
    monthlyTarget: r2(num((targetRows as any[])[0]?.target)),
    attendance: {
      date: today,
      present: att("present"), halfDay: att("halfday"), leave: att("leave"), absent: att("absent"),
      late: (attendance as any[]).reduce((s, a) => s + num(a.late), 0),
    },
    leaves: { pending: leavePending, approved: leaves("approved"), rejected: leaves("rejected"), pendingInRange: leaves("pending") },
    months: monthRows,
    days: Array.from(days.entries())
      .filter(([d]) => d >= from && d <= to)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, d]) => ({ date, sales: r2(d.sales), count: d.count, units: r2(d.units) })),
    categories,
    salesmen: salesmanList,
  };
}
