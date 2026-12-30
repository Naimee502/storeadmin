import mongoose from 'mongoose';
import { ProductBranchStock } from '../productbranchstock';
import { ProductService } from '../products';
import { convertToBaseUnit } from '../../utils/unitconversation';
import crypto from 'crypto';
import { hashPassword, hashPasswordPlugin } from '../../utils/password';

const branchSchema = new mongoose.Schema({
  branchcode: { type: String },
  branchname: String,
  mobile: { type: String, unique: true },  
  password: String,
  logo: String,
  imageurl: { type: String },
  location: String,
  address: String,
  city: String,
  pincode: String,
  phone: String,
  email: { type: String, unique: true },
  status: Boolean,

  admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
  },

  // Per-branch module allowance (set by Admin)
  allowedmodules: {
    type: [String],
    default: null,
  },

  // Per-branch permission override. If a key is set here, it wins over
  // Admin.defaultPermissions. If it's missing, the admin default applies.
  // Same shape as Admin.defaultPermissions.
  permissions: {
    type: mongoose.Schema.Types.Mixed,
    default: {},
  },

  // Made automatically for a business with no branch; it cannot sign in.
  isMain: { type: Boolean },

  // Own GST registration; empty = the business GSTIN is used.
  gstin: { type: String, uppercase: true, trim: true },
  state: { type: String },
  legalName: { type: String },
}, { timestamps: true });

branchSchema.index({ admin: 1, branchcode: 1 }, { unique: true });
branchSchema.index({ admin: 1, mobile: 1 }, { unique: true });
branchSchema.index({ admin: 1, email: 1 }, { unique: true });

/** Next #BRC code of a business. */
export const nextBranchCode = async (admin: any): Promise<string> => {
  const last: any = await mongoose.model('Branch').findOne({ admin, branchcode: { $regex: /^#BRC\d{4}$/ } })
    .sort({ branchcode: -1 }).select("branchcode").lean();
  const n = last ? parseInt(last.branchcode.replace('#BRC', ''), 10) + 1 : 1;
  return `#BRC${String(n).padStart(4, '0')}`;
};

branchSchema.pre('save', async function (next) {
  try {
    const Branch = mongoose.model('Branch');

    // Check mobile/email uniqueness for this admin only
    const exists = await Branch.findOne({
      admin: this.admin,
      $or: [{ mobile: this.mobile }, { email: this.email }]
    });

    if (exists && exists._id.toString() !== this._id.toString()) {
      throw new Error(`Branch with this mobile or email already exists for this admin.`);
    }

    // An unused automatic Main steps aside first, so the first real branch is #BRC0001.
    if (this.isNew && !(this as any).isMain && !this.branchcode) await retireUnusedMain(this.admin);

    // Auto-generate branch code
    if (!this.branchcode) {
      this.branchcode = await nextBranchCode(this.admin);
    }

    next();
  } catch (err:any) {
    next(err);
  }
});

// A new branch gets a zero stock row for each of its own business's products (only once, never on edits).
branchSchema.pre("save", function (next) {
  (this as any).$locals.wasNew = this.isNew;
  next();
});

branchSchema.post("save", async function (doc: any) {
  if (!doc.$locals?.wasNew || !doc.admin) return;
  try {
    const products: any[] = await ProductService.find({ adminid: doc.admin, isservice: false })
      .select("_id productvariants._id productvariants.reorderlevel").lean();
    const ops = products.flatMap((p) => (p.productvariants || []).map((v: any) => ({
      updateOne: {
        filter: { productid: p._id, variantid: v._id, branchid: doc._id },
        update: { $setOnInsert: {
          adminid: doc.admin, productid: p._id, variantid: v._id, branchid: doc._id,
          openingstock: 0, openingstockamount: 0, currentstock: 0, currentstockamount: 0,
          closingstock: 0, closingstockamount: 0, minimumstock: v.reorderlevel ?? 0,
        } },
        upsert: true,
      },
    })));
    if (ops.length) await ProductBranchStock.bulkWrite(ops, { ordered: false });
  } catch (error) {
    console.error("Branch stock rows not created:", error);
  }
});

// Documents and masters that tie data to a branch; a Main branch with none of them is unused.
const BRANCH_DATA_MODELS = [
  "SalesInvoice", "SalesOrder", "SalesReturn", "PurchaseInvoice", "PurchaseOrder", "PurchaseReturn", "DeliveryChallan",
  "Quotation", "Payment", "Transaction", "ExpenseNote", "StockMove", "StockAdjustment", "ProductService", "StaffAccount",
  "Account", "Appointment", "JobCard", "ProductionEntry", "WorkOrder",
];

/** The first real branch replaces the automatic Main branch when Main was never used. */
const retireUnusedMain = async (admin: any) => {
  const Branch = mongoose.model("Branch");
  const main: any = await Branch.findOne({ admin, isMain: true, status: true }).select("_id").lean();
  if (!main) return;
  for (const name of BRANCH_DATA_MODELS) {
    const model: any = mongoose.models[name];
    if (model?.schema?.path("branchid") && (await model.exists({ branchid: main._id }))) return;
  }
  const transfer: any = mongoose.models.TransferStock;
  if (transfer && (await transfer.exists({ $or: [{ frombranchid: main._id }, { tobranchid: main._id }] }))) return;
  await Branch.updateOne({ _id: main._id }, { $set: { status: false, branchcode: "MAIN" } });
};


branchSchema.plugin(hashPasswordPlugin);

export const Branch = mongoose.model('Branch', branchSchema);

/**
 * A business with no branch gets a hidden "Main" one, so billing works without setting branches up.
 * One registered with several branches adds its own first branch instead.
 */
export const ensureMainBranch = async (admin: any) => {
  const Branch = mongoose.model('Branch');
  if (await Branch.exists({ admin: admin._id })) return;
  if (Number(admin.noOfBranches) > 1) return;
  const id = String(admin._id);
  try {
    await Branch.create({
      // MAIN is outside the #BRC series, so the first real branch is #BRC0001.
      admin: admin._id, branchname: "Main", branchcode: "MAIN", isMain: true, status: true,
      email: `main.${id}@branch.invalid`, mobile: `main-${id}`,
      password: hashPassword(crypto.randomBytes(24).toString("hex")),
      logo: "", imageurl: "", location: "", address: admin.address || "", city: "", pincode: "", phone: "",
    });
  } catch { /* a parallel login made it first */ }
};
