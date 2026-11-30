import { Types } from "mongoose";
import { Promotion } from "../../../models/promotion";
import { ProductService } from "../../../models/products";
import { AdminSettings } from "../../../models/adminsettings";
import { StaffAccount } from "../../../models/staffaccounts";
import { manageStock, getStockDetails, type StockAction } from "../../../utils/stockmanager";
import { moveOf } from "../../../models/stockmove";
import { nextMainBillNumber } from "../../../utils/billnumber";
import { createOnce } from "../../../utils/offlinesync";
import { requireBackofficeTenant, TenantError } from "../../../utils/tenant";
import { containsRx, notCleared, pageWindow } from "../../../utils/listquery";
import { assertModuleOn } from "../../../utils/modulegate";

const oid = (v: any) => (v && Types.ObjectId.isValid(String(v)) ? new Types.ObjectId(String(v)) : undefined);
const r2 = (n: number) => Math.round(n * 100) / 100;
const populate = [
  { path: "staffid", select: "name mobile" },
  { path: "partyid", select: "name mobile city" },
  { path: "items.productid", select: "name productvariants._id productvariants.name" },
];

const format = (p: any) => {
  if (!p) return null;
  return {
    ...p,
    id: String(p._id),
    staffid: p.staffid ? { ...p.staffid, id: String(p.staffid._id || p.staffid) } : null,
    partyid: p.partyid ? { ...p.partyid, id: String(p.partyid._id || p.partyid) } : null,
    items: (p.items || []).map((i: any) => {
      const prod = i.productid && typeof i.productid === "object" ? i.productid : null;
      const variant = prod?.productvariants?.find((v: any) => String(v._id) === String(i.variantid));
      return {
        ...i,
        id: String(i._id),
        productid: prod ? { id: String(prod._id), name: prod.name } : { id: String(i.productid), name: "" },
        variantid: i.variantid ? String(i.variantid) : null,
        variantname: variant?.name || null,
      };
    }),
  };
};

/** Product and variant of a line; a line that cannot move stock is refused. */
async function variantOf(line: any) {
  const product: any = await ProductService.findById(line.productid);
  if (!product) throw new TenantError("A selected product no longer exists. Please re-select it.", "BAD_USER_INPUT");
  const variant = line.variantid
    ? product.productvariants?.find((v: any) => v._id.equals(line.variantid))
    : product.productvariants?.[0];
  if (!variant) throw new TenantError(`Please select a variant for ${product.name}.`, "BAD_USER_INPUT");
  return { product, variant };
}

/** Out of stock (give) or back in (delete / edit), only for entries that deduct stock. */
async function moveStock(doc: any, action: StockAction, note?: string) {
  if (!doc.deductstock) return;
  for (const line of doc.items || []) {
    if (!(Number(line.quantity) > 0)) continue;
    const { variant } = await variantOf(line);
    await manageStock({
      adminId: doc.adminid, productId: line.productid, branchId: doc.branchid, variant: variant as any,
      qty: Number(line.quantity), unitId: variant.baseunitid, action, allowCreate: true,
      rate: Number(line.rate) || 0, rateIsBase: true,
      move: moveOf({ ...doc, billdate: doc.promotiondate }, "Promotion", note),
    });
  }
}

async function assertInStock(lines: any[], adminid: any, branchid: any) {
  const need = new Map<string, any>();
  for (const l of lines) {
    const key = `${l.productid}_${l.variantid}`;
    need.set(key, { ...l, qty: (need.get(key)?.qty || 0) + Number(l.quantity) });
  }
  for (const l of need.values()) {
    const stock = await getStockDetails(l.productid, adminid, branchid, l.variantid);
    if (stock.currentstock < l.qty) {
      const p: any = await ProductService.findById(l.productid).select("name").lean();
      throw new TenantError(`Not enough stock of ${p?.name || "a product"} for this promotion. In stock: ${stock.currentstock}, needed: ${l.qty}.`, "BAD_USER_INPUT");
    }
  }
}

