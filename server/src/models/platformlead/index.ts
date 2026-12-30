import mongoose, { Schema } from "mongoose";

// Sales leads for this software itself (platform owner only); not part of any business.

export const PLATFORM_LEAD_STAGES = ["new", "contacted", "demo", "trial", "won", "lost"] as const;

const platformLeadSchema = new Schema(
  {
    company: { type: String },
    name: { type: String, required: true },
    mobile: { type: String },
    email: { type: String },
    city: { type: String },
    state: { type: String },
    country: { type: String },
    // Own site, or the page the lead was found on.
    website: { type: String },
    businesstype: { type: String },
    // google, facebook, instagram, whatsapp, referral, website, indiamart, manual, ...
    source: { type: String },
    stage: { type: String, default: "new" },
    nextfollowupAt: { type: Date },
    lastcontactAt: { type: Date },
    notes: { type: String },
    lostreason: { type: String },
    // The business this lead became.
    adminid: { type: Schema.Types.ObjectId, ref: "Admin" },
    status: { type: Boolean, default: true },
    cleared: { type: Boolean },
  },
  { timestamps: true }
);
platformLeadSchema.index({ status: 1, createdAt: -1 });
platformLeadSchema.index({ mobile: 1 });

export const PlatformLead = mongoose.model("PlatformLead", platformLeadSchema);
