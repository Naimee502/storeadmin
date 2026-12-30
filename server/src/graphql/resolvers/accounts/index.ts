import { Account } from "../../../models/accounts";
import { AccountGroup } from "../../../models/accountgroups";
import { Channel } from "../../../models/channel";
import { Transaction } from "../../../models/transactions";
import { Payment } from "../../../models/payments";
import { SalesInvoice } from "../../../models/salesinvoice";
import { SalesRoute } from "../../../models/salesroutes";
import { StaffAccount } from "../../../models/staffaccounts";
import { Branch } from "../../../models/branches";
import { Admin } from "../../../models/admin";
import { pushNotification } from "../../../models/notifications";
import { generateTokens, sendRefreshToken } from "../../../utils/auth";
import { sendOtpEmail } from "../../../utils/mail";
import { enforceLoginOtp } from "../../../utils/loginotp";
import { PendingRegistration } from "../../../models/pendingregistration";
import { AdminSettings } from "../../../models/adminsettings";
import { PartyStock } from "../../../models/partystock";
import { ProductService } from "../../../models/products";
import { Unit } from "../../../models/units";
import { requireBackofficeTenant, resolveTenant } from "../../../utils/tenant";
import { AccountLedger } from "../../../models/accountledgers";
import {
  activeFilters,
  containsRx,
  notCleared,
  pageWindow,
  textMatch,
  type ColumnFilter,
} from "../../../utils/listquery";
import { ApolloError } from "apollo-server-express";
import { getPartyTotalDue, getPartiesTotalDue } from "../../../utils/allocation";
import { salesmanPartyParts, salesmanShare } from "../../../utils/salesmanitems";
import { isCustomerParty, isVendorParty, isBothParty, partyTypeQuery } from "../../../utils/partytype";

/** Filter for the party lists (getAccounts and its paged form). */
async function buildAccountsQuery(filter: any, context: any): Promise<any> {
  const query: any = {};

  if (filter?.admin) query.admin = filter.admin;
  if (filter?.branchid) query.branchid = filter.branchid;
  // "customer" means anyone we can sell to, which includes a both-party.
  if (filter?.type) {
    const want = String(filter.type).toLowerCase();
    query.type =
      want === "customer" || want === "vendor" ? partyTypeQuery(want as any) : filter.type;
  }
  if (filter?.channel) query.channel = filter.channel;
  if (filter?.region) query.region = { $regex: filter.region, $options: "i" };

  // NOTE: salesman parties are scoped explicitly via filter.salesmanid
  // (the My Parties screen). We no longer force a channel restriction here,
  // because it broke parent-party (upline channel) lookups and hid parties
  // whose channel differs from the salesman's assigned channels.

  // ✅ Changed accountgroupid → ledgerid
  if (filter?.ledgerid) query.ledgerid = filter.ledgerid;

  if (filter?.accountcode) query.accountcode = filter.accountcode;
  if (filter?.mobile) query.mobile = { $regex: filter.mobile, $options: "i" };
  if (filter?.email) query.email = { $regex: filter.email, $options: "i" };
  if (filter?.gstnumber) query.gstnumber = filter.gstnumber;
  if (filter?.pan) query.pan = filter.pan;
  if (filter?.city) query.city = { $regex: filter.city, $options: "i" };
  if (filter?.state) query.state = { $regex: filter.state, $options: "i" };
  if (filter?.country) query.country = filter.country;
  if (filter?.pincode) query.pincode = filter.pincode;
  if (filter?.billingcycle) query.billingcycle = filter.billingcycle;
  if (filter?.openingbalancetype) query.openingbalancetype = filter.openingbalancetype;
  if (filter?.assignaccountid) query.assignaccountid = filter.assignaccountid;
  if (filter?.directOnly && filter?.admin && !filter?.assignaccountid) {
    const st: any = await AdminSettings.findOne({ adminid: filter.admin })
      .select("partyManagesDownline directPartyOrdersOnly").lean();
    if (st?.partyManagesDownline && st?.directPartyOrdersOnly) {
      query.assignaccountid = { $in: [null, undefined] };
    }
  }
  // Salesman scoping: parties the salesman created (salesmanid on the
  // account) + parties assigned to them via Sales Routes. Admin-created
  // parties stay hidden until they're assigned to one of their routes.
  // Only the salesman's own app list is widened; the admin's view of a salesman stays his own parties.
  const ownList = context?.user?.type === "staff" && String(filter?.salesmanid || "") === String(context.user.id);
  const share = ownList && filter.admin ? await salesmanShare(filter.admin, filter.salesmanid) : null;
  if (share === "all") {
    if (!query.type) query.type = partyTypeQuery("customer");
  } else if (filter?.salesmanid) {
    query.$or = await salesmanPartyParts(filter.salesmanid, share || []);
  }
  if (typeof filter?.duedays === "number") query.duedays = filter.duedays;
  if (filter?.latitude) query.latitude = filter.latitude;
  if (filter?.longitude) query.longitude = filter.longitude;
  if (filter?.otp) query.otp = filter.otp;

  query.status =
    typeof filter?.status === "boolean" ? filter.status : true; // default only active

  if (filter?.createdFrom || filter?.createdTo) {
    query.createdAt = {};
    if (filter.createdFrom) query.createdAt.$gte = new Date(filter.createdFrom);
    if (filter.createdTo) query.createdAt.$lte = new Date(filter.createdTo);
  }
  // Entries hidden with Clear never show in the deleted list again.
  if (query.status === false) Object.assign(query, notCleared);
  return query;
}