/** Lines with a variant (first one when none was picked) and their value. */
async function cleanLines(items: any[]) {
  const out: any[] = [];
  for (const i of items || []) {
    if (!oid(i.productid) || !(Number(i.quantity) > 0)) continue;
    const line: any = { productid: oid(i.productid), variantid: oid(i.variantid), quantity: Number(i.quantity) };
    const { variant } = await variantOf(line);
    line.variantid = variant._id;
    // No rate sent: the item's sale rate, since targets are counted in sales value.
    line.rate = i.rate == null ? Number(variant.unitprices?.[0]?.salesrate) || 0 : Number(i.rate) || 0;
    line.amount = r2(line.quantity * line.rate);
    out.push(line);
  }
  if (!out.length) throw new TenantError("Add at least one product with a quantity.", "BAD_USER_INPUT");
  return out;
}

/** Staff save their own promotions; the owner / branch picks the staff member. */
const staffOf = (scope: any, context: any, input: any) =>
  context?.user?.type === "staff" ? oid(context.user.id) : oid(input.staffid);

async function load(id: any, scope: any) {
  const doc: any = await Promotion.findOne({ _id: oid(id), adminid: scope.adminid }).lean();
  if (!doc) throw new TenantError("Promotion not found.", "BAD_USER_INPUT");
  if (scope.branchPinned && ![scope.branchid, ...(scope.branchids || [])].some((b: any) => String(b) === String(doc.branchid))) {
    throw new TenantError("Promotion not found.", "BAD_USER_INPUT");
  }
  if (context_isStaff(scope) && String(doc.staffid) !== String(scope.userId)) throw new TenantError("You can change only your own promotions.", "FORBIDDEN");
  return doc;
}
const context_isStaff = (scope: any) => scope.userType === "staff";

/** Signed-in back-office caller, with the Promotions module on for the business, branch and staff. */
// Promotions are run by counter / promoter staff, not salesmen or delivery boys.
async function assertPromoter(staffid: any, adminid: any) {
  const member: any = await StaffAccount.findOne({ _id: staffid, admin: adminid }).select("role").lean();
  if (member?.role && member.role !== "staff") throw new TenantError("Promotions are for staff members, not salesmen or delivery boys.", "BAD_USER_INPUT");
}

async function tenant(context: any) {
  const scope: any = await requireBackofficeTenant(context);
  await assertModuleOn("promotions", "Promotions", {
    adminid: scope.adminid,
    branchid: scope.userType === "admin" ? undefined : scope.branchid,
    staffid: scope.userType === "staff" ? scope.userId : undefined,
  });
  return scope;
}

async function buildQuery(filter: any, scope: any, deleted = false) {
  const q: any = { adminid: scope.adminid, status: !deleted, ...(deleted ? notCleared : {}) };
  if (scope.branchid) q.branchid = scope.branchid;
  if (context_isStaff(scope)) q.staffid = scope.userId;
  else if (oid(filter?.staffid)) q.staffid = oid(filter.staffid);
  if (oid(filter?.partyid)) q.partyid = oid(filter.partyid);
  if (filter?.dateFrom || filter?.dateTo) {
    q.promotiondate = {};
    if (filter.dateFrom) q.promotiondate.$gte = String(filter.dateFrom).slice(0, 10);
    if (filter.dateTo) q.promotiondate.$lte = String(filter.dateTo).slice(0, 10);
  }
  return q;
}

async function addNow(_: any, { input }: any, context: any) {
  const scope: any = await tenant(context);
  const branchid = scope.branchid || oid(input.branchid);
  if (!branchid) throw new TenantError("Select a branch from the top first.", "BAD_USER_INPUT");
  const staffid = staffOf(scope, context, input);
  if (!staffid) throw new TenantError("Select the staff member.", "BAD_USER_INPUT");
  await assertPromoter(staffid, scope.adminid);
  const settings: any = await AdminSettings.findOne({ adminid: scope.adminid }).select("promotionDeductStock promotionReducesTarget").lean();
  const items = await cleanLines(input.items);
  const deductstock = settings?.promotionDeductStock === true;
  if (deductstock) await assertInStock(items, scope.adminid, branchid);
  const doc: any = await Promotion.create({
    adminid: scope.adminid,
    branchid,
    billnumber: await nextMainBillNumber("Promotion", scope.adminid),
    promotiondate: String(input.promotiondate || new Date().toISOString()).slice(0, 10),
    staffid,
    partyid: oid(input.partyid),
    storename: input.storename || undefined,
    items,
    totalamount: r2(items.reduce((t, l) => t + l.amount, 0)),
    deductstock,
    reducetarget: settings?.promotionReducesTarget === true,
    notes: input.notes || undefined,
    clientRequestId: input.clientRequestId || undefined,
    createdby_id: context?.user?.id,
    createdby_name: context?.user?.name || input.createdby_name,
    createdby_type: context?.user?.type || "admin",
  });
  await moveStock(doc.toObject(), "TRANSFER_OUT");
  return byId(doc._id);
}

