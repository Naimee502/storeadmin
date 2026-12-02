import mongoose from "mongoose";
import { StaffAccount } from "../../models/staffaccounts";
import { SalesRoute } from "../../models/salesroutes";
import { Visit } from "../../models/visit";
import { SalesOrder } from "../../models/salesorder";
import { SalesReturn } from "../../models/salesreturn";
import { SalesInvoice } from "../../models/salesinvoice";
import { Promotion } from "../../models/promotion";
import { Payment } from "../../models/payments";
import { LocationPing } from "../../models/locationping";
import { Account } from "../../models/accounts";
import { AdminSettings } from "../../models/adminsettings";
import { ProductService } from "../../models/products";
import { Category } from "../../models/categories";
import { Unit } from "../../models/units";
import { Attendance } from "../../models/attendance";

// ─────────────────────────────────────────────────────────────────────────────
// Salesman field analytics — one place that decides what a "call" is, so the
// admin reports and the salesman app dashboard can never disagree.
//
// For every salesman and every day in the range:
//   planned      = parties on the salesman's routes for that weekday
//   productive   = party visited AND an order booked (a visit record with an
//                  order, or simply an order by this salesman for the party)
//   unproductive = party visited, no order (salesman marked "No order")
//   missed       = planned party with no visit and no order, on a past day
//   pending      = the same, but for today (the day isn't over yet)
//   off-route    = a productive / unproductive call to a party that was not
//                  planned for that day
// Target = the salesman's monthly target (Staff Accounts -> Target Amount),
// achieved = order value booked by the salesman in that calendar month.
// All dates are business dates in IST (YYYY-MM-DD).
// ─────────────────────────────────────────────────────────────────────────────

const IST_OFFSET_MS = 330 * 60 * 1000;
export const istYMD = (d: Date = new Date()) => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
const oid = (v: any) => new mongoose.Types.ObjectId(String(v));
const r2 = (n: number) => Math.round((n || 0) * 100) / 100;
const pct = (a: number, b: number) => (b > 0 ? r2((a / b) * 100) : 0);

const DAY3 = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DAY_FULL: Record<string, string> = {
  sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday",
};
const day3OfYMD = (ymd: string) => DAY3[new Date(`${ymd}T00:00:00Z`).getUTCDay()];
const norm3 = (d: any) => String(d ?? "").trim().slice(0, 3).toLowerCase();

export const daysBetween = (from: string, to: string) => {
  const out: string[] = [];
  let t = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(end)) return out;
  while (t <= end && out.length < 400) {
    out.push(new Date(t).toISOString().slice(0, 10));
    t += 86400000;
  }
  return out;
};

export const haversineM = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const hasLoc = (p: any) => p && typeof p.latitude === "number" && typeof p.longitude === "number" && !(p.latitude === 0 && p.longitude === 0);

const pingMeters = (list: any[]) => {
  let m = 0;
  for (let i = 1; i < list.length; i++) {
    const d = haversineM(list[i - 1].latitude, list[i - 1].longitude, list[i].latitude, list[i].longitude);
    if (d < 5000) m += d; // ignore GPS jumps
  }
  return m;
};

export type ReportFilter = { adminid: string; branchid?: string; salesmanid?: string; dateFrom: string; dateTo: string };

/** Geo-fence settings of a business. */
export const getGeoFence = async (adminid: any) => {
  const s: any = await AdminSettings.findOne({ adminid: oid(adminid) }).select("geoFenceEnabled geoFenceRadiusM").lean();
  return { enabled: !!s?.geoFenceEnabled, radiusM: Number(s?.geoFenceRadiusM) || 200 };
};

/**
 * GPS drift allowance: the fix's reported accuracy (metres) is taken off the
 * distance, capped so a very poor fix can never pass on its own. Indoors a
 * phone at the counter often reads 30-80 m off the shop's saved point.
 * Keep in sync with GEO_ACC_CAP_M in clientapp/src/utils/geo.ts.
 */
export const GEO_ACC_CAP_M = 100;

/** Is the salesman (lat/lng) close enough to the party to record a call / order? */
export const checkGeoFence = async (
  adminid: any, partyacc: any, lat?: number | null, lng?: number | null, accuracy?: number | null,
) => {
  const g = await getGeoFence(adminid);
  const party: any = await Account.findById(partyacc).select("latitude longitude name").lean();
  const partyHasLocation = hasLoc(party);
  const base = { enabled: g.enabled, radiusM: g.radiusM, partyHasLocation };
  const here = typeof lat === "number" && typeof lng === "number";
  const distanceM = partyHasLocation && here ? r2(haversineM(lat!, lng!, party.latitude, party.longitude)) : null;
  if (!g.enabled) return { ...base, allowed: true, distanceM, message: null };
  if (!here) return { ...base, allowed: false, distanceM, message: "Turn on GPS — orders can only be taken at the party's location." };
  // No saved location yet → nothing to fence against. Allowed, same as the
  // app's party list; the app saves this fix as the party's location.
  if (!partyHasLocation) return { ...base, allowed: true, distanceM, message: null };
  const acc = Math.min(Math.max(Number(accuracy) || 0, 0), GEO_ACC_CAP_M);
  if (distanceM! - acc > g.radiusM) {
    return {
      ...base, allowed: false, distanceM,
      message: `You are ${Math.round(distanceM!)} m away from ${party.name || "the party"}. Orders can be taken only within ${g.radiusM} m.`,
    };
  }
  return { ...base, allowed: true, distanceM, message: null };
};

