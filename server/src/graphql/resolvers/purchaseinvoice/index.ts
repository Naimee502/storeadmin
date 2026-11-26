import { PurchaseInvoice } from "../../../models/purchaseinvoice";
import { AdminSettings } from "../../../models/adminsettings";
import { Payment } from "../../../models/payments";
import { Transaction } from "../../../models/transactions";
import { autoAdjustAdvances, getInvoiceOutstanding, getPartyStatementConcession, getPartyTotalDue } from "../../../utils/allocation";
import { PurchaseOrder } from "../../../models/purchaseorder";
import { refId } from "../../../utils/ordermode";
import { PurchaseReturn } from "../../../models/purchasereturn";
import { assertInvoiceCancellable, assertInvoiceReopenable } from "../../../utils/invoicecancel";
import { assertKnownVariants } from "../../../utils/stockguard";
import { Account } from "../../../models/accounts";
import { asText, dmyFromText, escapeRegex, notCleared, pageWindow, textMatch } from "../../../utils/listquery";
import { assertFresh, conflictError, createOnce, deleteGuarded, dropDeviceNumber, isoOf, parseExpectedUpdatedAt, raiseDeviceSeq, takeDeviceNumber, updateByIdGuarded } from "../../../utils/offlinesync";

// NOTE: the local per-invoice settled-amount helper was removed. Outstanding
// now comes from utils/allocation, so the admin panel, the mobile app, the
// party report and the WhatsApp reminder all quote the same figure — and all
// of them net off sales returns, which this helper never did.

// Party "outstanding" on the PURCHASE side = sum of our UNSETTLED purchase
// bills for this vendor (each bill's total − settled, only positive), plus
// their opening balance and net of advances we already paid them — the same
// basis the payment screen and Account.outstanding use, so the printed
// "Previous Balance" matches what we actually owe. `excludeInvoiceId`, when
// given, leaves that one bill out entirely (the printed "Previous Balance"
// must reflect what stood BEFORE this bill, paid or not).
const partyBillOutstanding = async (accountId: any, excludeInvoiceId?: any): Promise<number> => {
  if (!accountId) return 0;
  // The concession step is what the Party Statement adds on top, so the bill
  // and the statement show the same balance for the same vendor.
  const [due, concession] = await Promise.all([
    getPartyTotalDue({
      partyid: accountId,
      invoicemodel: "PurchaseInvoice",
      excludeInvoiceId,
      signed: true,
    }),
    getPartyStatementConcession({ partyid: accountId, invoicemodel: "PurchaseInvoice" }),
  ]);
  return parseFloat((due + concession).toFixed(2));
};

// ✅ Helper to convert populated Mongoose docs to simple ref objects
const toSimpleRef = (doc: any, keys: string[] = ["name"]) => {
  if (!doc) return null;
  const ref: any = { id: doc._id?.toString() };
  keys.forEach(key => {
    ref[key] = doc[key] ?? doc.name ?? null;
  });
  return ref;
};

// ✅ Fields to populate
const populateFields: any[] = [
  "partyacc",
  // Only what formatInvoice reads (name + variant names). Populating the whole
  // product — every variant, price slab, conversion row — for every line of
  // every invoice made the listing very slow on large accounts.
  { path: "productservice.productserviceid", select: "name productvariants._id productvariants.name" },
  "productservice.purchaseunitid",
  "productservice.salesaccountid",
  "productservice.purchaseaccountid",
  "productservice.serviceaccountid",
  "othercharges.ledgerid",
];

// Listing variant — each populated doc carries only what formatInvoice copies
// out, instead of the whole party / unit / ledger document per line.
export const listPopulateFields: any[] = [
  { path: "partyacc", select: "name accountname mobile address city state gstnumber" },
  { path: "productservice.productserviceid", select: "name productvariants._id productvariants.name" },
  { path: "productservice.purchaseunitid", select: "unitname" },
  { path: "productservice.salesaccountid", select: "ledgername" },
  { path: "productservice.purchaseaccountid", select: "ledgername" },
  { path: "productservice.serviceaccountid", select: "ledgername" },
  { path: "othercharges.ledgerid", select: "ledgername" },
];

// ✅ Format invoice function
export const formatInvoice = (inv: any) => ({
  ...inv,
  id: inv._id.toString(),
  partyacc: toSimpleRef(inv.partyacc, ["accountname", "mobile", "address", "city", "state", "gstnumber"]),
  createdby_id: inv.createdby_id,
  createdby_name: inv.createdby_name,
  createdby_type: inv.createdby_type,
  autocreate: inv.autocreate || { ledger: true, stock: true },

  othercharges: inv.othercharges?.map((oc: any) => ({
    ...oc,
    ledgerid: toSimpleRef(oc.ledgerid, ["ledgername"])
  })) ?? [],

  productservice: inv.productservice?.map((ps: any) => {
    const variant = ps.productserviceid?.productvariants?.find(
      (v: any) => String(v._id) === String(ps.variantid)
    );

    return {
      ...ps,
      productserviceid: toSimpleRef(ps.productserviceid, ["name"]),
      variantid: variant ? { id: variant._id.toString(), name: variant.name } : null,
      purchaseunitid: toSimpleRef(ps.purchaseunitid, ["unitname"]),
      salesaccountid: toSimpleRef(ps.salesaccountid, ["ledgername"]),
      purchaseaccountid: toSimpleRef(ps.purchaseaccountid, ["ledgername"]),
      serviceaccountid: toSimpleRef(ps.serviceaccountid, ["ledgername"]),
      qty: ps.qty ?? 0,
      unitqty: ps.unitqty ?? 1,
      gst: ps.gst ?? 0,
      rate: ps.rate ?? 0,
      amount: ps.amount ?? 0,
      discount: ps.discount ?? 0,
    };
  }) ?? []
});

