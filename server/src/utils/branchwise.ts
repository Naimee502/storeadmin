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

export const branchScopeOf = async (context: any) => {
  const { on, scope } = await branchWiseScope(context);
  return branchFilter(on, scope?.branchid);
};

const sharedError = () => new TenantError("This is shared by all branches. Only the business owner can change it.", "FORBIDDEN");

/**
 * Masters: with the switch on a branch login saves into its own branch and cannot change shared rows;
 * the owner picks a branch or leaves it shared. Off: branchid is ignored, as before.
 */
export const withBranchMasters = (map: any, cfg: { model: any; add: string; edit: string; del: string; reset: string }) => {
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
  const wrap = (name: string, before: (args: any, context: any) => Promise<void>) => {
    const orig = M[name];
    if (typeof orig !== "function") return;
    M[name] = async (parent: any, args: any, context: any, info: any) => {
      await before(args, context);
      return orig(parent, args, context, info);
    };
  };
  wrap(cfg.add, (args, context) => pick(context, args?.input));
  wrap(cfg.edit, async (args, context) => pick(context, args?.input, (await guardRow(context, args?.id)) || undefined));
  wrap(cfg.del, async (args, context) => { await guardRow(context, args?.id); });
  wrap(cfg.reset, async (args, context) => { await guardRow(context, args?.id); });
  return { ...map, Mutation: M };
};