/** Raw data + the per-salesman / per-day call log for a filter. */
export const buildFieldData = async (f: ReportFilter) => {
  const adminId = oid(f.adminid);
  const today = istYMD();
  const days = daysBetween(f.dateFrom, f.dateTo);

  const staffQ: any = { admin: adminId, role: "salesman", status: true };
  if (f.salesmanid) staffQ._id = oid(f.salesmanid);
  if (f.branchid) staffQ.$or = [{ branchid: oid(f.branchid) }, { branchid: null }];
  const salesmen: any[] = await StaffAccount.find(staffQ).select("name mobile target branchid").lean();
  const sIds = salesmen.map((s) => s._id);

  const routeQ: any = { adminid: adminId, salesmanid: { $in: sIds }, status: true };
  if (f.branchid) routeQ.branchid = oid(f.branchid);
  const routes: any[] = await SalesRoute.find(routeQ).select("routename salesmanid visitdays accounts dayWiseAccounts").lean();

  const visits: any[] = await Visit.find({
    adminid: adminId, salesmanid: { $in: sIds }, status: true,
    visitdate: { $gte: f.dateFrom, $lte: f.dateTo },
  }).lean();

  // Orders the salesman booked: his name on the order, or created from his login without it.
  const orderQ: any = {
    adminid: adminId, status: true,
    $or: [{ salesmenid: { $in: sIds } }, { salesmenid: null, createdby_id: { $in: [...sIds, ...sIds.map(String)] } }],
    cancelStatus: { $ne: "cancelled" },
    billdate: { $gte: f.dateFrom, $lte: `${f.dateTo}￿` },
  };
  if (f.branchid) orderQ.branchid = oid(f.branchid);
  const orders: any[] = await SalesOrder.find(orderQ)
    .select("billnumber billdate partyacc salesmenid createdby_id routeid totalamount productservice createdAt ordersource")
    .lean();
  orders.forEach((o) => { if (!o.salesmenid) o.salesmenid = o.createdby_id; });

  const fromD = new Date(Date.parse(`${f.dateFrom}T00:00:00Z`) - IST_OFFSET_MS);
  const toD = new Date(Date.parse(`${f.dateTo}T00:00:00Z`) - IST_OFFSET_MS + 86400000);
  const payQ: any = {
    adminid: adminId, type: "receipt", status: true,
    paymentdate: { $gte: fromD, $lt: toD },
    $or: [{ createdby_id: { $in: sIds } }, { orderedby_id: { $in: sIds } }],
  };
  if (f.branchid) payQ.branchid = oid(f.branchid);
  const payments: any[] = await Payment.find(payQ).select("amount paymentdate createdby_id orderedby_id").lean();

  const pings: any[] = await LocationPing.find({
    adminid: adminId, staffid: { $in: sIds }, status: true,
    pingdate: { $gte: f.dateFrom, $lte: f.dateTo },
  }).select("staffid pingdate latitude longitude pingedAt").sort({ pingedAt: 1 }).lean();

  // Party details for everything referenced.
  const partyIds = new Set<string>();
  routes.forEach((r) => {
    (r.accounts || []).forEach((a: any) => partyIds.add(String(a)));
    (r.dayWiseAccounts || []).forEach((d: any) => (d.accounts || []).forEach((a: any) => partyIds.add(String(a))));
  });
  visits.forEach((v) => partyIds.add(String(v.partyacc)));
  orders.forEach((o) => partyIds.add(String(o.partyacc)));
  const parties: any[] = await Account.find({ _id: { $in: Array.from(partyIds).map(oid) } })
    .select("name mobile city latitude longitude").lean();
  const partyMap = new Map(parties.map((p) => [String(p._id), p]));
  const routeMap = new Map(routes.map((r) => [String(r._id), r]));

  // planned[salesman][date] = Map(partyId -> routeId)
  const plannedFor = (sid: string, ymd: string) => {
    const d3 = day3OfYMD(ymd);
    const map = new Map<string, string>();
    routes.filter((r) => String(r.salesmanid) === sid).forEach((r) => {
      const dw = (r.dayWiseAccounts || []).filter((d: any) => norm3(d.day) === d3);
      if (dw.length) {
        dw.forEach((d: any) => (d.accounts || []).forEach((a: any) => map.set(String(a), String(r._id))));
      } else if ((r.visitdays || []).some((d: any) => norm3(d) === d3) && !(r.dayWiseAccounts || []).length) {
        (r.accounts || []).forEach((a: any) => map.set(String(a), String(r._id)));
      }
    });
    return map;
  };

  const log: any[] = [];
  for (const s of salesmen) {
    const sid = String(s._id);
    for (const ymd of days) {
      const planned = plannedFor(sid, ymd);
      const dayVisits = visits.filter((v) => String(v.salesmanid) === sid && v.visitdate === ymd);
      const dayOrders = orders.filter((o) => String(o.salesmenid) === sid && String(o.billdate).slice(0, 10) === ymd);

      const touched = new Map<string, { v: any[]; o: any[] }>();
      const touch = (pid: string) => {
        if (!touched.has(pid)) touched.set(pid, { v: [], o: [] });
        return touched.get(pid)!;
      };
      dayVisits.forEach((v) => touch(String(v.partyacc)).v.push(v));
      dayOrders.forEach((o) => touch(String(o.partyacc)).o.push(o));

      const allParties = new Set<string>([...planned.keys(), ...touched.keys()]);
      for (const pid of allParties) {
        const t = touched.get(pid);
        const p = partyMap.get(pid) || {};
        const onRoute = planned.has(pid);
        const routeId = planned.get(pid) || String(t?.o.find((o) => o.routeid)?.routeid || t?.v.find((v) => v.routeid)?.routeid || "") || null;
        const visit = t?.v.sort((a, b) => Number(!!b.ordercreated) - Number(!!a.ordercreated))[0];
        let status: string;
        if (t && (t.o.length || t.v.some((v) => v.ordercreated))) status = "productive";
        else if (t && t.v.some((v) => v.visited)) status = "unproductive";
        else status = ymd >= today ? "pending" : "missed";
        const orderAmount = (t?.o || []).reduce((a, o) => a + (o.totalamount || 0), 0);
        const vt = visit?.visitedAt || visit?.createdAt || t?.o[0]?.createdAt;
        log.push({
          date: ymd,
          day: DAY_FULL[day3OfYMD(ymd)],
          salesmanid: sid,
          salesmanname: s.name,
          routeid: routeId,
          routename: routeId ? routeMap.get(routeId)?.routename || null : null,
          partyid: pid,
          partyname: (p as any).name || "Unknown party",
          partymobile: (p as any).mobile || null,
          partycity: (p as any).city || null,
          status,
          onRoute,
          reason: visit?.reason || null,
          notes: visit?.notes || null,
          visitTime: vt ? new Date(vt).toISOString() : null,
          orderNo: (t?.o || []).map((o) => o.billnumber).filter(Boolean).join(", ") || null,
          orderAmount: t?.o.length ? r2(orderAmount) : null,
          distanceM: visit && hasLoc(visit) && hasLoc(p) ? r2(haversineM(visit.latitude, visit.longitude, (p as any).latitude, (p as any).longitude)) : null,
        });
      }
    }
  }

  return { salesmen, routes, visits, orders, payments, pings, log, days, today };
};

