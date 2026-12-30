import { SalesRoute } from "../../../models/salesroutes";
import { Account } from "../../../models/accounts";
import { Transaction } from "../../../models/transactions";
import { StaffAccount } from "../../../models/staffaccounts";
import { Branch } from "../../../models/branches";
import { Admin } from "../../../models/admin";
import { pushNotification } from "../../../models/notifications";
import { activeFilters, notCleared, pageWindow } from "../../../utils/listquery";
import { sharedError } from "../../../utils/branchwise";
import { salesmanPartyParts, salesmanShare } from "../../../utils/salesmanitems";
import { weekdays } from "../../../utils/ist";
import { resolveTenant, TenantError } from "../../../utils/tenant";

// Resolve the acting user into a display label. Staff tokens are resolved to
// their real role (salesman/staff/deliveryboy) + name; branch/admin tokens
// only carry an email, so the display name is looked up from the DB. Unknown →
// "unknown" (never "admin", so the admin notification is never wrongly skipped).
const resolveActor = async (user: any) => {
  let name = user?.name || "";
  let type = user?.type || "unknown";
  try {
    if (user?.type === "staff") {
      const s: any = await StaffAccount.findById(user.id).select("role name").lean();
      if (s) { type = s.role || "staff"; name = s.name || name; }
    } else if (user?.type === "branch") {
      const b: any = await Branch.findById(user.id).select("branchname").lean();
      if (b?.branchname) name = b.branchname;
    } else if (user?.type === "admin") {
      const a: any = await Admin.findById(user.id).select("name").lean();
      if (a?.name) name = a.name;
    }
  } catch (e) { /* best-effort */ }
  if (!name) name = user?.email || "Unknown user";
  return { id: user?.id, name, type, label: `${name} (${type})` };
};

// Notify about a route event: actor ≠ admin → tell admin; route has an
// assigned salesman → tell him (unless he did it himself). Best-effort.
const notifyRouteEvent = async (route: any, context: any, event: string) => {
  try {
    if (!route) return;
    const actor = await resolveActor(context?.user);
    const routeName = route.routename || "Route";
    if (actor.type !== "admin") {
      await pushNotification({
        adminid: route.adminid,
        branchid: route.branchid,
        targettype: "admin",
        ntype: "route",
        title: `Route "${routeName}" ${event}`,
        message: `by ${actor.label}`,
        webpath: "/salesroutes",
        docmodel: "SalesRoute",
        docid: route._id,
      });
    }
    const salesmanId = route.salesmanid?._id || route.salesmanid;
    if (salesmanId && String(salesmanId) !== String(actor.id || "")) {
      await pushNotification({
        adminid: route.adminid,
        branchid: route.branchid,
        targettype: "staff",
        targetid: salesmanId,
        ntype: "route",
        title: event === "created"
          ? `Route "${routeName}" assigned to you`
          : `Route "${routeName}" ${event}`,
        message: `by ${actor.label}`,
        appscreen: "Routes",
        docmodel: "SalesRoute",
        docid: route._id,
      });
    }
  } catch (e) { /* notifications are best-effort */ }
};

// ── Helpers ────────────────────────────────────────────────────────────────────

/**
 * Compute the live ledger balance (Dr − Cr across posted transactions) for the
 * given account ledger ids, in ONE query. This matches how the party-login
 * ledger derives outstanding, so route + party views agree. Opening balance is
 * NOT added here (it isn't a posted transaction), so a party with no activity
 * correctly shows 0 pending.
 */
const computeOutstandingByLedger = async (
  adminid: any,
  ledgerIds: string[],
): Promise<Record<string, number>> => {
  const balances: Record<string, number> = {};
  const ids = ledgerIds.filter(Boolean).map(String);
  if (ids.length === 0) return balances;

  const idSet = new Set(ids);
  const txs = await Transaction.find({
    adminid,
    status: true,
    "entries.ledgerid": { $in: ids },
  }).select("entries").lean();

  for (const tx of txs as any[]) {
    for (const e of tx.entries || []) {
      const lid = String(e.ledgerid);
      if (!idSet.has(lid)) continue;
      balances[lid] = (balances[lid] || 0) + (Number(e.debit) || 0) - (Number(e.credit) || 0);
    }
  }
  return balances;
};