// Populated refs carry only what any client asks for (id + label).
// The full Admin / Ledger / Branch / Staff docs were loaded for every
// party on every list fetch and then discarded by GraphQL.
export const withAccountListRefs = (q: any) => q
  .populate({ path: "admin", select: "name email" })
  .populate({ path: "accountgroupid", select: "accountgroupname" })
  .populate({ path: "ledgerid", select: "ledgername openingbalance openingbalancetype" })
  .populate({ path: "branchid", select: "branchname" })
  .populate({ path: "assignaccountid", select: "name" })
  .populate({ path: "salesmanid", select: "name" })
  .populate({ path: "channel", select: "channelName" });

/** Ids of parent parties that exist, i.e. the ones the list can show a name for. */
async function existingParentIds(base: any) {
  const parentIds = await Account.distinct("assignaccountid", base);
  return Account.find({ _id: { $in: parentIds.filter(Boolean) } }).distinct("_id");
}

/** A referenced label column: contains match on the label, "-" when there is none. */
async function refLabelClause(field: string, Model: any, label: string, term: string, admin?: any) {
  const scope: any = admin ? { admin } : {};
  const or: any[] = [{ [field]: { $in: await Model.find({ ...scope, [label]: containsRx(term) }).distinct("_id") } }];
  if ("-".includes(term)) {
    const labelled = await Model.find({ ...scope, [label]: { $nin: [null, ""] } }).distinct("_id");
    or.push({ [field]: { $nin: labelled } });
  }
  return or.length === 1 ? or[0] : { $or: or };
}

/** Plain text column shown as the value or "-" when blank. */
const textOrDash = (field: string, term: string) =>
  "-".includes(term)
    ? { $or: [{ [field]: containsRx(term) }, { [field]: { $in: [null, ""] } }] }
    : { [field]: containsRx(term) };

const accountStatusText = {
  $cond: [{ $eq: ["$approvalstatus", "pending"] }, "Pending", { $cond: ["$status", "Active", "Inactive"] }],
};

/** Search across the party list's text columns and the details it keeps searchable. */
async function accountSearchClause(term: string, admin?: any) {
  const rx = containsRx(term);
  const scope: any = admin ? { admin } : {};
  const [ledgerIds, channelIds, parentIds] = await Promise.all([
    AccountLedger.find({ ...scope, ledgername: rx }).distinct("_id"),
    Channel.find({ ...scope, channelName: rx }).distinct("_id"),
    Account.find({ ...scope, name: rx }).distinct("_id"),
  ]);
  return {
    $or: [
      ...["accountcode", "name", "mobile", "email", "gstnumber", "address", "city", "state", "pincode", "region", "type"]
        .map((field) => ({ [field]: rx })),
      { ledgerid: { $in: ledgerIds } },
      { channel: { $in: channelIds } },
      { assignaccountid: { $in: parentIds } },
      textMatch(accountStatusText, term),
    ],
  };
}

/** Column filters, matched against the text each column shows in the list. */
async function accountColumnFilterClauses(filters?: ColumnFilter[] | null, admin?: any) {
  const clauses: any[] = [];
  for (const { key, value } of activeFilters(filters)) {
    const term = value.toLowerCase();
    switch (key) {
      case "accountcode":
      case "name":
      case "mobile":
        clauses.push({ [key]: containsRx(value) });
        break;
      // Party column shows "Name - Mobile - City": a term may match any of the three.
      case "partyDisplay":
        clauses.push({ $or: [{ name: containsRx(value) }, { mobile: containsRx(value) }, { city: containsRx(value) }] });
        break;
      case "type":
      case "city":
        clauses.push(textOrDash(key, term));
        break;
      case "ledgername":
        clauses.push(await refLabelClause("ledgerid", AccountLedger, "ledgername", term, admin));
        break;
      case "channelname":
        clauses.push(await refLabelClause("channel", Channel, "channelName", term, admin));
        break;
      case "parentname":
        clauses.push(await refLabelClause("assignaccountid", Account, "name", term, admin));
        break;
      case "status":
        clauses.push(textMatch(accountStatusText, value));
        break;
    }
  }
  return clauses;
}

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

// NOTE: the local per-invoice "settled amount" helper that used to live here
// was removed — outstanding is now computed in one place
// (utils/allocation → getPartyOutstandingBills) so every surface agrees.

