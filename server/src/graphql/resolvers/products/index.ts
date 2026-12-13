import { Types } from "mongoose";
import { salesmanItemClause, isSalesmanLogin } from "../../../utils/salesmanitems";
import { ProductService, cleanJewel } from "../../../models/products";
import { getStockDetails, manageStock, roundQty } from "../../../utils/stockmanager";
import { Branch } from "../../../models/branches";
import { ProductBranchStock } from "../../../models/productbranchstock";
import { BatchStock } from "../../../models/batch";
import { isModuleOn } from "../../../utils/modulegate";
import { istDate } from "../../../utils/ist";
import { branchWiseOn, buyerScope } from "../../../utils/branchwise";
import {
  resolveTenant,
  requireBackofficeTenant,
  stripSensitiveForPublic,
} from "../../../utils/tenant";
import { Admin } from "../../../models/admin";
import { effectiveFormPermissions } from "../../../utils/formpermissions";
import {
  validateProductInput,
  ProductInputError,
} from "../../../utils/productvalidation";
import { Category } from "../../../models/categories";
import {
  activeFilters,
  containsRx,
  escapeRegex,
  notCleared,
  pageWindow,
  textMatch,
  type ColumnFilter,
} from "../../../utils/listquery";
import { moveOf, StockMove } from "../../../models/stockmove";
import { AdminSettings } from "../../../models/adminsettings";

function normalizeId(value: any) {
  if (!value) return null;

  // If object: use its id/_id
  if (typeof value === "object") {
    if (value.id && Types.ObjectId.isValid(value.id)) {
      return new Types.ObjectId(value.id);
    }
    if (value._id && Types.ObjectId.isValid(value._id)) {
      return new Types.ObjectId(value._id);
    }
  }

  // If already string ObjectId
  if (typeof value === "string" && Types.ObjectId.isValid(value)) {
    return new Types.ObjectId(value);
  }

  return null;
}

function normalizeVariant(v: any) {
  return {
    ...v,
    ...(v.jewel !== undefined ? { jewel: cleanJewel(v.jewel) } : {}),
    baseunitid: normalizeId(v.baseunitid),
    purchaseunitid: normalizeId(v.purchaseunitid),

    unitconversions: (v.unitconversions || []).map((uc: any) => ({
      ...uc,
      unitid: normalizeId(uc.unitid),
    })),

    unitprices: (v.unitprices || []).map((u: any) => ({
      ...u,
      unitid: normalizeId(u.unitid),
    })),
  };
}

function convertRef(obj: any) {
  if (!obj) return null;
  const { _id, ...rest } = obj;
  return { id: _id?.toString(), ...rest };
}

function mapVariantForResponse(v: any) {
  const variant: any = {
    ...v,
    id: v._id?.toString(),
    _id: v._id,
  };

  variant.baseunitid = convertRef(variant.baseunitid);
  variant.purchaseunitid = convertRef(variant.purchaseunitid);

  if (variant.unitconversions?.length) {
    variant.unitconversions = variant.unitconversions.map((u: any) => ({
      factor: u.factor,
      unitid: convertRef(u.unitid),
    }));
  }

  if (variant.serials?.length) {
    variant.serials = variant.serials.map((s: any) => ({
      ...s,
      id: s._id?.toString?.() ?? undefined,
    }));
  }

  if (variant.unitprices?.length) {
    variant.unitprices = variant.unitprices.map((up: any) => ({
      ...up,
      unitid: typeof up.unitid === "string" ? { id: up.unitid } : convertRef(up.unitid),
    }));
  }

  return variant;
}

/** Branch-wise on: a branch login changes only its own branch's items, never shared or another branch's. */
async function assertOwnBranchItem(tenant: any, item: any) {
  if (!tenant?.branchPinned || !(await branchWiseOn(tenant.adminid))) return;
  if (String(item?.branchid || "") !== String(tenant.branchid)) {
    throw new Error("This item belongs to another branch or is shared. Only the business owner can change it.");
  }
}

/** Tenant, status and branch scoping shared by the product lists. */
/** App / website shoppers: drop items with no stock when the business hides them. Services always show. */
async function hideOutOfStock(query: any, tenant: any) {
  const st: any = await AdminSettings.findOne({ adminid: tenant.adminid }).select("hideOutOfStockOnWebsite").lean();
  if (st?.hideOutOfStockOnWebsite !== true) return;
  const match: any = { adminid: new Types.ObjectId(String(tenant.adminid)) };
  if (tenant.branchid) match.branchid = new Types.ObjectId(String(tenant.branchid));
  const inStock = (await ProductBranchStock.aggregate([
    { $match: match },
    { $group: { _id: "$productid", total: { $sum: "$currentstock" } } },
    { $match: { total: { $gt: 0 } } },
  ])).map((r: any) => r._id);
  query.$and = [...(query.$and || []), { $or: [{ _id: { $in: inStock } }, { isservice: true }] }];
}