const byId = async (id: any) => format(await Promotion.findById(id).populate(populate).lean());

export const promotionResolvers = {
  Query: {
    getPromotionsPage: async (_: any, { filter = {}, page = 1, pageSize = 10, search = "", deleted = false }: any, context: any) => {
      const scope: any = await tenant(context);
      const q = await buildQuery(filter, scope, deleted);
      const term = String(search || "").trim();
      if (term) q.$or = [{ billnumber: containsRx(term) }, { storename: containsRx(term) }, { notes: containsRx(term) }];
      const { skip, limit } = pageWindow(page, pageSize);
      const [total, rows] = await Promise.all([
        Promotion.countDocuments(q),
        Promotion.find(q).sort({ promotiondate: -1, _id: -1 }).skip(skip).limit(limit).populate(populate).lean(),
      ]);
      return { items: rows.map(format), total };
    },
    getPromotionById: async (_: any, { id }: any, context: any) => {
      const scope: any = await tenant(context);
      const doc = await load(id, scope);
      return byId(doc._id);
    },
  },
  Mutation: {
    addPromotion: (_: any, args: any, context: any) =>
      createOnce(context, args?.input, async (adminid: string, requestId: string) => {
        const d: any = await Promotion.findOne({ adminid, clientRequestId: requestId }).select("_id").lean();
        return d ? byId(d._id) : null;
      }, () => addNow(_, args, context)),

    // Edit puts the old stock back, then takes the new lines out (same switch values as when saved).
    editPromotion: async (_: any, { id, input }: any, context: any) => {
      const scope: any = await tenant(context);
      const old: any = await load(id, scope);
      if (!old.status) throw new TenantError("A deleted promotion cannot be edited.", "BAD_USER_INPUT");
      if (!context_isStaff(scope) && oid(input.staffid)) await assertPromoter(oid(input.staffid), scope.adminid);
      const items = input.items ? await cleanLines(input.items) : old.items;
      await moveStock(old, "TRANSFER_IN", "Edited");
      try {
        if (old.deductstock) await assertInStock(items, old.adminid, old.branchid);
      } catch (e) {
        await moveStock(old, "TRANSFER_OUT", "Edit refused");
        throw e;
      }
      const set: any = {
        items,
        totalamount: r2(items.reduce((t: number, l: any) => t + (Number(l.amount) || 0), 0)),
        ...(input.promotiondate ? { promotiondate: String(input.promotiondate).slice(0, 10) } : {}),
        ...(input.partyid !== undefined ? { partyid: oid(input.partyid) || null } : {}),
        ...(input.storename !== undefined ? { storename: input.storename } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(!context_isStaff(scope) && oid(input.staffid) ? { staffid: oid(input.staffid) } : {}),
      };
      await Promotion.updateOne({ _id: old._id }, { $set: set });
      await moveStock({ ...old, ...set }, "TRANSFER_OUT");
      return byId(old._id);
    },

    deletePromotion: async (_: any, { id }: any, context: any) => {
      const scope: any = await tenant(context);
      const doc: any = await load(id, scope);
      if (!doc.status) return true;
      await moveStock(doc, "TRANSFER_IN", "Deleted");
      await Promotion.updateOne({ _id: doc._id }, { $set: { status: false } });
      return true;
    },

    resetPromotion: async (_: any, { id }: any, context: any) => {
      const scope: any = await tenant(context);
      const doc: any = await load(id, scope);
      if (doc.status) return true;
      if (doc.deductstock) await assertInStock(doc.items, doc.adminid, doc.branchid);
      await moveStock(doc, "TRANSFER_OUT", "Restored");
      await Promotion.updateOne({ _id: doc._id }, { $set: { status: true } });
      return true;
    },
  },
};