// Party "outstanding" for every collection view (salesman app, party web
// portal, downline list) = what a payment would actually have to cover:
// opening balance + open bills − advances already held − excess credit.
//
// It used to be bill-wise ONLY, which contradicted the allocation engine:
// `allocateWithOpening` clears the opening balance before any bill, so a party
// with a ₹1,000 opening and one ₹250 bill was shown "₹250 Due", paid ₹250, and
// still saw "₹250 Due" because the money had gone onto the opening. Paying the
// figure on screen must clear the figure on screen.
//
// Delegates to the shared allocation util so this agrees, to the rupee, with
// the payment screen, the party report and the reminder.
const partyBillOutstanding = async (accountId: any, type?: string): Promise<number> => {
  if (!accountId) return 0;
  // A vendor's bills are PURCHASE invoices. Reading them off the sales side
  // showed every vendor a flat 0 due, which is why the accounts list and the
  // Vendor Outstanding report disagreed.
  // A party that is both sides has bills of both kinds. What the list column
  // means is "what is still collectible from them", so the two are netted: what
  // they owe us, less what we owe them. Never negative — a party we owe money to
  // has nothing outstanding to collect, and that is what the other side's own
  // Payment Out screen is for.
  if (isBothParty(type)) {
    // getPartiesTotalDue already nets the two sides and counts the opening
    // exactly once. Subtracting two getPartyTotalDue() calls would not: each
    // adds the opening and each clamps at zero, so the opening cancels itself
    // out and a party's carried-forward balance quietly disappears.
    const due = await getPartiesTotalDue({ partyids: [accountId] });
    return due[String(accountId)] || 0;
  }
  const invoicemodel =
    String(type || "").toLowerCase() === "vendor" ? "PurchaseInvoice" : "SalesInvoice";
  return await getPartyTotalDue({ partyid: accountId, invoicemodel });
};

// Collect downline party ids under a root party (assignaccountid chain).
const collectDownline = async (rootId: any): Promise<string[]> => {
  const out: string[] = [];
  let frontier = [String(rootId)];
  for (let depth = 0; depth < 6 && frontier.length; depth++) {
    const kids = await Account.find({ assignaccountid: { $in: frontier }, status: true }).select("_id").lean();
    const ids = kids.map((k: any) => k._id.toString()).filter((id) => !out.includes(id));
    if (!ids.length) break;
    out.push(...ids);
    frontier = ids;
  }
  return out;
};

// Running balance (Dr − Cr) of a single ledger across all its transactions.
const ledgerBalance = async (ledgerId: any): Promise<number> => {
  if (!ledgerId) return 0;
  const txns = await Transaction.find({ "entries.ledgerid": ledgerId, status: true }).select("entries").lean();
  let bal = 0;
  for (const t of txns as any[]) for (const e of t.entries || []) {
    if (String(e.ledgerid) === String(ledgerId)) bal += (e.debit || 0) - (e.credit || 0);
  }
  return bal;
};

/**
 * Only customer accounts may sign in through the app or the storefront.
 *
 * Vendors, banks and expense parties exist in the same collection — they are
 * book-keeping records the admin creates, not people with a login. A vendor
 * whose mobile happened to be on file could previously request an OTP and get
 * a party token, which put them inside the shopping app with a real session.
 */
const assertCustomerAccount = (account: any) => {
  // A both-party IS a customer — they just happen to supply us as well — so the
  // guard has to admit them. Checking `=== "customer"` locked a real customer
  // out of the app for a reason they could never have guessed.
  if (!isCustomerParty(account?.type)) {
    throw new ApolloError("This login is for customer accounts only.", "NOT_CUSTOMER");
  }
};

/**
 * Refuse a customer who has signed up but not been approved yet.
 *
 * Enforced on BOTH otp steps rather than once: sendOTP and verifyOTP are
 * separate mutations and either can be called directly, so checking only at the
 * first would let a caller skip straight to the one that hands out a token.
 * The same check therefore covers the app and the website equally — neither has
 * a login path that avoids these two.
 */
/**
 * A machine-readable code so the app and the website can react (send the
 * customer back to the login screen) instead of string-matching the message,
 * which would break the moment the wording changes or is translated.
 *
 * Must be ApolloError, not a plain Error with an `extensions` property: on
 * apollo-server v3 a thrown Error is wrapped and its code is replaced with
 * INTERNAL_SERVER_ERROR, so the custom code never reaches the client — the
 * message got through and the code silently did not.
 */
export const ACCOUNT_PENDING_APPROVAL = "ACCOUNT_PENDING_APPROVAL";

/** A self-registered customer who never entered the email OTP. */
export const REGISTRATION_INCOMPLETE = "REGISTRATION_INCOMPLETE";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DUPLICATE_EMAIL_MSG = "This email is already registered with another party. Please use a different email.";

/**
 * One email = one party per store. Checked (case-insensitive) on every path
 * that can put an email on a party: admin add/edit, the app / website
 * registration, and the "add email" step of party login. Deleted
 * (status:false) accounts don't count.
 */
const assertEmailFree = async (adminId: any, email: any, excludeId?: any) => {
  const e = String(email || "").trim();
  if (!adminId || !e) return;
  const escaped = e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const q: any = { admin: adminId, status: true, email: { $regex: `^${escaped}$`, $options: "i" } };
  if (excludeId) q._id = { $ne: excludeId };
  const clash = await Account.findOne(q).select("_id").lean();
  if (clash) throw new ApolloError(DUPLICATE_EMAIL_MSG, "DUPLICATE_EMAIL");
};

/**
 * Registration OTP — generated here, saved on the pending signup (or, for an
 * old half-finished signup, on the account), sent ONLY by email. It is never
 * returned in a response: that would let anyone register any number/email
 * without owning it.
 */
const newOtp = () => ({
  otp: Math.floor(1000 + Math.random() * 9000).toString(),
  otpExpiry: new Date(Date.now() + 10 * 60 * 1000), // 10 min
});