export async function buildProductListQuery(filter: any, context: any) {
  // Tenant comes from the verified token for a back-office caller; the
  // adminid the client sent is discarded. A public storefront caller
  // (clientweb, no login) may name the store it is browsing, but only
  // gets active records with cost fields stripped.
  const tenant = await buyerScope(await resolveTenant(context, {
    requestedAdminId: filter.adminid,
    requestedBranchId: filter.branchid,
  }));
  const isPublic = tenant.mode === "public";

  const query: any = {};
  query.status = isPublic
    ? true
    : (typeof filter.status === "boolean" ? filter.status : true);

  // NOTE: "branchid" intentionally excluded here — a product's own branchid
  // only records the branch it was created in. We resolve branch visibility
  // separately below so transferred-in stock (which lives in
  // productbranchstocks, not on the product) also surfaces in that branch.
  // "adminid" is deliberately NOT in this list — it is stamped from the
  // resolved tenant below, never taken from the client payload.
  const directKeys = [
    "vendorid", "productcode", "productbarcode",
    "servicecode", "servicebarcode", "isservice", "isfeatured", "isshowinpos",
    "categoryid", "subcategoryid", "groupid", "modelid", "brandid", "sizeid"
  ];

  directKeys.forEach((key) => {
    if (filter[key] !== undefined && filter[key] !== "") query[key] = filter[key];
  });

  query.adminid = tenant.adminid;

  if (filter.name_contains) {
    query.name = { $regex: filter.name_contains, $options: "i" };
  }
  if (Array.isArray(filter.ids) && filter.ids.length) {
    query._id = { $in: filter.ids.filter((x: any) => Types.ObjectId.isValid(String(x))) };
  }

  // Item type was added later, so a blank one is a finished good.
  if (Array.isArray(filter.itemtype_in) && filter.itemtype_in.length) {
    const wanted = filter.itemtype_in.filter(Boolean);
    query.itemtype = wanted.includes("finished")
      ? { $in: [...wanted, null, ""] }
      : { $in: wanted };
  } else if (filter.itemtype) {
    query.itemtype = filter.itemtype === "finished" ? { $in: [filter.itemtype, null, ""] } : filter.itemtype;
  }

  if (filter.createdFrom || filter.createdTo) {
    query.createdAt = {};
    if (filter.createdFrom) query.createdAt.$gte = new Date(filter.createdFrom);
    if (filter.createdTo) query.createdAt.$lte = new Date(filter.createdTo);
  }

  // Branch-aware visibility: a product shows in a branch if it was created
  // there (product.branchid) OR it has any stock record in that branch
  // (e.g. received via a stock transfer).
  const myBranches: any[] = filter.allMyBranches && (tenant as any).branchids?.length ? (tenant as any).branchids : [];
  if (myBranches.length) {
    const stockProductIds = await ProductBranchStock.find({ branchid: { $in: myBranches }, currentstock: { $ne: 0 } }).distinct("productid");
    query.$or = [{ branchid: { $in: myBranches } }, { _id: { $in: stockProductIds } }, { branchid: null }];
  } else if (tenant.branchid) {
    const branchFilterId = tenant.branchid;
    // Branch-wise on: every product has a zero stock row in every branch, so only stock on hand counts there.
    const wise = await branchWiseOn(tenant.adminid);
    const stockProductIds = await ProductBranchStock.find({ branchid: branchFilterId, ...(wise ? { currentstock: { $ne: 0 } } : {}) })
      .distinct("productid");
    query.$or = [
      { branchid: branchFilterId },
      { _id: { $in: stockProductIds } },
      ...(wise ? [{ branchid: null }] : []),
    ];
  }
  // Salesman with assigned items (business switch on) sees only those.
  const sells = await salesmanItemClause(context);
  if (sells) query.$and = [...(query.$and || []), sells];
  // Shop website, party app and salesman app list only items for sale (raw material stays out), as the POS does.
  if (isPublic || (await isSalesmanLogin(context))) query.cansell = { $ne: false };
  // Entries hidden with Clear never show in the deleted list again.
  if (query.status === false) Object.assign(query, notCleared);
  if (isPublic) await hideOutOfStock(query, tenant);
  return { query, tenant, isPublic };
}

/** The refs every product list populates, on a lean find. */
export const withProductListRefs = (query: any) => query
    .populate({ path: "categoryid", select: "id categoryname image" })
    .populate({ path: "subcategoryid", select: "id subcategoryname image" })
    .populate({ path: "groupid", select: "id productgroupname" })
    .populate({ path: "modelid", select: "id modelname" })
    .populate({ path: "brandid", select: "id brandname" })
    .populate({ path: "sizeid", select: "id sizename" })

    .populate({ path: "productvariants.baseunitid", select: "id unitname" })
    .populate({ path: "productvariants.purchaseunitid", select: "id unitname" })
    .populate({ path: "productvariants.unitconversions.unitid", select: "id unitname" })
    .populate({ path: "productvariants.unitprices.unitid", select: "id unitname" })
    .populate({ path: "salesaccountid", select: "id ledgername" })
    .populate({ path: "purchaseaccountid", select: "id ledgername" })
    .populate({ path: "serviceaccountid", select: "id ledgername" })
    .lean();

/** Product list find with the refs every list populates, newest first. */
const buildProductsQuery = (q: any) => withProductListRefs(ProductService.find(q))
    .sort({ createdAt: -1, _id: -1 });

/** One variant's stock in this scope; the product total only when the variant has no row (old data). */
async function variantStockOf(productId: any, adminId: any, branchId: any, variantId: any) {
  const oid = (v: any) => (v ? new Types.ObjectId(String(v)) : undefined);
  const own = await getStockDetails(oid(productId) as any, oid(adminId), oid(branchId), oid(variantId));
  if (own.currentstock !== 0) return own;
  const q: any = { productid: oid(productId), variantid: oid(variantId) };
  if (adminId) q.adminid = oid(adminId);
  if (branchId) q.branchid = oid(branchId);
  return (await ProductBranchStock.exists(q)) ? own : getStockDetails(oid(productId) as any, oid(adminId), oid(branchId));
}