/** Attach a live `outstanding` to each dayWiseAccounts account of a route. */
const attachOutstanding = async (route: any, adminid: any): Promise<any> => {
  if (!route) return route;
  const ledgerIds: string[] = [];
  (route.dayWiseAccounts || []).forEach((dw: any) =>
    (dw.accounts || []).forEach((a: any) => { if (a?.ledgerid) ledgerIds.push(String(a.ledgerid)); }),
  );
  const balances = await computeOutstandingByLedger(adminid, ledgerIds);
  (route.dayWiseAccounts || []).forEach((dw: any) =>
    (dw.accounts || []).forEach((a: any) => {
      a.outstanding = a?.ledgerid ? (balances[String(a.ledgerid)] || 0) : 0;
    }),
  );
  return route;
};

/** Safe format for a single Account document or raw ObjectId */
const formatAccount = (acc: any) => {
  if (!acc) return null;
  // Already a plain object with id (already formatted)
  if (acc.id && !acc._id) return acc;
  // Mongoose document
  if (acc.toObject) {
    const obj = acc.toObject();
    return { ...obj, id: obj._id?.toString() };
  }
  // Raw ObjectId — populate failed; return minimal object
  return { id: acc.toString(), name: "", accountcode: "" };
};

/** Format a full SalesRoute document */
const formatRoute = (r: any) => {
  if (!r) return null;
  const obj = r.toObject ? r.toObject() : r;
  return {
    ...obj,
    id: obj._id?.toString(),
    salesmanid: r.salesmanid
      ? {
          ...(r.salesmanid.toObject?.() ?? r.salesmanid),
          id: r.salesmanid._id?.toString() ?? r.salesmanid.id,
        }
      : null,
    accounts: (r.accounts || []).map(formatAccount).filter(Boolean),
    dayWiseAccounts: (r.dayWiseAccounts || []).map((dw: any) => ({
      day: dw.day,
      visitorder: dw.visitorder ?? 0,
      accounts: (dw.accounts || []).map(formatAccount).filter(Boolean),
    })),
  };
};

/** Generate next routecode for an admin+branch; a shared route counts every branch's routes */
const generateRouteCode = async (adminid: string, branchid: any): Promise<string> => {
  const count = await SalesRoute.countDocuments(branchid ? { adminid, branchid } : { adminid });
  return `RT${String(count + 1).padStart(3, "0")}`;
};

/** A branch login cannot change a route shared by all branches. */
const guardShared = async (id: any, context: any) => {
  if (context?.user?.type !== "branch") return;
  const route: any = await SalesRoute.findById(id).select("branchid").lean();
  if (route && !route.branchid) throw sharedError();
};

/** One entry per weekday, in week order, whatever way the days were saved. */
const byWeekday = (list: any[]): any[] =>
  weekdays((list || []).map((d: any) => d.day)).map((day) => {
    const same = (list || []).filter((d: any) => weekdays(d.day).includes(day));
    const accounts = new Map<string, any>();
    same.forEach((d: any) => (d.accounts || []).forEach((a: any) => accounts.set(String(a), a)));
    return { day, visitorder: same[0].visitorder ?? 0, accounts: [...accounts.values()] };
  });
const daysOf = (list: any[]): string[] => weekdays((list || []).filter((d: any) => d.accounts?.length).map((d: any) => d.day));

/** A salesman creates routes only for himself, with parties he added himself (or parties shared with him). */
const limitToSalesman = async (input: any, accountIds: string[], context: any) => {
  if (context?.user?.type !== "staff") return;
  const me: any = await StaffAccount.findById(context.user.id).select("role").lean();
  if (me?.role !== "salesman") return;
  input.salesmanid = String(context.user.id);
  const share = await salesmanShare(input.adminid, context.user.id);
  const mine = share === "all" ? {} : share ? { $or: await salesmanPartyParts(context.user.id, share) } : { salesmanid: context.user.id };
  const own = await Account.countDocuments({ _id: { $in: accountIds }, admin: input.adminid, ...mine, status: true });
  if (own !== accountIds.length) throw new TenantError(share ? "You can add only the parties in your list." : "You can add only the parties you created.", "FORBIDDEN");
};

