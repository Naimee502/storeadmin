import { Insight } from "../../../models/insight";
import { TenantError, requireBackofficeTenant } from "../../../utils/tenant";
import { AdminSettings } from "../../../models/adminsettings";
import { notCleared } from "../../../utils/listquery";
import { findInsights } from "../../../utils/insightfinder";
import { salesmanScorecard } from "../../../utils/scorecard";
import { dashboardSummary } from "../../../utils/dashboard";
import { profitAndLoss, balanceSheet, profitReport } from "../../../utils/books";
import { isActionAllowed } from "../../../utils/permissiongate";

const isoOf = (d: any) => (d ? new Date(d).toISOString() : null);
const STATES = ["open", "done", "dismissed"];

/** Dashboard extras are business switches in Business Settings > AI & Agent, off until switched on. */
async function gate(context: any, flag: "dashboardPulseOn" | "dashboardSalesmenOn" = "dashboardPulseOn") {
  const scope = await requireBackofficeTenant(context);
  const s: any = await AdminSettings.getOrCreateForAdmin(scope.adminid);
  if (s?.[flag] !== true) {
    throw new TenantError(`${flag === "dashboardPulseOn" ? "Business Pulse" : "Salesman Performance"} is switched off for this business.`);
  }
  return scope;
}

const pulseScope = (scope: any) => {
  const q: any = { adminid: scope.adminid, status: true, ...notCleared };
  // Saved with no branch: belongs to every branch.
  const b = scope.userType === "admin" ? undefined : scope.branchid;
  if (b) q.$and = [{ $or: [{ branchid: b }, { branchid: null }] }];
  return q;
};

const shape = (r: any) => ({
  id: String(r._id),
  kind: r.kind,
  title: r.title,
  reason: r.reason,
  evidence: r.evidence || [],
  value: Number(r.value) || 0,
  score: Number(r.score) || 0,
  partyacc: r.partyacc ? String(r.partyacc) : null,
  productid: r.productid ? String(r.productid) : null,
  name: r.name,
  mobile: r.mobile,
  city: r.city,
  dueAt: isoOf(r.dueAt),
  lastorderAt: isoOf(r.lastorderAt),
  draftmessage: r.draftmessage,
  state: r.state || "open",
  foundAt: isoOf(r.foundAt),
});

async function pulse(scope: any, kind?: string, limit = 12) {
  const q = { ...pulseScope(scope), state: "open", ...(kind ? { kind } : {}) };
  const [rows, counts] = await Promise.all([
    Insight.find(q).sort({ value: -1, score: -1 }).limit(Math.min(Math.max(Number(limit) || 12, 1), 50)).lean(),
    Insight.aggregate([
      { $match: { ...pulseScope(scope), state: "open" } },
      { $group: { _id: "$kind", n: { $sum: 1 }, value: { $sum: "$value" } } },
    ]),
  ]);
  return {
    insights: rows.map(shape),
    counts: Object.fromEntries(counts.map((c: any) => [c._id, c.n])),
    values: Object.fromEntries(counts.map((c: any) => [c._id, Number(c.value) || 0])),
    value: counts.reduce((t: number, c: any) => t + (Number(c.value) || 0), 0),
    scannedAt: isoOf(rows[0]?.foundAt),
  };
}

export const insightResolvers = {
  Query: {
    getBusinessPulse: async (_: any, { kind, limit }: any, context: any) => {
      const scope = await gate(context);
      return pulse(scope, kind, limit);
    },

    getSalesmanScorecard: async (_: any, { days = 30 }: any, context: any) => {
      const scope = await gate(context, "dashboardSalesmenOn");
      const allowed = await isActionAllowed("reports.salesmen", "view", {
        adminid: scope.adminid,
        branchid: scope.userType === "admin" ? undefined : scope.branchid,
        staffid: scope.userType === "staff" ? scope.userId : undefined,
      });
      if (!allowed) return [];
      return salesmanScorecard(scope, Number(days) || 30);
    },

    getBooks: async (_: any, { branchid, from, to }: any, context: any) => {
      const scope = await requireBackofficeTenant(context, { requestedBranchId: branchid });
      const ymd = /^\d{4}-\d{2}-\d{2}$/;
      if (!ymd.test(String(from)) || !ymd.test(String(to)) || from > to) {
        throw new TenantError("Choose a valid From and To date.", "BAD_USER_INPUT");
      }
      const books = { adminid: scope.adminid, branchid: scope.branchid };
      const [[pnl], sheet] = await Promise.all([profitAndLoss(books, [[from, to]]), balanceSheet(books, to)]);
      return { pnl, balanceSheet: sheet };
    },

    getProfitReport: async (_: any, { branchid, from, to, groupBy, costMethod, partyIds, staffIds, categoryIds, productIds }: any, context: any) => {
      const scope = await requireBackofficeTenant(context, { requestedBranchId: branchid });
      const ymd = /^\d{4}-\d{2}-\d{2}$/;
      if (!ymd.test(String(from)) || !ymd.test(String(to)) || from > to) {
        throw new TenantError("Choose a valid From and To date.", "BAD_USER_INPUT");
      }
      const picked = String(groupBy || "").split(",").map((g) => g.trim());
      const group = ["party", "staff", "category", "product"].filter((g) => picked.includes(g)) as any[];
      const method = ["average", "last", "master"].includes(costMethod) ? costMethod : "average";
      return profitReport({ adminid: scope.adminid, branchid: scope.branchid }, from, to, group.length ? group : ["product"], method, { partyIds, staffIds, categoryIds, productIds });
    },

    getDashboardSummary: async (_: any, { branchid, from, to }: any, context: any) => {
      const scope = await requireBackofficeTenant(context, { requestedBranchId: branchid });
      return dashboardSummary(scope, context, { from, to });
    },
  },

  Mutation: {
    scanBusinessPulse: async (_: any, __: any, context: any) => {
      const scope = await gate(context);
      await findInsights(scope.adminid);
      return pulse(scope);
    },

    setInsightState: async (_: any, { id, state }: any, context: any) => {
      const scope = await gate(context);
      if (!STATES.includes(state)) throw new TenantError("Unknown state.", "BAD_USER_INPUT");
      const row: any = await Insight.findOne({ _id: id, adminid: scope.adminid }).lean();
      if (!row) throw new TenantError("Not found.", "BAD_USER_INPUT");
      await Insight.updateOne({ _id: id }, { $set: { state, actedAt: new Date() } });
      return shape({ ...row, state });
    },
  },
};