/** Per-variant stock lookup for a set of products, in one aggregate. */
export async function stockLookup(products: any[], adminId: any, branchId: any) {
  // Stock for every variant on this page in ONE aggregate, instead of one
  // (or two) getStockDetails() aggregates per variant — that was an N+1
  // that grew with the catalogue. Numbers are the same as before:
  // getStockDetails(product, admin, branch, variant), and when that
  // variant's currentstock is 0, the product-wide total for the scope.
  const stockSums = {
    openingstock: { $sum: "$openingstock" },
    closingstock: { $sum: "$closingstock" },
    currentstock: { $sum: "$currentstock" },
    openingstockamount: { $sum: "$openingstockamount" },
    currentstockamount: { $sum: "$currentstockamount" },
    closingstockamount: { $sum: "$closingstockamount" },
  };
  const toStock = (r: any) => ({
    openingstock: roundQty(r?.openingstock),
    closingstock: roundQty(r?.closingstock),
    currentstock: roundQty(r?.currentstock),
    openingstockamount: r?.openingstockamount || 0,
    currentstockamount: r?.currentstockamount || 0,
    closingstockamount: r?.closingstockamount || 0,
  });
  const variantStock = new Map<string, any>();
  const productStock = new Map<string, any>();
  const stockProductIds = products
    .filter((p: any) => p?._id && p.productvariants?.length)
    .map((p: any) => p._id);
  if (stockProductIds.length) {
    const stockMatch: any = { productid: { $in: stockProductIds } };
    if (adminId) stockMatch.adminid = adminId;
    if (branchId) stockMatch.branchid = branchId;
    const [facets] = await ProductBranchStock.aggregate([
      { $match: stockMatch },
      {
        $facet: {
          byVariant: [{ $group: { _id: { p: "$productid", v: "$variantid" }, ...stockSums } }],
          byProduct: [{ $group: { _id: "$productid", ...stockSums } }],
        },
      },
    ]);
    for (const r of facets?.byVariant ?? []) {
      if (r?._id?.p && r?._id?.v) variantStock.set(`${r._id.p}:${r._id.v}`, toStock(r));
    }
    for (const r of facets?.byProduct ?? []) {
      if (r?._id) productStock.set(String(r._id), toStock(r));
    }
  }
  const stockFor = (productId: any, variantId: any) => {
    const productTotal = productStock.get(String(productId)) ?? toStock(null);
    // getStockDetails without a variant id summed the whole product.
    if (!variantId) return productTotal;
    // Product total only for old rows saved without this variant; a real 0 stays 0.
    return variantStock.get(`${productId}:${variantId}`) ?? productTotal;
  };
  return stockFor;
}

/** Expired batch qty per "product:variant" (Batch & Expiry on); the website and app do not count it as stock. */
async function expiredQty(productIds: any[], adminId: any, branchId: any) {
  const out = new Map<string, number>();
  if (!productIds.length || !adminId || !(await isModuleOn("batches", { adminid: adminId }))) return out;
  const rows = await BatchStock.aggregate([
    { $match: {
      adminid: new Types.ObjectId(String(adminId)), productid: { $in: productIds.map((x) => new Types.ObjectId(String(x))) },
      qty: { $gt: 0 }, expirydate: { $gt: "", $lt: istDate() }, ...(branchId ? { branchid: new Types.ObjectId(String(branchId)) } : {}),
    } },
    { $group: { _id: { p: "$productid", v: "$variantid" }, qty: { $sum: "$qty" } } },
  ]);
  for (const r of rows) out.set(`${r._id.p}:${r._id.v || ""}`, Number(r.qty) || 0);
  return out;
}
const lessExpired = (stock: any, expired: Map<string, number>, productId: any, variantId: any) => {
  const e = expired.get(`${productId}:${variantId || ""}`) || 0;
  return e ? { ...stock, currentstock: Math.max(0, Number(stock.currentstock || 0) - e) } : stock;
};

/** Adds stock to each variant and shapes products for the response. */
export async function mapProductsWithStock(products: any[], tenant: any, isPublic: boolean) {
  const adminId = tenant.adminid;
  const branchId = tenant.branchid;
  const stockFor = await stockLookup(products, adminId, branchId);
  const expired = isPublic ? await expiredQty(products.filter((p: any) => p?._id).map((p: any) => p._id), adminId, branchId) : new Map<string, number>();

  const convertRef = (obj: any) => {
    if (!obj) return obj;
    const { _id, ...rest } = obj;
    return { id: _id?.toString(), ...rest };
  };

  const response = await Promise.all(
    products.map(async (p: any) => {
      const mapped: any = {
        ...p,
        id: p._id?.toString(),
        _id: p._id // ✅ keep _id for stock lookup
      };

      // top-level refs
      mapped.categoryid = convertRef(mapped.categoryid);
      mapped.subcategoryid = convertRef(mapped.subcategoryid);
      mapped.groupid = convertRef(mapped.groupid);
      mapped.modelid = convertRef(mapped.modelid);
      mapped.brandid = convertRef(mapped.brandid);
      mapped.sizeid = convertRef(mapped.sizeid);

      mapped.salesaccountid = convertRef(mapped.salesaccountid);
      mapped.purchaseaccountid = convertRef(mapped.purchaseaccountid);
      mapped.serviceaccountid = convertRef(mapped.serviceaccountid);

      // ✅ Product Variant Mapping
      if (mapped.productvariants?.length) {
        mapped.productvariants = await Promise.all(
          mapped.productvariants.map(async (v: any) => {
            const stock = lessExpired(stockFor(mapped._id, v._id), expired, mapped._id, v._id);

            // ✅ Use unified mapping
            const variantMapped = mapVariantForResponse(v);
            return { ...variantMapped, ...stock };
          })
        );
      }

      return mapped;
    })
  );

  return isPublic ? response.map(stripSensitiveForPublic) : response;
}