const mailOtp = async (email: string, mobile: string, otp: string, adminId: any) => {
  const admin: any = await Admin.findById(adminId).select("companyName").lean();
  const sent = await sendOtpEmail(email, otp, admin?.companyName || "", adminId);
  // Dev convenience only: with no SMTP configured the OTP is visible in the
  // server console (never in the API response).
  if (!sent) console.log(`[OTP] ${email} (${mobile}) | OTP: ${otp}`);
  return sent;
};

const MAX_OTP_ATTEMPTS = 5;

// Wrong Account Code guesses on the login "add email" step. Account codes run
// in sequence (#ACC0001, #ACC0002 …), so without a limit they could simply be
// tried one by one. In memory, per business + mobile: after CODE_MAX_FAILS
// wrong codes the number is locked for CODE_LOCK_MS. (Single pm2 process, so
// one map is enough; a restart clears it, which is acceptable here.)
const CODE_MAX_FAILS = 5;
const CODE_LOCK_MS = 30 * 60 * 1000;
const codeFails = new Map<string, { count: number; until: number }>();
const normCode = (c: any) => String(c ?? "").replace(/[#\s]/g, "").toUpperCase();

const checkAccountCode = (adminId: any, mobile: string, account: any, given: any) => {
  const key = `${adminId}:${mobile}`;
  const now = Date.now();
  const rec = codeFails.get(key);
  if (rec && rec.until > now) {
    const mins = Math.ceil((rec.until - now) / 60000);
    throw new ApolloError(
      `Too many wrong Account Code attempts. Try again in ${mins} min, or contact the store.`,
      "LOGIN_ACCOUNT_CODE_LOCKED",
    );
  }
  const ok = !!normCode(account.accountcode) && normCode(given) === normCode(account.accountcode);
  if (!ok) {
    // A finished lock starts the count again from zero.
    const count = (rec && !rec.until ? rec.count : 0) + 1;
    if (count >= CODE_MAX_FAILS) {
      codeFails.set(key, { count: 0, until: now + CODE_LOCK_MS });
    } else {
      codeFails.set(key, { count, until: 0 });
    }
    throw new ApolloError(
      "Account Code doesn't match this mobile number.",
      "LOGIN_ACCOUNT_CODE_INVALID",
    );
  }
  codeFails.delete(key);
};

/**
 * Create the real customer Account for a signup whose OTP has just been
 * verified: Sundry Debtors group, EndUser channel, approval status from
 * Business Settings, and the "new customer" notification to the admin.
 */
const createSelfRegisteredAccount = async (adminId: any, name: string, mobile: string, email: string) => {
  let group = await AccountGroup.findOne({ admin: adminId, accountgroupname: "Sundry Debtors" });
  if (!group) {
    group = await AccountGroup.create({
      admin: adminId,
      accountgroupname: "Sundry Debtors",
      category: "assets",
      status: true,
    });
  }

  // Self-registered app/website customers are always the "EndUser" channel.
  let endUserChannel = await Channel.findOne({ admin: adminId, channelName: "EndUser" });
  if (!endUserChannel) {
    endUserChannel = await Channel.create({
      admin: adminId,
      channelName: "EndUser",
      isDefault: true,
      status: true,
    });
  }

  // Business Settings → "New customer signups need admin approval".
  const settings: any = await AdminSettings.getOrCreateForAdmin(adminId);
  const needsApproval = settings?.requirePartyApproval === true;

  const account = new Account({
    admin: adminId,
    name,
    mobile,
    email,
    selfregistered: true,
    emailverified: true,
    mobileverified: true,
    type: "customer",
    accountgroupid: group._id,
    channel: endUserChannel._id,
    approvalstatus: needsApproval ? "pending" : "approved",
    approvedAt: needsApproval ? undefined : new Date(),
    status: true,
  });
  await account.save();

  try {
    await pushNotification({
      adminid: adminId,
      targettype: "admin",
      ntype: "party",
      title: needsApproval
        ? `New customer "${name}" is waiting for approval`
        : `New customer "${name}" self-registered`,
      message: mobile || "",
      webpath: "/accounts",
      docmodel: "Account",
      docid: account._id,
    });
  } catch (e) { /* notifications are best-effort */ }

  return account;
};

/** An account left behind by the old flow (created before its OTP was entered). */
const isUnverifiedSignup = (a: any) => a?.selfregistered && !a?.emailverified && !a?.mobileverified;

const maskEmail = (email: string) => {
  const [user, domain] = String(email).split("@");
  if (!domain) return email;
  return `${user.slice(0, 2)}${"*".repeat(Math.max(user.length - 2, 1))}@${domain}`;
};

const assertApproved = (account: any) => {
  if (String(account?.approvalstatus || "approved") === "pending") {
    throw new ApolloError(
      "Your number is verified. Your account is waiting for approval from the store — you will be able to sign in once it is approved.",
      ACCOUNT_PENDING_APPROVAL,
    );
  }
};

export const accountResolvers = {
  Query: {
    // Downline (sub-party) outstanding summary for a parent party's Ledger tab.
    // What a party holds, one row per product/variant (base unit). Rows that
    // have gone back to zero are left out.
    getPartyStock: async (_: any, { partyid }: { partyid: string }) => {
      const rows: any[] = await PartyStock.find({ partyid, qty: { $ne: 0 } }).lean();
      if (!rows.length) return [];
      const products: any[] = await ProductService.find({ _id: { $in: rows.map((r) => r.productid) } })
        .select("name productvariants").lean();
      const pmap = new Map(products.map((p) => [String(p._id), p]));
      const unitIds = new Set<string>();
      products.forEach((p) => (p.productvariants || []).forEach((v: any) => v.baseunitid && unitIds.add(String(v.baseunitid))));
      const units: any[] = unitIds.size ? await Unit.find({ _id: { $in: [...unitIds] } }).select("unitname").lean() : [];
      const umap = new Map(units.map((u) => [String(u._id), u.unitname]));
      return rows
        .map((r) => {
          const p = pmap.get(String(r.productid));
          const v = (p?.productvariants || []).find((x: any) => String(x._id) === String(r.variantid || ""))
            || (p?.productvariants || [])[0];
          return {
            id: String(r._id),
            productid: String(r.productid),
            variantid: r.variantid ? String(r.variantid) : null,
            productname: p?.name || "—",
            variantname: v?.name || null,
            productcode: v?.productcode || v?.sku || null,
            unitname: v?.baseunitid ? umap.get(String(v.baseunitid)) || null : null,
            qty: Number(r.qty) || 0,
          };
        })
        .sort((a, b) => String(a.productname).localeCompare(String(b.productname)));
    },
    getDownlinePartyBalances: async (_: any, { partyid }: { partyid: string }) => {
      const ids = await collectDownline(partyid);
      if (!ids.length) return [];
      const parties = await Account.find({ _id: { $in: ids } })
        .select("name mobile city ledgerid channel assignaccountid")
        .populate("channel", "channelName")
        .populate("assignaccountid", "name")
        .lean();
      const result: any[] = [];
      for (const p of parties as any[]) {
        result.push({
          id: p._id.toString(),
          name: p.name,
          mobile: p.mobile || null,
          city: p.city || null,
          channelName: p.channel?.channelName || null,
          parentId: p.assignaccountid?._id ? String(p.assignaccountid._id) : null,
          parentName: p.assignaccountid?.name || null,
          // Bill-wise due (sum of unsettled sales bills) — same basis as the
          // salesman app & Account.outstanding, so "due" is consistent.
          outstanding: await partyBillOutstanding(p._id),
        });
      }
      return result;
    },
    // One row per party with what they still owe — the party list's Outstanding
    // column. Deliberately a separate query from getAccounts: the figure needs
    // every invoice, payment, journal and return, so screens that only want
    // names and codes must not be made to pay for it.
    getPartyOutstandingSummary: async (_: any, { filter }: { filter: any }) => {
      const query: any = {};
      if (filter?.admin) query.admin = filter.admin;
      if (filter?.branchid) query.branchid = filter.branchid;
      // "customer" means anyone we can sell to, which includes a both-party.
      if (filter?.type) {
        const want = String(filter.type).toLowerCase();
        query.type =
          want === "customer" || want === "vendor" ? partyTypeQuery(want as any) : filter.type;
      }
      if (filter?.channel) query.channel = filter.channel;
      query.status = typeof filter?.status === "boolean" ? filter.status : true;

      const parties: any[] = await Account.find(query).select("_id name mobile city").lean();
      if (!parties.length) return [];

      const due = await getPartiesTotalDue({
        partyids: parties.map((p: any) => p._id),
        adminid: filter?.admin,
      });

      return parties.map((p: any) => ({
        id: String(p._id),
        name: p.name || "",
        mobile: p.mobile || null,
        city: p.city || null,
        outstanding: due[String(p._id)] || 0,
      }));
    },

    getAccounts: async (_: any, { filter }: { filter: any }, context: any) => {
      const query = await buildAccountsQuery(filter, context);

      // ── TEMP DIAGNOSTIC ──────────────────────────────────────────────
      if (filter?.salesmanid) {
        const total = await Account.countDocuments({ admin: filter.admin, status: true });
        const bySalesman = await Account.find({ salesmanid: filter.salesmanid })
          .select("name salesmanid").lean();
        const anySalesmen = await Account.find({ admin: filter.admin, salesmanid: { $ne: null } })
          .select("name salesmanid").limit(10).lean();
        console.log("👤 [getAccounts] salesmanid filter:", filter.salesmanid,
          "| admin:", filter.admin,
          "| total active accounts:", total,
          "| matched by salesmanid:", bySalesman.length, JSON.stringify(bySalesman),
          "| sample accounts having ANY salesmanid:", JSON.stringify(anySalesmen.map((a: any) => ({ name: a.name, salesmanid: String(a.salesmanid) }))));
      }

      return await withAccountListRefs(Account.find(query).sort({ createdAt: 1, _id: 1 }));
    },

    // Cities typed on the parties, each once in its most used spelling.
    getPartyCities: async (_: any, __: any, context: any) => {
      const scope = await requireBackofficeTenant(context);
      const rows = await Account.aggregate([
        { $match: { admin: scope.adminid, status: true, city: { $nin: [null, ""] } } },
        { $group: { _id: "$city", n: { $sum: 1 } } },
        { $sort: { n: -1, _id: 1 } },
      ]);
      const cities = new Map<string, string>();
      rows.forEach((r: any) => {
        const name = String(r._id).trim().replace(/\s+/g, " ");
        if (name && !cities.has(name.toLowerCase())) cities.set(name.toLowerCase(), name);
      });
      return [...cities.values()].sort((a, b) => a.localeCompare(b));
    },

    getAccountsPage: async (
      _: any,
      { filter = {}, page = 1, pageSize = 10, search = "", columnFilters = [], directPartiesOnly = false }: any,
      context: any
    ) => {
      const base = await buildAccountsQuery(filter, context);
      const parents = await existingParentIds(base);
      const clauses: any[] = [base];
      if (directPartiesOnly) clauses.push({ assignaccountid: { $nin: parents } });
      const term = String(search || "").trim();
      if (term) clauses.push(await accountSearchClause(term, filter?.admin));
      clauses.push(...(await accountColumnFilterClauses(columnFilters, filter?.admin)));

      const query = { $and: clauses };
      const { skip, limit } = pageWindow(page, pageSize);
      const [total, subPartyCount, items] = await Promise.all([
        Account.countDocuments(query),
        Account.countDocuments({ $and: [base, { assignaccountid: { $in: parents } }] }),
        withAccountListRefs(Account.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit)),
      ]);
      return { items, total, subPartyCount };
    },

    getAccountById: async (_: any, { id, adminId }: { id: string; adminId?: string }) => {
      const filter: any = { _id: id };
      if (adminId) filter.admin = adminId;

      return await Account.findOne(filter)
        .populate("admin")
        .populate("accountgroupid")  
        .populate("ledgerid")  
        .populate("branchid")
        .populate("assignaccountid")
        .populate("salesmanid")
        .populate("channel");
    },
  },

  // Field resolver: live ledger balance (Dr−Cr of posted transactions). Only
  // computed when a query actually selects `outstanding` (e.g. the salesman's
  // All Parties list), so normal account queries pay no cost.
  Account: {
    // Collection view: sum of unsettled sales bills (not the net ledger balance),
    // so advances don't mask which bills are still due.
    outstanding: async (parent: any) => {
      const id = parent?._id ?? parent?.id;
      return await partyBillOutstanding(id, parent?.type);
    },
  },

  Mutation: {
    addAccount: async (_: any, { input }: any, context: any) => {
      try {
        if (input?.email) input.email = String(input.email).trim().toLowerCase();
        await assertEmailFree(input?.admin, input?.email);
        const account = new Account(input);
        await account.save();

        // ── Notifications ──────────────────────────────────────────
        // Actor ≠ admin (e.g. salesman created a party from the app) → tell
        // admin. Party created with a salesman linked → tell that salesman
        // (unless he created it himself).
        // Not awaited: the saved party goes back to the user at once.
        void (async () => { try {
          const actor = await resolveActor(context?.user);
          const adminid = input.admin;
          const branchid = input.branchid;
          if (actor.type !== "admin") {
            await pushNotification({
              adminid, branchid,
              targettype: "admin",
              ntype: "party",
              title: `New party "${input.name}" added`,
              message: `${input.mobile || ""}${input.city ? ` • ${input.city}` : ""} • by ${actor.label}`,
              webpath: "/accounts",
              docmodel: "Account",
              docid: account._id,
            });
          }
          if (input.salesmanid && String(input.salesmanid) !== String(actor.id || "")) {
            await pushNotification({
              adminid, branchid,
              targettype: "staff",
              targetid: input.salesmanid,
              ntype: "party",
              title: `New party "${input.name}" assigned to you`,
              message: `${input.mobile || ""}${input.city ? ` • ${input.city}` : ""} • by ${actor.label}`,
              appscreen: "Parties",
              docmodel: "Account",
              docid: account._id,
            });
          }
        } catch (e) { /* notifications are best-effort */ } })();

        return await Account.findById(account._id)
          .populate("admin")
          .populate("accountgroupid")
          .populate("ledgerid")
          .populate("branchid")
          .populate("assignaccountid")
          .populate("salesmanid")
          .populate("channel");
      } catch (err:any) {
        console.error("❌ AddAccount Error:", err);
        throw new Error(err.message);
      }
    },

    editAccount: async (_: any, { id, input }: any, context: any) => {
      const before: any = await Account.findById(id).select("salesmanid name admin branchid").lean();
      if (input?.email) {
        input.email = String(input.email).trim().toLowerCase();
        await assertEmailFree(input.admin || before?.admin, input.email, id);
      }
      const updated = await Account.findByIdAndUpdate(id, input, { new: true })
        .populate("admin")
        .populate("accountgroupid")
        .populate("ledgerid")
        .populate("branchid")
        .populate("assignaccountid")
        .populate("salesmanid")
        .populate("channel");

      // ── Notification: party newly assigned to a salesman → tell him ──
      // Not awaited: the saved party goes back to the user at once.
      void (async () => { try {
        const newSalesman = input.salesmanid;
        if (
          updated && newSalesman &&
          String(newSalesman) !== String(before?.salesmanid || "")
        ) {
          const actor = await resolveActor(context?.user);
          if (String(newSalesman) !== String(actor.id || "")) {
            await pushNotification({
              adminid: input.admin || before?.admin,
              branchid: input.branchid || before?.branchid,
              targettype: "staff",
              targetid: newSalesman,
              ntype: "party",
              title: `Party "${input.name || before?.name}" assigned to you`,
              message: `by ${actor.label}`,
              appscreen: "Parties",
              docmodel: "Account",
              docid: id,
            });
          }
        }
      } catch (e) { /* notifications are best-effort */ } })();

      return updated;
    },

    deleteAccount: async (_: any, { id }: any) => {
      const result = await Account.findByIdAndUpdate(id, { status: false }, { new: true });
      return !!result;
    },

    resetAccount: async (_: any, { id }: any) => {
      const result = await Account.findByIdAndUpdate(id, { status: true }, { new: true });
      return !!result;
    },

    // Party login: mobile number only, no OTP. Same guards verifyOTP had
    // (customer-only, approval), plus: a self-registered customer must have
    // finished the email OTP first.
    loginParty: async (_: any, { adminId, mobile, otp, email: newEmail, accountCode }: any, { res }: any) => {
      const account: any = await Account.findOne({ admin: adminId, mobile, status: true });
      if (!account) throw new Error("Mobile number not registered.");
      assertCustomerAccount(account);
      if (account.selfregistered && !account.emailverified && !account.mobileverified) {
        throw new ApolloError(
          "Your registration is not complete. Enter the OTP sent to your email.",
          REGISTRATION_INCOMPLETE,
        );
      }
      assertApproved(account);

      // Business Settings -> "Party login needs an email OTP". Off: returns at
      // once and the mobile number alone logs in, as before. On: the first call
      // mails an OTP to the party's email and throws LOGIN_OTP_REQUIRED; the
      // app / website repeats this call with the OTP to get the token.
      //
      // No email on file: the app / website asks for one (LOGIN_OTP_NO_EMAIL)
      // and sends it as `email`. The OTP goes to that address, and only once
      // it is verified is the email saved — so it is always one they own.
      const savedEmail = String(account.email || "").trim();
      let addEmail = "";
      if (!savedEmail && newEmail != null && String(newEmail).trim()) {
        addEmail = String(newEmail).trim().toLowerCase();
        if (!EMAIL_RE.test(addEmail)) {
          throw new ApolloError("Enter a valid email address.", "LOGIN_OTP_NO_EMAIL");
        }
        await assertEmailFree(adminId, addEmail, account._id);
        // Proof this is the party and not just someone who knows the number:
        // the Account Code from Party Accounts (printed on their bills).
        // Checked on BOTH calls — sending the OTP and verifying it — since the
        // email is saved on the second one.
        const settingOn: any = await AdminSettings.findOne({ adminid: adminId }).select("partyLoginEmailOtp").lean();
        if (settingOn?.partyLoginEmailOtp) checkAccountCode(adminId, mobile, account, accountCode);
      }
      const company: any = await Admin.findById(adminId).select("companyName").lean();
      await enforceLoginOtp({
        kind: "party",
        userId: account._id,
        email: savedEmail || addEmail,
        adminId,
        businessName: company?.companyName,
        otp,
      });
      // Reached with an added email only after the OTP sent there was right
      // (enforceLoginOtp returns early only when the setting is off, and then
      // nothing was asked for — don't save an unverified address).
      if (addEmail && otp) {
        await Account.findByIdAndUpdate(account._id, { email: addEmail, emailverified: true });
      }

      const { accessToken, refreshToken } = generateTokens({
        id: account.id,
        email: account.email || mobile,
        type: "party",
        adminid: account.admin,
        branchid: account.branchid,
      });
      sendRefreshToken(res, refreshToken);

      const populated = await Account.findById(account._id)
        .populate("admin")
        .populate("channel");
      return { accessToken, account: populated };
    },

    // Resend the registration OTP ("Resend OTP" on the OTP step).
    sendOTP: async (_: any, { adminId, mobile }: any) => {
      const pending: any = await PendingRegistration.findOne({ admin: adminId, mobile });
      if (pending) {
        const { otp, otpExpiry } = newOtp();
        pending.otp = otp;
        pending.otpExpiry = otpExpiry;
        pending.attempts = 0;
        await pending.save();
        await mailOtp(pending.email, mobile, otp, adminId);
        return { success: true, message: `OTP sent to ${maskEmail(pending.email)}.` };
      }

      // Old flow: an account created before its OTP was entered.
      const account: any = await Account.findOne({ admin: adminId, mobile, status: true });
      if (account && isUnverifiedSignup(account) && account.email) {
        const { otp, otpExpiry } = newOtp();
        await Account.findByIdAndUpdate(account._id, { otp, otpExpiry });
        await mailOtp(account.email, mobile, otp, adminId);
        return { success: true, message: `OTP sent to ${maskEmail(account.email)}.` };
      }

      throw new Error("No registration in progress for this number. Please register again.");
    },

    // Self-service signup (app/website "New Customer"). Does NOT create the
    // account — it only stores the details as a pending signup and emails an
    // OTP. The account (ledger, account code, admin notification) is created
    // by verifyOTP once the correct OTP is entered, so an abandoned signup
    // never appears in Party Accounts.
    registerAccount: async (_: any, { adminId, name, mobile, email }: any) => {
      name = String(name || "").trim();
      email = String(email || "").trim().toLowerCase();
      if (!name) throw new Error("Enter your name.");
      if (!EMAIL_RE.test(email)) throw new Error("Enter a valid email address.");

      const existing: any = await Account.findOne({ admin: adminId, mobile, status: true });
      if (existing) {
        if (!isUnverifiedSignup(existing)) {
          throw new Error("This mobile number is already registered. Please login instead.");
        }
        // Left over from the old flow (account created before its OTP):
        // retire it and go through the proper pending signup instead.
        await Account.findByIdAndUpdate(existing._id, { status: false });
      }
      // Checked after retiring a half-finished signup of this same mobile, so
      // re-registering with your own email isn't blocked by yourself.
      await assertEmailFree(adminId, email);

      const { otp, otpExpiry } = newOtp();
      await PendingRegistration.findOneAndUpdate(
        { admin: adminId, mobile },
        { admin: adminId, mobile, name, email, otp, otpExpiry, attempts: 0 },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      await mailOtp(email, mobile, otp, adminId);

      const settings: any = await AdminSettings.getOrCreateForAdmin(adminId);
      const needsApproval = settings?.requirePartyApproval === true;
      return {
        success: true,
        pendingApproval: needsApproval,
        message: needsApproval
          ? `OTP sent to ${maskEmail(email)}. After verifying, you can sign in once the store approves you.`
          : `OTP sent to ${maskEmail(email)}. Enter it to complete your registration.`,
      };
    },

    // Back-office only: resolveTenant with backofficeOnly rejects a party token,
    // so a pending customer cannot approve itself by calling this directly.
    approveAccount: async (_: any, { id }: { id: string }, context: any) => {
      const tenant = await resolveTenant(context, { backofficeOnly: true });
      const account: any = await Account.findOne({ _id: id, admin: tenant.adminid });
      if (!account) throw new Error("Party account not found.");
      if (account.approvalstatus !== "pending") return account;

      const updated = await Account.findByIdAndUpdate(
        id,
        { approvalstatus: "approved", approvedAt: new Date() },
        { new: true },
      );
      return updated;
    },

    verifyOTP: async (_: any, { adminId, mobile, otp }: any, { res }: any) => {
      // New flow: a pending signup — the account is created only here, once
      // the OTP from the email is correct.
      const pending: any = await PendingRegistration.findOne({ admin: adminId, mobile });
      if (pending) {
        if (pending.attempts >= MAX_OTP_ATTEMPTS) {
          throw new Error("Too many wrong attempts. Tap Resend OTP to get a new code.");
        }
        if (new Date() > pending.otpExpiry) {
          throw new Error("OTP has expired. Please request a new one.");
        }
        if (pending.otp !== String(otp)) {
          pending.attempts += 1;
          await pending.save();
          throw new Error("Invalid OTP. Please try again.");
        }

        const already = await Account.findOne({ admin: adminId, mobile, status: true });
        if (already) {
          await PendingRegistration.deleteOne({ _id: pending._id });
          throw new Error("This mobile number is already registered. Please login instead.");
        }

        // Someone else may have taken this email while the OTP was pending.
        try {
          await assertEmailFree(adminId, pending.email);
        } catch (e) {
          await PendingRegistration.deleteOne({ _id: pending._id });
          throw e;
        }
        const created: any = await createSelfRegisteredAccount(adminId, pending.name, mobile, pending.email);
        await PendingRegistration.deleteOne({ _id: pending._id });

        // Account exists now; the store may still have to approve it.
        assertApproved(created);

        const { accessToken, refreshToken } = generateTokens({
          id: created.id,
          email: created.email || mobile,
          type: "party",
          adminid: created.admin,
          branchid: created.branchid,
        });
        sendRefreshToken(res, refreshToken);
        const populatedNew = await Account.findById(created._id).populate("admin").populate("channel");
        return { accessToken, account: populatedNew };
      }

      // Old flow: an account that already exists (created before this change).
      const account = await Account.findOne({ admin: adminId, mobile, status: true });
      if (!account) throw new Error("No registration in progress for this number. Please register again.");
      // Checked again rather than trusting sendOTP: verifyOTP is a mutation of
      // its own and can be called directly, and this is the step that hands out
      // a token.
      assertCustomerAccount(account);

      if (account.otp !== otp) throw new Error("Invalid OTP. Please try again.");

      if (account.otpExpiry && new Date() > account.otpExpiry) {
        throw new Error("OTP has expired. Please request a new one.");
      }

      // Record the number as proven BEFORE the approval gate, so the admin
      // reviewing the queue can tell a real signup from a typo'd number.
      await Account.findByIdAndUpdate(account._id, {
        otp: null,
        otpExpiry: null,
        mobileverified: true,
        emailverified: true,
      });

      // Only now: the number is theirs, but the store has not let them in yet.
      // Checked after the OTP so a pending signup still completes verification
      // instead of being turned away at the door with nothing recorded.
      assertApproved(account);

      const { accessToken, refreshToken } = generateTokens({
        id: account.id,
        email: account.email || mobile,
        type: "party",
        adminid: (account as any).admin,
        branchid: (account as any).branchid,
      });

      sendRefreshToken(res, refreshToken);

      // `channel` is populated because the app reads channelName off it: an
      // EndUser (or channel-less) party gets the storefront-style Home, while a
      // Retailer/Wholesaler gets the ordering view. Without the populate the
      // Channel field has only an ObjectId to resolve from.
      const populated = await Account.findById(account._id)
        .populate("admin")
        .populate("channel");
      return { accessToken, account: populated };
    },
  },
};
