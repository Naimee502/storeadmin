import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    categorycode: { type: String },
    categoryname: { type: String, required: true },
    image: { type: String, default: "" },
    // Optional banner picture and short video shown on the app / website when the category is opened.
    banner: { type: String },
    video: { type: String },
    // YouTube or direct MP4 link; an uploaded video plays first.
    videourl: { type: String },
    status: Boolean,
    // Position on the storefront (app Home/Shop strip, website nav and grids).
    // Lower comes first. Set from the admin "Rearrange" screen; a new category
    // goes to the end. Older rows without it sort first, by createdAt, which
    // is the order they were already showing in.
    sortorder: { type: Number },
    // Spec fields every product in this category fills in, per variant.
    specdefs: {
      type: [{ _id: false, key: { type: String, required: true }, label: String, type: { type: String }, options: [String], print: Boolean, required: Boolean }],
      default: undefined,
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    // Owning branch with branch-wise masters on; unset = shared.
    branchid: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch' },
  },
  { timestamps: true }
);

categorySchema.index({ admin: 1, branchid: 1, categorycode: 1 }, { unique: true, partialFilterExpression: { status: true } });
// Name is unique per branch among active rows; a deleted row does not hold its name.
categorySchema.index({ admin: 1, branchid: 1, categoryname: 1 }, { unique: true, partialFilterExpression: { status: true } });
categorySchema.index({ admin: 1, sortorder: 1 });

categorySchema.pre('save', async function (next) {
  if (!this.categorycode) {
    const Category = mongoose.model('Category');
    const lastCategory = await Category.findOne({
      admin: this.admin,                 // only for this admin
      branchid: (this as any).branchid ?? null, // numbering runs per branch
      status: true,
      categorycode: { $regex: /^#CAT\d{4}$/ }
    }).sort({ categorycode: -1 }).exec();
    let nextNumber = 1;
    if (lastCategory && lastCategory.categorycode) {
      const lastNumber = parseInt(lastCategory.categorycode.replace('#CAT', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }
    this.categorycode = `#CAT${nextNumber.toString().padStart(4, '0')}`;
  }
  if (this.isNew && (this.sortorder === undefined || this.sortorder === null)) {
    const Category = mongoose.model('Category');
    const last = await Category.findOne({ admin: this.admin, sortorder: { $ne: null } })
      .sort({ sortorder: -1 })
      .select('sortorder')
      .lean<{ sortorder?: number }>()
      .exec();
    this.sortorder = (last?.sortorder ?? 0) + 1;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
categorySchema.add({ clientRequestId: { type: String } });
categorySchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const Category = mongoose.model('Category', categorySchema);

// The old rules (name and code unique in the whole business) are dropped once; no record changes.
const dropOldNameIndex = () => Promise.all(["admin_1_categoryname_1", "admin_1_categorycode_1"]
  .map((n) => Category.collection.dropIndex(n).catch(() => undefined)));
if (mongoose.connection.readyState === 1) dropOldNameIndex();
else mongoose.connection.once("open", dropOldNameIndex);