/** City-wise salesman: another salesman's route keeps only the parties he may see, and goes when none is left. */
const limitRoutes = async (routes: any[], adminid: any, context: any): Promise<any[]> => {
  const me = String(context?.user?.id || "");
  if (context?.user?.type !== "staff" || !adminid) return routes;
  const share = await salesmanShare(adminid, me);
  if (!Array.isArray(share)) return routes;
  const mine = (r: any) => String(r.salesmanid?.id ?? r.salesmanid ?? "") === me;
  const ids = routes.filter((r) => !mine(r)).flatMap((r) => (r.dayWiseAccounts || []).flatMap((d: any) => d.accounts.map((a: any) => a.id)));
  if (!ids.length) return routes.filter(mine);
  const seen = new Set((await Account.find({ _id: { $in: ids }, admin: adminid, $or: await salesmanPartyParts(me, share) }).distinct("_id")).map(String));
  const keep = (list: any[]) => (list || []).filter((a: any) => seen.has(String(a?.id ?? a?._id ?? a)));
  return routes
    .map((r) => (mine(r) ? r : {
      ...r,
      accounts: keep(r.accounts),
      dayWiseAccounts: (r.dayWiseAccounts || []).map((d: any) => ({ ...d, accounts: keep(d.accounts) })).filter((d: any) => d.accounts.length),
    }))
    .filter((r) => mine(r) || r.dayWiseAccounts.length);
};

/** Collect unique account IDs from dayWiseAccounts + explicit accounts */
function buildAllAccounts(input: any): string[] {
  const set = new Set<string>();
  (input.accounts || []).forEach((id: string) => set.add(id));
  (input.dayWiseAccounts || []).forEach((dw: any) =>
    (dw.accounts || []).forEach((id: string) => set.add(id))
  );
  return Array.from(set);
}

/**
 * Populate a SalesRoute document:
 * - salesmanid, accounts → standard populate
 * - dayWiseAccounts.accounts → manual lookup (Mongoose doesn't deep-populate embedded arrays)
 */
const populateAndFormat = async (doc: any): Promise<any> => {
  if (!doc) return null;

  // Populate top-level refs
  await doc.populate("salesmanid");
  await doc.populate("accounts");

  // Manually populate dayWiseAccounts.accounts
  const dayWiseAccounts = byWeekday(doc.dayWiseAccounts);
  const allDayAccountIds: string[] = [];
  dayWiseAccounts.forEach((dw: any) => {
    (dw.accounts || []).forEach((id: any) => allDayAccountIds.push(id.toString()));
  });

  let accountMap: Record<string, any> = {};
  if (allDayAccountIds.length > 0) {
    const accounts = await Account.find({ _id: { $in: allDayAccountIds } })
      .populate("channel")
      .populate("accountgroupid")
      .lean();
    accounts.forEach((a: any) => {
      // .lean() strips Mongoose's automatic `id` virtual from populated
      // sub-docs too, so nested refs (accountgroupid, channel) need `id` set
      // by hand — otherwise a client selecting e.g. `accountgroupid { id }`
      // hits the non-null AccountGroup.id field with nothing to resolve, and
      // GraphQL nulls out the whole response (empty route list client-side).
      accountMap[a._id.toString()] = {
        ...a,
        id: a._id.toString(),
        accountgroupid: a.accountgroupid ? { ...a.accountgroupid, id: a.accountgroupid._id.toString() } : null,
        channel: a.channel ? { ...a.channel, id: a.channel._id.toString() } : null,
      };
    });
  }

  // Rebuild dayWiseAccounts with populated accounts
  const populatedDayWise = dayWiseAccounts.map((dw: any) => ({
    day: dw.day,
    visitorder: dw.visitorder ?? 0,
    accounts: (dw.accounts || []).map((id: any) => accountMap[id.toString()] || null).filter(Boolean),
  }));

  const obj = doc.toObject ? doc.toObject() : { ...doc };
  return {
    ...obj,
    id: obj._id?.toString(),
    salesmanid: doc.salesmanid
      ? {
          ...(doc.salesmanid.toObject?.() ?? doc.salesmanid),
          id: doc.salesmanid._id?.toString() ?? doc.salesmanid.id,
        }
      : null,
    accounts: (doc.accounts || []).map(formatAccount).filter(Boolean),
    visitdays: weekdays([...(doc.visitdays || []), ...daysOf(dayWiseAccounts)]),
    dayWiseAccounts: populatedDayWise,
  };
};

// ── Paged list ─────────────────────────────────────────────────────────────────

const DAY_SHORT: Record<string, string> = {
  mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu",
  fri: "Fri", sat: "Sat", sun: "Sun",
};

