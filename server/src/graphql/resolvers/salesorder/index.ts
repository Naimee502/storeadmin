import { sortLinesByCategory } from "../../../utils/linesort";
import { branchWiseOn } from "../../../utils/branchwise";
import { salesOrderPrintToken } from "../../../utils/supplierdocs";
import { resolveTenant, TenantError } from "../../../utils/tenant";
import { SalesOrder } from "../../../models/salesorder";
import { StaffAccount } from "../../../models/staffaccounts";
import { SalesInvoice } from "../../../models/salesinvoice";
import { Account } from "../../../models/accounts";
import { Payment } from "../../../models/payments";
import { Transaction } from "../../../models/transactions";
import { pushNotification } from "../../../models/notifications";
import { isSalesOrderOnlyMode, salesOrderMode, adminIdOf } from "../../../utils/ordermode";
import { activeFilters, asText, dmyFromText, notCleared, pageWindow, textMatch } from "../../../utils/listquery";
import { assertFresh, createOnce, dropDeviceNumber, takeDeviceNumber, conflictError, isoOf, parseExpectedUpdatedAt, raiseDeviceSeq, updateByIdGuarded } from "../../../utils/offlinesync";

// NOTE: local settled-amount helper removed — see utils/allocation.

// Create the hidden Sales Invoice for an order-only admin. Runs before the
// status is written so a failure surfaces as "confirm failed" rather than
// leaving a confirmed order with no receivable behind it. No-op when invoicing
// is enabled, when the order is already converted, or when it is cancelled.
const autoInvoiceIfOrderOnly = async (order: any, context: any) => {
  if (!order) return;
  if (order.isConverted) {
    console.log(`[order-only] SO-${order.billnumber}: already converted, nothing to do`);
    return;
  }
  if (order.cancelStatus === "cancelled") return;
  // Orders-only (payments off too): nothing to collect, so no invoice and no ledger.
  const orderOnly = (await salesOrderMode(order.adminid)) === "orderspayments";
  console.log(
    `[order-only] SO-${order.billnumber}: adminid=${order.adminid} orderOnlyMode=${orderOnly}` +
    (orderOnly ? " → creating hidden Sales Invoice" : " → salesinvoice module is ON, no auto-invoice")
  );
  if (!orderOnly) return;
  // Imported lazily: the sales-invoice resolver already imports the SalesOrder
  // model, so a top-level import here would close a require cycle.
  const { salesInvoiceResolvers } = await import("../salesinvoice");
  // autoPayment:false — the invoice mirrors the order exactly (same payment
  // type), but no receipt is posted. adjustStockAndTransactions would otherwise
  // settle the bill in full the instant the order is confirmed for any
  // non-credit type, leaving nothing to collect. The money is recorded when it
  // actually arrives, on the Payments screen.
  await (salesInvoiceResolvers as any).Mutation.convertSalesOrderToInvoice(
    null, { id: String(order._id), autoPayment: false }, context
  );
};


// Invoicing off: once the shop confirms, the party and field staff can no longer change the order.
const assertOpenForField = async (id: string, context: any) => {
  const t = String(context?.user?.type || "");
  if (t !== "party" && t !== "account" && t !== "staff") return;
  const o: any = await SalesOrder.findById(id).select("adminid orderStatus").lean();
  if (!o || (o.orderStatus || "pending") === "pending") return;
  if ((await salesOrderMode(o.adminid)) === "full") return;
  throw new Error("This order is confirmed and can no longer be changed. Please contact the shop.");
};

// Invoicing off keeps three statuses (Pending, Confirmed, Cancelled); dispatch and delivery are not used.
const assertDeliveryFlow = async (adminid: any) => {
  if ((await salesOrderMode(adminid)) !== "full") {
    throw new Error("Dispatch and delivery are not used while invoicing is off.");
  }
};

// Resolve who created a doc into a proper { name, type }: staff token →
// real role (salesman/staff/deliveryboy) + name; party token → account name.
const resolveCreatedBy = async (user: any, input: any) => {
  let name = input?.createdby_name || user?.name || user?.email || "N/A";
  let type = user?.type || input?.createdby_type || "admin";
  try {
    if (user?.type === "staff") {
      const staff = await StaffAccount.findById(user.id).select("role name").lean() as any;
      if (staff) { type = staff.role || "staff"; name = staff.name || name; }
    } else if (user?.type === "account" || user?.type === "party") {
      type = "party";
      const acc = await Account.findById(user.id).select("name").lean() as any;
      if (acc) name = acc.name || name;
    }
  } catch (e) { /* best-effort */ }
  return { createdby_id: user?.id, createdby_name: name, createdby_type: type };
};

// Plain "staff" role has no order-assignment field (unlike salesman's
// salesmenid / deliveryboy's deliveryboyid), so without this broadcast they'd
// only ever hear about an order via attendance or by being its creator —
// which is why staff logins saw far fewer notifications than salesman/
// deliveryboy/party. Tell every active "staff"-role StaffAccount at the
// branch about order activity, same visibility admin already has.
const notifyBranchStaff = async (
  adminid: any,
  branchid: any,
  excludeIds: any[],
  payload: { ntype: string; title: string; message: string; docmodel: string; docid: any; appscreen?: string }
) => {
  if (!adminid) return;
  const exclude = new Set(excludeIds.filter(Boolean).map((id: any) => String(id)));
  const query: any = { admin: adminid, role: "staff", status: true };
  // Branch-wise: staff who also work for this branch hear about it too.
  if (branchid) Object.assign(query, (await branchWiseOn(adminid)) ? { $or: [{ branchid }, { branchids: branchid }] } : { branchid });
  const staffList: any[] = await StaffAccount.find(query).select("_id").lean();
  for (const s of staffList) {
    if (exclude.has(String(s._id))) continue;
    await pushNotification({ adminid, branchid, targettype: "staff", targetid: s._id, ...payload });
  }
};