/** Code column: first variant's product/service code, "-" when blank. */
const productCodeText = (() => {
  const first = (arr: string, field: string) => ({
    $let: { vars: { v: { $arrayElemAt: [{ $ifNull: [arr, []] }, 0] } }, in: `$$v.${field}` },
  });
  return {
    $let: {
      vars: {
        c: { $cond: ["$isservice", first("$servicevariants", "servicecode"), first("$productvariants", "productcode")] },
      },
      in: { $cond: [{ $eq: [{ $ifNull: ["$$c", ""] }, ""] }, "-", { $toString: "$$c" }] },
    },
  };
})();

const productStatusText = { $cond: ["$status", "Active", "Inactive"] };

/** Search across the text columns of the products list. */
function productSearchClause(term: string) {
  return {
    $or: [
      { name: containsRx(term) },
      textMatch(productCodeText, term),
      textMatch(productStatusText, term),
    ],
  };
}

/** Column filters, matched against the text each column shows in the list. */
function productColumnFilterClauses(filters?: ColumnFilter[] | null) {
  const clauses: any[] = [];
  for (const f of activeFilters(filters)) {
    if (f.key === "code") clauses.push(textMatch(productCodeText, f.value));
    else if (f.key === "name") clauses.push({ name: containsRx(f.value) });
    else if (f.key === "status") clauses.push(textMatch(productStatusText, f.value));
    // Services list columns (any service variant matches).
    else if (f.key === "rates") clauses.push(anyServiceVariant(["$$v.name", "$$v.servicerate"], f.value));
    else if (f.key === "gst") clauses.push(anyServiceVariant(["$$v.gst"], f.value.replace(/%/g, "").trim()));
    else if (f.key === "duration") clauses.push(anyServiceVariant(["$$v.duration.amount", "$$v.duration.unit"], f.value));
  }
  return clauses;
}

const anyServiceVariant = (fields: string[], term: string) => ({
  $expr: {
    $anyElementTrue: [{
      $map: {
        input: { $ifNull: ["$servicevariants", []] },
        as: "v",
        in: { $regexMatch: { input: { $concat: fields.flatMap((f) => [{ $toString: { $ifNull: [f, ""] } }, " "]) }, regex: escapeRegex(term), options: "i" } },
      },
    }],
  },
});

/** Category column: category names to ids (needs a lookup, so kept apart). */
async function categoryFilterClause(filters: ColumnFilter[] | null | undefined, adminid: any) {
  const f = activeFilters(filters).find((x) => x.key === "category");
  if (!f) return null;
  const ids = (await Category.find({ admin: adminid, categoryname: containsRx(f.value) }).select("_id").limit(500).lean()).map((c: any) => c._id);
  return { categoryid: { $in: ids } };
}

/** Products with a variant below its minimum stock, same rule as the list page. */
async function lowStockProductIds(query: any, tenant: any) {
  const rows: any[] = await ProductService.find(query)
    .select("_id isservice productvariants._id productvariants.minimumstock")
    .lean();
  const candidates = rows.filter((p: any) => !p.isservice && p.productvariants?.length);
  const stockFor = await stockLookup(candidates, tenant.adminid, tenant.branchid);
  return candidates
    .filter((p: any) =>
      p.productvariants.some(
        (v: any) => (stockFor(p._id, v._id).currentstock ?? 0) < (v.minimumstock ?? 0)
      )
    )
    .map((p: any) => p._id);
}

