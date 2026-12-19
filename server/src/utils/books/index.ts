import { Types } from "mongoose";
import { SalesInvoice } from "../../models/salesinvoice";
import { PurchaseInvoice } from "../../models/purchaseinvoice";
import { SalesReturn } from "../../models/salesreturn";
import { PurchaseReturn } from "../../models/purchasereturn";
import { TransferStock } from "../../models/transferstock";
import { ProductService } from "../../models/products";
import { ProductBranchStock } from "../../models/productbranchstock";
import { StockMove } from "../../models/stockmove";
import { Transaction } from "../../models/transactions";
import { AccountLedger } from "../../models/accountledgers";
import { AccountGroup } from "../../models/accountgroups";
import { Category } from "../../models/categories";
import { Account } from "../../models/accounts";
import { StaffAccount } from "../../models/staffaccounts";
import { convertToBaseUnit } from "../unitconversation";
import { istDate } from "../ist";

// Tally-style books: Trading + Profit & Loss for a period and a Balance Sheet as on a date.
// Stock is valued at the average purchase rate up to each date; the stock on a past date is
// today's stock less what moved after it (stock ledger, and bills from before the ledger began).

const num = (v: any) => Number(v) || 0;
const r2 = (n: number) => Math.round(num(n) * 100) / 100;
const dayEnd = (d: string) => new Date(`${d}T23:59:59.999+05:30`);
const dayBefore = (d: string) => istDate(new Date(new Date(`${d}T12:00:00+05:30`).getTime() - 86400000));
const textDay = (v: any) => String(v ?? "").slice(0, 10);
const dateDay = (v: any) => (v ? istDate(new Date(v)) : "");

type Scope = { adminid: Types.ObjectId; branchid?: Types.ObjectId };
export type GroupAmount = { group: string; amount: number };

/** Where an account group sits in Tally's layout. */
export type Head = "tradingIncome" | "indirectIncome" | "purchases" | "directExpenses" | "indirectExpenses" | "personal" | "assets" | "liabilities" | "";
export const headOf = (name: string, category: string): Head => {
  const n = String(name || "").trim().toLowerCase();
  const c = String(category || "").toLowerCase();
  // Staff ledgers carry salary and commission owed: a personal account, not an expense.
  if (n === "staff account") return "personal";
  if (c === "income") return /indirect|other/.test(n) ? "indirectIncome" : "tradingIncome";
  if (c === "expenses") {
    if (/purchase/.test(n)) return "purchases";
    if (/indirect/.test(n)) return "indirectExpenses";
    if (/direct|manufactur/.test(n)) return "directExpenses";
    return "indirectExpenses";
  }
  if (c === "assets") return "assets";
  if (c === "liabilities") return "liabilities";
  return "";
};

/* ------------------------------ Stock ------------------------------ */

type StockAt = { value: number; estimated: boolean; costMissing: number };

