import { Types } from "mongoose";
import { PlatformLead, PLATFORM_LEAD_STAGES } from "../../../models/platformlead";
import { TenantError } from "../../../utils/tenant";
import { findLeads, nameKey } from "../../../utils/leadfinder";

// Platform-owner only: the auth guard lets these through with the platform key alone.

const TEXT = ["company", "name", "mobile", "email", "city", "state", "businesstype", "source", "notes", "lostreason"] as const;

const iso = (v: any) => (v ? new Date(v).toISOString() : null);
const shape = (d: any) => ({
  ...d,
  id: String(d._id),
  stage: d.stage || "new",
  nextfollowupAt: iso(d.nextfollowupAt),
  lastcontactAt: iso(d.lastcontactAt),
  createdAt: iso(d.createdAt),
  updatedAt: iso(d.updatedAt),
  adminid: d.adminid ? String(d.adminid) : null,
});
const bad = (m: string) => new TenantError(m, "BAD_USER_INPUT");
// Last 10 digits, so +91 / 0 prefixes match the same number.
const phoneKey = (v: any) => String(v || "").replace(/\D/g, "").slice(-10);
const emailKey = (v: any) => String(v || "").trim().toLowerCase();

/** Clean input; returns the fields to save and the first problem found. */
function clean(input: any, requireName: boolean): { set: any; unset: string[]; error?: { column: string; value: string; message: string } } {
  const set: any = {};
  const unset: string[] = [];
  for (const k of TEXT) {
    if (input[k] === undefined || input[k] === null) continue;
    const v = String(input[k]).trim();
    if (v) set[k] = k === "email" ? v.toLowerCase() : v;
    else unset.push(k);
  }
  if (requireName && !set.name) return { set, unset, error: { column: "Name", value: "", message: "Name is required." } };
  if (set.mobile && phoneKey(set.mobile).length < 10) return { set, unset, error: { column: "Mobile", value: set.mobile, message: "Mobile needs 10 digits." } };
  if (set.email && !/^\S+@\S+\.\S+$/.test(set.email)) return { set, unset, error: { column: "Email", value: set.email, message: "Not a valid email." } };
  if (input.stage !== undefined && input.stage !== null && String(input.stage).trim()) {
    const stage = String(input.stage).trim().toLowerCase();
    if (!(PLATFORM_LEAD_STAGES as readonly string[]).includes(stage)) {
      return { set, unset, error: { column: "Stage", value: String(input.stage), message: `Stage must be one of: ${PLATFORM_LEAD_STAGES.join(", ")}.` } };
    }
    set.stage = stage;
  }
  if (input.nextfollowupAt !== undefined && input.nextfollowupAt !== null) {
    const raw = String(input.nextfollowupAt).trim();
    if (!raw) unset.push("nextfollowupAt");
    else {
      const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T10:00:00+05:30` : raw);
      if (isNaN(d.getTime())) return { set, unset, error: { column: "Next Follow-up", value: raw, message: "Use a date like 2026-12-31." } };
      set.nextfollowupAt = d;
    }
  }
  if (input.adminid !== undefined && input.adminid !== null) {
    if (input.adminid && !Types.ObjectId.isValid(String(input.adminid))) throw bad("Unknown business.");
    if (input.adminid) set.adminid = input.adminid; else unset.push("adminid");
  }
  return { set, unset };
}

const update = (c: { set: any; unset: string[] }): any => ({
  $set: c.set,
  ...(c.unset.length ? { $unset: Object.fromEntries(c.unset.map((k) => [k, 1 as const])) } : {}),
});

export const platformLeadResolvers = {
  Query: {
    getPlatformLeads: async (_: any, { deleted }: any) => {
      const rows = await PlatformLead.find(deleted ? { status: false, cleared: { $ne: true } } : { status: true }).sort({ createdAt: -1 }).lean();
      return rows.map(shape);
    },
  },

  Mutation: {
    addPlatformLead: async (_: any, { input }: any) => {
      const c = clean(input || {}, true);
      if (c.error) throw bad(`${c.error.column}: ${c.error.message}`);
      const phone = phoneKey(c.set.mobile);
      if (phone || c.set.email) {
        const saved: any[] = await PlatformLead.find({ status: true }).select("company name mobile email").lean();
        const same = saved.find((s) => (phone && phoneKey(s.mobile) === phone) || (c.set.email && emailKey(s.email) === c.set.email));
        if (same) throw bad(`Already in Leads: ${same.company || same.name}.`);
      }
      return shape((await PlatformLead.create({ ...c.set, stage: c.set.stage || "new" })).toObject());
    },

    editPlatformLead: async (_: any, { id, input }: any) => {
      if (!Types.ObjectId.isValid(String(id))) throw bad("Lead not found.");
      const c = clean(input || {}, false);
      if (c.error) throw bad(`${c.error.column}: ${c.error.message}`);
      if (c.unset.includes("name")) throw bad("Name is required.");
      // A stage change counts as a contact.
      if (c.set.stage) c.set.lastcontactAt = new Date();
      const d = await PlatformLead.findOneAndUpdate({ _id: id, status: true }, update(c), { new: true }).lean();
      if (!d) throw bad("Lead not found.");
      return shape(d);
    },

    deletePlatformLead: async (_: any, { id }: any) =>
      !!(await PlatformLead.findOneAndUpdate({ _id: id, status: true }, { $set: { status: false } })),

    resetPlatformLead: async (_: any, { id }: any) =>
      !!(await PlatformLead.findOneAndUpdate({ _id: id, status: false }, { $set: { status: true } })),

    findPlatformLeads: (_: any, { product, city }: any) => findLeads(product, city),

    importPlatformLeads: async (_: any, { rows, dryRun }: any) => {
      const list: any[] = Array.isArray(rows) ? rows : [];
      if (list.length > 5000) throw bad("Import up to 5,000 leads at a time.");
      const existing: any[] = await PlatformLead.find({ status: true }).select("company mobile email").lean();
      const byPhone = new Map<string, string>();
      const byEmail = new Map<string, string>();
      // By company name, used only when the row or the saved lead has no mobile and no email.
      const byName = new Map<string, string>();
      const byNameBare = new Map<string, string>();
      existing.forEach((e) => {
        if (phoneKey(e.mobile).length === 10) byPhone.set(phoneKey(e.mobile), String(e._id));
        if (e.email) byEmail.set(emailKey(e.email), String(e._id));
        const n = nameKey(e.company);
        if (n) byName.set(n, String(e._id));
        if (n && !e.mobile && !e.email) byNameBare.set(n, String(e._id));
      });

      const errors: any[] = [];
      const creates: any[] = [];
      const updates: { id: string; c: any }[] = [];
      const seen = new Map<string, number>();
      list.forEach((input, i) => {
        const row = i + 2;
        const c = clean(input || {}, true);
        if (c.error) return errors.push({ row, ...c.error });
        const p = phoneKey(c.set.mobile);
        const n = nameKey(c.set.company);
        const key = p.length === 10 ? `p:${p}` : c.set.email ? `e:${emailKey(c.set.email)}` : n ? `n:${n}` : "";
        if (key && seen.has(key)) {
          return errors.push({ row, column: p.length === 10 ? "Mobile" : c.set.email ? "Email" : "Company", value: c.set.mobile || c.set.email || c.set.company, message: `Same lead is on row ${seen.get(key)} too.` });
        }
        if (key) seen.set(key, row);
        const id = (p.length === 10 && byPhone.get(p)) || (c.set.email && byEmail.get(emailKey(c.set.email)))
          || (n && (c.set.mobile || c.set.email ? byNameBare : byName).get(n));
        if (id && seen.has(`id:${id}`)) {
          return errors.push({ row, column: "Mobile", value: c.set.mobile || c.set.email || "", message: `Matches the same saved lead as row ${seen.get(`id:${id}`)}.` });
        }
        if (id) seen.set(`id:${id}`, row);
        // Blank cells keep what the lead already has.
        if (id) updates.push({ id, c: { set: c.set, unset: [] } });
        else creates.push({ ...c.set, stage: c.set.stage || "new" });
      });

      const result = { total: list.length, created: creates.length, updated: updates.length, skipped: errors.length, errors };
      if (dryRun) return result;
      if (creates.length) await PlatformLead.insertMany(creates, { ordered: false });
      if (updates.length) {
        await PlatformLead.bulkWrite(updates.map((u) => ({ updateOne: { filter: { _id: new Types.ObjectId(u.id), status: true }, update: update(u.c) } })));
      }
      return result;
    },
  },
};