export const productServiceResolvers = {
  Query: {
    getProductServices: async (_: any, { filter = {}, limit = 0, offset = 0 }: any, context: any) => {
      try {
        const { query, tenant, isPublic } = await buildProductListQuery(filter, context);

        const totalCount = await ProductService.countDocuments(query);

        // Deterministic order is NOT optional here. Every caller pages this with
        // its own limit (storefront 200, app shop 100, app home 24), and without
        // a sort Mongo returns natural order — so "the first 100" was a
        // different, unstable set each time. Products silently vanished from the
        // website and the app's home screen showed a random slice of the
        // catalogue that disagreed with its own shop screen.
        // Newest first, tie-broken on _id so the order can never wobble.
        let products: any[];

        if (filter.instockfirst) {
          // Storefront: in-stock first, out-of-stock last, then newest first
          // inside each group. "In stock" = the product's total currentstock
          // in this tenant's scope (same records getStockDetails sums for the
          // card) is above 0. Done as two ordered segments so limit/offset
          // page across the combined list correctly.
          const toOid = (v: any) => (v instanceof Types.ObjectId ? v : new Types.ObjectId(String(v)));
          const stockMatch: any = { adminid: toOid(tenant.adminid) };
          if (tenant.branchid) stockMatch.branchid = toOid(tenant.branchid);
          const inStockIds = (
            await ProductBranchStock.aggregate([
              { $match: stockMatch },
              { $group: { _id: "$productid", total: { $sum: "$currentstock" } } },
              { $match: { total: { $gt: 0 } } },
            ])
          ).map((r: any) => r._id);

          const inStockQuery = { $and: [query, { $or: [{ _id: { $in: inStockIds } }, { isservice: true }] }] };
          const outOfStockQuery = { $and: [query, { _id: { $nin: inStockIds } }, { isservice: { $ne: true } }] };
          const inStockCount = await ProductService.countDocuments(inStockQuery);

          const page = (q: any, skip: number, take: number) => {
            let qq = buildProductsQuery(q);
            if (skip) qq = qq.skip(skip);
            if (take) qq = qq.limit(take);
            return qq.exec();
          };

          if (offset < inStockCount) {
            const first = await page(inStockQuery, offset, limit);
            const remaining = limit ? limit - first.length : 0;
            const rest = !limit || remaining > 0 ? await page(outOfStockQuery, 0, remaining) : [];
            products = [...first, ...rest];
          } else {
            products = await page(outOfStockQuery, offset - inStockCount, limit);
          }
        } else {
          let productsQuery = buildProductsQuery(query);
          if (offset) productsQuery = productsQuery.skip(offset);
          if (limit) productsQuery = productsQuery.limit(limit);
          products = await productsQuery.exec();
        }

        // All my branches: each item's stock across branches (items live in their own branch).
        const stockScope = filter.allMyBranches && (tenant as any).branchids?.length ? { ...tenant, branchid: undefined } : tenant;
        return await mapProductsWithStock(products, stockScope, isPublic);

      } catch (err) {
        console.error("❌ Error in getProductServices:", err);
        throw new Error("Failed to fetch products / services");
      }
    },

    getStoreCategoryCounts: async (_: any, { adminid }: any, context: any) => {
      const { query } = await buildProductListQuery({ adminid }, context);
      // Not-for-sale items (raw material, packing) are kept off the shop, as in the POS.
      const rows: any[] = await ProductService.find({ ...query, cansell: { $ne: false } }).select("categoryid").lean();
      const counts = new Map<string, number>();
      rows.forEach((r) => { const k = r.categoryid ? String(r.categoryid) : ""; counts.set(k, (counts.get(k) || 0) + 1); });
      return [...counts].map(([categoryid, count]) => ({ categoryid: categoryid || null, count }));
    },

    getProductServicesPage: async (
      _: any,
      { filter = {}, page = 1, pageSize = 10, search = "", columnFilters = [], lowStock = false }: any,
      context: any
    ) => {
      try {
        const { query, tenant, isPublic } = await buildProductListQuery(filter, context);
        const clauses: any[] = [query];
        if (lowStock) clauses.push({ _id: { $in: await lowStockProductIds(query, tenant) } });
        const term = String(search || "").trim();
        if (term) clauses.push(productSearchClause(term));
        clauses.push(...productColumnFilterClauses(columnFilters));
        const byCategory = await categoryFilterClause(columnFilters, tenant.adminid);
        if (byCategory) clauses.push(byCategory);

        const pageQuery = { $and: clauses };
        const { skip, limit } = pageWindow(page, pageSize);
        const [total, rows] = await Promise.all([
          ProductService.countDocuments(pageQuery),
          buildProductsQuery(pageQuery).skip(skip).limit(limit).exec(),
        ]);
        const items = await mapProductsWithStock(rows, tenant, isPublic);
        return { items, total };
      } catch (err) {
        console.error("Error in getProductServicesPage:", err);
        throw new Error("Failed to fetch products / services");
      }
    },

    getProductServiceById: async (_: any, { id, branchId, adminId }: any, context: any) => {
      if (!Types.ObjectId.isValid(id)) throw new Error("Invalid product ID");

      const tenant = await buyerScope(await resolveTenant(context, {
        requestedAdminId: adminId,
        requestedBranchId: branchId,
      }));
      const isPublic = tenant.mode === "public";

      // Scoped at the query, not after it — a wrong-tenant id must read as
      // "not found", never as a record we then decline to return.
      const product = await ProductService.findOne({
        _id: id,
        adminid: tenant.adminid,
        ...(isPublic ? { status: true, cansell: { $ne: false } } : {}),
      })
        .populate("categoryid", "id categoryname")
        .populate("subcategoryid", "id subcategoryname")
        .populate("groupid", "id productgroupname")
        .populate("modelid", "id modelname")
        .populate("brandid", "id brandname")
        .populate("sizeid", "id sizename")
        .populate("salesaccountid", "id ledgername")
        .populate("purchaseaccountid", "id ledgername")
        .populate("serviceaccountid", "id ledgername")
        .populate("productvariants.baseunitid", "id unitname")
        .populate("productvariants.purchaseunitid", "id unitname")
        .populate("productvariants.unitconversions.unitid", "id unitname")
        .populate("productvariants.unitprices.unitid", "id unitname")
        .lean();

      if (!product) return null;

      const adminObjId = tenant.adminid;
      const branchObjId = tenant.branchid;

      const convertRef = (obj: any) => {
        if (!obj) return obj;
        const { _id, ...rest } = obj;
        return { id: _id?.toString(), ...rest };
      };

      const response: any = {
        ...product,
        id: product._id?.toString(),
        _id: product._id
      };

      // Convert top refs
      response.categoryid = convertRef(response.categoryid);
      response.subcategoryid = convertRef(response.subcategoryid);
      response.groupid = convertRef(response.groupid);
      response.modelid = convertRef(response.modelid);
      response.brandid = convertRef(response.brandid);
      response.sizeid = convertRef(response.sizeid);
      response.salesaccountid = convertRef(response.salesaccountid);
      response.purchaseaccountid = convertRef(response.purchaseaccountid);
      response.serviceaccountid = convertRef(response.serviceaccountid);

      // ✅ Variant + Pricing + Stock
      const expired = isPublic ? await expiredQty([product._id], adminObjId, branchObjId) : new Map<string, number>();
      if (response.productvariants?.length) {
        response.productvariants = await Promise.all(
          response.productvariants.map(async (v: any) => {
            let stock = await variantStockOf(response._id, adminObjId, branchObjId, v._id);
            stock = lessExpired(stock, expired, response._id, v._id);

            // ✅ Use unified mapping
            const variantMapped = mapVariantForResponse(v);
            return { ...variantMapped, ...stock };
          })
        );
      }

      response.stock = await getStockDetails(response.id, adminObjId, branchObjId);

      return isPublic ? stripSensitiveForPublic(response) : response;
    }
  },

  Mutation: {
    addProductService: async (_: any, { input }: any, context: any) => {
      try {
        const tenant = await requireBackofficeTenant(context, {
          requestedBranchId: input?.branchid,
        });
        if (!tenant.branchid) {
          throw new Error("Select a branch before adding a product.");
        }

        // The add/edit form checks these rules too, but that runs on the
        // caller's machine and can be skipped — a direct GraphQL call, a stale
        // tab, an old build. This is the gate that actually holds, and it uses
        // the same rule set as the spreadsheet importer so a product rejected
        // by one is not quietly accepted by the other.
        //
        // Field permissions live on Admin.defaultPermissions, so a field
        // switched off in Business Settings is not demanded here either.
        // Branch / staff may hide more fields (Settings → Form Permissions):
        // use the caller's effective set so a hidden field isn't demanded.
        const permissions: Record<string, any> =
          (await effectiveFormPermissions({
            adminid: tenant.adminid,
            userType: tenant.userType,
            userId: tenant.userId,
          })).products || {};

        const issues = validateProductInput(input, permissions);
        if (issues.length) {
          // Carries extensions.fieldErrors, so the client can put each message
          // under the field it is about instead of showing a bare "Failed".
          throw new ProductInputError(issues);
        }

        // Stamped from the verified token. Whatever the client sent for
        // adminid / branchid is discarded.
        input.adminid = tenant.adminid;
        input.branchid = tenant.branchid;
        input.categoryid = normalizeId(input.categoryid);
        input.subcategoryid = normalizeId(input.subcategoryid);
        input.groupid = normalizeId(input.groupid);
        input.modelid = normalizeId(input.modelid);
        input.brandid = normalizeId(input.brandid);
        input.sizeid = normalizeId(input.sizeid);
        input.salesaccountid = normalizeId(input.salesaccountid);
        input.purchaseaccountid = normalizeId(input.purchaseaccountid);
        input.serviceaccountid = normalizeId(input.serviceaccountid);

        input.productvariants = (input.productvariants || []).map(normalizeVariant);

        const created = await ProductService.create(input);

        // Re-fetch the created product with all populates and as plain object (lean)
        const savedProductPopulated = await ProductService.findById(created._id)
          .populate({ path: "categoryid", select: "categoryname" })
          .populate({ path: "subcategoryid", select: "subcategoryname" })
          .populate({ path: "groupid", select: "productgroupname" })
          .populate({ path: "modelid", select: "modelname" })
          .populate({ path: "brandid", select: "brandname" })
          .populate({ path: "sizeid", select: "sizename" })

          .populate({ path: "productvariants.baseunitid", select: "unitname" })
          .populate({ path: "productvariants.purchaseunitid", select: "unitname" })
          .populate({ path: "productvariants.unitconversions.unitid", select: "unitname" })
          .populate({ path: "productvariants.unitprices.unitid", select: "unitname" })
          .populate({ path: "salesaccountid", select: "ledgername" })
          .populate({ path: "purchaseaccountid", select: "ledgername" })
          .populate({ path: "serviceaccountid", select: "ledgername" })
          .lean();

        if (!savedProductPopulated) {
          throw new Error("Failed to find created product");
        }

        const branches = input.adminid
          ? await Branch.find({ admin: input.adminid })
          : [];

        const savedProductForStock = await ProductService.findById(created._id);
        if (!savedProductForStock) {
          throw new Error("Failed to load product for stock creation");
        }

        for (const v of savedProductForStock.productvariants || []) {
          for (const b of branches) {
            const qty = b._id.equals(input.branchid) ? (v.openingstock ?? 0) : 0;

            await manageStock({
              adminId: input.adminid, 
              productId: savedProductForStock._id,
              branchId: b._id,
              variant: v,
              qty,
              unitId: v.baseunitid ? v.baseunitid : undefined,
              action: "SET",
              allowCreate: true,
              move: moveOf({ _id: savedProductForStock._id, billnumber: savedProductForStock.name }, "Product", "Opening stock on product form"),
            });
          }
        }

        const responseObj: any = {
          ...savedProductPopulated,
          id: savedProductPopulated._id?.toString(),
          _id: savedProductPopulated._id,
        };

        // convert top-level refs
        responseObj.categoryid = convertRef(responseObj.categoryid);
        responseObj.subcategoryid = convertRef(responseObj.subcategoryid);
        responseObj.groupid = convertRef(responseObj.groupid);
        responseObj.modelid = convertRef(responseObj.modelid);
        responseObj.brandid = convertRef(responseObj.brandid);
        responseObj.sizeid = convertRef(responseObj.sizeid);
        responseObj.salesaccountid = convertRef(responseObj.salesaccountid);
        responseObj.purchaseaccountid = convertRef(responseObj.purchaseaccountid);
        responseObj.serviceaccountid = convertRef(responseObj.serviceaccountid);

        // variants: map and attach stock (use getStockDetails)
        if (responseObj.productvariants?.length) {
          const adminIdForStock = input.adminid;
          const branchIdForStock = input.branchid;
          responseObj.productvariants = await Promise.all(
            responseObj.productvariants.map(async (v: any) => {
              const variantMapped = mapVariantForResponse(v);
              const stock = await variantStockOf(responseObj._id, adminIdForStock, branchIdForStock, v._id);

              return { ...variantMapped, ...stock };
            })
          );
        }

        // Also attach overall stock
        responseObj.stock = await getStockDetails(responseObj._id, input.adminid, input.branchid);

        // Return the prepared object (no raw ObjectId/Buffer fields in populated refs)
        return responseObj;
      } catch (err: any) {
        console.error("❌ Error in addProductService:", err);
        // Re-throw so GraphQL sees the error message (but avoid returning a raw mongoose doc)
        throw err;
      }
    },

    updateProductService: async (_: any, { id, input }: any, context: any) => {
      try {
        const tenant = await requireBackofficeTenant(context, {
          requestedBranchId: input?.branchid,
        });

        const existing = await ProductService.findOne({ _id: id, adminid: tenant.adminid });
        if (!existing) throw new Error("Product not found");
        await assertOwnBranchItem(tenant, existing);

        // Variants are matched by _id: SKU is often blank, so it cannot tell a new variant from an old one.
        const oldVariantIds = new Set((existing?.productvariants || []).map((v: any) => String(v._id)));

        // Return null for missing refs — the parent fields (subcategoryid,
        // groupid, etc.) are nullable in the schema, but their object types
        // have non-nullable name fields (e.g. SubCategory.subcategoryname!).
        // Returning a stub object here forces GraphQL to resolve those
        // non-nullable fields as null → "Cannot return null" errors.
        const convertRefSafe = (obj: any) => {
          if (!obj) return null;
          const { _id, ...rest } = obj;
          return { id: _id?.toString() ?? "", ...rest };
        };

        // Normalize object id fields
        [
          "adminid", "branchid", "categoryid", "subcategoryid",
          "groupid", "modelid", "brandid", "sizeid",
          "salesaccountid", "purchaseaccountid", "serviceaccountid"
        ].forEach((key) => {
          input[key] = normalizeId(input[key]);
        });

        // Tenant fields are never client-controlled, even on update.
        input.adminid = tenant.adminid;
        input.branchid = tenant.branchid ?? existing.branchid;

        // ---------------------------
        // Normalize Variants
        // ---------------------------
        const normalizedVariants = (input.productvariants || []).map((v: any) => {
          const varId = v._id || v.id;
          // A client that does not send jewel details keeps the saved ones.
          const old: any = existing.productvariants?.find((x: any) => varId && String(x._id) === String(varId));
          const jewel = v.jewel === undefined ? old?.jewel : cleanJewel(v.jewel);

          return {
            ...v,
            jewel: jewel && (jewel as any).toObject ? (jewel as any).toObject() : jewel,
            _id:
              varId && Types.ObjectId.isValid(varId)
                ? new Types.ObjectId(varId)
                : new Types.ObjectId(),

            baseunitid: normalizeId(v.baseunitid),
            purchaseunitid: normalizeId(v.purchaseunitid),

            unitconversions: (v.unitconversions || []).map((u: any) => ({
              unitid: normalizeId(u.unitid),
              factor: u.factor,
            })),

            serials: (v.serials || []).map((s: any) => ({
              ...s,
              _id:
                s._id && Types.ObjectId.isValid(s._id)
                  ? new Types.ObjectId(s._id)
                  : new Types.ObjectId(),
            })),

            unitprices: (v.unitprices || []).map((up: any) => ({
              ...up,
              unitid: normalizeId(up.unitid),
            })),
          };
        });

        // ---------------------------
        // Update Product
        // ---------------------------
        // Stock is set only for variants whose stock the client sent (new ones, or a changed value).
        const stockSent = new Set(normalizedVariants
          .filter((v: any) => v.currentstock !== undefined && v.currentstock !== null)
          .map((v: any) => String(v._id)));

        // Owner moving the item to another branch: only while its old branch has no bills; its stock goes along.
        const fromBranch: any = existing.branchid;
        const moving = !tenant.branchPinned && !!fromBranch && !!input.branchid
          && String(fromBranch) !== String(input.branchid) && (await branchWiseOn(tenant.adminid));
        if (moving) {
          const ids = { adminid: tenant.adminid, productid: existing._id, branchid: fromBranch };
          const billed = await StockMove.exists({ ...ids, doctype: { $nin: ["Product", "Opening"] } });
          const batched = await BatchStock.exists({ ...ids, qty: { $ne: 0 } });
          if (billed || batched) throw new Error("This item already has bills or batch stock in its branch, so it cannot be moved.");
          // Its masters must be seen in the new branch too (shared or already there).
          const { SubCategory } = await import("../../../models/subcategories");
          const { Unit } = await import("../../../models/units");
          const { Brand } = await import("../../../models/brands");
          const { Model } = await import("../../../models/models");
          const { Size } = await import("../../../models/size");
          const { ProductGroup } = await import("../../../models/productgroups");
          const e: any = existing;
          const units = (e.productvariants || []).flatMap((v: any) => [
            v.baseunitid, v.purchaseunitid,
            ...(v.unitprices || []).map((u: any) => u.unitid),
            ...(v.unitconversions || []).map((u: any) => u.unitid),
          ]);
          const checks: [any, any[], string][] = [
            [Category, [e.categoryid], "categoryname"], [SubCategory, [e.subcategoryid], "subcategoryname"],
            [ProductGroup, [e.groupid], "productgroupname"], [Model, [e.modelid], "modelname"],
            [Brand, [e.brandid], "brandname"], [Size, [e.sizeid], "sizename"], [Unit, units, "unitname"],
          ];
          const away: string[] = [];
          for (const [model, refs, field] of checks) {
            const ids = refs.filter(Boolean);
            if (!ids.length) continue;
            const rows: any[] = await model.find({ _id: { $in: ids }, branchid: { $nin: [null, new Types.ObjectId(String(input.branchid))] } }).select(field).lean();
            away.push(...rows.map((r) => r[field]).filter(Boolean));
          }
          if (away.length) {
            throw new Error(`${[...new Set(away)].join(", ")} belong only to its old branch. Make them shared (All Branches) first, then move this item.`);
          }
        }

        existing.set({
          ...input,
          productvariants: normalizedVariants,
        });

        const saved = await existing.save();

        const adminId = input.adminid;
        const mainBranchId = input.branchid;

        const branches = await Branch.find({ admin: adminId });

        const fresh = await ProductService.findById(saved._id);

        if (moving) {
          const note = moveOf({ _id: saved._id, billnumber: saved.name }, "Product", "Moved to another branch");
          for (const v of fresh?.productvariants || []) {
            if (!oldVariantIds.has(String(v?._id))) continue;
            const moved = (await getStockDetails(saved._id as any, adminId, fromBranch, v._id as any)).currentstock || 0;
            if (!moved) continue;
            const there = (await getStockDetails(saved._id as any, adminId, mainBranchId, v._id as any)).currentstock || 0;
            const set = (branchId: any, qty: number) =>
              manageStock({ adminId, productId: saved._id, branchId, variant: v, qty, unitId: v.baseunitid, action: "SET", allowCreate: true, move: note });
            await set(mainBranchId, roundQty(there + moved));
            await set(fromBranch, 0);
          }
        }

        // ---------------------------
        // Stock Handling (FIXED)
        // ---------------------------
        for (const v of fresh?.productvariants || []) {
          const isExisting = oldVariantIds.has(String(v?._id));

          if (isExisting) {
            // --------------------------------
            // Existing Variant → Only update main branch
            // --------------------------------
            // A move already carried the stock; the form showed another branch's figure.
            if (moving || !stockSent.has(String(v._id))) continue;
            await manageStock({
              adminId,
              productId: saved._id,
              branchId: mainBranchId,
              variant: v,
              qty: v.currentstock ?? 0,
              unitId: v.baseunitid,
              action: "SET",
              allowCreate: true,
              move: moveOf({ _id: saved._id, billnumber: saved.name }, "Product", "Stock set on product form"),
            });

          } else {
            // --------------------------------
            // NEW VARIANT → Create in ALL branches
            // --------------------------------
            for (const b of branches) {
              const qty = b._id.equals(mainBranchId) ? (v.currentstock ?? 0) : 0;

              await manageStock({
                adminId,
                productId: saved._id,
                branchId: b._id,
                variant: v,
                qty,
                unitId: v.baseunitid,
                action: "SET",
                allowCreate: true,
                move: moveOf({ _id: saved._id, billnumber: saved.name }, "Product", "Stock set on product form"),
              });
            }
          }
        }

        // ---------------------------
        // Populate For Response
        // ---------------------------
        const populated = await ProductService.findById(saved._id)
          .populate({ path: "categoryid", select: "categoryname" })
          .populate({ path: "subcategoryid", select: "subcategoryname" })
          .populate({ path: "groupid", select: "productgroupname" })
          .populate({ path: "modelid", select: "modelname" })
          .populate({ path: "brandid", select: "brandname" })
          .populate({ path: "sizeid", select: "sizename" })
          .populate({ path: "productvariants.baseunitid", select: "unitname" })
          .populate({ path: "productvariants.purchaseunitid", select: "unitname" })
          .populate({ path: "productvariants.unitconversions.unitid", select: "unitname" })
          .populate({ path: "productvariants.unitprices.unitid", select: "unitname" })
          .populate({ path: "salesaccountid", select: "ledgername" })
          .populate({ path: "purchaseaccountid", select: "ledgername" })
          .populate({ path: "serviceaccountid", select: "ledgername" })
          .lean();

        const res: any = {
          ...populated,
          id: populated?._id?.toString(),
        };

        // Normalize refs
        res.modelid = convertRefSafe(res.modelid);
        res.salesaccountid = convertRefSafe(res.salesaccountid);
        res.purchaseaccountid = convertRefSafe(res.purchaseaccountid);
        res.serviceaccountid = convertRefSafe(res.serviceaccountid);
        res.categoryid = convertRefSafe(res.categoryid);
        res.subcategoryid = convertRefSafe(res.subcategoryid);
        res.groupid = convertRefSafe(res.groupid);
        res.brandid = convertRefSafe(res.brandid);
        res.sizeid = convertRefSafe(res.sizeid);

        // Attach stock values to each variant
        res.productvariants = await Promise.all(
          (res.productvariants || []).map(async (v: any) => {
            const mapped = mapVariantForResponse(v);
            const stock = await variantStockOf(saved._id, adminId, mainBranchId, v._id);

            return { ...mapped, ...stock };
          })
        );

        res.stock = await getStockDetails(saved._id, adminId, mainBranchId);

        return res;

      } catch (err) {
        console.error("❌ updateProductService error:", err);
        throw err;
      }
    },

    deleteProductService: async (_: any, { id }: { id: string }, context: any) => {
      const tenant = await requireBackofficeTenant(context);
      await assertOwnBranchItem(tenant, await ProductService.findOne({ _id: id, adminid: tenant.adminid }).select("branchid").lean());
      const result = await ProductService.findOneAndUpdate(
        { _id: id, adminid: tenant.adminid },
        { status: false },
        { new: true }
      );
      return !!result;
    },

    resetProductService: async (_: any, { id }: { id: string }, context: any) => {
      const tenant = await requireBackofficeTenant(context);
      await assertOwnBranchItem(tenant, await ProductService.findOne({ _id: id, adminid: tenant.adminid }).select("branchid").lean());
      const result = await ProductService.findOneAndUpdate(
        { _id: id, adminid: tenant.adminid },
        { status: true },
        { new: true }
      );
      return !!result;
    },
  },
};