// Notify everyone concerned about an order lifecycle event (edited, confirmed,
// dispatched, delivered, cancelled …). Mirrors the create-order notification
// rules: actor ≠ admin → tell admin; always tell the assigned salesman (order's
// salesmenid, else the party's linked salesman) and the party — skipping
// whoever performed the action themselves. Best-effort, never throws.
const notifyOrderEvent = async (doc: any, context: any, event: string, input?: any) => {
  try {
    if (!doc) return;
    const user = context?.user;
    // input carries createdby_name/type from the admin panel forms — used as a
    // fallback so the actor label stays correct even if the JWT has expired.
    const actor = await resolveCreatedBy(user, input || {});
    // Unidentifiable actor (expired/missing token, no input fallback):
    // resolveCreatedBy defaults to "admin", which would wrongly skip the admin
    // notification. Treat as unknown instead so the admin still gets notified.
    if (!user && !input?.createdby_type && !input?.createdby_name) {
      actor.createdby_type = "unknown";
      if (actor.createdby_name === "N/A") actor.createdby_name = "Unknown user";
    }
    const actorLabel = `${actor.createdby_name} (${actor.createdby_type})`;
    const orderNo = `SO-${doc.billnumber || ""}`;
    const partyName = doc.partyacc?.name || doc.partyacc?.accountname || "Party";
    const amount = Number(doc.totalamount || 0).toFixed(2);
    const adminid = doc.adminid?._id || doc.adminid;
    const branchid = doc.branchid?._id || doc.branchid;

    if (actor.createdby_type !== "admin") {
      await pushNotification({
        adminid, branchid,
        targettype: "admin",
        ntype: "order",
        title: `Order ${orderNo} ${event}`,
        message: `${partyName} • ₹${amount} • by ${actorLabel}`,
        webpath: "/salesorder",
        docmodel: "SalesOrder",
        docid: doc._id,
      });
    }

    let salesmanId: any = doc.salesmenid?._id || doc.salesmenid;
    if (!salesmanId) {
      const partyRefId = doc.partyacc?._id || doc.partyacc;
      if (partyRefId) {
        const acc: any = await Account.findById(partyRefId).select("salesmanid").lean();
        salesmanId = acc?.salesmanid || null;
      }
    }
    if (salesmanId && String(salesmanId) !== String(user?.id || "")) {
      await pushNotification({
        adminid, branchid,
        targettype: "staff",
        targetid: salesmanId,
        ntype: "order",
        title: `Order ${orderNo} ${event}`,
        message: `${partyName} • ₹${amount} • by ${actorLabel}`,
        appscreen: "Orders",
        docmodel: "SalesOrder",
        docid: doc._id,
      });
    }

    // Assigned delivery boy — hears about events on orders he delivers.
    const deliveryBoyId = doc.deliveryboyid?._id || doc.deliveryboyid;
    if (
      deliveryBoyId &&
      String(deliveryBoyId) !== String(user?.id || "") &&
      String(deliveryBoyId) !== String(salesmanId || "")
    ) {
      await pushNotification({
        adminid, branchid,
        targettype: "staff",
        targetid: deliveryBoyId,
        ntype: "order",
        title: `Order ${orderNo} ${event} — ${partyName}`,
        message: `₹${amount} • by ${actorLabel}`,
        appscreen: "Orders",
        docmodel: "SalesOrder",
        docid: doc._id,
      });
    }

    // Staff creator (staff/deliveryboy app users) — hears about lifecycle
    // changes to orders they punched, same as a salesman does.
    const creatorId = doc.createdby_id;
    const creatorType = String(doc.createdby_type || "").toLowerCase();
    if (
      creatorId &&
      ["staff", "salesman", "deliveryboy"].includes(creatorType) &&
      String(creatorId) !== String(user?.id || "") &&
      String(creatorId) !== String(salesmanId || "") &&
      String(creatorId) !== String(deliveryBoyId || "")
    ) {
      await pushNotification({
        adminid, branchid,
        targettype: "staff",
        targetid: creatorId,
        ntype: "order",
        title: `Order ${orderNo} ${event}`,
        message: `${partyName} • ₹${amount} • by ${actorLabel}`,
        appscreen: "Orders",
        docmodel: "SalesOrder",
        docid: doc._id,
      });
    }

    // Branch-wide "staff" role — same visibility admin has, since plain
    // staff aren't assignable to orders the way salesman/deliveryboy are.
    await notifyBranchStaff(
      adminid, branchid,
      [user?.id, salesmanId, deliveryBoyId, creatorId],
      {
        ntype: "order",
        title: `Order ${orderNo} ${event}`,
        message: `${partyName} • ₹${amount} • by ${actorLabel}`,
        appscreen: "Orders",
        docmodel: "SalesOrder",
        docid: doc._id,
      }
    );

    const partyId = doc.partyacc?._id || doc.partyacc;
    if (partyId && String(partyId) !== String(user?.id || "")) {
      await pushNotification({
        adminid, branchid,
        targettype: "party",
        targetid: partyId,
        ntype: "order",
        title: `Your order ${orderNo} ${event}`,
        message: `₹${amount} • by ${actorLabel}`,
        appscreen: "Orders",
        docmodel: "SalesOrder",
        docid: doc._id,
      });
    }

    // Channel downline: the parent (upline) party also hears about its child
    // party's order events — mirrors the "Parties Orders" visibility.
    if (partyId) {
      const accDoc: any = await Account.findById(partyId).select("assignaccountid").lean();
      const parentId = accDoc?.assignaccountid;
      if (parentId && String(parentId) !== String(user?.id || "")) {
        await pushNotification({
          adminid, branchid,
          targettype: "party",
          targetid: parentId,
          ntype: "order",
          title: `Order ${orderNo} ${event} — ${partyName}`,
          message: `₹${amount} • by ${actorLabel}`,
          appscreen: "Orders",
          docmodel: "SalesOrder",
          docid: doc._id,
        });
      }
    }
  } catch (e) { /* notifications are best-effort */ }
};

// Recursively collect all party ids under a root party (assignaccountid chain).
// Used for channel downline: a wholesaler can see its retailers' orders, etc.
const getDownlinePartyIds = async (rootId: any): Promise<string[]> => {
  const out: string[] = [];
  let frontier = [String(rootId)];
  // Guard against cycles / runaway depth.
  for (let depth = 0; depth < 6 && frontier.length; depth++) {
    const children = await Account.find({ assignaccountid: { $in: frontier }, status: true })
      .select("_id")
      .lean();
    const ids = children.map((c: any) => c._id.toString()).filter((id) => !out.includes(id));
    if (!ids.length) break;
    out.push(...ids);
    frontier = ids;
  }
  return out;
};
import { ChargeRule } from "../../../models/chargerule";
import { AdminSettings } from "../../../models/adminsettings";
import { assertSalesStockAvailable, InsufficientStockError } from "../../../utils/stockguard";
import { partyStockEnabled, sellerPartyOf } from "../../../utils/partystock";

/**
 * Business Settings -> "Restrict quantity by stock": a customer (party) order
 * — from the app or the website — may not ask for more than the branch has on
 * hand. The app and the website already stop the cart at the stock; this is
 * the lock behind them, so an old app version or a stale cart can't get past
 * it. Salesman / staff / admin orders are not affected, as the setting says.
 */
const assertPartyOrderWithinStock = async (opts: {
  isParty: boolean;
  adminid: any;
  branchid: any;
  productservice: any[] | undefined;
  /** The ordering party — a sub-party buys from its parent, not the company. */
  partyacc?: any;
}) => {
  if (!opts.isParty || !opts.adminid || !Array.isArray(opts.productservice)) return;
  const settings: any = await AdminSettings.getOrCreateForAdmin(opts.adminid);
  if (settings?.restrictQuantityByStock === false) return;
  // Party stock on: a sub-party's goods come from its parent party, whose
  // stock is checked when the parent converts the order — not the company's.
  if (opts.partyacc && (await partyStockEnabled(opts.adminid)) && (await sellerPartyOf(opts.partyacc))) return;
  try {
    await assertSalesStockAvailable({ branchid: opts.branchid, productservice: opts.productservice });
  } catch (err: any) {
    if (err instanceof InsufficientStockError) {
      const lines = err.shortfalls.map(
        (s) =>
          `${s.productname}${s.variantname ? ` (${s.variantname})` : ""}: only ${s.available} in stock, ${s.required} ordered`
      );
      throw new Error(`Not enough stock — ${lines.join("; ")}. Please reduce the quantity and try again.`);
    }
    throw err;
  }
};
import { getInvoiceOutstanding, getPartyStatementConcession, getPartyTotalDue } from "../../../utils/allocation";