/** Stock value on each date (YYYY-MM-DD, end of day). */
export async function stockValues(scope: Scope, dates: string[]): Promise<Map<string, StockAt>> {
  const out = new Map<string, StockAt>();
  if (!dates.length) return out;
  const earliest = dates.reduce((a, b) => (a < b ? a : b));
  const branch = scope.branchid;
  const rowMatch: any = { adminid: scope.adminid };
  if (branch) rowMatch.branchid = branch;

  const [rows, firstMove] = await Promise.all([
    ProductBranchStock.find(rowMatch).select("productid variantid currentstock averagecost").lean(),
    StockMove.findOne({ adminid: scope.adminid }).sort({ createdAt: 1 }).select("createdAt").lean(),
  ]);
  const ledgerStart: Date | null = (firstMove as any)?.createdAt ? new Date((firstMove as any).createdAt) : null;
  const preLedger: any = ledgerStart ? { createdAt: { $lt: ledgerStart } } : {};
  const after = { $gt: `${earliest}￿` };
  const live = { adminid: scope.adminid, status: true, cancelStatus: { $ne: "cancelled" }, ...preLedger };
  const own = branch ? { branchid: branch } : {};

  const [si, sr, pi, pr, tr, purchasesUpTo] = await Promise.all([
    SalesInvoice.find({ ...live, ...own, billdate: after, sourcechallanid: null }).select("_id billdate productservice isservice linestock").lean(),
    SalesReturn.find({ adminid: scope.adminid, status: true, ...preLedger, ...own, returndate: after }).select("_id returndate productservice").lean(),
    PurchaseInvoice.find({ ...live, ...own, billdate: after }).select("_id billdate productservice").lean(),
    PurchaseReturn.find({ adminid: scope.adminid, status: true, ...preLedger, ...own, returndate: after }).select("_id returndate productservice").lean(),
    branch
      ? TransferStock.find({ admin: scope.adminid, status: true, ...preLedger, transferdate: after, $or: [{ frombranchid: branch }, { tobranchid: branch }] }).select("_id transferdate frombranchid tobranchid items").lean()
      : Promise.resolve([] as any[]),
    // Every purchase up to the last date, for the average rate.
    PurchaseInvoice.find({ adminid: scope.adminid, status: true, cancelStatus: { $ne: "cancelled" }, billdate: { $lte: `${dates.reduce((a, b) => (a > b ? a : b))}￿` } })
      .select("billdate productservice").lean(),
  ]);
  const docIds = new Set([...si, ...sr, ...pi, ...pr, ...(tr as any[])].map((d: any) => String(d._id)));
  const moveMatch: any = { adminid: scope.adminid, doctype: { $ne: "Opening" } };
  if (branch) moveMatch.branchid = branch;
  const moves: any[] = await StockMove.find(moveMatch).select("productid variantid qty date createdAt docid").lean();

  // Products for units, variants and the fallback rate.
  const productIds = new Set<string>();
  const addP = (id: any) => id && productIds.add(String(id));
  rows.forEach((r: any) => addP(r.productid));
  moves.forEach((m) => addP(m.productid));
  [si, sr, pi, pr, purchasesUpTo].forEach((list: any[]) => list.forEach((d) => (d.productservice || []).forEach((l: any) => addP(l.productserviceid))));
  (tr as any[]).forEach((t) => (t.items || []).forEach((it: any) => addP(it.productid)));
  const products: any[] = await ProductService.find({ _id: { $in: Array.from(productIds).map((x) => new Types.ObjectId(x)) } })
    .select("isservice productvariants._id productvariants.baseunitid productvariants.purchaseunitid productvariants.purchaserate productvariants.unitconversions")
    .lean();
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const variantOf = (pid: any, vid: any) => {
    const vs: any[] = productById.get(String(pid))?.productvariants || [];
    return vid ? vs.find((v) => String(v._id) === String(vid)) : vs.length === 1 ? vs[0] : undefined;
  };
  const keyOf = (pid: any, vid: any) => `${pid}:${vid || variantOf(pid, vid)?._id || ""}`;
  const isGoods = (pid: any) => !productById.get(String(pid))?.isservice;
  const base = (pid: any, vid: any, q: number, unit: any) => convertToBaseUnit(q, unit ? String(unit) : undefined, variantOf(pid, vid) as any);

  // Stock now, and what moved after each date (moves dated after it count against today's stock).
  const now = new Map<string, number>();
  const avgNow = new Map<string, number>();
  rows.forEach((r: any) => {
    if (!isGoods(r.productid)) return;
    const k = keyOf(r.productid, r.variantid);
    now.set(k, (now.get(k) || 0) + num(r.currentstock));
    if (num(r.averagecost) > 0) avgNow.set(k, num(r.averagecost));
  });
  const events: { k: string; d: string; q: number }[] = [];
  moves.forEach((m) => {
    if (m.docid && docIds.has(String(m.docid))) return; // counted from its bill below
    if (!isGoods(m.productid)) return;
    events.push({ k: keyOf(m.productid, m.variantid), d: dateDay(m.date || m.createdAt), q: num(m.qty) });
  });
  const lineEvents = (docs: any[], dayField: string, unitField: string, sign: number) =>
    docs.forEach((d) => (d.productservice || []).forEach((l: any) => {
      if (!isGoods(l.productserviceid)) return;
      const q = base(l.productserviceid, l.variantid, num(l.qty) * (l.unitqty ?? 1), l[unitField]);
      events.push({ k: keyOf(l.productserviceid, l.variantid), d: textDay(d[dayField]), q: sign * q });
    }));
  // A service bill moves stock only when it says so (linestock).
  lineEvents(si.filter((d: any) => !d.isservice || d.linestock), "billdate", "salesunitid", -1);
  lineEvents(sr, "returndate", "salesunitid", 1);
  lineEvents(pi, "billdate", "purchaseunitid", 1);
  lineEvents(pr, "returndate", "purchaseunitid", -1);
  (tr as any[]).forEach((t) => (t.items || []).forEach((it: any) => {
    if (!isGoods(it.productid)) return;
    const q = base(it.productid, it.variantid, num(it.transferqty), it.transferunitid);
    const sign = String(t.tobranchid) === String(branch) ? 1 : -1;
    events.push({ k: keyOf(it.productid, it.variantid), d: textDay(t.transferdate), q: sign * q });
  }));

  // Average purchase rate per base unit up to each date.
  const buys: { k: string; d: string; q: number; v: number }[] = [];
  purchasesUpTo.forEach((d: any) => (d.productservice || []).forEach((l: any) => {
    if (!isGoods(l.productserviceid)) return;
    const q = base(l.productserviceid, l.variantid, num(l.qty) * (l.unitqty ?? 1), l.purchaseunitid);
    const v = (num(l.rate) - num(l.discount)) * num(l.qty);
    if (q > 0) buys.push({ k: keyOf(l.productserviceid, l.variantid), d: textDay(d.billdate), q, v });
  }));
  const fallbackRate = (k: string) => {
    if (avgNow.has(k)) return avgNow.get(k)!;
    const [pid, vid] = k.split(":");
    const v: any = variantOf(pid, vid);
    const rate = num(v?.purchaserate);
    if (!(rate > 0)) return null;
    const f = convertToBaseUnit(1, v.purchaseunitid ? String(v.purchaseunitid) : undefined, v);
    return rate / (f > 0 ? f : 1);
  };

  const byKey = <T extends { k: string }>(list: T[]) => {
    const m = new Map<string, T[]>();
    list.forEach((x) => (m.get(x.k) || m.set(x.k, []).get(x.k)!).push(x));
    return m;
  };
  const eventsOf = byKey(events);
  const buysOf = byKey(buys);
  const keys = new Set<string>([...now.keys(), ...eventsOf.keys()]);
  for (const D of dates) {
    let value = 0;
    let costMissing = 0;
    for (const k of keys) {
      const qty = (now.get(k) || 0) - (eventsOf.get(k) || []).filter((e) => e.d > D).reduce((t, e) => t + e.q, 0);
      if (Math.abs(qty) < 1e-9) continue;
      const bought = (buysOf.get(k) || []).filter((b) => b.d <= D);
      const q = bought.reduce((t, b) => t + b.q, 0);
      const rate = q > 0 ? bought.reduce((t, b) => t + b.v, 0) / q : fallbackRate(k);
      if (rate === null) { costMissing += 1; continue; }
      value += qty * rate;
    }
    out.set(D, { value: r2(value), estimated: !ledgerStart || dayEnd(D) < ledgerStart, costMissing });
  }
  return out;
}