const emptyDaily = (date: string) => ({ date, planned: 0, productive: 0, unproductive: 0, missed: 0, pending: 0, orders: 0, amount: 0, collections: 0 });

/** Per-salesman performance for the filter (plus month-target figures for the month of dateTo). */
/**
 * What comes off a salesman's achieved target in a date range: sales returns of his bills
 * (the return's salesman, else the bill's) and promotions saved with "reduce target" on.
 */
export const targetDeductions = async (adminid: any, salesmanIds: any[], from: string, to: string, branchid?: any) => {
  const ids = new Set(salesmanIds.map(String));
  const returns = new Map<string, number>();
  const promos = new Map<string, number>();
  const range = { $gte: from, $lte: `${to}\uffff` };
  const branch = branchid ? { branchid: oid(branchid) } : {};
  const rets: any[] = await SalesReturn.find({ adminid: oid(adminid), status: true, returndate: range, ...branch })
    .select("salesmenid sourceInvoiceId totalamount").lean();
  const missing = rets.filter((r) => !r.salesmenid && r.sourceInvoiceId).map((r) => r.sourceInvoiceId);
  const billSalesman = new Map<string, string>();
  if (missing.length) {
    (await SalesInvoice.find({ _id: { $in: missing } }).select("salesmenid").lean() as any[])
      .forEach((i) => i.salesmenid && billSalesman.set(String(i._id), String(i.salesmenid)));
  }
  for (const r of rets) {
    const sid = r.salesmenid ? String(r.salesmenid) : billSalesman.get(String(r.sourceInvoiceId));
    if (sid && ids.has(sid)) returns.set(sid, (returns.get(sid) || 0) + (Number(r.totalamount) || 0));
  }
  const pr: any[] = await Promotion.find({ adminid: oid(adminid), status: true, reducetarget: true, promotiondate: range, staffid: { $in: [...ids].map(oid) }, ...branch })
    .select("staffid totalamount").lean();
  pr.forEach((p) => promos.set(String(p.staffid), (promos.get(String(p.staffid)) || 0) + (Number(p.totalamount) || 0)));
  return { returns, promos };
};

