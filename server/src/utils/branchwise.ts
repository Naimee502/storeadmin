import { Types } from "mongoose";
import { AdminSettings } from "../models/adminsettings";
import { Branch } from "../models/branches";
import { resolveTenant, TenantError } from "./tenant";

const cache = new Map<string, { on: boolean; at: number }>();
const TTL_MS = 30_000;
const oid = (v: any) => (v && Types.ObjectId.isValid(String(v)) ? new Types.ObjectId(String(v)) : undefined);

/** Business switch "Branch-wise masters and products" (off when unset). */
export const branchWiseOn = async (adminid: any): Promise<boolean> => {
  const key = String(adminid || "");
  if (!key) return false;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.on;
  const s: any = await AdminSettings.findOne({ adminid }).select("branchWiseMasters").lean();
  const on = s?.branchWiseMasters === true;
  if (cache.size > 5000) cache.clear();
  cache.set(key, { on, at: Date.now() });
  return on;
};
export const forgetBranchWise = (adminid: any) => cache.delete(String(adminid || ""));

/** Caller's scope with the switch; `branchid` is the one branch the caller works in, if any. */
export const branchWiseScope = async (context: any) => {
  const scope: any = await resolveTenant(context).catch(() => null);
  if (!scope?.adminid) return { on: false, scope: null as any };
  return { on: await branchWiseOn(scope.adminid), scope };
};

/** List filter: own branch + shared (no branch) when on and a branch is chosen; otherwise nothing. */
export const branchFilter = (on: boolean, branchid?: any) => (on && branchid ? { branchid: { $in: [oid(branchid), null] } } : {});

/** A branch with its own GSTIN is its own seller, only with the switch on. */
export const branchSeller = async (adminid: any, branchid: any): Promise<any> => {
  if (!oid(branchid) || !(await branchWiseOn(adminid))) return null;
  const b: any = await Branch.findOne({ _id: oid(branchid), admin: adminid }).select("gstin state legalName address city pincode").lean();
  return b?.gstin ? b : null;
};

/** Seller state for CGST+SGST vs IGST: the branch's when it has its own GSTIN, else the business's. */
export const sellerState = async (settings: any, adminid: any, branchid: any): Promise<string> =>
  (await branchSeller(adminid, branchid))?.state || settings?.companyState || "gujarat";

/** GST profile as seen by one branch; unchanged when the branch has no GSTIN. */
export const withBranchGst = (doc: any, b: any) => {
  if (!b) return doc;
  const settings = typeof doc?.toObject === "function" ? doc.toObject() : doc;
  return { ...settings, gstin: b.gstin, companyState: b.state || settings?.companyState, legalName: b.legalName || settings?.legalName, tradeName: b.legalName || settings?.tradeName, gstAddress: b.address || settings?.gstAddress, gstCity: b.city || settings?.gstCity, gstPincode: b.pincode || settings?.gstPincode };
};

/** Branches a staff login works in with the switch on (home + extra); empty when off or not pinned. */
export const staffBranches = async (context: any): Promise<any[]> => {
  const { on, scope } = await branchWiseScope(context);
  if (!on || !scope?.branchPinned) return [];
  return scope.branchids?.length ? scope.branchids : scope.branchid ? [scope.branchid] : [];
};

/** Switch on: a customer sees every branch's items; the order is split per branch when saved. */
export const buyerScope = async <T extends { userType?: string; branchid?: any; adminid?: any }>(tenant: T): Promise<T> =>
  tenant.userType === "party" && tenant.branchid && (await branchWiseOn(tenant.adminid)) ? { ...tenant, branchid: undefined, branchPinned: false } : tenant;

export const branchScopeOf = async (context: any) => {
  const { on, scope } = await branchWiseScope(context);
  // Staff with extra branches (salesman, delivery) see the masters of every branch they work in.
  if (on && scope?.branchPinned && scope.branchids?.length) return { branchid: { $in: [...scope.branchids.map(oid), null] } };
  return branchFilter(on, scope?.branchid);
};

const sharedError = () => new TenantError("This is shared by all branches. Only the business owner can change it.", "FORBIDDEN");

/**
 * Masters: with the switch on a branch login saves into its own branch and cannot change shared rows;
 * the owner picks a branch or leaves it shared. Off: branchid is ignored, as before.
 */