/* ------------------------------ Ledgers ------------------------------ */

type GroupInfo = { name: string; head: Head };

async function ledgerGroups(adminid: Types.ObjectId) {
  const [ledgers, groups] = await Promise.all([
    AccountLedger.find({ admin: adminid }).select("accountgroupid openingbalance openingbalancetype").lean(),
    AccountGroup.find({ admin: adminid }).select("accountgroupname category").lean(),
  ]);
  const groupById = new Map((groups as any[]).map((g) => [String(g._id), { name: g.accountgroupname, head: headOf(g.accountgroupname, g.category) } as GroupInfo]));
  const groupOfLedger = new Map((ledgers as any[]).map((l) => [String(l._id), groupById.get(String(l.accountgroupid))]));
  return { ledgers: ledgers as any[], groupOfLedger };
}

/** Debit-positive balance change per ledger, per period bucket. */
async function journalBy(scope: Scope, match: any, bucket: any) {
  const m: any = { adminid: scope.adminid, status: true, ...match };
  if (scope.branchid) m.branchid = scope.branchid;
  return Transaction.aggregate([
    { $match: m },
    { $unwind: "$entries" },
    { $group: { _id: { b: bucket, l: "$entries.ledgerid" }, bal: { $sum: { $subtract: [{ $ifNull: ["$entries.debit", 0] }, { $ifNull: ["$entries.credit", 0] }] } } } },
  ]);
}