export const buildPerformance = async (f: ReportFilter) => {
  const data = await buildFieldData(f);
  const targetMonth = f.dateTo.slice(0, 7);
  const monthFrom = `${targetMonth}-01`;
  const monthTo = `${targetMonth}-31`;
  const monthOrders: any[] = await SalesOrder.find({
    adminid: oid(f.adminid), salesmenid: { $in: data.salesmen.map((s) => s._id) }, status: true,
    cancelStatus: { $ne: "cancelled" },
    billdate: { $gte: monthFrom, $lte: `${monthTo}￿` },
    ...(f.branchid ? { branchid: oid(f.branchid) } : {}),
  }).select("salesmenid totalamount").lean();
  const less = await targetDeductions(f.adminid, data.salesmen.map((s) => s._id), monthFrom, monthTo, f.branchid);

  return data.salesmen.map((s) => {
    const sid = String(s._id);
    const rows = data.log.filter((r) => r.salesmanid === sid);
    const ord = data.orders.filter((o) => String(o.salesmenid) === sid);
    const pays = data.payments.filter((p) => String(p.orderedby_id || p.createdby_id) === sid);
    const productive = rows.filter((r) => r.status === "productive").length;
    const unproductive = rows.filter((r) => r.status === "unproductive").length;
    const planned = rows.filter((r) => r.onRoute).length;
    const plannedDone = rows.filter((r) => r.onRoute && (r.status === "productive" || r.status === "unproductive")).length;
    const orderAmount = ord.reduce((a, o) => a + (o.totalamount || 0), 0);
    const products = new Set<string>();
    let qty = 0;
    ord.forEach((o) => (o.productservice || []).forEach((l: any) => {
      products.add(String(l.productserviceid));
      qty += Number(l.qty) || 0;
    }));

    const daily = data.days.map((d) => {
      const x = emptyDaily(d);
      rows.filter((r) => r.date === d).forEach((r) => {
        if (r.onRoute) x.planned++;
        if (r.status in x) (x as any)[r.status]++;
      });
      const od = ord.filter((o) => String(o.billdate).slice(0, 10) === d);
      x.orders = od.length;
      x.amount = r2(od.reduce((a, o) => a + (o.totalamount || 0), 0));
      x.collections = r2(pays.filter((p) => istYMD(new Date(p.paymentdate)) === d).reduce((a, p) => a + (p.amount || 0), 0));
      return x;
    });

    const sp = data.pings.filter((p) => String(p.staffid) === sid);
    let meters = 0;
    data.days.forEach((d) => { meters += pingMeters(sp.filter((p) => p.pingdate === d)); });
    const workingDays = new Set([
      ...rows.filter((r) => r.status === "productive" || r.status === "unproductive").map((r) => r.date),
      ...sp.map((p) => p.pingdate),
    ]).size;

    const monthTarget = Number(s.target) || 0;
    const monthReturns = r2(less.returns.get(sid) || 0);
    const monthPromotions = r2(less.promos.get(sid) || 0);
    // Returns (and promotions, when the switch says so) take the achievement back down.
    const monthAchieved = r2(Math.max(0, monthOrders.filter((o) => String(o.salesmenid) === sid).reduce((a, o) => a + (o.totalamount || 0), 0) - monthReturns - monthPromotions));
    const totalCalls = productive + unproductive;

    return {
      salesmanid: sid,
      salesmanname: s.name,
      mobile: s.mobile || null,
      // Names of the routes assigned to this salesman (one "Route" column in the report).
      routes: data.routes.filter((r: any) => String(r.salesmanid) === sid).map((r: any) => r.routename).filter(Boolean),
      plannedCalls: planned,
      productiveCalls: productive,
      unproductiveCalls: unproductive,
      missedCalls: rows.filter((r) => r.status === "missed").length,
      pendingCalls: rows.filter((r) => r.status === "pending").length,
      offRouteCalls: rows.filter((r) => !r.onRoute && (r.status === "productive" || r.status === "unproductive")).length,
      totalCalls,
      productivityPct: pct(productive, totalCalls),
      coveragePct: pct(plannedDone, planned),
      orders: ord.length,
      ordersOnRoute: ord.filter((o) => o.routeid).length,
      ordersOffRoute: ord.filter((o) => !o.routeid).length,
      orderAmount: r2(orderAmount),
      avgOrderValue: ord.length ? r2(orderAmount / ord.length) : 0,
      totalQty: r2(qty),
      linesSold: products.size,
      collections: r2(pays.reduce((a, p) => a + (p.amount || 0), 0)),
      km: r2(meters / 1000),
      workingDays,
      targetMonth,
      monthTarget,
      monthAchieved,
      monthReturns,
      monthPromotions,
      monthAchievedPct: pct(monthAchieved, monthTarget),
      monthRemaining: r2(Math.max(monthTarget - monthAchieved, 0)),
      daily,
    };
  });
};

/** Product / category sales per salesman. */
export const buildProductSales = async (f: ReportFilter) => {
  const { salesmen, orders } = await buildFieldData({ ...f });
  const nameOf = new Map(salesmen.map((s) => [String(s._id), s.name]));
  const pIds = new Set<string>();
  orders.forEach((o) => (o.productservice || []).forEach((l: any) => pIds.add(String(l.productserviceid))));
  const products: any[] = await ProductService.find({ _id: { $in: Array.from(pIds).map(oid) } }).select("name categoryid").lean();
  const pMap = new Map(products.map((p) => [String(p._id), p]));
  const cIds = Array.from(new Set(products.map((p) => p.categoryid && String(p.categoryid)).filter(Boolean)));
  const cats: any[] = await Category.find({ _id: { $in: cIds.map(oid) } }).select("categoryname").lean();
  const cMap = new Map(cats.map((c) => [String(c._id), c.categoryname]));

  const acc = new Map<string, any>();
  orders.forEach((o) => {
    const sid = String(o.salesmenid);
    const seen = new Set<string>();
    (o.productservice || []).forEach((l: any) => {
      const pid = String(l.productserviceid);
      const key = `${sid}|${pid}`;
      const p = pMap.get(pid) || {};
      if (!acc.has(key)) {
        const cid = (p as any).categoryid ? String((p as any).categoryid) : null;
        acc.set(key, {
          salesmanid: sid, salesmanname: nameOf.get(sid) || "",
          productid: pid, productname: (p as any).name || "Deleted product",
          categoryid: cid, categoryname: cid ? cMap.get(cid) || "Uncategorised" : "Uncategorised",
          qty: 0, amount: 0, orders: 0,
        });
      }
      const row = acc.get(key);
      row.qty += Number(l.qty) || 0;
      row.amount += Number(l.amount) || 0;
      if (!seen.has(pid)) { row.orders++; seen.add(pid); }
    });
  });
  return Array.from(acc.values()).map((r) => ({ ...r, qty: r2(r.qty), amount: r2(r.amount) }))
    .sort((a, b) => b.amount - a.amount);
};


/**
 * Every order line booked by salesmen in the period — the "daily sales report"
 * level of detail: which party, which product, variant and unit, how many,
 * at what rate. The admin report groups / filters these on screen.
 * baseqty = qty × unitqty (e.g. 2 Dozen of 12 → 24 pcs) in the variant's base unit.
 */