export const withBranchMasters = (map: any, cfg: { model: any; add: string; edit: string; del: string; reset: string; usedBy?: string[]; subOf?: boolean }) => {
  if (!map?.Mutation) return map;
  const M = { ...map.Mutation };
  const pick = async (context: any, input: any, current?: any) => {
    const { on, scope } = await branchWiseScope(context);
    if (!input || typeof input !== "object") return;
    if (!on || !scope) { delete input.branchid; return; }
    if (scope.branchPinned) {
      input.branchid = current ? current.branchid || null : scope.branchid;
      return;
    }
    if (input.branchid === undefined) return;
    const b = oid(input.branchid);
    if (b && !(await Branch.exists({ _id: b, admin: scope.adminid }))) throw new TenantError("You do not have access to that branch.", "FORBIDDEN");
    input.branchid = b || null;
  };
  const guardRow = async (context: any, id: any) => {
    const { on, scope } = await branchWiseScope(context);
    if (!on || !scope?.branchPinned) return null;
    const row: any = await cfg.model.findById(id).select("branchid").lean();
    if (row && String(row.branchid || "") !== String(scope.branchid)) throw sharedError();
    return row;
  };
  // Owner moving a row to another branch: refused while its old branch still uses it.
  const guardMove = async (context: any, id: any, input: any) => {
    if (!input || input.branchid === undefined || !cfg.usedBy?.length) return;
    const { on, scope } = await branchWiseScope(context);
    if (!on || !scope || scope.branchPinned) return;
    const row: any = await cfg.model.findById(id).select("branchid").lean();
    const from = row?.branchid;
    // Becoming shared is always safe: the old branch still sees it.
    if (!from || !input.branchid || String(from) === String(input.branchid)) return;
    const { ProductService } = await import("../models/products");
    const rid = oid(id);
    // Deleted rows do not hold it back; the active ones are named so the user knows what to move first.
    const products: any[] = await ProductService.find({ adminid: scope.adminid, branchid: from, status: { $ne: false }, $or: cfg.usedBy.map((f) => ({ [f]: rid })) })
      .select("name").limit(3).lean();
    const { SubCategory } = await import("../models/subcategories");
    const subs: any[] = cfg.subOf
      ? await SubCategory.find({ admin: scope.adminid, branchid: from, status: { $ne: false }, category: rid }).select("subcategoryname").limit(3).lean()
      : [];
    const names = [...products.map((p) => p.name), ...subs.map((x) => x.subcategoryname)].filter(Boolean);
    if (names.length) {
      throw new TenantError(`Used in its branch by ${names.join(", ")}, so it cannot be moved. Move or change those first.`, "BAD_USER_INPUT");
    }
  };
  const wrap = (name: string, before: (args: any, context: any) => Promise<void>) => {
    const orig = M[name];
    if (typeof orig !== "function") return;
    M[name] = async (parent: any, args: any, context: any, info: any) => {
      await before(args, context);
      return orig(parent, args, context, info);
    };
  };
  wrap(cfg.add, (args, context) => pick(context, args?.input));
  wrap(cfg.edit, async (args, context) => {
    await pick(context, args?.input, (await guardRow(context, args?.id)) || undefined);
    await guardMove(context, args?.id, args?.input);
  });
  wrap(cfg.del, async (args, context) => { await guardRow(context, args?.id); });
  wrap(cfg.reset, async (args, context) => { await guardRow(context, args?.id); });
  return { ...map, Mutation: M };
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * One cart, one Sales Order per branch: lines go to their item's own branch (when the caller may use it),
 * the rest to the order's branch. Totals and discount are split by each branch's share of line amounts.
 * Every order still goes through addSalesOrder (stock, loyalty, charges, notifications).
 */
export const withSplitOrders = (map: any) => {
  if (!map?.Mutation?.addSalesOrder) return map;
  const add = map.Mutation.addSalesOrder;
  const addSalesOrdersByBranch = async (parent: any, { input }: any, context: any, info: any) => {
    const { on, scope } = await branchWiseScope(context);
    const lines: any[] = input?.productservice || [];
    const home = String(input?.branchid || scope?.branchid || "");
    if (!on || !scope || !lines.length) return [await add(parent, { input }, context, info)];
    const allowed = new Set((scope.branchids?.length ? scope.branchids : scope.branchPinned ? [scope.branchid] : []).map(String));
    const owner = !scope.branchPinned || scope.userType === "party";
    const { ProductService } = await import("../models/products");
    const ids = lines.map((l) => oid(l.productserviceid)).filter(Boolean);
    const items: any[] = await ProductService.find({ _id: { $in: ids }, adminid: scope.adminid }).select("branchid").lean();
    const branchOf = new Map(items.map((p) => [String(p._id), p.branchid ? String(p.branchid) : ""]));
    const groups = new Map<string, any[]>();
    for (const l of lines) {
      const b = branchOf.get(String(l.productserviceid)) || "";
      const to = b && (owner || allowed.has(b)) ? b : home;
      groups.set(to, [...(groups.get(to) || []), l]);
    }
    if (groups.size === 1) {
      const [only] = groups.keys();
      return [await add(parent, { input: { ...input, branchid: only || input.branchid } }, context, info)];
    }
    if (Number(input.loyaltyredeempoints) > 0) throw new TenantError("Points can be used on an order of one branch only.", "BAD_USER_INPUT");
    const sum = (ls: any[]) => ls.reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const all = sum(lines) || 1;
    const fields = ["subtotal", "totaldiscount", "totalgst", "totalamount"];
    const done: Record<string, number> = Object.fromEntries(fields.map((f) => [f, 0]));
    const out: any[] = [];
    const entries = Array.from(groups.entries());
    for (const [i, [branchid, ls]] of entries.entries()) {
      const last = i === entries.length - 1;
      const share = sum(ls) / all;
      const part: any = { ...input, branchid, productservice: ls };
      for (const f of fields) {
        part[f] = last ? r2(Number(input[f] || 0) - done[f]) : r2(Number(input[f] || 0) * share);
        done[f] += part[f];
      }
      if (input.invoicediscounttype !== "percentage" && Number(input.invoicediscount) > 0) part.invoicediscount = r2(Number(input.invoicediscount) * share);
      if (input.clientRequestId) part.clientRequestId = `${input.clientRequestId}:${branchid}`;
      context.splitCharges = i === 0 ? { base: Number(input.subtotal ?? input.totalamount ?? 0) } : { skip: true };
      try {
        out.push(await add(parent, { input: part }, context, info));
      } finally {
        delete context.splitCharges;
      }
    }
    return out;
  };
  return { ...map, Mutation: { ...map.Mutation, addSalesOrdersByBranch } };
};

/**
 * Switch on: one receipt is saved as one payment per branch of the bills it pays, so each branch's cash is right.
 * Opening balance and on-account money stay in the collector's branch. Off: one payment, as addPayment.
 */
export const withSplitPayments = (map: any) => {
  if (!map?.Mutation?.addPayment) return map;
  const add = map.Mutation.addPayment;
  const addPaymentsByBranch = async (parent: any, { input }: any, context: any, info: any) => {
    const { on, scope } = await branchWiseScope(context);
    const lines: any[] = input?.invoices || [];
    if (!on || !scope || !lines.length) return [await add(parent, { input }, context, info)];
    const mongoose = (await import("mongoose")).default;
    const byModel = new Map<string, any[]>();
    for (const l of lines) byModel.set(l.invoicemodel, [...(byModel.get(l.invoicemodel) || []), oid(l.invoiceid)].filter(Boolean));
    const branchOf = new Map<string, string>();
    for (const [model, ids] of byModel) {
      const M: any = mongoose.models[model];
      if (!M) continue;
      const docs: any[] = await M.find({ _id: { $in: ids }, adminid: scope.adminid }).select("branchid").lean();
      docs.forEach((d) => branchOf.set(String(d._id), d.branchid ? String(d.branchid) : ""));
    }
    const home = String(input.branchid || scope.branchid || "");
    const groups = new Map<string, any[]>();
    for (const l of lines) {
      const b = branchOf.get(String(l.invoiceid)) || home;
      groups.set(b, [...(groups.get(b) || []), l]);
    }
    const cash = (ls: any[]) => r2(ls.reduce((t, l) => t + (Number(l.settledamount) || 0) - (Number(l.discount) || 0) + (Number(l.commission) || 0), 0));
    const sum = (ls: any[], k: string) => r2(ls.reduce((t, l) => t + (Number(l[k]) || 0), 0));
    const others = Array.from(groups.entries()).filter(([b]) => b !== home);
    const keepHome = groups.has(home) || Number(input.openingsettled) > 0 || Number(input.amount) - others.reduce((t, [, ls]) => t + cash(ls), 0) > 0.005;
    if (!others.length || (others.length === 1 && !keepHome)) {
      const only = others.length ? others[0][0] : home;
      return [await add(parent, { input: { ...input, branchid: only } }, context, info)];
    }
    // Check every bill first, so one branch never saves while another fails.
    const { assertAllocationsFit } = await import("./allocation");
    await assertAllocationsFit({ invoices: lines, adminid: scope.adminid });
    const out: any[] = [];
    let first = true;
    const save = async (branchid: string, part: any) => {
      if (input.clientRequestId) part.clientRequestId = `${input.clientRequestId}:${branchid}`;
      if (!first) delete part.paymentcode;
      first = false;
      out.push(await add(parent, { input: { ...part, branchid } }, context, info));
    };
    let spent = 0;
    let disc = 0;
    let comm = 0;
    for (const [branchid, ls] of others) {
      const amount = cash(ls);
      spent += amount;
      disc += sum(ls, "discount");
      comm += sum(ls, "commission");
      await save(branchid, { ...input, invoices: ls, amount, discount: sum(ls, "discount"), commission: sum(ls, "commission"), openingsettled: 0, unallocatedamount: 0 });
    }
    if (keepHome) {
      await save(home, { ...input, invoices: groups.get(home) || [], amount: r2(Number(input.amount) - spent), discount: r2(Number(input.discount || 0) - disc), commission: r2(Number(input.commission || 0) - comm) });
    }
    return out;
  };
  return { ...map, Mutation: { ...map.Mutation, addPaymentsByBranch } };
};