/** Role and filter scoping shared by every purchase invoice list. */
export function buildPurchaseInvoiceQuery(filter: any, context: any): any {
  const query: any = { status: true };
  const { user } = context;

  // ✅ Role-based filtering
  if (user?.type === 'branch') {
    query.$or = [
      { createdby_type: 'branch', createdby_id: user?.id },
      { branchid: user?.branch_id || user?.id }
    ];
  } else if (user?.type === 'staff' && !filter.partyacc) {
    // Party-scoped (collecting/settling a party's bills) must show ALL of
    // that party's invoices, like the admin panel — not just own-created.
    query.createdby_id = user?.id;
  }

  if (filter.branchid) query.branchid = filter.branchid;
  if (filter.adminid) query.adminid = filter.adminid;
  if (filter.supplierid) query.supplierid = filter.supplierid;
  if (filter.paymenttype) query.paymenttype = filter.paymenttype;
  if (filter.partyacc) query.partyacc = filter.partyacc;
  if (filter.billtype) query.billtype = filter.billtype;
  if (filter.invoicetype) query.invoicetype = filter.invoicetype;
  if (filter.billdateFrom || filter.billdateTo) {
    query.billdate = {};
    // billdate is stored as text ("YYYY-MM-DD…"), so compare text with text —
    // a Date here is cast to "Wed Nov 05 2026 …" and the range matched nothing.
    // \uffff after the To day keeps every bill dated on that day.
    if (filter.billdateFrom) query.billdate.$gte = String(filter.billdateFrom).slice(0, 10);
    if (filter.billdateTo) query.billdate.$lte = `${String(filter.billdateTo).slice(0, 10)}\uffff`;
  }
  return query;
}

/**
 * Ids of in-scope invoices that getPurchaseInvoices hides as fully returned.
 * Same returns query, same populate and same per-line check as that resolver,
 * so the paged list hides exactly the same bills.
 */
export async function hiddenReturnedInvoiceIds(base: any): Promise<any[]> {
  const scopeIds = await PurchaseInvoice.distinct("_id", base);
  if (!scopeIds.length) return [];
  const allReturns: any[] = await PurchaseReturn.find({ sourceInvoiceId: { $in: scopeIds }, status: true })
    .select("sourceInvoiceId productservice.productserviceid productservice.variantid productservice.qty")
    .lean();
  if (!allReturns.length) return [];
  const returnsByInvoice = new Map<string, any[]>();
  allReturns.forEach((ret: any) => {
    const key = String(ret.sourceInvoiceId);
    const list = returnsByInvoice.get(key);
    if (list) list.push(ret);
    else returnsByInvoice.set(key, [ret]);
  });
  // Lines are checked on the populated product, exactly like the list does.
  const candidates: any[] = await PurchaseInvoice.find({ _id: { $in: Array.from(returnsByInvoice.keys()) } })
    .select("productservice.productserviceid productservice.variantid productservice.qty")
    .populate({ path: "productservice.productserviceid", select: "name productvariants._id productvariants.name" })
    .lean();
  const hidden: any[] = [];
  candidates.forEach((inv: any) => {
    try {
      const returns = returnsByInvoice.get(String(inv._id)) || [];
      if (returns.length === 0) return;
      const returnedByItem: Record<string, number> = {};
      returns.forEach((ret: any) => {
        (ret.productservice ?? []).forEach((line: any) => {
          const key = `${String(line.productserviceid || "")}_${String(line.variantid || "")}`;
          returnedByItem[key] = (returnedByItem[key] || 0) + (Number(line.qty) || 0);
        });
      });
      const allFullyReturned = (inv.productservice ?? []).every((line: any) => {
        const key = `${String(line.productserviceid || "")}_${String(line.variantid || "")}`;
        return (returnedByItem[key] || 0) >= (Number(line.qty) || 0);
      });
      if (allFullyReturned) hidden.push(inv._id);
    } catch {
      /* the list keeps a bill it cannot check */
    }
  });
  return hidden;
}

/** "Name - Mobile - City" exactly as the list builds it from the populated party. */
const partyLabelExpr = {
  $reduce: {
    input: {
      $filter: {
        input: [
          { $trim: { input: { $toString: { $ifNull: ["$accountname", { $ifNull: ["$name", ""] }] } } } },
          { $trim: { input: { $toString: { $ifNull: ["$mobile", { $ifNull: ["$name", ""] }] } } } },
          { $trim: { input: { $toString: { $ifNull: ["$city", { $ifNull: ["$name", ""] }] } } } },
        ],
        cond: { $ne: ["$$this", ""] },
      },
    },
    initialValue: "",
    in: { $cond: [{ $eq: ["$$value", ""] }, "$$this", { $concat: ["$$value", " - ", "$$this"] }] },
  },
};