/* ------------------------------ Trading + P&L ------------------------------ */

export type Pnl = {
  from: string; to: string;
  openingStock: number; closingStock: number;
  tradingIncome: GroupAmount[]; purchases: GroupAmount[]; directExpenses: GroupAmount[];
  indirectIncome: GroupAmount[]; indirectExpenses: GroupAmount[];
  grossProfit: number; netProfit: number;
  stockEstimated: boolean; costMissing: number;
};

/** Trading + Profit & Loss for consecutive periods [[from, to], …]. */
export async function profitAndLoss(scope: Scope, periods: [string, string][]): Promise<Pnl[]> {
  if (!periods.length) return [];
  const first = periods[0][0];
  const last = periods[periods.length - 1][1];
  const boundaries = Array.from(new Set([dayBefore(first), ...periods.map((p) => p[1])]));
  const [stock, { groupOfLedger }, journal] = await Promise.all([
    stockValues(scope, boundaries),
    ledgerGroups(scope.adminid),
    journalBy(
      scope,
      { transactiondate: { $gte: new Date(`${first}T00:00:00.000+05:30`), $lte: dayEnd(last) } },
      { $dateToString: { format: "%Y-%m-%d", date: "$transactiondate", timezone: "+05:30" } }
    ),
  ]);
  return periods.map(([from, to], i) => {
    const heads: Record<string, Map<string, number>> = {};
    const add = (head: string, group: string, amount: number) => {
      if (!heads[head]) heads[head] = new Map();
      heads[head].set(group, (heads[head].get(group) || 0) + amount);
    };
    for (const j of journal as any[]) {
      const d = String(j._id.b);
      if (d < from || d > to) continue;
      const g = groupOfLedger.get(String(j._id.l));
      if (!g) continue;
      const bal = num(j.bal);
      if (g.head === "tradingIncome" || g.head === "indirectIncome") add(g.head, g.name, -bal);
      else if (g.head === "purchases" || g.head === "directExpenses" || g.head === "indirectExpenses") add(g.head, g.name, bal);
    }
    const list = (h: string) =>
      Array.from(heads[h]?.entries() || []).filter(([, a]) => Math.abs(a) >= 0.005).map(([group, amount]) => ({ group, amount: r2(amount) }));
    const sum = (xs: GroupAmount[]) => xs.reduce((t, x) => t + x.amount, 0);
    const opening = stock.get(i === 0 ? dayBefore(from) : periods[i - 1][1])!;
    const closing = stock.get(to)!;
    const tradingIncome = list("tradingIncome");
    const purchases = list("purchases");
    const directExpenses = list("directExpenses");
    const indirectIncome = list("indirectIncome");
    const indirectExpenses = list("indirectExpenses");
    const grossProfit = sum(tradingIncome) + closing.value - opening.value - sum(purchases) - sum(directExpenses);
    const netProfit = grossProfit + sum(indirectIncome) - sum(indirectExpenses);
    return {
      from, to,
      openingStock: opening.value, closingStock: closing.value,
      tradingIncome, purchases, directExpenses, indirectIncome, indirectExpenses,
      grossProfit: r2(grossProfit), netProfit: r2(netProfit),
      stockEstimated: opening.estimated || closing.estimated,
      costMissing: Math.max(opening.costMissing, closing.costMissing),
    };
  });
}