/** The text each Sales Routes list column shows (same as the admin page builds). */
const routeCells = (r: any): Record<string, string> => ({
  routecode: r.routecode || "—",
  routename: String(r.routename ?? ""),
  salesman: r.salesmanid ? `${r.salesmanid.name} (${r.salesmanid.staffcode})` : "—",
  visitdays: weekdays([...(r.visitdays || []), ...daysOf(r.dayWiseAccounts)]).map((d) => DAY_SHORT[d]).join(", ") || "—",
  accounts: r.accounts
    ? `${r.accounts.length} ${r.accounts.length === 1 ? "Party" : "Parties"}`
    : "0 Parties",
  status: r.status ? "Active" : "Inactive",
});

const hasText = (text: string, term: string) => text.toLowerCase().includes(term.toLowerCase());

// ── Resolvers ──────────────────────────────────────────────────────────────────

export const salesRouteResolvers = {
  Query: {
    getSalesRoutes: async (_: any, { filter, limit, offset }: any, context: any) => {
      try {
        const query: any = {};
        if (filter?.adminId)  query.adminid   = filter.adminId;
        if (filter?.branchId) query.branchid  = { $in: [filter.branchId, null] };
        if (filter?.salesmanId) query.salesmanid = filter.salesmanId;
        if (filter?.visitday)   query.visitdays  = filter.visitday;
        query.status = filter?.status !== undefined ? filter.status : true;
        if (query.status === false) Object.assign(query, notCleared);
        if (filter?.search) {
          query.$or = [
            { routename:  { $regex: filter.search, $options: "i" } },
            { routecode:  { $regex: filter.search, $options: "i" } },
          ];
        }

        let dbQuery = SalesRoute.find(query).sort({ createdAt: -1 });
        if (limit) dbQuery = dbQuery.limit(limit)  as any;
        if (offset !== undefined) dbQuery = dbQuery.skip(offset)  as any;

        const routes = await dbQuery;

        // Deep-populate dayWiseAccounts so list consumers (admin + salesman app)
        // receive the real party details (name, mobile, address, geo) in one query,
        // and attach each party's live ledger balance as `outstanding`.
        const formatted = await limitRoutes(await Promise.all(routes.map((r: any) => populateAndFormat(r))), query.adminid, context);
        return await Promise.all(
          formatted.map((r: any) => attachOutstanding(r, query.adminid ?? filter?.adminId)),
        );
      } catch (err) {
        console.error("getSalesRoutes error:", err);
        throw err;
      }
    },

    getSalesRoutesPage: async (_: any, { filter, page, pageSize, search, columnFilters }: any) => {
      try {
        const query: any = {};
        if (filter?.adminId)  query.adminid   = filter.adminId;
        if (filter?.branchId) query.branchid  = { $in: [filter.branchId, null] };
        if (filter?.salesmanId) query.salesmanid = filter.salesmanId;
        if (filter?.visitday)   query.visitdays  = filter.visitday;
        query.status = filter?.status !== undefined ? filter.status : true;
        if (query.status === false) Object.assign(query, notCleared);
        if (filter?.search) {
          query.$or = [
            { routename:  { $regex: filter.search, $options: "i" } },
            { routecode:  { $regex: filter.search, $options: "i" } },
          ];
        }

        // Match on the text the list shows; routes per business are few, so a light load is fine.
        const lite: any[] = await SalesRoute.find(query)
          .select("routecode routename visitdays dayWiseAccounts accounts salesmanid status createdAt")
          .sort({ createdAt: -1, _id: -1 })
          .populate({ path: "salesmanid", select: "name staffcode" })
          .populate({ path: "accounts", select: "_id" })
          .lean();

        const term = String(search || "").trim();
        const filters = activeFilters(columnFilters);
        const matched = lite.filter((r) => {
          const cells = routeCells(r);
          if (term && !Object.values(cells).some((v) => hasText(v, term))) return false;
          return filters.every((f) => cells[f.key] === undefined || hasText(cells[f.key], f.value));
        });

        const { skip, limit } = pageWindow(page, pageSize);
        const ids = matched.slice(skip, skip + limit).map((r) => String(r._id));
        const docs = ids.length ? await SalesRoute.find({ _id: { $in: ids } }) : [];
        const byId = new Map(docs.map((d: any) => [String(d._id), d]));
        const ordered = ids.map((id) => byId.get(id)).filter(Boolean);

        const formatted = await Promise.all(ordered.map((r: any) => populateAndFormat(r)));
        const items = await Promise.all(
          formatted.map((r: any) => attachOutstanding(r, query.adminid ?? filter?.adminId)),
        );
        return { items, total: matched.length };
      } catch (err) {
        console.error("getSalesRoutesPage error:", err);
        throw err;
      }
    },

    getSalesRouteById: async (_: any, { id, adminId, branchId }: any) => {
      try {
        const query: any = { _id: id };
        if (adminId)  query.adminid  = adminId;
        if (branchId) query.branchid = { $in: [branchId, null] };

        const route = await SalesRoute.findOne(query);
        if (!route) throw new Error("Sales route not found");

        return await populateAndFormat(route);
      } catch (err) {
        console.error("getSalesRouteById error:", err);
        throw err;
      }
    },
  },

  Mutation: {
    createSalesRoute: async (_: any, { input }: any, context: any) => {
      try {
        const allAccountIds = buildAllAccounts(input);
        await limitToSalesman(input, allAccountIds, context);
        // Only the owner can leave the branch empty (shared); other logins save into their own.
        const branchid = input.branchid || (context?.user?.type === "admin" ? null : (await resolveTenant(context)).branchid) || null;
        if (await SalesRoute.exists({ adminid: input.adminid, branchid, routename: input.routename })) {
          throw new TenantError(`Route "${input.routename}" already exists (check deleted entries too). Use another name.`, "BAD_USER_INPUT");
        }
        const routecode = await generateRouteCode(input.adminid, branchid);
        const newRoute = await SalesRoute.create({
          ...input,
          visitdays: weekdays([...(input.visitdays || []), ...daysOf(input.dayWiseAccounts)]),
          dayWiseAccounts: byWeekday(input.dayWiseAccounts),
          branchid,
          routecode,
          accounts: allAccountIds,
        });
        const doc = await SalesRoute.findById(newRoute._id);
        void notifyRouteEvent(newRoute, context, "created");
        return await populateAndFormat(doc!);
      } catch (err) {
        console.error("createSalesRoute error:", err);
        throw err;
      }
    },

    updateSalesRoute: async (_: any, { id, input }: any, context: any) => {
      try {
        await guardShared(id, context);
        const allAccountIds = buildAllAccounts(input);
        // The app sends no visit days: a party put on a new day makes it one.
        const saved: any = input.visitdays ? null : await SalesRoute.findById(id).select("visitdays").lean();
        const visitdays = weekdays([...(input.visitdays || saved?.visitdays || []), ...daysOf(input.dayWiseAccounts)]);
        const updated = await SalesRoute.findByIdAndUpdate(
          id,
          { $set: { ...input, accounts: allAccountIds, visitdays, ...(input.dayWiseAccounts ? { dayWiseAccounts: byWeekday(input.dayWiseAccounts) } : {}) } },
          { new: true }
        );
        if (!updated) throw new Error("Sales route not found");
        void notifyRouteEvent(updated, context, "updated");
        return await populateAndFormat(updated);
      } catch (err) {
        console.error("updateSalesRoute error:", err);
        throw err;
      }
    },

    deleteSalesRoute: async (_: any, { id }: any, context: any) => {
      try {
        await guardShared(id, context);
        const deleted = await SalesRoute.findByIdAndUpdate(id, { status: false }, { new: true });
        if (!deleted) throw new Error("Sales route not found");
        return true;
      } catch (err) {
        console.error("deleteSalesRoute error:", err);
        throw err;
      }
    },

    resetSalesRoute: async (_: any, { id }: any, context: any) => {
      try {
        await guardShared(id, context);
        const reset = await SalesRoute.findByIdAndUpdate(id, { status: true }, { new: true });
        if (!reset) throw new Error("Sales route not found");
        return true;
      } catch (err) {
        console.error("resetSalesRoute error:", err);
        throw err;
      }
    },

    updateSalesRouteStatus: async (_: any, { id, status }: any, context: any) => {
      try {
        await guardShared(id, context);
        const updated = await SalesRoute.findByIdAndUpdate(
          id,
          { status },
          { new: true }
        );
        if (!updated) throw new Error("Sales route not found");
        return await populateAndFormat(updated);
      } catch (err) {
        console.error("updateSalesRouteStatus error:", err);
        throw err;
      }
    },
  },
};