/** Party column: label match, plus "N/A" rows (no party or an empty label). */
async function partyClause(base: any, term: string): Promise<any> {
  const rx = new RegExp(escapeRegex(term), "i");
  const partyIds = await PurchaseInvoice.distinct("partyacc", base);
  const labels: any[] = partyIds.length
    ? await Account.aggregate([{ $match: { _id: { $in: partyIds } } }, { $project: { label: partyLabelExpr } }])
    : [];
  const ids = labels.filter((a: any) => rx.test(a.label || "") || (!a.label && rx.test("N/A"))).map((a: any) => a._id);
  if (!rx.test("N/A")) return { partyacc: { $in: ids } };
  return { $or: [{ partyacc: { $in: ids } }, { partyacc: { $nin: labels.map((a: any) => a._id) } }] };
}

/** Purchase invoice list columns the server can filter. */
const PURCHASE_INVOICE_FILTER_KEYS = [
  "paymenttype", "partyacc", "totalitem", "totalqty", "billdate",
  "billtype_billnumber", "totalamount", "createdByDisplay", "status",
];

/** One column filter, matched against the text that column shows in the list. */
async function purchaseInvoiceColumnClause(key: string, term: string, base: any): Promise<any | null> {
  const rx = new RegExp(escapeRegex(term), "i");
  switch (key) {
    case "paymenttype":
      return { paymenttype: rx };
    case "partyacc":
      return partyClause(base, term);
    case "totalitem":
      return textMatch({ $toString: { $size: { $ifNull: ["$productservice", []] } } }, term);
    case "totalqty":
      return textMatch({ $toString: { $sum: { $ifNull: ["$productservice.qty", []] } } }, term);
    case "billdate":
      return textMatch(dmyFromText("$billdate"), term);
    case "billtype_billnumber":
      return textMatch({ $concat: ["INV-", asText("$billnumber")] }, term);
    case "totalamount":
      return textMatch(asText("$totalamount"), term);
    case "createdByDisplay":
      return textMatch({ $cond: [{ $eq: [asText("$createdby_name"), ""] }, "N/A", asText("$createdby_name")] }, term);
    case "status":
      return textMatch({
        $cond: [{ $eq: ["$cancelStatus", "cancelled"] }, "Cancelled", { $cond: ["$status", "Active", "Inactive"] }],
      }, term);
    default:
      return null;
  }
}

// ✅ GraphQL resolvers
// Every line needs a unit. Without one the quantity cannot be converted to the
// product's base unit, so stock moves by the wrong amount and the rate belongs
// to a pack size nobody chose. The form blocks this, but the API is reachable
// without the form — a saved line missing its unit is silently wrong rather
// than loudly rejected, so reject it here.
function assertLineUnits(input: any) {
  const lines = Array.isArray(input?.productservice) ? input.productservice : [];
  const missing: number[] = [];
  lines.forEach((line: any, i: number) => {
    if (!line?.purchaseunitid) missing.push(i + 1);
  });
  if (missing.length) {
    const which = missing.length === 1 ? `line ${missing[0]}` : `lines ${missing.join(", ")}`;
    throw new Error(
      `Select a unit for ${which} before saving this Purchase Invoice.`
    );
  }
}

// Current invoice as the API returns it (for CONFLICT errors).
const loadInvoice = async (id: any) => {
  const inv = await PurchaseInvoice.findById(id).populate(populateFields).lean();
  return inv ? formatInvoice(inv) : null;
};

/** Source order numbers for a set of invoices, fetched in one query. */
export async function sourceOrderNoMap(invoices: any[]): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>();
  const orderIds = Array.from(new Set(invoices.map((inv: any) => refId(inv.sourceorderid)).filter(Boolean).map(String)));
  if (!orderIds.length) return map;
  try {
    const orders: any[] = await PurchaseOrder.find({ _id: { $in: orderIds } }).select("billnumber").lean();
    orders.forEach((o: any) => map.set(String(o._id), o.billnumber || null));
  } catch {
    /* a label is never worth failing the list over */
  }
  return map;
}

// Saved purchase invoice for an offline retry, looked up in the caller's own business.
const findPurchaseInvoiceByRequest = async (adminid: string, requestId: string) => {
  const doc: any = await PurchaseInvoice.findOne({ adminid, clientRequestId: requestId }).populate(populateFields).lean();
  return doc ? formatInvoice(doc) : null;
};