export const buildOrderLines = async (f: ReportFilter, pre?: { salesmen: any[]; routes: any[]; orders: any[] }) => {
  const { salesmen, routes, orders } = pre || (await buildFieldData({ ...f }));
  const nameOf = new Map(salesmen.map((s) => [String(s._id), s.name]));
  const routeOf = new Map(routes.map((r: any) => [String(r._id), r.routename]));

  const pIds = new Set<string>(), aIds = new Set<string>(), uIds = new Set<string>();
  orders.forEach((o) => {
    if (o.partyacc) aIds.add(String(o.partyacc));
    (o.productservice || []).forEach((l: any) => {
      pIds.add(String(l.productserviceid));
      if (l.salesunitid) uIds.add(String(l.salesunitid));
    });
  });
  const products: any[] = await ProductService.find({ _id: { $in: Array.from(pIds).map(oid) } })
    .select("name categoryid productvariants._id productvariants.name productvariants.baseunitid").lean();
  const pMap = new Map(products.map((p) => [String(p._id), p]));
  products.forEach((p) => (p.productvariants || []).forEach((v: any) => v.baseunitid && uIds.add(String(v.baseunitid))));
  const cIds = Array.from(new Set(products.map((p) => p.categoryid && String(p.categoryid)).filter(Boolean)));
  const [cats, units, parties]: any[] = await Promise.all([
    Category.find({ _id: { $in: cIds.map(oid) } }).select("categoryname").lean(),
    Unit.find({ _id: { $in: Array.from(uIds).map(oid) } }).select("unitname").lean(),
    Account.find({ _id: { $in: Array.from(aIds).map(oid) } }).select("name mobile city").lean(),
  ]);
  const cMap = new Map(cats.map((c: any) => [String(c._id), c.categoryname]));
  const uMap = new Map(units.map((u: any) => [String(u._id), u.unitname]));
  const aMap = new Map(parties.map((a: any) => [String(a._id), a]));

  const rows: any[] = [];
  orders.forEach((o) => {
    const sid = String(o.salesmenid);
    const party: any = aMap.get(String(o.partyacc)) || {};
    (o.productservice || []).forEach((l: any) => {
      const p: any = pMap.get(String(l.productserviceid)) || {};
      const v: any = (p.productvariants || []).find((x: any) => String(x._id) === String(l.variantid)) || {};
      const cid = p.categoryid ? String(p.categoryid) : null;
      const qty = Number(l.qty) || 0;
      const unitqty = Number(l.unitqty) || 1;
      rows.push({
        orderid: String(o._id),
        billnumber: o.billnumber || "",
        date: String(o.billdate || "").slice(0, 10),
        salesmanid: sid,
        salesmanname: nameOf.get(sid) || "",
        routename: o.routeid ? routeOf.get(String(o.routeid)) || null : null,
        partyid: o.partyacc ? String(o.partyacc) : null,
        partyname: party.name || "",
        partycity: party.city || null,
        partymobile: party.mobile || null,
        productid: String(l.productserviceid),
        productname: p.name || "Deleted product",
        categoryid: cid,
        categoryname: cid ? cMap.get(cid) || "Uncategorised" : "Uncategorised",
        variantname: v.name || null,
        unitname: l.salesunitid ? uMap.get(String(l.salesunitid)) || null : null,
        baseunitname: v.baseunitid ? uMap.get(String(v.baseunitid)) || null : null,
        unitqty,
        qty: r2(qty),
        baseqty: r2(qty * unitqty),
        rate: r2(Number(l.rate) || 0),
        discount: r2(Number(l.discount) || 0),
        gst: Number(l.gst) || 0,
        amount: r2(Number(l.amount) || 0),
      });
    });
  });
  return rows.sort((a, b) => b.date.localeCompare(a.date) || String(b.billnumber).localeCompare(String(a.billnumber)));
};

const WORKED = new Set(["present", "halfday"]);
const monthDays = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();

/** Target for any date range: each month's target in the share of its days that fall in the range. */
const rangeTarget = (monthly: number, days: string[]) =>
  r2(days.reduce((a, d) => a + monthly / monthDays(d.slice(0, 7)), 0));

/**
 * Salesman report (admin 2-tab report and the salesman app): one row per salesman and one entry per order / visit.
 * Missed calls count only on days the salesman worked (attendance present or any field activity).
 * Money is order value with GST; net sales take off returns and target-reducing promotions.
 */