/* ------------------------------ Balance Sheet ------------------------------ */

export type BalanceSheet = {
  asOf: string;
  liabilities: GroupAmount[]; assets: GroupAmount[];
  closingStock: number; openingStock: number; profitToDate: number;
  totalLiabilities: number; totalAssets: number; difference: number;
  stockEstimated: boolean; costMissing: number; openingBalancesIncluded: boolean;
};

/** Balance Sheet as on a date: every entry up to it, ledger opening balances, closing stock and profit to date. */
export async function balanceSheet(scope: Scope, asOf: string): Promise<BalanceSheet> {
  const [{ ledgers, groupOfLedger }, journal, firstTx] = await Promise.all([
    ledgerGroups(scope.adminid),
    journalBy(scope, { transactiondate: { $lte: dayEnd(asOf) } }, null),
    Transaction.findOne({ adminid: scope.adminid, status: true }).sort({ transactiondate: 1 }).select("transactiondate").lean(),
  ]);
  const booksStart = (firstTx as any)?.transactiondate ? dateDay((firstTx as any).transactiondate) : asOf;
  const before = dayBefore(booksStart < asOf ? booksStart : asOf);
  const stock = await stockValues(scope, Array.from(new Set([before, asOf])));
  const opening = stock.get(before)!;
  const closing = stock.get(asOf)!;

  const bal = new Map<string, number>(); // debit positive
  // Ledger opening balances belong to the whole business, not a branch.
  if (!scope.branchid) {
    for (const l of ledgers) bal.set(String(l._id), (l.openingbalancetype === "credit" ? -1 : 1) * num(l.openingbalance));
  }
  for (const j of journal as any[]) bal.set(String(j._id.l), (bal.get(String(j._id.l)) || 0) + num(j.bal));

  const sides = { liabilities: new Map<string, number>(), assets: new Map<string, number>() };
  let profit = 0;
  for (const [id, b] of bal) {
    const g = groupOfLedger.get(id);
    if (!g || Math.abs(b) < 0.005) continue;
    if (g.head === "assets") sides.assets.set(g.name, (sides.assets.get(g.name) || 0) + b);
    else if (g.head === "liabilities") sides.liabilities.set(g.name, (sides.liabilities.get(g.name) || 0) - b);
    else if (g.head === "personal") {
      const side = b >= 0 ? sides.assets : sides.liabilities;
      side.set(g.name, (side.get(g.name) || 0) + Math.abs(b));
    } else if (g.head) profit -= b; // income credit adds, expense debit takes away
  }
  profit += closing.value - opening.value;
  const list = (m: Map<string, number>) =>
    Array.from(m.entries()).filter(([, a]) => Math.abs(a) >= 0.005).map(([group, amount]) => ({ group, amount: r2(amount) })).sort((a, b) => b.amount - a.amount);
  const liabilities = list(sides.liabilities);
  const assets = list(sides.assets);
  const totalLiabilities = liabilities.reduce((t, x) => t + x.amount, 0) + opening.value + profit;
  const totalAssets = assets.reduce((t, x) => t + x.amount, 0) + closing.value;
  return {
    asOf,
    liabilities, assets,
    closingStock: closing.value,
    openingStock: opening.value,
    profitToDate: r2(profit),
    totalLiabilities: r2(totalLiabilities),
    totalAssets: r2(totalAssets),
    difference: r2(totalAssets - totalLiabilities),
    stockEstimated: opening.estimated || closing.estimated,
    costMissing: Math.max(opening.costMissing, closing.costMissing),
    openingBalancesIncluded: !scope.branchid,
  };
}

/* --------------------------- Profit by item --------------------------- */