// Party's Previous / Current Balance for a CONVERTED order — the same figures
// the admin panel prints on the Sales Invoice (Business Settings → Invoice
// Print → "Party Previous / Current balance"). Null when the order isn't an
// invoice yet or the setting is off, so the app/website simply hide the rows.
// Memoised on the parent so asking for both fields costs one computation.
const orderPartyBalance = (parent: any): Promise<{ previous: number; current: number } | null> => {
  if (parent.__partyBal) return parent.__partyBal;
  parent.__partyBal = (async () => {
    try {
      if (!parent?.isConverted) return null;
      const adminid = adminIdOf(parent.adminid);
      const st: any = await AdminSettings.findOne({ adminid }).select("printShowPartyBalance").lean();
      if (st?.printShowPartyBalance !== true) return null;
      const inv: any = await SalesInvoice.findOne({ sourceorderid: parent.id, status: true })
        .select("_id partyacc totalamount")
        .lean();
      if (!inv) return null;
      // Same basis as the printed invoice: the due, plus the concession step
      // the Party Statement makes, so the app and the website agree with the bill.
      const [due, concession] = await Promise.all([
        getPartyTotalDue({
          partyid: inv.partyacc,
          invoicemodel: "SalesInvoice",
          excludeInvoiceId: inv._id,
          signed: true,
        }),
        getPartyStatementConcession({ partyid: inv.partyacc }),
      ]);
      const previous = parseFloat((due + concession).toFixed(2));
      const current = parseFloat((previous + Number(inv.totalamount || 0)).toFixed(2));
      return { previous, current };
    } catch (e) {
      return null;
    }
  })();
  return parent.__partyBal;
};

// Evaluate the admin's active charge rules (Amazon/Flipkart-style) against an
// incoming order and return the auto-charge lines + their grand total. Used by
// addSalesOrder so app AND website orders pick up delivery/handling/COD fees
// automatically, with no client-side logic.
const computeAutoCharges = async (input: any, creatorType: string, cartBase?: number) => {
  const result = { lines: [] as any[], total: 0 };
  if (input.ordersource === "marketplace") return result; // the marketplace file already carries its charges
  try {
    const rules = await ChargeRule.find({ adminid: input.adminid, status: true, active: true })
      .sort({ priority: 1, createdAt: 1 })
      .lean();
    if (!rules.length) return result;

    // Order base used for thresholds = product subtotal (pre-charges).
    const base = cartBase ?? Number(input.subtotal ?? input.totalamount ?? 0);
    const paymentType = String(input.paymenttype || "").toLowerCase();

    let deliveryMode = "salesman";
    try {
      const settings = await AdminSettings.getOrCreateForAdmin(input.adminid);
      deliveryMode = settings?.deliveryMode || "salesman";
    } catch (e) { /* default salesman */ }

    for (const rule of rules) {
      const creators: string[] = rule.applyToCreatorTypes || [];
      if (creators.length && !creators.includes(creatorType)) continue;

      const pays: string[] = (rule.paymentTypes || []).map((p: string) => p.toLowerCase());
      if (pays.length && !pays.includes(paymentType)) continue;

      if (rule.onlyWhenDeliveryBoy && deliveryMode !== "deliveryboy") continue;

      if (Number(rule.minOrderValue || 0) > 0 && base < Number(rule.minOrderValue)) continue;
      if (Number(rule.freeAboveValue || 0) > 0 && base >= Number(rule.freeAboveValue)) continue;

      const amount = rule.chargeType === "percent"
        ? +(base * Number(rule.value || 0) / 100).toFixed(2)
        : Number(rule.value || 0);
      if (amount <= 0) continue;

      const gstpercent = Number(rule.gstpercent || 0);
      const gstamount = +(amount * gstpercent / 100).toFixed(2);
      const totalamount = +(amount + gstamount).toFixed(2);

      result.lines.push({
        ledgerid: rule.ledgerid || undefined,
        ledgername: rule.name,
        amount,
        gstpercent,
        gstamount,
        totalamount,
        remarks: "Auto-applied charge",
      });
      result.total += totalamount;
    }
  } catch (e) { /* charge engine is best-effort; never block an order */ }
  result.total = +result.total.toFixed(2);
  return result;
};

// Canonical lifecycle status for an order. Falls back to deriving from the
// legacy fields for older records that have no explicit orderStatus.
const deriveOrderStatus = (o: any): string => {
  if (o?.orderStatus) return o.orderStatus;
  if (o?.cancelStatus === "cancelled") return "cancelled";
  if (o?.deliveryStatus === "delivered") return "delivered";
  if (o?.deliveryStatus === "dispatched") return "dispatched";
  if (o?.isConverted) return "confirmed";
  return "pending";
};

// Keep the linked Sales Invoice (if any) in sync with the order's fulfilment,
// so the order stays the single source of truth and every view agrees.
const syncInvoiceFromOrder = async (orderId: any, patch: any) => {
  try {
    await SalesInvoice.updateMany({ sourceorderid: orderId }, { $set: patch });
  } catch (e) { /* invoice sync is best-effort */ }
};

// ✅ Helper to convert populated Mongoose docs to simple ref objects
// Only name-type fields fall back to doc.name; numeric fields (latitude/longitude)
// must not, or GraphQL throws "Float cannot represent non numeric value".
const NAME_KEYS = new Set(["name", "accountname", "ledgername", "unitname"]);
const toSimpleRef = (doc: any, keys: string[] = ["name"]) => {
  if (!doc) return null;
  const ref: any = { id: doc._id?.toString() };
  keys.forEach(key => {
    const v = doc[key];
    if (v !== undefined && v !== null) ref[key] = v;
    else ref[key] = NAME_KEYS.has(key) ? (doc.name ?? null) : null;
  });
  return ref;
};

// ✅ Fields to populate
const populateFields: any[] = [
  "salesmenid",
  // Populate the party AND its channel so the app can show the party's
  // channel type (End User / Retailer / Wholesaler) on orders.
  { path: "partyacc", populate: { path: "channel", select: "channelName" } },
  "productservice.productserviceid",
  "productservice.salesunitid",
  "productservice.salesaccountid",
  "productservice.purchaseaccountid",
  "productservice.serviceaccountid",
  "othercharges.ledgerid",
];

// Listing variant: the same paths, but each populated doc carries ONLY the
// fields formatOrder copies out (toSimpleRef key lists + `name`, its fallback,
// + the party's channelName). Used solely by getSalesOrders — the full
// party / product / ledger / unit documents were being loaded for every line
// of every order and then thrown away by formatOrder.
export const listPopulateFields: any[] = [
  { path: "salesmenid", select: "name" },
  {
    path: "partyacc",
    select: "name accountname mobile address city state latitude longitude gstnumber channel",
    populate: { path: "channel", select: "channelName" },
  },
  { path: "productservice.productserviceid", select: "name imageurl productvariants._id productvariants.name" },
  { path: "productservice.salesunitid", select: "name unitname" },
  { path: "productservice.salesaccountid", select: "name ledgername" },
  { path: "productservice.purchaseaccountid", select: "name ledgername" },
  { path: "productservice.serviceaccountid", select: "name ledgername" },
  { path: "othercharges.ledgerid", select: "name ledgername" },
];

// Current order as the API returns it (for CONFLICT errors).
const loadOrder = async (id: any) => {
  const order = await SalesOrder.findById(id).populate(populateFields).lean();
  return order ? formatOrder(order) : null;
};