export const buildSalesmanReport = async (f: ReportFilter) => {
  const data = await buildFieldData(f);
  const { salesmen, orders, visits, payments, log, days, today } = data;
  const sIds = salesmen.map((s) => s._id);
  const g = await getGeoFence(f.adminid);
  const [att, less, lines]: any[] = await Promise.all([
    Attendance.find({ adminid: oid(f.adminid), staffid: { $in: sIds }, date: { $gte: f.dateFrom, $lte: f.dateTo } }).select("staffid date status firstPunchIn").lean(),
    targetDeductions(f.adminid, sIds, f.dateFrom, f.dateTo, f.branchid),
    buildOrderLines(f, data),
  ]);
  const partyIds = Array.from(new Set([...orders.map((o) => String(o.partyacc)), ...log.map((r) => r.partyid)]));
  const parties: any[] = await Account.find({ _id: { $in: partyIds.map(oid) } }).select("latitude longitude").lean();
  const partyLoc = new Map(parties.map((p) => [String(p._id), p]));

  const attOf = new Map<string, any>(att.map((a: any) => [`${a.staffid}|${a.date}`, a]));
  const active = new Set<string>([
    ...visits.map((v) => `${v.salesmanid}|${v.visitdate}`),
    ...orders.map((o) => `${o.salesmenid}|${String(o.billdate).slice(0, 10)}`),
    ...data.pings.map((p) => `${p.staffid}|${p.pingdate}`),
  ]);
  const worked = (sid: string, d: string) => WORKED.has(attOf.get(`${sid}|${d}`)?.status) || !!attOf.get(`${sid}|${d}`)?.firstPunchIn || active.has(`${sid}|${d}`);

  // Where an order / call was made, against the party's saved shop location.
  const placeOf = (v: any, partyid: string, phone: boolean) => {
    if (phone) return { location: "phone", distanceM: null, latitude: null, longitude: null };
    if (!hasLoc(v)) return { location: "nogps", distanceM: null, latitude: null, longitude: null };
    const p = partyLoc.get(partyid);
    const d = hasLoc(p) ? r2(haversineM(v.latitude, v.longitude, p.latitude, p.longitude)) : null;
    return { location: d == null ? "noshop" : d <= g.radiusM ? "atshop" : "away", distanceM: d, latitude: v.latitude, longitude: v.longitude };
  };
  const visitOfOrder = new Map<string, any>();
  visits.forEach((v) => v.orderid && visitOfOrder.set(String(v.orderid), v));
  const logKey = new Map<string, any>(log.map((r) => [`${r.salesmanid}|${r.date}|${r.partyid}`, r]));
  const timeOf = (d: any) => (d ? new Date(d).toISOString() : null);

  const entries: any[] = [];
  for (const o of orders) {
    const sid = String(o.salesmenid), date = String(o.billdate).slice(0, 10), pid = String(o.partyacc);
    const v = visitOfOrder.get(String(o._id));
    const lr = logKey.get(`${sid}|${date}|${pid}`) || {};
    const phone = o.ordersource === "phone" || /telephonic/i.test(v?.notes || "");
    const ls = o.productservice || [];
    entries.push({
      key: String(o._id), date, time: timeOf(v?.visitedAt || o.createdAt), salesmanid: sid, salesmanname: lr.salesmanname || "",
      routename: lr.routename || null, partyid: pid, partyname: lr.partyname || "", partymobile: lr.partymobile || null, partycity: lr.partycity || null,
      result: "order", reason: null, orderid: String(o._id), orderNo: o.billnumber ? `SO-${o.billnumber}` : null,
      items: ls.length, qty: r2(ls.reduce((a: number, l: any) => a + (Number(l.qty) || 0), 0)), amount: r2(o.totalamount || 0),
      source: phone ? "phone" : o.ordersource || "app", ...placeOf(v, pid, phone),
    });
  }
  for (const r of log) {
    if (r.status === "productive") continue;
    if (r.status === "missed" && !worked(r.salesmanid, r.date)) continue;
    const v = r.status === "unproductive" ? visits.find((x) => String(x.salesmanid) === r.salesmanid && x.visitdate === r.date && String(x.partyacc) === r.partyid) : null;
    entries.push({
      key: `${r.salesmanid}|${r.date}|${r.partyid}`, date: r.date, time: r.visitTime, salesmanid: r.salesmanid, salesmanname: r.salesmanname,
      routename: r.routename, partyid: r.partyid, partyname: r.partyname, partymobile: r.partymobile, partycity: r.partycity,
      result: r.status === "unproductive" ? "noorder" : r.status, reason: r.reason, orderid: null, orderNo: null, items: 0, qty: 0, amount: 0,
      source: null, ...(v ? placeOf(v, r.partyid, false) : { location: "none", distanceM: null, latitude: null, longitude: null }),
    });
  }
  // Orders of the salesman's parties that he did not book (party app / website / admin): shown apart, never in his sales.
  const booked = new Set(orders.map((o) => String(o._id)));
  const myParties: any[] = await Account.find({ admin: oid(f.adminid), salesmanid: { $in: sIds }, status: true }).select("salesmanid name mobile city").lean();
  const partyOf = new Map(myParties.map((p) => [String(p._id), p]));
  const nameOfSm = new Map(salesmen.map((s) => [String(s._id), s.name]));
  const partyOrders: any[] = myParties.length ? await SalesOrder.find({
    adminid: oid(f.adminid), status: true, cancelStatus: { $ne: "cancelled" },
    billdate: { $gte: f.dateFrom, $lte: `${f.dateTo}\uffff` }, partyacc: { $in: myParties.map((p) => p._id) },
    ...(f.branchid ? { branchid: oid(f.branchid) } : {}),
  }).select("billnumber billdate partyacc totalamount createdby_type createdAt productservice").lean() : [];
  for (const o of partyOrders.filter((x) => !booked.has(String(x._id)))) {
    const p = partyOf.get(String(o.partyacc)) || {};
    const sid = String((p as any).salesmanid);
    entries.push({
      key: String(o._id), date: String(o.billdate).slice(0, 10), time: timeOf(o.createdAt), salesmanid: sid, salesmanname: nameOfSm.get(sid) || "",
      routename: null, partyid: String(o.partyacc), partyname: (p as any).name || "", partymobile: (p as any).mobile || null, partycity: (p as any).city || null,
      result: "partyorder", reason: o.createdby_type === "admin" || o.createdby_type === "branch" || o.createdby_type === "staff" ? "Entered by office" : "Ordered by party",
      orderid: String(o._id), orderNo: o.billnumber ? `SO-${o.billnumber}` : null, items: (o.productservice || []).length,
      qty: r2((o.productservice || []).reduce((a: number, l: any) => a + (Number(l.qty) || 0), 0)), amount: r2(o.totalamount || 0),
      source: o.createdby_type || null, location: "none", distanceM: null, latitude: null, longitude: null,
    });
  }
  entries.sort((a, b) => b.date.localeCompare(a.date) || String(b.time || "").localeCompare(String(a.time || "")));

  const past = days.filter((d) => d <= today);
  // KM from GPS pings, day by day (jumps over 5 km between two pings are ignored).
  const kmOf = (sid: string | null, d: string) => pingMeters(data.pings.filter((p) => p.pingdate === d && (!sid || String(p.staffid) === sid))) / 1000;
  const rows = salesmen.map((s) => {
    const sid = String(s._id);
    const mine = entries.filter((e) => e.salesmanid === sid);
    const ord = mine.filter((e) => e.result === "order");
    const orderValue = r2(ord.reduce((a, e) => a + e.amount, 0));
    const returns = r2(less.returns.get(sid) || 0);
    const promos = r2(less.promos.get(sid) || 0);
    const netSales = r2(Math.max(0, orderValue - returns - promos));
    const target = rangeTarget(Number(s.target) || 0, past);
    const myLog = log.filter((r) => r.salesmanid === sid && r.onRoute && (r.status !== "missed" || worked(sid, r.date)));
    const visitedParties = new Set(mine.filter((e) => e.result === "order" || e.result === "noorder").map((e) => `${e.date}|${e.partyid}`));
    return {
      salesmanid: sid, salesmanname: s.name, mobile: s.mobile || null,
      workingDays: past.filter((d) => worked(sid, d)).length,
      plannedVisits: myLog.length,
      visitsDone: visitedParties.size,
      productive: new Set(ord.map((e) => `${e.date}|${e.partyid}`)).size,
      noOrder: mine.filter((e) => e.result === "noorder").length,
      missed: mine.filter((e) => e.result === "missed").length,
      pending: mine.filter((e) => e.result === "pending").length,
      orders: ord.length,
      phoneOrders: ord.filter((e) => e.location === "phone").length,
      atShopOrders: ord.filter((e) => e.location === "atshop").length,
      awayOrders: ord.filter((e) => e.location === "away").length,
      orderValue, returns: r2(returns + promos), netSales,
      collections: r2(payments.filter((p) => String(p.orderedby_id || p.createdby_id) === sid).reduce((a, p) => a + (p.amount || 0), 0)),
      avgOrder: ord.length ? r2(orderValue / ord.length) : 0,
      target, targetPct: pct(netSales, target), monthTarget: Number(s.target) || 0,
      km: r2(days.reduce((a, d) => a + kmOf(sid, d), 0)),
      partyOrders: mine.filter((e) => e.result === "partyorder").length,
      partyOrderValue: r2(mine.filter((e) => e.result === "partyorder").reduce((a, e) => a + e.amount, 0)),
    };
  });

  const daily = days.map((d) => {
    const es = entries.filter((e) => e.date === d);
    const ord = es.filter((e) => e.result === "order");
    return {
      date: d, orders: ord.length, orderValue: r2(ord.reduce((a, e) => a + e.amount, 0)),
      collections: r2(payments.filter((p) => istYMD(new Date(p.paymentdate)) === d).reduce((a, p) => a + (p.amount || 0), 0)),
      productive: new Set(ord.map((e) => `${e.salesmanid}|${e.partyid}`)).size,
      noOrder: es.filter((e) => e.result === "noorder").length,
      missed: es.filter((e) => e.result === "missed").length,
      target: r2(salesmen.reduce((a, s) => a + (Number(s.target) || 0) / monthDays(d.slice(0, 7)), 0)),
      km: r2(salesmen.reduce((a, s) => a + kmOf(String(s._id), d), 0)),
    };
  });
  return { dateFrom: f.dateFrom, dateTo: f.dateTo, geoRadiusM: g.radiusM, rows, entries, daily, lines };
};