async function addPurchaseInvoiceNow(_: any, { input, autoPayment }: any, context: any) {
      assertLineUnits(input);
      // A device number is provisional: moved to offlineNumber.
      const deviceNo = takeDeviceNumber("purchaseinvoice", input);
      try {
        console.log("\n");
        console.log("╔═══════════════════════════════════════════════════════╗");
        console.log("║  🔵 ADD PURCHASE INVOICE - START                      ║");
        console.log("╚═══════════════════════════════════════════════════════╝");

        // ✅ Step 1: Extract user info from context
        const { user } = context;
        console.log("📌 Step 1: User from context");
        console.log("   User ID:", user?.id);
        console.log("   User Name:", user?.name || user?.email);
        console.log("   User Type:", user?.type);

        const createdbyData = {
          createdby_id: user?.id,
          createdby_name: input.createdby_name || user?.name || user?.email,
          createdby_type: user?.type || input.createdby_type || 'admin',
        };
        console.log("✅ CreatedBy Data:", JSON.stringify(createdbyData, null, 2));

        // ✅ Step 2: Validate input
        console.log("\n📌 Step 2: Validate Input Data");
        console.log("   Admin ID:", input.adminid);
        console.log("   Branch ID:", input.branchid);
        console.log("   Payment Type:", input.paymenttype);
        console.log("   Party Account:", input.partyacc);
        console.log("   Bill Number:", input.billnumber);
        console.log("   Products Count:", input.productservice?.length || 0);
        console.log("   Other Charges Count:", input.othercharges?.length || 0);

        if (!input.adminid) {
          throw new Error("❌ Admin ID is required");
        }
        if (!input.partyacc) {
          throw new Error("❌ Party Account is required");
        }
        if (!input.productservice || input.productservice.length === 0) {
          throw new Error("❌ At least one product is required");
        }
        console.log("✅ Input validation passed");

        // ✅ Step 3: Fetch AdminSettings
        console.log("\n📌 Step 3: Fetch AdminSettings");
        const settings = await AdminSettings.getOrCreateForAdmin(input.adminid);
        // Stock is the only auto-posting switch left; the journal always posts.
        const autoCreateData = {
          autocreate: { stock: settings?.autoCreateStockOnPurchaseInvoice ?? true },
        };

        // `autoPayment: false` means the money was already handled elsewhere,
        // so this bill must not raise a second payment -- i.e. nothing paid here.
        if (autoPayment === false) input.paid = 0;
        if (!input.isservice) await assertKnownVariants(input.productservice || []);

        // ✅ Step 4: Create Purchase Invoice in Database
        console.log("\n📌 Step 4: Create Purchase Invoice in Database");
        console.log("   Creating with data keys:", Object.keys({...input, ...createdbyData, ...autoCreateData}));

        const created = await PurchaseInvoice.create({ ...input, ...createdbyData, ...autoCreateData });
        await raiseDeviceSeq(input.adminid, deviceNo);

        // Converting an order → invoice confirms the source order (canonical
        // status), exactly as the sales side does.
        if (input.sourceorderid) {
          try {
            await PurchaseOrder.findByIdAndUpdate(input.sourceorderid, {
              $set: { isConverted: true, orderStatus: "confirmed" },
            });
          } catch (e) { /* best-effort */ }
        }
        console.log("✅ Invoice created successfully");
        console.log("   Invoice ID:", created._id);
        console.log("   CreatedBy ID:", created.createdby_id);
        console.log("   CreatedBy Name:", created.createdby_name);
        console.log("   CreatedBy Type:", created.createdby_type);
        console.log("   AutoCreate:", created.autocreate);
        console.log("   Products in invoice:", created.productservice?.length || 0);
        console.log("   Other Charges in invoice:", created.othercharges?.length || 0);

        // ✅ Step 5: Adjust Stock and Transactions
        console.log("\n📌 Step 5: Adjust Stock and Transactions");
        try {
          await PurchaseInvoice.adjustStockAndTransactions(null, created, createdbyData);

          // Apply any advance this party has already paid to the new bill.
          // Allocation-only — the ledger was credited when the advance arrived, so
          // no journal entry is created (Tally's bill-adjustment journal is net-zero
          // for the same reason). Best-effort: never fail a valid invoice over this.
          try {
            const settings: any = await AdminSettings.getOrCreateForAdmin(created.adminid);
            if (settings?.autoAdjustAdvanceOnInvoice !== false) {
              const used = await autoAdjustAdvances({
                invoiceid: created._id,
                invoicemodel: "PurchaseInvoice",
                partyid: created.partyacc,
                adminid: created.adminid,
              });
              if (used > 0) console.log(`Applied advance of ${used} to PurchaseInvoice ${created.billnumber}`);
            }
          } catch (e: any) {
            console.warn("Advance auto-adjust skipped:", e?.message);
          }
          console.log("✅ Stock and transactions adjusted successfully");
        } catch (stockError: any) {
          // Same as sales: the user must know stock / accounts did not post.
          console.error("Purchase invoice posting failed:", created.billnumber, stockError?.message);
          throw new Error(`Bill ${created.billnumber} was saved, but stock / accounts could not be updated: ${stockError?.message || "unknown error"}. Please contact support before editing it.`);
        }

        // ✅ Step 6: Fetch and Format Invoice
        console.log("\n📌 Step 6: Fetch and Format Invoice");
        console.log("   Populating fields:", populateFields);

        const invoice = await PurchaseInvoice.findById(created._id)
          .populate(populateFields)
          .lean() as any;

        if (!invoice) {
          throw new Error("❌ Failed to fetch created invoice");
        }

        console.log("✅ Invoice fetched successfully");
        console.log("   Has partyacc:", !!(invoice?.partyacc));
        console.log("   Has productservice:", !!(invoice?.productservice));
        console.log("   Has othercharges:", !!(invoice?.othercharges));
        console.log("   Has createdby_id:", !!(invoice?.createdby_id));

        const formatted = formatInvoice(invoice);
        console.log("✅ Invoice formatted successfully");

        console.log("\n╔═══════════════════════════════════════════════════════╗");
        console.log("║  ✅ ADD PURCHASE INVOICE - SUCCESS                    ║");
        console.log("╚═══════════════════════════════════════════════════════╝\n");

        return formatted;
      } catch (error: any) {
        console.error("\n");
        console.error("╔═══════════════════════════════════════════════════════╗");
        console.error("║  ❌ ERROR CREATING PURCHASE INVOICE                   ║");
        console.error("╚═══════════════════════════════════════════════════════╝");
        console.error("Error Type:", error.constructor.name);
        console.error("Error Message:", error.message);
        console.error("Error Stack:", error.stack);
        console.error("Full Error Object:", JSON.stringify(error, null, 2));
        console.error("Input that caused error:", JSON.stringify(input, null, 2));
        console.error("");
        throw error;
      }
    }