export type ProfitGroup = "product" | "category" | "party" | "staff" | "month";
export type CostMethod = "average" | "last" | "master";
export type ProfitRow = {
  key: string; name: string; product?: string; category?: string; party?: string; staff?: string; soldQty: number; sales: number; cost: number; profit: number; margin: number;
  purchasedQty: number; purchaseAmount: number; stockNow: number; costMissing: number; masterRateLines: number; costLines: number;
};

/** Profit on what was sold: sale value (before GST, after discounts) less the cost of those units. */
export type ProfitFilter = { partyIds?: string[]; staffIds?: string[]; categoryIds?: string[]; productIds?: string[] };

export async function profitReport(scope: Scope, from: string, to: string, groupBy: ProfitGroup[], method: CostMethod, only: ProfitFilter = {}): Promise<ProfitRow[]> {
  const own = scope.branchid ? { branchid: scope.branchid } : {};
  const range = { $gte: from, $lte: `${to}\uffff` };
  const live = { adminid: scope.adminid, status: true, cancelStatus: { $ne: "cancelled" } };
  const lineSel = "productservice.productserviceid productservice.variantid productservice.qty productservice.unitqty productservice.rate productservice.discount";
  const [si, sr, pi, pr, stockRows] = await Promise.all([
    SalesInvoice.find({ ...live, ...own, billdate: range })
      .select(`billdate partyacc salesmenid createdby_name invoicediscount invoicediscounttype ${lineSel} productservice.salesunitid`).lean(),
    SalesReturn.find({ adminid: scope.adminid, status: true, ...own, returndate: range })
      .select(`returndate partyacc salesmenid createdby_name ${lineSel} productservice.salesunitid`).lean(),
    // Every purchase up to the last day: the cost basis, and the period's purchases for the product view.
    PurchaseInvoice.find({ ...live, billdate: { $lte: `${to}\uffff` } }).select(`billdate branchid ${lineSel} productservice.purchaseunitid`).lean(),
    PurchaseReturn.find({ adminid: scope.adminid, status: true, ...own, returndate: range }).select(`${lineSel} productservice.purchaseunitid`).lean(),
    ProductBranchStock.find({ adminid: scope.adminid, ...own }).select("productid variantid currentstock").lean(),
  ]);

  const ids = new Set<string>();
  [si, sr, pi, pr].forEach((list: any[]) => list.forEach((d) => (d.productservice || []).forEach((l: any) => l.productserviceid && ids.add(String(l.productserviceid)))));
  const products: any[] = await ProductService.find({ _id: { $in: Array.from(ids).map((x) => new Types.ObjectId(x)) } })
    .select("name isservice categoryid productvariants._id productvariants.name productvariants.baseunitid productvariants.purchaseunitid productvariants.purchaserate productvariants.unitconversions")
    .lean();
  const productById = new Map(products.map((p) => [String(p._id), p]));
  const variantOf = (pid: any, vid: any) => {
    const vs: any[] = productById.get(String(pid))?.productvariants || [];
    return vid ? vs.find((v) => String(v._id) === String(vid)) : vs.length === 1 ? vs[0] : undefined;
  };
  const keyOf = (pid: any, vid: any) => `${pid}:${vid || variantOf(pid, vid)?._id || ""}`;
  const baseQty = (l: any, unit: any) => convertToBaseUnit(num(l.qty) * num(l.unitqty ?? 1), unit ? String(unit) : undefined, variantOf(l.productserviceid, l.variantid) as any);
  // Line value before GST; the discount is per unit, as on the bill form.
  const lineValue = (l: any) => num(l.qty) * (num(l.rate) - num(l.discount));

  // Purchases per item, oldest first, as base quantity and value.
  const buys = new Map<string, { d: string; q: number; v: number }[]>();
  const periodBuy = new Map<string, { q: number; v: number }>();
  const addBuy = (k: string, q: number, v: number) => {
    const c = periodBuy.get(k) || { q: 0, v: 0 };
    periodBuy.set(k, { q: c.q + q, v: c.v + v });
  };
  pi.forEach((d: any) => (d.productservice || []).forEach((l: any) => {
    const k = keyOf(l.productserviceid, l.variantid);
    const q = baseQty(l, l.purchaseunitid);
    if (!(q > 0)) return;
    const day = textDay(d.billdate);
    (buys.get(k) || buys.set(k, []).get(k)!).push({ d: day, q, v: lineValue(l) });
    const ownBranch = !scope.branchid || String(d.branchid) === String(scope.branchid);
    if (ownBranch && day >= from && day <= to) addBuy(k, q, lineValue(l));
  }));
  pr.forEach((d: any) => (d.productservice || []).forEach((l: any) => addBuy(keyOf(l.productserviceid, l.variantid), -baseQty(l, l.purchaseunitid), -lineValue(l))));
  buys.forEach((list) => list.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)));

  const masterRate = (k: string) => {
    const [pid, vid] = k.split(":");
    const v: any = variantOf(pid, vid || undefined);
    const rate = num(v?.purchaserate);
    if (!(rate > 0)) return null;
    const f = convertToBaseUnit(1, v.purchaseunitid ? String(v.purchaseunitid) : undefined, v);
    return rate / (f > 0 ? f : 1);
  };
  // Cost of one base unit on a day; null when nothing gives a cost. `master` says it came from the product's rate.
  const unitCost = (k: string, day: string): { c: number; master: boolean } | null => {
    const fromMaster = () => { const c = masterRate(k); return c === null ? null : { c, master: true }; };
    if (method === "master") return fromMaster();
    const upTo = (buys.get(k) || []).filter((b) => b.d <= day);
    if (!upTo.length) return fromMaster();
    if (method === "last") { const b = upTo[upTo.length - 1]; return { c: b.v / b.q, master: false }; }
    return { c: upTo.reduce((t, b) => t + b.v, 0) / upTo.reduce((t, b) => t + b.q, 0), master: false };
  };

  // One row per combination of the chosen groups (e.g. party + product).
  const partsOf = (pid: any, vid: any, doc: any, day: string): Record<ProfitGroup, string> => ({
    month: day.slice(0, 7),
    product: keyOf(pid, vid),
    category: String(productById.get(String(pid))?.categoryid || ""),
    party: String(doc.partyacc || ""),
    staff: doc.salesmenid ? `s:${doc.salesmenid}` : `n:${doc.createdby_name || ""}`,
  });
  const acc = new Map<string, ProfitRow>();
  const partsByKey = new Map<string, Record<ProfitGroup, string>>();
  const rowFor = (pid: any, vid: any, doc: any, day: string) => {
    const parts = partsOf(pid, vid, doc, day);
    const g = groupBy.map((d) => parts[d]).join("|");
    if (!acc.has(g)) {
      partsByKey.set(g, parts);
      acc.set(g, { key: g, name: "", soldQty: 0, sales: 0, cost: 0, profit: 0, margin: 0, purchasedQty: 0, purchaseAmount: 0, stockNow: 0, costMissing: 0, masterRateLines: 0, costLines: 0 });
    }
    return acc.get(g)!;
  };

  const has = (list: string[] | undefined, v: any) => !list?.length || list.includes(String(v || ""));
  const docOk = (doc: any) => has(only.partyIds, doc.partyacc) && has(only.staffIds, doc.salesmenid);
  const addSale = (doc: any, day: string, sign: 1 | -1, share: (l: any) => number) => docOk(doc) && (doc.productservice || []).forEach((l: any) => {
    const p = productById.get(String(l.productserviceid));
    if (!p || !has(only.productIds, l.productserviceid) || !has(only.categoryIds, p.categoryid)) return;
    const k = keyOf(l.productserviceid, l.variantid);
    const q = baseQty(l, l.salesunitid);
    const value = lineValue(l) - share(l);
    const r = rowFor(l.productserviceid, l.variantid, doc, day);
    r.soldQty += sign * q;
    r.sales += sign * value;
    if (p.isservice) return;
    r.costLines += 1;
    const c = unitCost(k, day);
    if (c === null) { r.costMissing += 1; return; }
    r.cost += sign * q * c.c;
    if (c.master) r.masterRateLines += 1;
  });
  si.forEach((d: any) => {
    // The bill discount is spread over its lines by value.
    const gross = (d.productservice || []).reduce((t: number, l: any) => t + lineValue(l), 0);
    const disc = d.invoicediscounttype === "percent" ? (gross * num(d.invoicediscount)) / 100 : num(d.invoicediscount);
    addSale(d, textDay(d.billdate), 1, (l) => (gross > 0 ? (disc * lineValue(l)) / gross : 0));
  });
  sr.forEach((d: any) => addSale(d, textDay(d.returndate), -1, () => 0));

  // Purchases and stock belong to a product (and so its category), not to a party or salesman.
  if (groupBy.includes("product") && groupBy.every((d) => d === "product" || d === "category")) {
    const stockOf = new Map<string, number>();
    stockRows.forEach((s: any) => {
      const k = keyOf(s.productid, s.variantid);
      stockOf.set(k, (stockOf.get(k) || 0) + num(s.currentstock));
    });
    partsByKey.forEach((parts, g) => {
      const r = acc.get(g)!;
      const b = periodBuy.get(parts.product);
      r.purchasedQty = b?.q || 0;
      r.purchaseAmount = b?.v || 0;
      r.stockNow = stockOf.get(parts.product) || 0;
    });
  }

  // Names for each group.
  const all = Array.from(partsByKey.values());
  const oid = (x: string) => (Types.ObjectId.isValid(x) ? [new Types.ObjectId(x)] : []);
  const want = (d: ProfitGroup) => groupBy.includes(d);
  const [cats, parties, staff]: any[][] = await Promise.all([
    want("category") ? Category.find({ _id: { $in: all.flatMap((p) => oid(p.category)) } }).select("categoryname").lean() : [],
    want("party") ? Account.find({ _id: { $in: all.flatMap((p) => oid(p.party)) } }).select("name").lean() : [],
    want("staff") ? StaffAccount.find({ _id: { $in: all.filter((p) => p.staff.startsWith("s:")).flatMap((p) => oid(p.staff.slice(2))) } }).select("name").lean() : [],
  ]);
  const catName = new Map(cats.map((c) => [String(c._id), c.categoryname]));
  const partyName = new Map(parties.map((a) => [String(a._id), a.name]));
  const staffName = new Map(staff.map((s) => [`s:${s._id}`, s.name]));
  const productLabel = (k: string) => {
    const [pid, vid] = k.split(":");
    const p = productById.get(pid);
    const v = (p?.productvariants || []).length > 1 ? variantOf(pid, vid || undefined) : null;
    return `${p?.name || "Product"}${v?.name ? ` - ${v.name}` : ""}`;
  };
  partsByKey.forEach((parts, g) => {
    const r = acc.get(g)!;
    const names: Record<ProfitGroup, string> = {
      product: productLabel(parts.product),
      category: catName.get(parts.category) || "No Category",
      party: partyName.get(parts.party) || "Unknown party",
      staff: staffName.get(parts.staff) || (parts.staff.startsWith("n:") && parts.staff.slice(2)) || "No salesman",
      month: parts.month,
    };
    groupBy.forEach((d) => { if (d !== "month") r[d] = names[d]; });
    r.name = groupBy.map((d) => names[d]).join(" · ");
  });

  return Array.from(acc.values()).map((r) => {
    const profit = r.sales - r.cost;
    return {
      ...r,
      soldQty: r2(r.soldQty), sales: r2(r.sales), cost: r2(r.cost), profit: r2(profit),
      margin: r.sales ? r2((profit / r.sales) * 100) : 0,
      purchasedQty: r2(r.purchasedQty), purchaseAmount: r2(r.purchaseAmount), stockNow: r2(r.stockNow),
    };
  }).sort((a, b) => b.profit - a.profit);
}
