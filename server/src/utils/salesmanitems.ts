import { Types } from "mongoose";
import { AdminSettings } from "../models/adminsettings";
import { StaffAccount } from "../models/staffaccounts";
import { ProductService } from "../models/products";
import { SalesRoute } from "../models/salesroutes";
import { escapeRegex } from "./listquery";
import { partyTypeQuery } from "./partytype";
import { TenantError } from "./tenant";

const ids = (list: any) => (Array.isArray(list) ? list.filter((x: any) => Types.ObjectId.isValid(String(x))).map((x: any) => new Types.ObjectId(String(x))) : []);

/**
 * Items a signed-in salesman may sell, as a product query clause, when the business switch
 * "Salesman sells only assigned products" is on and his staff account lists any; otherwise null.
 */
export const salesmanItemClause = async (context: any): Promise<any | null> => {
  const user = context?.user;
  if (user?.type !== "staff" || !user.id) return null;
  if (context.__sellsOnly !== undefined) return context.__sellsOnly;
  let clause: any = null;
  const st: any = await StaffAccount.findById(user.id).select("role admin sellsonly").lean();
  const s = st?.sellsonly;
  if (st?.role === "salesman" && s) {
    const parts = [
      ...(ids(s.categoryids).length ? [{ categoryid: { $in: ids(s.categoryids) } }] : []),
      ...(ids(s.brandids).length ? [{ brandid: { $in: ids(s.brandids) } }] : []),
      ...(ids(s.groupids).length ? [{ groupid: { $in: ids(s.groupids) } }] : []),
      ...(ids(s.productids).length ? [{ _id: { $in: ids(s.productids) } }] : []),
    ];
    if (parts.length) {
      const set: any = await AdminSettings.findOne({ adminid: st.admin }).select("salesmanProductLimit").lean();
      if (set?.salesmanProductLimit === true) clause = { $or: parts };
    }
  }
  context.__sellsOnly = clause;
  return clause;
};

/**
 * Parties a salesman sees besides his own, by the business switches:
 * null = none, "all" = every party, a list = parties of those cities.
 */
export const salesmanShare = async (adminid: any, staffid: any): Promise<null | "all" | string[]> => {
  const set: any = await AdminSettings.findOne({ adminid }).select("salesmanAllParties salesmanCityParties").lean();
  if (set?.salesmanAllParties !== true) return null;
  if (set.salesmanCityParties !== true) return "all";
  const st: any = await StaffAccount.findById(staffid).select("role cities").lean();
  if (st?.role !== "salesman") return "all";
  const cities = (st.cities || []).map((c: any) => String(c).trim()).filter(Boolean);
  return cities.length ? cities : "all"; // no city assigned = every party
};

/** $or parts: parties linked to the salesman, on his routes, or customers of the given cities. */
export const salesmanPartyParts = async (staffid: any, cities: string[] = []): Promise<any[]> => {
  const routes: any[] = await SalesRoute.find({ salesmanid: staffid, status: true }).select("accounts dayWiseAccounts").lean();
  const onRoutes = new Set<string>();
  routes.forEach((r) => {
    (r.accounts || []).forEach((id: any) => onRoutes.add(String(id)));
    (r.dayWiseAccounts || []).forEach((d: any) => (d.accounts || []).forEach((id: any) => onRoutes.add(String(id))));
  });
  // City is typed by hand: letter case and extra spaces do not matter.
  const rx = cities.map((c) => new RegExp(`^\\s*${escapeRegex(c).replace(/\s+/g, "\\s+")}\\s*$`, "i"));
  return [
    { salesmanid: staffid },
    ...(onRoutes.size ? [{ _id: { $in: [...onRoutes] } }] : []),
    ...(rx.length ? [{ type: partyTypeQuery("customer"), city: { $in: rx } }] : []),
  ];
};

/** Refuses an order line the salesman is not allowed to sell. */
export const assertSalesmanItems = async (context: any, lines: any[]) => {
  const clause = await salesmanItemClause(context);
  if (!clause) return;
  const wanted = Array.from(new Set((lines || []).map((l: any) => String(l?.productserviceid || "")).filter((x) => Types.ObjectId.isValid(x))));
  if (!wanted.length) return;
  const ok = new Set((await ProductService.find({ _id: { $in: wanted }, ...clause }).distinct("_id")).map(String));
  const bad = wanted.filter((x) => !ok.has(x));
  if (!bad.length) return;
  const names: any[] = await ProductService.find({ _id: { $in: bad } }).select("name").lean();
  throw new TenantError(`Not assigned to you: ${names.map((n) => n.name).join(", ")}.`, "FORBIDDEN");
};

/** Sales order add / edit / split check the salesman's items first. */
export const withSalesmanItems = (map: any) => {
  if (!map?.Mutation) return map;
  const wrapped: any = {};
  for (const name of ["addSalesOrder", "addSalesOrdersByBranch", "editSalesOrder"]) {
    const fn = map.Mutation[name];
    if (!fn) continue;
    wrapped[name] = async (parent: any, args: any, context: any, info: any) => {
      await assertSalesmanItems(context, args?.input?.productservice || []);
      return fn(parent, args, context, info);
    };
  }
  return { ...map, Mutation: { ...map.Mutation, ...wrapped } };
};

/** A salesman login (app catalogue): sells only "Can Sell" items, like the POS. */
export const isSalesmanLogin = async (context: any): Promise<boolean> => {
  const user = context?.user;
  if (user?.type !== "staff" || !user.id) return false;
  if (context.__isSalesman === undefined) {
    const st: any = await StaffAccount.findById(user.id).select("role").lean();
    context.__isSalesman = st?.role === "salesman";
  }
  return context.__isSalesman;
};