export const purchaseInvoiceResolvers = {
  Query: {
    getPurchaseInvoices: async (_: any, { filter = {} }: { filter?: any }, context: any) => {
      try {
        console.log("📌 getPurchaseInvoices called");
        console.log("   User Type:", context.user?.type);
        console.log("   Filter:", JSON.stringify(filter, null, 2));

        const query: any = buildPurchaseInvoiceQuery(filter, context);

        console.log("   Query:", JSON.stringify(query, null, 2));

        const invoices = await PurchaseInvoice.find(query).sort({ createdAt: 1, _id: 1 })
          .populate(listPopulateFields)
          .lean();

        console.log("✅ Found", invoices.length, "invoices");

        // ✅ Filter out invoices that have been fully returned.
        // All returns for the listed invoices come back in ONE query and are
        // grouped in memory — previously one query ran per invoice.
        const invoiceIds = invoices.map((inv: any) => inv._id);
        const allReturns: any[] = invoiceIds.length
          ? await PurchaseReturn.find({ sourceInvoiceId: { $in: invoiceIds }, status: true })
              .select("sourceInvoiceId productservice.productserviceid productservice.variantid productservice.qty")
              .lean()
          : [];
        const returnsByInvoice = new Map<string, any[]>();
        allReturns.forEach((ret: any) => {
          const key = String(ret.sourceInvoiceId);
          const list = returnsByInvoice.get(key);
          if (list) list.push(ret);
          else returnsByInvoice.set(key, [ret]);
        });

        // Source order numbers in one query too (was one per invoice via the
        // `sourceorderno` field resolver).
        const orderIds = Array.from(
          new Set(invoices.map((inv: any) => refId(inv.sourceorderid)).filter(Boolean).map(String))
        );
        const orderNoById = new Map<string, string | null>();
        if (orderIds.length) {
          try {
            const orders: any[] = await PurchaseOrder.find({ _id: { $in: orderIds } }).select("billnumber").lean();
            orders.forEach((o: any) => orderNoById.set(String(o._id), o.billnumber || null));
          } catch (e) {
            /* a label is never worth failing the list over */
          }
        }

        const filteredInvoices = invoices.map((inv: any) => {
          try {
            const returns = returnsByInvoice.get(String(inv._id)) || [];
            if (returns.length === 0) return inv;

            const returnedByItem: Record<string, number> = {};
            returns.forEach((ret: any) => {
              (ret.productservice ?? []).forEach((line: any) => {
                const key = `${String(line.productserviceid || "")}_${String(line.variantid || "")}`;
                returnedByItem[key] = (returnedByItem[key] || 0) + (Number(line.qty) || 0);
              });
            });

            // Key built exactly as before this refactor (behaviour unchanged).
            const allFullyReturned = (inv.productservice ?? []).every((line: any) => {
              const key = `${String(line.productserviceid || "")}_${String(line.variantid || "")}`;
              return (returnedByItem[key] || 0) >= (Number(line.qty) || 0);
            });

            return !allFullyReturned ? inv : null;
          } catch (error: any) {
            console.error(`❌ Error filtering invoice ${inv.billnumber}:`, error.message);
            return inv; // Include on error (safe fallback)
          }
        });

        // Filter out null values
        const result = filteredInvoices.filter(Boolean).map((inv: any) => {
          const out: any = formatInvoice(inv);
          const oid = refId(inv.sourceorderid);
          out.__sourceorderno = oid ? orderNoById.get(String(oid)) ?? null : null;
          return out;
        });
        console.log("✅ After filtering fully-returned:", result.length, "of", invoices.length, "invoices");
        return result;
      } catch (error: any) {
        console.error("❌ Error in getPurchaseInvoices:", error.message);
        throw error;
      }
    },

    getPurchaseInvoicesPage: async (
      _: any,
      { filter = {}, page = 1, pageSize = 25, search = "", columnFilters = [] }: { filter?: any; page?: number; pageSize?: number; search?: string; columnFilters?: any[] },
      context: any
    ) => {
      const base = buildPurchaseInvoiceQuery(filter || {}, context);
      const clauses: any[] = [base];
      // Cancelled bills only when asked, like usePurchaseInvoicesListQuery.
      if (!filter?.includeCancelled) clauses.push({ cancelStatus: { $ne: "cancelled" } });

      const hidden = await hiddenReturnedInvoiceIds(base);
      if (hidden.length) clauses.push({ _id: { $nin: hidden } });

      const term = String(search || "").trim();
      if (term) {
        const any: any[] = [];
        for (const key of PURCHASE_INVOICE_FILTER_KEYS) {
          const c = await purchaseInvoiceColumnClause(key, term, base);
          if (c) any.push(c);
        }
        clauses.push({ $or: any });
      }
      for (const f of columnFilters || []) {
        const value = String(f?.value ?? "").trim();
        if (!value) continue;
        const c = await purchaseInvoiceColumnClause(String(f?.key || ""), value, base);
        if (c) clauses.push(c);
      }

      const query = { $and: clauses };
      const { skip, limit } = pageWindow(page, pageSize);
      const [total, rows] = await Promise.all([
        PurchaseInvoice.countDocuments(query),
        PurchaseInvoice.find(query)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .populate(listPopulateFields)
          .lean(),
      ]);

      // Source order numbers in one query, as getPurchaseInvoices does.
      const orderIds = Array.from(
        new Set(rows.map((inv: any) => refId(inv.sourceorderid)).filter(Boolean).map(String))
      );
      const orderNoById = new Map<string, string | null>();
      if (orderIds.length) {
        try {
          const orders: any[] = await PurchaseOrder.find({ _id: { $in: orderIds } }).select("billnumber").lean();
          orders.forEach((o: any) => orderNoById.set(String(o._id), o.billnumber || null));
        } catch (e) {
          /* a label is never worth failing the list over */
        }
      }
      const items = rows.map((inv: any) => {
        const out: any = formatInvoice(inv);
        const oid = refId(inv.sourceorderid);
        out.__sourceorderno = oid ? orderNoById.get(String(oid)) ?? null : null;
        return out;
      });
      return { items, total };
    },

    getDeletedPurchaseInvoices: async (_: any, { filter = {} }: { filter?: any }, context: any) => {
      const query: any = { status: false, ...notCleared };
      const { user } = context;

      // ✅ Role-based filtering
      if (user?.type === 'branch') {
        query.$or = [
          { createdby_type: 'branch', createdby_id: user?.id },
          { branchid: user?.branch_id || user?.id }
        ];
      } else if (user?.type === 'staff') {
        query.createdby_id = user?.id;
      }

      if (filter.branchid) query.branchid = filter.branchid;
      if (filter.adminid) query.adminid = filter.adminid;
      if (filter.supplierid) query.supplierid = filter.supplierid;

      const invoices = await PurchaseInvoice.find(query).sort({ createdAt: 1, _id: 1 })
        .populate(populateFields)
        .lean();
      return invoices.map(formatInvoice);
    },

    getPurchaseInvoiceById: async (_: any, { id }: { id: string }) => {
      try {
        console.log("📌 getPurchaseInvoiceById called");
        console.log("   Invoice ID:", id);

        if (!id) {
          throw new Error("❌ Invoice ID is required");
        }

        const invoice = await PurchaseInvoice.findById(id)
          .populate(populateFields)
          .lean() as any;

        if (!invoice) {
          console.log("❌ Invoice not found with ID:", id);
          return null;
        }

        console.log("✅ Invoice found");
        console.log("   Has createdby_id:", !!(invoice?.createdby_id));
        console.log("   Has partyacc:", !!(invoice?.partyacc));
        console.log("   Products:", invoice?.productservice?.length || 0);
        console.log("   Other Charges:", invoice?.othercharges?.length || 0);

        return formatInvoice(invoice);
      } catch (error: any) {
        console.error("❌ Error in getPurchaseInvoiceById:", error.message);
        throw error;
      }
    },
  },

  Mutation: {
    // `autoPayment` is an INTERNAL arg (not in the schema). false stops the
    // automatic payment posting, so the bill stays open for the supplier to be
    // paid from the Payments screen. See the sales side for the full note.
    addPurchaseInvoice: (_: any, args: any, context: any) =>
      createOnce(context, args?.input, findPurchaseInvoiceByRequest, () => addPurchaseInvoiceNow(_, args, context)),

    editPurchaseInvoice: async (_: any, { id, input, expectedUpdatedAt }: any, context: any) => {
      dropDeviceNumber("purchaseinvoice", input);
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      assertLineUnits(input);
      try {
        console.log("\n");
        console.log("╔═══════════════════════════════════════════════════════╗");
        console.log("║  🔵 EDIT PURCHASE INVOICE - START                     ║");
        console.log("╚═══════════════════════════════════════════════════════╝");

        console.log("📌 Invoice ID:", id);

        const { user } = context;
        const userContext = {
          createdby_id: user?.id,
          createdby_name: user?.name || user?.email,
          createdby_type: user?.type || 'admin',
        };
        console.log("✅ User Context:", JSON.stringify(userContext, null, 2));

        const oldInv = await PurchaseInvoice.findById(id);
        if (!oldInv) {
          throw new Error("❌ Purchase invoice not found with ID: " + id);
        }
        const guardAt = await assertFresh(oldInv.updatedAt, expected, () => loadInvoice(id));
        console.log("✅ Old invoice found");
        // A cancelled bill has no stock and no journal by design; editing it
        // would post both. Re-open it first — that is the deliberate act.
        if (String(oldInv.cancelStatus || "") === "cancelled") {
          throw new Error("This purchase invoice is cancelled. Re-open it before editing.");
        }

        // ✅ Always use AdminSettings for autocreate (ignore user input)
        const settings = await AdminSettings.getOrCreateForAdmin(oldInv.adminid);
        const autoCreateData = {
          autocreate: { stock: settings?.autoCreateStockOnPurchaseInvoice ?? true },
        };

        if (Array.isArray(input.productservice)) await assertKnownVariants(input.productservice, oldInv.productservice);
        const updated = await updateByIdGuarded(PurchaseInvoice, id, guardAt, { ...input, ...autoCreateData }, { new: true });
        if (guardAt && !updated) throw await conflictError(() => loadInvoice(id));
        if (!updated) {
          throw new Error("❌ Failed to update invoice");
        }
        console.log("✅ Invoice updated in database");

        if (updated) {
          console.log("📌 Adjusting stock and transactions...");
          await PurchaseInvoice.adjustStockAndTransactions(oldInv, updated, userContext);
          console.log("✅ Stock and transactions adjusted");
        }

        const inv = await PurchaseInvoice.findById(id)
          .populate(populateFields)
          .lean() as any;

        if (!inv) {
          throw new Error("❌ Failed to fetch updated invoice");
        }

        const formatted = formatInvoice(inv);

        console.log("╔═══════════════════════════════════════════════════════╗");
        console.log("║  ✅ EDIT PURCHASE INVOICE - SUCCESS                   ║");
        console.log("╚═══════════════════════════════════════════════════════╝\n");

        return formatted;
      } catch (error: any) {
        console.error("\n");
        console.error("╔═══════════════════════════════════════════════════════╗");
        console.error("║  ❌ ERROR EDITING PURCHASE INVOICE                    ║");
        console.error("╚═══════════════════════════════════════════════════════╝");
        console.error("Error Message:", error.message);
        console.error("Error Stack:", error.stack);
        console.error("");
        throw error;
      }
    },

    deletePurchaseInvoice: async (_: any, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt?: string }) => {
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      if (expected) return deleteGuarded(PurchaseInvoice, id, expected, () => loadInvoice(id));
      const result = await PurchaseInvoice.findByIdAndUpdate(id, { status: false }, { new: true });
      return !!result;
    },

    // ── Cancel / re-open ──────────────────────────────────────────────────
    // Mirror of the sales side. Cancelling takes the purchased stock back OUT
    // and reverses the vendor's credit and any counter payment.
    cancelPurchaseInvoice: async (_: any, { id, reason, expectedUpdatedAt }: any, context: any) => {
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      const oldInv = await PurchaseInvoice.findById(id);
      if (!oldInv) throw new Error("Purchase Invoice not found");
      const guardAt = await assertFresh(oldInv.updatedAt, expected, () => loadInvoice(id));

      await assertInvoiceCancellable({
        inv: oldInv,
        docmodel: "PurchaseInvoice",
        ReturnModel: PurchaseReturn,
        returnLabel: "Purchase Return",
      });

      const user = context?.user;
      const updated = await updateByIdGuarded(
        PurchaseInvoice,
        id,
        guardAt,
        {
          cancelStatus: "cancelled",
          cancelReason: reason || "",
          cancelledAt: new Date(),
          cancelledByName: user?.name || user?.email || null,
        },
        { new: true }
      );
      if (guardAt && !updated) throw await conflictError(() => loadInvoice(id));
      if (updated) await PurchaseInvoice.adjustStockAndTransactions(oldInv, updated, null);

      const inv = await PurchaseInvoice.findById(id).populate(populateFields).lean();
      return inv ? formatInvoice(inv) : null;
    },

    reopenPurchaseInvoice: async (_: any, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt?: string }, context: any) => {
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      const oldInv = await PurchaseInvoice.findById(id);
      if (!oldInv) throw new Error("Purchase Invoice not found");
      const guardAt = await assertFresh(oldInv.updatedAt, expected, () => loadInvoice(id));
      assertInvoiceReopenable(oldInv, "PurchaseInvoice");

      const user = context?.user;
      const userContext = {
        createdby_id: user?.id,
        createdby_name: user?.name || user?.email,
        createdby_type: user?.type || "admin",
      };
      const updated = await updateByIdGuarded(
        PurchaseInvoice,
        id,
        guardAt,
        { cancelStatus: "open", cancelReason: null, cancelledAt: null, cancelledByName: null },
        { new: true }
      );
      if (guardAt && !updated) throw await conflictError(() => loadInvoice(id));
      if (updated) await PurchaseInvoice.adjustStockAndTransactions(oldInv, updated, userContext);

      const inv = await PurchaseInvoice.findById(id).populate(populateFields).lean();
      return inv ? formatInvoice(inv) : null;
    },

    resetPurchaseInvoice: async (_: any, { id }: { id: string }) => {
      const result = await PurchaseInvoice.findByIdAndUpdate(id, { status: true }, { new: true });
      return !!result;
    },

    // Build the invoice from the order and hand it to addPurchaseInvoice, so
    // all the auto-posting (ledger / stock / payment) runs exactly the same.
    // Mirrors convertSalesOrderToInvoice.
    //
    // `autoPayment` is an INTERNAL arg (not in the schema): the
    // purchase-order-only auto-conversion passes false so no payment is posted
    // and the bill stays open. The invoice keeps the ORDER's own payment type —
    // a plain mirror, nothing rewritten.
    convertPurchaseOrderToInvoice: async (_: any, { id, autoPayment }: any, context: any) => {
      const order: any = await PurchaseOrder.findById(id).lean();
      if (!order) throw new Error("Purchase Order not found");
      if (order.isConverted) throw new Error("This order is already converted to an invoice.");
      if (order.cancelStatus === "cancelled") throw new Error("A cancelled order cannot be converted.");

      const str = (v: any) => (v == null ? null : v.toString());
      const input: any = {
        adminid: str(order.adminid),
        branchid: str(order.branchid),
        paymenttype: order.paymenttype,
        partyacc: str(order.partyacc),
        taxorsupplytype: order.taxorsupplytype || "regular",
        billdate: new Date().toISOString().slice(0, 10),
        billtype: (order.billtype && order.billtype !== "order") ? order.billtype : "taxInvoice",
        notes: order.notes,
        // PurchaseInvoice requires invoicetype (the sales side has no such
        // field). The add/edit form fills it from the order's ordertype and
        // falls back to "retail" — do exactly the same here.
        invoicetype: order.ordertype || "retail",
        isservice: !!order.isservice,
        subtotal: order.subtotal,
        totaldiscount: order.totaldiscount,
        totalgst: order.totalgst,
        totalamount: order.totalamount,
        invoicediscount: order.invoicediscount,
        invoicediscounttype: order.invoicediscounttype,
        roundoff: order.roundoff,
        deliverydate: order.deliverydate,
        duedate: order.duedate,
        transportname: order.transportname,
        vehiclenumber: order.vehiclenumber,
        ewaybillno: order.ewaybillno,
        distance: order.distance,
        productservice: (order.productservice || []).map((p: any) => ({
          productserviceid: str(p.productserviceid),
          variantid: str(p.variantid),
          purchaseunitid: str(p.purchaseunitid),
          unitqty: p.unitqty ?? 1,
          gst: p.gst ?? 0,
          qty: p.qty ?? 0,
          rate: p.rate ?? 0,
          amount: p.amount ?? 0,
          discount: p.discount ?? 0,
          salesaccountid: str(p.salesaccountid),
          purchaseaccountid: str(p.purchaseaccountid),
          serviceaccountid: str(p.serviceaccountid),
        })),
        othercharges: (order.othercharges || []).map((c: any) => ({
          ledgerid: str(c.ledgerid),
          ledgername: c.ledgername,
          amount: c.amount ?? 0,
          gstpercent: c.gstpercent ?? 0,
          gstamount: c.gstamount ?? 0,
          totalamount: c.totalamount ?? 0,
          remarks: c.remarks,
        })),
        sourceorderid: str(order._id),
      };

      return await (purchaseInvoiceResolvers as any).Mutation.addPurchaseInvoice(_, { input, autoPayment }, context);
    },
  },

  PurchaseInvoice: {
    // ISO string (was epoch ms); clients send it back as expectedUpdatedAt.
    updatedAt: (parent: any) => isoOf(parent?.updatedAt),
    outstanding: async (parent: any) =>
      getInvoiceOutstanding({ invoiceid: parent?.id, invoicemodel: "PurchaseInvoice" }),
    // Number of the Purchase Order this bill came from ("000001"). A
    // purchase-order-only business never sees an invoice number, so the payment
    // screen labels the bill with this instead.
    sourceorderno: async (parent: any) => {
      // Pre-resolved in bulk by getPurchaseInvoices.
      if (parent && "__sourceorderno" in parent) return parent.__sourceorderno;
      try {
        const oid = refId(parent?.sourceorderid);
        if (!oid) return null;
        const order: any = await PurchaseOrder.findById(oid).select("billnumber").lean();
        return order?.billnumber || null;
      } catch (e) {
        return null;
      }
    },
    // "Previous Balance" = what we owed this vendor on their OTHER unsettled
    // bills, before this one — this bill is excluded from the sum entirely,
    // regardless of whether it has since been paid. Mirrors SalesInvoice.
    partyPreviousBalance: async (parent: any) => {
      const partyId = refId(parent?.partyacc);
      return await partyBillOutstanding(partyId, parent?.id);
    },
    // "Current Balance" = Previous Balance + this bill's own Grand Total — a
    // running statement figure (like a physical bill), not net of whether
    // this particular bill has already been settled.
    partyCurrentBalance: async (parent: any) => {
      const partyId = refId(parent?.partyacc);
      const previous = await partyBillOutstanding(partyId, parent?.id);
      const total = Number(parent?.totalamount || 0);
      return parseFloat((previous + total).toFixed(2));
    },
  },
};
