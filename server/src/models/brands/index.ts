import mongoose from 'mongoose';

const brandSchema = new mongoose.Schema(
  {
    brandcode: { type: String },
    brandname: { type: String, required: true },
    status: Boolean,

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

brandSchema.index({ admin: 1, branchid: 1, brandcode: 1 }, { unique: true, partialFilterExpression: { status: true } });
// Name is unique per branch among active rows; a deleted row does not hold its name.
brandSchema.index({ admin: 1, branchid: 1, brandname: 1 }, { unique: true, partialFilterExpression: { status: true } });

brandSchema.pre('save', async function (next) {
  if (!this.brandcode) {
    const Brand = mongoose.model('Brand');
    const lastBrand = await Brand.findOne({
      admin: this.admin,                    
      branchid: (this as any).branchid ?? null, // numbering runs per branch
      status: true,
      brandcode: { $regex: /^#BRND\d{4}$/ }
    }).sort({ brandcode: -1 }).exec();

    let nextNumber = 1;
    if (lastBrand?.brandcode) {
      const lastNumber = parseInt(lastBrand.brandcode.replace('#BRND', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    this.brandcode = `#BRND${nextNumber.toString().padStart(4, '0')}`;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
brandSchema.add({ clientRequestId: { type: String } });
brandSchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const Brand = mongoose.model('Brand', brandSchema);

// The old rules (name and code unique in the whole business) are dropped once; no record changes.
const dropOldNameIndex = () => Promise.all(["admin_1_brandname_1", "admin_1_brandcode_1"]
  .map((n) => Brand.collection.dropIndex(n).catch(() => undefined)));
if (mongoose.connection.readyState === 1) dropOldNameIndex();
else mongoose.connection.once("open", dropOldNameIndex);