export type DeliveryFilter = { adminid: string; branchid?: string; deliveryboyid?: string; dateFrom: string; dateTo: string };

/**
 * Delivery boy report (admin 2-tab report and the delivery app). Bills are sales invoices assigned to a delivery boy.
 * Delivered = marked delivered inside the range (IST); open = assigned, not yet delivered, billed on or before the end date.
 * Delivery time runs from hand-over (dispatchedAt) or, for older bills, from the bill being made.
 */
export const buildDeliveryReport = async (f: DeliveryFilter) => {
  const adminId = oid(f.adminid);
  const today = istYMD();
  const days = daysBetween(f.dateFrom, f.dateTo);
  const branch = f.branchid ? { branchid: oid(f.branchid) } : {};
  const staffQ: any = { admin: adminId, role: "deliveryboy", status: true };
  if (f.deliveryboyid) staffQ._id = oid(f.deliveryboyid);
  if (f.branchid) staffQ.$or = [{ branchid: oid(f.branchid) }, { branchid: null }];
  const boys: any[] = await StaffAccount.find(staffQ).select("name mobile").lean();
  const bIds = boys.map((b) => b._id);
  const fromD = new Date(Date.parse(`${f.dateFrom}T00:00:00Z`) - IST_OFFSET_MS);
  const toD = new Date(Date.parse(`${f.dateTo}T00:00:00Z`) - IST_OFFSET_MS + 86400000);

  const [bills, payments, pings, att]: any[] = await Promise.all([
    SalesInvoice.find({
      adminid: adminId, status: true, cancelStatus: { $ne: "cancelled" }, deliveryboyid: { $in: bIds }, ...branch,
      $or: [{ deliveredAt: { $gte: fromD, $lt: toD } }, { deliveryStatus: { $ne: "delivered" }, billdate: { $lte: `${f.dateTo}￿` } }],
    }).select("billnumber billdate partyacc deliveryboyid deliveryStatus deliveredAt dispatchedAt deliveredLat deliveredLng totalamount paymenttype productservice createdAt").lean(),
    Payment.find({ adminid: adminId, type: "receipt", status: true, paymentdate: { $gte: fromD, $lt: toD }, createdby_id: { $in: bIds }, ...branch })
      .select("amount paymentdate createdby_id").lean(),
    LocationPing.find({ adminid: adminId, staffid: { $in: bIds }, status: true, pingdate: { $gte: f.dateFrom, $lte: f.dateTo } })
      .select("staffid pingdate latitude longitude pingedAt").sort({ pingedAt: 1 }).lean(),
    Attendance.find({ adminid: adminId, staffid: { $in: bIds }, date: { $gte: f.dateFrom, $lte: f.dateTo } }).select("staffid date status firstPunchIn").lean(),
  ]);
  const parties: any[] = await Account.find({ _id: { $in: Array.from(new Set(bills.map((b: any) => String(b.partyacc)))).map(oid) } })
    .select("name mobile city latitude longitude").lean();
  const partyMap = new Map(parties.map((p) => [String(p._id), p]));
  const nameOf = new Map(boys.map((b) => [String(b._id), b.name]));
  const g = await getGeoFence(f.adminid);
  const lines = await buildOrderLines(
    { adminid: f.adminid, dateFrom: f.dateFrom, dateTo: f.dateTo },
    { salesmen: boys, routes: [], orders: bills.map((b: any) => ({ ...b, salesmenid: b.deliveryboyid, routeid: null })) },
  );

  const entries = bills.map((b: any) => {
    const p: any = partyMap.get(String(b.partyacc)) || {};
    const delivered = b.deliveryStatus === "delivered" && b.deliveredAt;
    const start = b.dispatchedAt || b.createdAt;
    const here = { latitude: b.deliveredLat, longitude: b.deliveredLng };
    const d = delivered && hasLoc(here) && hasLoc(p) ? r2(haversineM(here.latitude, here.longitude, p.latitude, p.longitude)) : null;
    return {
      key: String(b._id), invoiceid: String(b._id), invoiceNo: b.billnumber ? `INV-${b.billnumber}` : null,
      billdate: String(b.billdate).slice(0, 10), deliveredDate: delivered ? istYMD(new Date(b.deliveredAt)) : null,
      deliveredAt: delivered ? new Date(b.deliveredAt).toISOString() : null, dispatchedAt: b.dispatchedAt ? new Date(b.dispatchedAt).toISOString() : null,
      deliveryboyid: String(b.deliveryboyid), deliveryboyname: nameOf.get(String(b.deliveryboyid)) || "",
      partyid: String(b.partyacc), partyname: p.name || "", partymobile: p.mobile || null, partycity: p.city || null,
      status: delivered ? "delivered" : b.deliveryStatus === "dispatched" ? "out" : "pending",
      items: (b.productservice || []).length, amount: r2(b.totalamount || 0), paymenttype: b.paymenttype || null,
      minutes: delivered && start ? Math.max(0, Math.round((new Date(b.deliveredAt).getTime() - new Date(start).getTime()) / 60000)) : null,
      location: !delivered ? "none" : !hasLoc(here) ? "nogps" : d == null ? "noshop" : d <= g.radiusM ? "atshop" : "away",
      distanceM: d, latitude: delivered && hasLoc(here) ? here.latitude : null, longitude: delivered && hasLoc(here) ? here.longitude : null,
    };
  }).sort((a: any, b: any) => String(b.deliveredAt || b.billdate).localeCompare(String(a.deliveredAt || a.billdate)));

  const kmOf = (sid: string | null, d: string) => pingMeters(pings.filter((p: any) => p.pingdate === d && (!sid || String(p.staffid) === sid))) / 1000;
  const attOf = new Map<string, any>(att.map((a: any) => [`${a.staffid}|${a.date}`, a]));
  const active = new Set<string>([
    ...entries.filter((e: any) => e.deliveredDate).map((e: any) => `${e.deliveryboyid}|${e.deliveredDate}`),
    ...payments.map((p: any) => `${p.createdby_id}|${istYMD(new Date(p.paymentdate))}`),
    ...pings.map((p: any) => `${p.staffid}|${p.pingdate}`),
  ]);
  const worked = (sid: string, d: string) => WORKED.has(attOf.get(`${sid}|${d}`)?.status) || !!attOf.get(`${sid}|${d}`)?.firstPunchIn || active.has(`${sid}|${d}`);
  const past = days.filter((d) => d <= today);

  const rows = boys.map((b) => {
    const sid = String(b._id);
    const mine = entries.filter((e: any) => e.deliveryboyid === sid);
    const done = mine.filter((e: any) => e.status === "delivered");
    const timed = done.filter((e: any) => e.minutes != null);
    return {
      deliveryboyid: sid, deliveryboyname: b.name, mobile: b.mobile || null,
      workingDays: past.filter((d) => worked(sid, d)).length,
      delivered: done.length,
      deliveredValue: r2(done.reduce((a: number, e: any) => a + e.amount, 0)),
      out: mine.filter((e: any) => e.status === "out").length,
      pending: mine.filter((e: any) => e.status === "pending").length,
      openValue: r2(mine.filter((e: any) => e.status !== "delivered").reduce((a: number, e: any) => a + e.amount, 0)),
      collections: r2(payments.filter((p: any) => String(p.createdby_id) === sid).reduce((a: number, p: any) => a + (p.amount || 0), 0)),
      avgMinutes: timed.length ? Math.round(timed.reduce((a: number, e: any) => a + e.minutes, 0) / timed.length) : 0,
      atShop: done.filter((e: any) => e.location === "atshop").length,
      away: done.filter((e: any) => e.location === "away").length,
      km: r2(days.reduce((a, d) => a + kmOf(sid, d), 0)),
    };
  });
  const daily = days.map((d) => {
    const done = entries.filter((e: any) => e.deliveredDate === d);
    return {
      date: d, delivered: done.length, deliveredValue: r2(done.reduce((a: number, e: any) => a + e.amount, 0)),
      collections: r2(payments.filter((p: any) => istYMD(new Date(p.paymentdate)) === d).reduce((a: number, p: any) => a + (p.amount || 0), 0)),
      km: r2(kmOf(null, d)),
    };
  });
  return { dateFrom: f.dateFrom, dateTo: f.dateTo, geoRadiusM: g.radiusM, rows, entries, daily, lines };
};