// ✅ Format order function
export const formatOrder = (order: any) => ({
  ...order,
  id: order._id.toString(),
  salesmenid: toSimpleRef(order.salesmenid, ["name"]),
  partyacc: (() => {
    const ref = toSimpleRef(order.partyacc, ["accountname", "mobile", "address", "city", "state", "latitude", "longitude", "gstnumber"]);
    const ch = order.partyacc?.channel;
    if (ref && ch && typeof ch === "object") {
      ref.channelName = ch.channelName ?? null;
    }
    return ref;
  })(),
  createdby_id: order.createdby_id,
  createdby_name: order.createdby_name,
  createdby_type: order.createdby_type,
  isConverted: order.isConverted,
  orderStatus: deriveOrderStatus(order),

  othercharges: order.othercharges?.map((oc: any) => ({
    ...oc,
    ledgerid: toSimpleRef(oc.ledgerid, ["ledgername"])
  })) ?? [],

  productservice: order.productservice?.map((ps: any) => {
    const variant = ps.productserviceid?.productvariants?.find(
      (v: any) => String(v._id) === String(ps.variantid)
    );

    return {
      ...ps,
      productserviceid: toSimpleRef(ps.productserviceid, ["name", "imageurl"]),
      variantid: variant ? { id: variant._id.toString(), name: variant.name } : null,
      salesunitid: toSimpleRef(ps.salesunitid, ["unitname"]),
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


/**
 * Business Settings → "Company sees direct-party orders only" (with Party
 * manages downline on): ids of the sub-parties (any party that has a parent
 * party) whose orders the back office must NOT see. Empty list = no
 * restriction, which is the default for every business.
 */
const hiddenDownlinePartyIds = async (adminid: any, user: any): Promise<any[]> => {
  if (!adminid || !user) return [];
  const t = String(user.type || "").toLowerCase();
  if (t === "staff") {
    const st: any = await StaffAccount.findById(user.id).select("role").lean();
    // Salesmen and delivery boys keep their own scoping.
    if (st?.role === "salesman" || st?.role === "deliveryboy") return [];
  } else if (t !== "admin" && t !== "branch") {
    return [];
  }
  const set: any = await AdminSettings.findOne({ adminid })
    .select("partyManagesDownline directPartyOrdersOnly").lean();
  if (!set?.partyManagesDownline || !set?.directPartyOrdersOnly) return [];
  const subs = await Account.find({ admin: adminid, assignaccountid: { $nin: [null, undefined] } })
    .select("_id").lean();
  return subs.map((a: any) => a._id);
};

// ---- Server-paged list: each expression rebuilds the text a list column shows ----

/** Non-empty parts joined with a separator, like [..].filter(Boolean).join(sep). */
const joinNonEmpty = (parts: any[], sep: string) => ({
  $let: {
    vars: { p: { $filter: { input: parts, as: "x", cond: { $ne: ["$$x", ""] } } } },
    in: {
      $reduce: {
        input: "$$p",
        initialValue: "",
        in: { $cond: [{ $eq: ["$$value", ""] }, "$$this", { $concat: ["$$value", sep, "$$this"] }] },
      },
    },
  },
});

/** Party label as partyLabel() builds it from the list's partyacc (name - mobile - city). */
const orderPartyLabelExpr = joinNonEmpty(
  [{ $trim: { input: asText("$name") } }, { $trim: { input: asText("$mobile") } }, { $trim: { input: asText("$city") } }],
  " - "
);

/** Order ids whose party cell contains the term ("N/A" covers orders with no party). */
async function orderPartyClause(term: string, adminid?: any): Promise<any> {
  const scope: any = { ...textMatch(orderPartyLabelExpr, term) };
  if (adminid) scope.admin = adminid;
  const or: any[] = [{ partyacc: { $in: await Account.find(scope).distinct("_id") } }];
  if (adminid && "n/a".includes(term.toLowerCase())) {
    const known = await Account.find({ admin: adminid }).distinct("_id");
    const blank = await Account.find({ admin: adminid, $expr: { $eq: [orderPartyLabelExpr, ""] } }).distinct("_id");
    or.push({ partyacc: { $nin: known } }, { partyacc: { $in: blank } });
  }
  return or.length === 1 ? or[0] : { $or: or };
}

/** formatDateDMY on a text date: DD-MM-YYYY kept, YYYY-MM-DD flipped, empty shows "-". */
const dmyCellExpr = (field: string) => ({
  $let: {
    vars: { s: { $trim: { input: asText(field) } } },
    in: {
      $switch: {
        branches: [
          { case: { $eq: ["$$s", ""] }, then: "-" },
          { case: { $regexMatch: { input: "$$s", regex: "^\\d{2}-\\d{2}-\\d{4}" } }, then: { $substrCP: ["$$s", 0, 10] } },
        ],
        default: dmyFromText(field),
      },
    },
  },
});

/** "Ordered By" cell: "Name (Role)", the role alone when the name is an email, else "—". */
const orderedByExpr = {
  $let: {
    vars: { n: asText("$createdby_name"), t: asText("$createdby_type") },
    in: {
      $cond: [
        { $and: [{ $ne: ["$$n", ""] }, { $eq: [{ $indexOfCP: ["$$n", "@"] }, -1] }] },
        { $cond: [{ $ne: ["$$t", ""] }, { $concat: ["$$n", " (", "$$t", ")"] }, "$$n"] },
        { $cond: [{ $ne: ["$$t", ""] }, "$$t", "—"] },
      ],
    },
  },
};

/** Same status deriveOrderStatus returns, shown on the status dropdown. */
const orderStatusExpr = {
  $switch: {
    branches: [
      { case: { $ne: [{ $ifNull: ["$orderStatus", ""] }, ""] }, then: { $toString: "$orderStatus" } },
      { case: { $eq: ["$cancelStatus", "cancelled"] }, then: "cancelled" },
      { case: { $eq: ["$deliveryStatus", "delivered"] }, then: "delivered" },
      { case: { $eq: ["$deliveryStatus", "dispatched"] }, then: "dispatched" },
      { case: { $eq: ["$isConverted", true] }, then: "confirmed" },
    ],
    default: "pending",
  },
};

/** Filter clause for one list column, matched against the text the column shows. */
async function orderColumnClause(key: string, term: string, adminid?: any): Promise<any | null> {
  switch (key) {
    case "paymenttype":
      return textMatch(asText("$paymenttype"), term);
    case "partyacc":
      return orderPartyClause(term, adminid);
    case "totalitem":
      return textMatch({ $toString: { $size: { $ifNull: ["$productservice", []] } } }, term);
    case "totalqty":
      return textMatch({ $toString: { $sum: { $ifNull: ["$productservice.qty", []] } } }, term);
    case "billdate":
      return textMatch(dmyCellExpr("$billdate"), term);
    case "billtype_billnumber":
      return textMatch({ $concat: ["SO-", asText("$billnumber")] }, term);
    case "totalamount":
      return textMatch(asText("$totalamount"), term);
    case "orderedByDisplay":
      return textMatch(orderedByExpr, term);
    case "orderStatusCell":
      return textMatch(orderStatusExpr, term);
    case "activeStatus":
      return textMatch({ $cond: ["$status", "Active", "Inactive"] }, term);
    default:
      return null;
  }
}

const ORDER_COLUMN_KEYS = [
  "paymenttype", "partyacc", "totalitem", "totalqty", "billdate",
  "billtype_billnumber", "totalamount", "orderedByDisplay", "orderStatusCell", "activeStatus",
];

/** Role, delivery and party filters shared by the sales order lists (moved out of getSalesOrders unchanged). */
export async function buildOrderQuery(filter: any, context: any): Promise<any> {
  const query: any = { status: true };
  const { user } = context;

  // In order-only mode every confirmed order is converted behind the
  // scenes, so the default "hide converted" filter would empty the list the
  // admin actually works in. Keep them visible there — the invoice is an
  // internal document, the order is the record they manage.
  const orderOnly = await isSalesOrderOnlyMode(
    filter.adminid || user?.adminid || (user?.type === "admin" ? user?.id : null)
  );

  // includeConverted: true → show all orders (pending + confirmed) for mobile app order history
  // otherwise default to showing only non-converted orders (admin sales order list)
  if (filter.isConverted !== undefined) {
    query.isConverted = filter.isConverted;
  } else if (!filter.includeConverted && !orderOnly) {
    query.isConverted = false;
  }

  // ✅ Role-based filtering
  if (user?.type === 'branch') {
    query.$or = [
      { createdby_type: 'branch', createdby_id: user?.id },
      { branchid: user?.branch_id || user?.id }
    ];
  } else if (user?.type === 'staff') {
    // Delivery boys see orders by delivery assignment, not by who created them.
    const staff = await StaffAccount.findById(user.id).select('role').lean() as any;
    if (staff?.role === 'salesman') {
      // Salesman sees: own orders + orders assigned to them + orders of
      // THEIR parties (covers admin-punched orders for a party the
      // salesman manages — with or without salesmenid set on the order).
      const myParties = await Account.find({ salesmanid: user.id, status: true })
        .select('_id').lean();
      const partyIds = myParties.map((p: any) => p._id);
      query.$or = [
        { createdby_id: user.id },
        { salesmenid: user.id },
        ...(partyIds.length ? [{ partyacc: { $in: partyIds } }] : []),
      ];
    } else if (staff?.role !== 'deliveryboy') {
      // Plain staff: strictly own-created orders only (never other
      // staff members' or salesmen's orders).
      query.createdby_id = user?.id;
    }
  }

  // ── Delivery filters ──────────────────────────────────────────────
  if (filter.deliveryboyid) query.deliveryboyid = filter.deliveryboyid;
  if (filter.deliveryStatus) query.deliveryStatus = filter.deliveryStatus;
  if (filter.unassignedDelivery) {
    // Available pool: end-user (party/website) orders not yet picked up.
    query.deliveryboyid = { $in: [null, undefined] };
    query.createdby_type = 'party';
    query.cancelStatus = { $ne: 'cancelled' };
    if (query.deliveryStatus === undefined) query.deliveryStatus = { $ne: 'delivered' };
  }

  if (filter.branchid) query.branchid = filter.branchid;
  if (filter.adminid) query.adminid = filter.adminid;
  // Skip when role-based $or scoping already covers the salesman —
  // ANDing salesmenid on top would hide their parties' admin-punched orders.
  // When only the explicit filter is present (e.g. the app's access token
  // expired so context.user is null), expand it the same way the role-based
  // scoping does: own orders + assigned orders + orders of their parties.
  if (filter.salesmenid && !query.$or) {
    const myParties = await Account.find({ salesmanid: filter.salesmenid, status: true })
      .select('_id').lean();
    const partyIds = myParties.map((p: any) => p._id);
    query.$or = [
      { createdby_id: filter.salesmenid },
      { salesmenid: filter.salesmenid },
      ...(partyIds.length ? [{ partyacc: { $in: partyIds } }] : []),
    ];
  }
  if (filter.routeid) query.routeid = filter.routeid;
  if (filter.ordersource) query.ordersource = filter.ordersource;
  if (filter.paymenttype) query.paymenttype = filter.paymenttype;
  if (filter.taxorsupplytype) query.taxorsupplytype = filter.taxorsupplytype;
  if (filter.billtype) query.billtype = filter.billtype;
  if (filter.ordertype) query.ordertype = filter.ordertype;
  // An explicit party / salesman filter (a View page) asks for exactly those orders.
  if (!filter.partyacc && !filter.salesmenid) {
    const hidden = await hiddenDownlinePartyIds(
      filter.adminid || user?.adminid || (user?.type === "admin" ? user?.id : null), user,
    );
    if (hidden.length) query.partyacc = { $nin: hidden };
  }
  if (filter.partyacc) {
    if (filter.includeDownline) {
      // Party login with downline management on: show own + sub-party orders.
      const downline = await getDownlinePartyIds(filter.partyacc);
      query.partyacc = { $in: [filter.partyacc, ...downline] };
    } else {
      query.partyacc = filter.partyacc;
    }
  }

  if (filter.billdateFrom || filter.billdateTo) {
    query.billdate = {};
    if (filter.billdateFrom) query.billdate.$gte = filter.billdateFrom;
    if (filter.billdateTo) query.billdate.$lte = filter.billdateTo;
  }
  return query;
}

// ✅ GraphQL resolvers
// Saved order for an offline retry, looked up in the caller's own business.
const findOrderByRequest = async (adminid: string, requestId: string) => {
  const doc: any = await SalesOrder.findOne({ adminid, clientRequestId: requestId }).populate(populateFields).lean();
  return doc ? formatOrder(doc) : null;
};

async function addSalesOrderNow(_: any, { input }: any, context: any) {
      try {
        // ✅ Extract user info from context and populate createdby fields
        // (staff → real role salesman/staff/deliveryboy + name; party → account name)
        const { user } = context;
        const createdbyData = await resolveCreatedBy(user, input);

        // Phone orders only when the business has the switch on.
        if (input.ordersource === "phone") {
          const set: any = await AdminSettings.findOne({ adminid: input.adminid }).select("salesmanPhoneOrder").lean();
          if (set?.salesmanPhoneOrder !== true) throw new TenantError("Telephonic orders are switched off for this business.", "FORBIDDEN");
        }

        // Customer orders can't go past the stock on hand (flag-gated).
        await assertPartyOrderWithinStock({
          isParty: createdbyData.createdby_type === "party",
          adminid: input.adminid,
          branchid: input.branchid,
          productservice: input.productservice,
          partyacc: input.partyacc,
        });

        // Order-level discount from the apps: a party can never set one; a
        // salesman only when Business Settings → "Salesman can give order
        // discount" is on. Never more than the order's taxable value.
        const invDisc = Number(input.invoicediscount) || 0;
        if (invDisc < 0) throw new Error("Discount cannot be negative.");
        if (invDisc > 0 && (input.ordersource === "app" || createdbyData.createdby_type === "party")) {
          if (createdbyData.createdby_type === "party") throw new Error("Discount cannot be applied to this order.");
          const st: any = await AdminSettings.findOne({ adminid: input.adminid }).select("salesmanOrderDiscountEnabled").lean();
          if (!st?.salesmanOrderDiscountEnabled) throw new Error("Order discount is not enabled for salesmen.");
          if (input.invoicediscounttype === "percent" && invDisc > 100) throw new Error("Discount cannot be more than 100%.");
          const taxable = (input.productservice || []).reduce(
            (sum: number, it: any) => sum + (Number(it.rate) - Number(it.discount || 0)) * Number(it.qty || 0), 0);
          if (input.invoicediscounttype !== "percent" && invDisc > taxable + 0.01) {
            throw new Error("Discount cannot be more than the order value.");
          }
        }

        // Auto-apply the admin's dynamic charge rules (delivery/handling/COD,
        // etc.). App and website orders carry no charges of their own, so the
        // engine adds them here based on the configured rules.
        // A cart split by branch is charged once, on its first order, from the whole cart.
        const split = context?.splitCharges;
        const auto = split?.skip ? { lines: [] as any[], total: 0 } : await computeAutoCharges(input, createdbyData.createdby_type, split?.base);
        const mergedCharges = [ ...(input.othercharges || []), ...auto.lines ];
        const finalTotal = +(Number(input.totalamount || 0) + auto.total).toFixed(2);

        // Lock the agreed total at order time. Snapshot of the total the
        // customer agreed to (incl. auto charges); never recomputed later.
        const lockedData = {
          othercharges: mergedCharges,
          totalamount: finalTotal,
          lockedTotal: input.lockedTotal ?? finalTotal,
        };

        console.log("=== Sales Order Create ===");
        console.log("User from context:", user);
        console.log("CreatedbyData:", createdbyData);

        // billnumber is ALWAYS generated server-side (pre-save hook) so numbers
        // stay unique across the app, admin panel and POS. Client-computed
        // numbers (from a possibly stale list) caused duplicates like SO-000001.
        // Only a registered offline device's own series number is kept.
        const deviceNo = takeDeviceNumber("salesorder", input);
        delete input.billnumber;

        // Bill lines category-wise, then A-Z — whatever order the cart had.
        if (Array.isArray(input.productservice)) input.productservice = await sortLinesByCategory(input.productservice);

        const created = await SalesOrder.create({ ...input, ...createdbyData, ...lockedData });
        await raiseDeviceSeq(input.adminid, deviceNo);

        console.log("Created Sales Order:", {
          id: created._id,
          createdby_id: created.createdby_id,
          createdby_name: created.createdby_name,
          createdby_type: created.createdby_type
        });

        const doc: any = await SalesOrder.findById(created._id)
          .populate(populateFields)
          .lean();

        // ── Notifications ──────────────────────────────────────────
        // Non-admin punched (salesman/staff/deliveryboy/party) → tell admin.
        // Back-office punched (admin/branch/staff) → tell the assigned
        // salesman + the party (app).
        // Not awaited: the saved order goes back to the user at once.
        void (async () => { try {
          const orderNo = `SO-${doc?.billnumber || ""}`;
          const partyName = doc?.partyacc?.name || doc?.partyacc?.accountname || "Party";
          const amount = Number(doc?.totalamount || 0).toFixed(2);
          const puncherType = createdbyData.createdby_type;
          const puncherLabel = `${createdbyData.createdby_name} (${puncherType})`;
          const isBackOffice = ["admin", "branch", "staff"].includes(puncherType);

          if (puncherType !== "admin") {
            await pushNotification({
              adminid: input.adminid,
              branchid: input.branchid,
              targettype: "admin",
              ntype: "order",
              title: `New order ${orderNo} punched`,
              message: `${partyName} • ₹${amount} • by ${puncherLabel}`,
              webpath: "/salesorder",
              docmodel: "SalesOrder",
              docid: created._id,
            });
          }

          // Branch-wide "staff" role — same live visibility admin gets, since
          // plain staff have no order-assignment field of their own.
          await notifyBranchStaff(
            input.adminid, input.branchid,
            [createdbyData.createdby_id],
            {
              ntype: "order",
              title: `New order ${orderNo} punched`,
              message: `${partyName} • ₹${amount} • by ${puncherLabel}`,
              appscreen: "Orders",
              docmodel: "SalesOrder",
              docid: created._id,
            }
          );

          if (isBackOffice) {
            // Assigned salesman: from the order itself, else the party's
            // linked salesman (accounts.salesmanid).
            let salesmanId: any = doc?.salesmenid?._id || doc?.salesmenid || input.salesmenid;
            if (!salesmanId) {
              const partyRefId = doc?.partyacc?._id || doc?.partyacc || input.partyacc;
              if (partyRefId) {
                const acc: any = await Account.findById(partyRefId).select("salesmanid").lean();
                salesmanId = acc?.salesmanid || null;
              }
            }
            if (salesmanId && String(salesmanId) !== String(createdbyData.createdby_id)) {
              await pushNotification({
                adminid: input.adminid,
                branchid: input.branchid,
                targettype: "staff",
                targetid: salesmanId,
                ntype: "order",
                title: `New order ${orderNo} for ${partyName}`,
                message: `₹${amount} • punched by ${puncherLabel}`,
                appscreen: "Orders",
                docmodel: "SalesOrder",
                docid: created._id,
              });
            }
            const partyId = doc?.partyacc?._id || doc?.partyacc || input.partyacc;
            if (partyId) {
              await pushNotification({
                adminid: input.adminid,
                branchid: input.branchid,
                targettype: "party",
                targetid: partyId,
                ntype: "order",
                title: `Order ${orderNo} placed for you`,
                message: `₹${amount} • by ${puncherLabel}`,
                appscreen: "Orders",
                docmodel: "SalesOrder",
                docid: created._id,
              });
            }
          }

          // Channel downline (party hierarchy via assignaccountid):
          // • parent (upline) party hears about its child party's new order;
          // • a parent punching for a child also notifies the child.
          const orderPartyId = doc?.partyacc?._id || doc?.partyacc || input.partyacc;
          if (orderPartyId) {
            const accDoc: any = await Account.findById(orderPartyId).select("assignaccountid").lean();
            const parentId = accDoc?.assignaccountid;
            if (parentId && String(parentId) !== String(createdbyData.createdby_id || "")) {
              await pushNotification({
                adminid: input.adminid,
                branchid: input.branchid,
                targettype: "party",
                targetid: parentId,
                ntype: "order",
                title: `New order ${orderNo} for ${partyName}`,
                message: `₹${amount} • by ${puncherLabel}`,
                appscreen: "Orders",
                docmodel: "SalesOrder",
                docid: created._id,
              });
            }
            if (
              puncherType === "party" &&
              String(createdbyData.createdby_id || "") !== String(orderPartyId)
            ) {
              await pushNotification({
                adminid: input.adminid,
                branchid: input.branchid,
                targettype: "party",
                targetid: orderPartyId,
                ntype: "order",
                title: `Order ${orderNo} placed for you`,
                message: `₹${amount} • by ${puncherLabel}`,
                appscreen: "Orders",
                docmodel: "SalesOrder",
                docid: created._id,
              });
            }
          }
        } catch (e) { /* notifications are best-effort */ } })();

        return formatOrder(doc);
      } catch (error: any) {
        console.error("=== ERROR Creating Sales Order ===");
        console.error("Error message:", error.message);
        console.error("Full error:", error);
        throw error;
      }
    }

export const salesOrderResolvers = {
  Query: {
    getSalesOrders: async (_: any, { filter = {} }: { filter?: any }, context: any) => {
      const query = await buildOrderQuery(filter, context);

      const orders = await SalesOrder.find(query).sort({ createdAt: 1, _id: 1 })
        .populate(listPopulateFields)
        .lean();

      return orders.map(formatOrder);
    },

    getSalesOrdersPage: async (
      _: any,
      { filter = {}, page = 1, pageSize = 10, search = "", columnFilters = [] }: { filter?: any; page?: number; pageSize?: number; search?: string; columnFilters?: any[] },
      context: any
    ) => {
      const clauses: any[] = [await buildOrderQuery(filter, context)];

      const term = String(search || "").trim();
      if (term) {
        const any: any[] = [];
        for (const key of ORDER_COLUMN_KEYS) {
          const clause = await orderColumnClause(key, term, filter.adminid);
          if (clause) any.push(clause);
        }
        clauses.push({ $or: any });
      }
      for (const f of activeFilters(columnFilters)) {
        const clause = await orderColumnClause(f.key, f.value, filter.adminid);
        if (clause) clauses.push(clause);
      }

      const query = { $and: clauses };
      const { skip, limit } = pageWindow(page, pageSize);
      const [total, rows] = await Promise.all([
        SalesOrder.countDocuments(query),
        SalesOrder.find(query)
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(limit)
          .populate(listPopulateFields)
          .lean(),
      ]);
      return { items: rows.map(formatOrder), total };
    },

    getDeletedSalesOrders: async (_: any, { filter = {} }: { filter?: any }, context: any) => {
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

      const orders = await SalesOrder.find(query).sort({ createdAt: 1, _id: 1 })
        .populate(populateFields)
        .lean();

      return orders.map(formatOrder);
    },

    getSalesOrderById: async (_: any, { id }: { id: string }) => {
      const order = await SalesOrder.findById(id)
        .populate(populateFields)
        .lean();
      return order ? formatOrder(order) : null;
    },
  },

  Mutation: {
    salesOrderPrintLink: async (_: any, { id }: any, context: any) => {
      const scope: any = await resolveTenant(context, { backofficeOnly: true });
      const o: any = await SalesOrder.findOne({ _id: id, adminid: scope.adminid }).select("branchid").lean();
      const mine = !scope.branchid || [scope.branchid, ...(scope.branchids || [])].some((b: any) => String(b) === String(o?.branchid));
      if (!o || !mine) throw new TenantError("Order not found.", "BAD_USER_INPUT");
      return `/graphql/print/salesorder/${salesOrderPrintToken(id, scope.adminid)}`;
    },
    addSalesOrder: (_: any, args: any, context: any) =>
      createOnce(context, args?.input, findOrderByRequest, () => addSalesOrderNow(_, args, context)),

    editSalesOrder: async (_: any, { id, input, expectedUpdatedAt }: any, context: any) => {
      dropDeviceNumber("salesorder", input);
      await assertOpenForField(id, context);
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      let guardAt: Date | null = null;
      if (expected) {
        const current: any = await SalesOrder.findById(id).select("updatedAt").lean();
        if (current) guardAt = await assertFresh(current.updatedAt, expected, () => loadOrder(id));
      }
      // A customer editing their own order is held to the same stock rule as
      // placing it. Only when lines are actually being changed.
      const editorType = String(context?.user?.type || "");
      if (Array.isArray(input?.productservice) && (editorType === "party" || editorType === "account")) {
        const current: any = await SalesOrder.findById(id).select("adminid branchid").lean();
        await assertPartyOrderWithinStock({
          isParty: true,
          adminid: input.adminid ?? current?.adminid,
          branchid: input.branchid ?? current?.branchid,
          productservice: input.productservice,
          partyacc: input.partyacc ?? current?.partyacc,
        });
      }

      // Re-evaluate charge rules when this is a real line-item edit (i.e. a
      // new subtotal was sent, same as addSalesOrder). Partial updates from
      // other flows (status/isConverted syncs) never send `subtotal`, so
      // they skip this and behave exactly as before. Without this, editing
      // an order's items would leave a stale auto-charge line in
      // `othercharges` while `totalamount` silently dropped it.
      try {
        if (input?.subtotal != null) {
          const existing: any = await SalesOrder.findById(id).lean();
          // A client that doesn't know about the order discount (older panel /
          // app build) sends a line-only total: keep the saved discount and
          // take it off, so an edit never silently drops it.
          if (existing && input.invoicediscount === undefined && Number(existing.invoicediscount) > 0) {
            const taxable = (input.productservice || existing.productservice || []).reduce(
              (sum: number, it: any) => sum + (Number(it.rate) - Number(it.discount || 0)) * Number(it.qty || 0), 0);
            const v = Number(existing.invoicediscount);
            const amt = Math.min(taxable, existing.invoicediscounttype === "percent" ? (taxable * v) / 100 : v);
            input.totalamount = +(Number(input.totalamount || 0) - amt).toFixed(2);
            input.totaldiscount = +(Number(input.totaldiscount || 0) + amt).toFixed(2);
          }
          if (existing) {
            // One order of a cart split by branch keeps the charges the whole cart was given.
            const splitPart = /:[0-9a-f]{24}$/i.test(String(existing.clientRequestId || ""));
            const kept = (existing.othercharges || []).filter((c: any) => c?.remarks === "Auto-applied charge");
            const auto = splitPart
              ? { lines: kept, total: +kept.reduce((t: number, c: any) => t + (Number(c.totalamount) || 0), 0).toFixed(2) }
              : await computeAutoCharges({ ...input, ordersource: input.ordersource ?? existing.ordersource }, existing.createdby_type || "party");
            const manualCharges = (existing.othercharges || []).filter(
              (c: any) => c?.remarks !== "Auto-applied charge"
            );
            input.othercharges = [...manualCharges, ...auto.lines];
            input.totalamount = +(Number(input.totalamount || 0) + auto.total).toFixed(2);
          }
        }
      } catch (e) { /* charge engine is best-effort; never block an edit */ }

      // Re-arrange category-wise / A-Z whenever the lines themselves are sent.
      if (Array.isArray(input.productservice)) input.productservice = await sortLinesByCategory(input.productservice);

      const updated = await updateByIdGuarded(SalesOrder, id, guardAt, input, { new: true })
        .populate(populateFields)
        .lean();
      if (guardAt && !updated) throw await conflictError(() => loadOrder(id));
      // Skip the "updated" notification when this edit is the conversion sync
      // (invoice creation already sends "converted to invoice") — otherwise
      // every conversion would fire a redundant, confusing "updated" notif.
      if (updated && !input?.isConverted) {
        void notifyOrderEvent(updated, context, "updated", input);
      }
      return updated ? formatOrder(updated) : null;
    },

    deleteSalesOrder: async (_: any, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt?: string }, context: any) => {
      await assertOpenForField(id, context);
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      let guardAt: Date | null = null;
      if (expected) {
        const current: any = await SalesOrder.findById(id).select("updatedAt").lean();
        if (current) guardAt = await assertFresh(current.updatedAt, expected, () => loadOrder(id));
      }
      // A party (app / website) may soft-delete only its OWN order, and only
      // while it is still Pending — nothing confirmed, converted to an
      // invoice, dispatched or cancelled. Admin / staff keep the old rule.
      const userType = String(context?.user?.type || "");
      if (userType === "party" || userType === "account") {
        const existing: any = await SalesOrder.findById(id).lean();
        if (!existing || existing.status === false) throw new Error("Order not found.");
        if (String(existing.partyacc || "") !== String(context.user.id || "")) {
          throw new Error("You can delete only your own orders.");
        }
        if (existing.isConverted || existing.cancelStatus === "cancelled"
          || (existing.orderStatus && existing.orderStatus !== "pending")) {
          throw new Error("Only pending orders can be deleted. This order is already being processed.");
        }
        const updated = await updateByIdGuarded(SalesOrder, id, guardAt, { status: false }, { new: true })
          .populate(populateFields).lean();
        if (guardAt && !updated) throw await conflictError(() => loadOrder(id));
        if (updated) await notifyOrderEvent(updated, context, "deleted by party");
        return !!updated;
      }
      if (!guardAt) return !!(await SalesOrder.findByIdAndUpdate(id, { status: false }));
      const done = await updateByIdGuarded(SalesOrder, id, guardAt, { status: false });
      if (!done) throw await conflictError(() => loadOrder(id));
      return true;
    },

    resetSalesOrder: async (_: any, { id }: { id: string }) => {
      return !!(await SalesOrder.findByIdAndUpdate(id, { status: true }));
    },

    // Cancel an open order before it gets converted to a Sales Invoice.
    // Refuses if the order has already been converted, since there is no
    // safe automatic reversal — the invoice would need to be returned via
    // the SalesReturn flow instead.
    cancelSalesOrder: async (_: any, { id, reason, expectedUpdatedAt }: { id: string; reason?: string; expectedUpdatedAt?: string }, context: any) => {
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      const existing = await SalesOrder.findById(id).lean() as any;
      if (!existing) throw new Error("Sales Order not found");
      const guardAt = await assertFresh(existing.updatedAt, expected, () => loadOrder(id));
      await assertOpenForField(id, context);
      if (existing.isConverted) {
        // Order-only admins never see the invoice behind the order, so
        // "convert to invoice" language would mean nothing to them — say what
        // actually happened and what it costs to undo.
        throw new Error(
          (await isSalesOrderOnlyMode(existing.adminid))
            ? "This order is already confirmed — stock and the party ledger have been posted, so it can no longer be cancelled. Record a Sales Return against it instead."
            : "Order already converted to invoice. Create a Sales Return against the invoice instead."
        );
      }
      if (existing.cancelStatus === "cancelled") {
        throw new Error("Order is already cancelled");
      }
      const updated = await updateByIdGuarded(
        SalesOrder,
        id,
        guardAt,
        { cancelStatus: "cancelled", orderStatus: "cancelled", cancelReason: reason || "", cancelledAt: new Date() },
        { new: true }
      ).populate(populateFields).lean();
      if (guardAt && !updated) throw await conflictError(() => loadOrder(id));
      if (updated) await notifyOrderEvent(updated, context, "cancelled");
      return updated ? formatOrder(updated) : null;
    },

    // Re-open a cancelled order if it was cancelled by mistake.
    reopenSalesOrder: async (_: any, { id, expectedUpdatedAt }: { id: string; expectedUpdatedAt?: string }, context: any) => {
      const expected = parseExpectedUpdatedAt(expectedUpdatedAt);
      const existing = await SalesOrder.findById(id).lean() as any;
      if (!existing) throw new Error("Sales Order not found");
      const guardAt = await assertFresh(existing.updatedAt, expected, () => loadOrder(id));
      // Orders-only: nothing was posted, so the shop may take a confirmed order back to Pending.
      const backToPending = existing.cancelStatus !== "cancelled" && existing.orderStatus === "confirmed" && !existing.isConverted
        && !["party", "account", "staff"].includes(String(context?.user?.type || ""))
        && (await salesOrderMode(existing.adminid)) === "orders";
      if (existing.cancelStatus !== "cancelled" && !backToPending) {
        throw new Error("Order is not in cancelled state");
      }
      const updated = await updateByIdGuarded(
        SalesOrder,
        id,
        guardAt,
        { cancelStatus: "open", orderStatus: existing.isConverted ? "confirmed" : "pending", cancelReason: null, cancelledAt: null },
        { new: true }
      ).populate(populateFields).lean();
      if (guardAt && !updated) throw await conflictError(() => loadOrder(id));
      return updated ? formatOrder(updated) : null;
    },

    // ── Fulfilment transitions (order = source of truth, syncs the invoice) ──
    confirmSalesOrder: async (_: any, { id }: any, context: any) => {
      const existing = await SalesOrder.findById(id).lean() as any;
      if (!existing) throw new Error("Sales Order not found");
      if (existing.cancelStatus === "cancelled") throw new Error("Order is cancelled.");
      // Order-only admins get their invoice created here, silently, so the
      // receivable exists and the receipt screen can settle against it.
      await autoInvoiceIfOrderOnly(existing, context);
      const updated = await SalesOrder.findByIdAndUpdate(
        id, { orderStatus: "confirmed" }, { new: true }
      ).populate(populateFields).lean();
      if (!updated) throw new Error("Sales Order not found");
      await notifyOrderEvent(updated, context, "confirmed");
      return formatOrder(updated);
    },

    markSalesOrderDispatched: async (_: any, { id, deliveryboyid }: any, context: any) => {
      const existing = await SalesOrder.findById(id).lean() as any;
      if (!existing) throw new Error("Sales Order not found");
      if (existing.cancelStatus === "cancelled") throw new Error("Order is cancelled.");
      await assertDeliveryFlow(existing.adminid);
      await autoInvoiceIfOrderOnly(existing, context);
      const update: any = { deliveryStatus: "dispatched", orderStatus: "dispatched" };
      if (deliveryboyid) update.deliveryboyid = deliveryboyid;
      const updated = await SalesOrder.findByIdAndUpdate(id, update, { new: true })
        .populate(populateFields).lean();
      await syncInvoiceFromOrder(id, { deliveryStatus: "dispatched", ...(deliveryboyid ? { deliveryboyid } : {}) });
      if (updated) await notifyOrderEvent(updated, context, "dispatched");
      return updated ? formatOrder(updated) : null;
    },

    markSalesOrderDelivered: async (_: any, { id, byId, byName, byType }: any, context: any) => {
      const existing = await SalesOrder.findById(id).lean() as any;
      if (!existing) throw new Error("Sales Order not found");
      if (existing.cancelStatus === "cancelled") throw new Error("Order is cancelled.");
      await assertDeliveryFlow(existing.adminid);
      await autoInvoiceIfOrderOnly(existing, context);
      const user = context?.user;
      const deliveredAt = new Date();
      const patch = {
        deliveredById: byId || user?.id || null,
        deliveredByName: byName || user?.name || user?.email || null,
        deliveredByType: byType || user?.type || null,
      };
      const updated = await SalesOrder.findByIdAndUpdate(
        id,
        { deliveryStatus: "delivered", orderStatus: "delivered", deliveredAt, ...patch },
        { new: true }
      ).populate(populateFields).lean();
      await syncInvoiceFromOrder(id, { deliveryStatus: "delivered", deliveredAt, ...patch });
      if (updated) await notifyOrderEvent(updated, context, "delivered");
      return updated ? formatOrder(updated) : null;
    },

    assignOrderDeliveryBoy: async (_: any, { id, deliveryboyid }: any, context: any) => {
      const current: any = await SalesOrder.findById(id).select("adminid").lean();
      if (!current) throw new Error("Sales Order not found");
      await assertDeliveryFlow(current.adminid);
      await syncInvoiceFromOrder(id, { deliveryboyid, deliveryStatus: "dispatched" });
      const updated = await SalesOrder.findByIdAndUpdate(
        id,
        { deliveryboyid, deliveryStatus: "dispatched", orderStatus: "dispatched" },
        { new: true }
      ).populate(populateFields).lean();
      if (!updated) throw new Error("Sales Order not found");
      await notifyOrderEvent(updated, context, "assigned for delivery");
      return formatOrder(updated);
    },
  },

  // When an order has been converted, expose the real INVOICE number (same as
  // the admin panel) so the app can show INV-000004 instead of the order's own
  // sequence. Looked up via the invoice's sourceorderid back-link.
  SalesOrder: {
    // ISO string (was epoch ms); clients send it back as expectedUpdatedAt.
    updatedAt: (parent: any) => isoOf(parent?.updatedAt),
    invoicenumber: async (parent: any) => {
      try {
      if (!parent?.isConverted) return null;
      // Order-only businesses have an invoice behind every confirmed order, but
      // it is an internal document their salesmen and parties never see. Handing
      // its number to the app/website would relabel SO-000010 as INV-000012 for
      // people who have no idea what that number is.
      if (await isSalesOrderOnlyMode(adminIdOf(parent.adminid))) return null;
      const inv = await SalesInvoice.findOne({ sourceorderid: parent.id })
        .select("billnumber")
        .lean() as any;
      return inv?.billnumber ?? null;
      } catch (e) { return null; }
    },
    // The invoice this order became — lets the app open it (e.g. to book a
    // Sales Return). Unlike invoicenumber it is returned in order-only mode
    // too: it is an internal id, never shown to anyone.
    invoiceid: async (parent: any) => {
      try {
        if (!parent?.isConverted) return null;
        const inv = await SalesInvoice.findOne({ sourceorderid: parent.id, status: true })
          .select("_id")
          .lean() as any;
        return inv?._id ? String(inv._id) : null;
      } catch (e) { return null; }
    },
    // Due on the linked invoice (total − settled). 0 if not yet billed/paid.
    // What is still owed on the invoice this order became. Uses the shared
    // allocation util so the party portal and mobile app quote the same figure
    // as the admin panel — and, unlike the old local loop, net off returns.
    outstanding: async (parent: any) => {
      try {
        if (!parent?.isConverted) return 0;
        const inv = await SalesInvoice.findOne({ sourceorderid: parent.id })
          .select("_id")
          .lean() as any;
        if (!inv) return 0;
        return await getInvoiceOutstanding({ invoiceid: inv._id, invoicemodel: "SalesInvoice" });
      } catch (e) { return 0; }
    },
    partyPreviousBalance: async (parent: any) => (await orderPartyBalance(parent))?.previous ?? null,
    partyCurrentBalance: async (parent: any) => (await orderPartyBalance(parent))?.current ?? null,
  },
};
