import mongoose from 'mongoose';

const productGroupSchema = new mongoose.Schema(
  {
    productgroupcode: { type: String },
    productgroupname: { type: String, required: true },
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

productGroupSchema.index({ admin: 1, branchid: 1, productgroupcode: 1 }, { unique: true, partialFilterExpression: { status: true } });
// Name is unique per branch among active rows; a deleted row does not hold its name.
productGroupSchema.index({ admin: 1, branchid: 1, productgroupname: 1 }, { unique: true, partialFilterExpression: { status: true } });

// Auto-generate productgroupcode before saving
productGroupSchema.pre('save', async function (next) {
  if (!this.productgroupcode) {
    const ProductGroup = mongoose.model('ProductGroup');
    const lastGroup = await ProductGroup.findOne({
      admin: this.admin,                        
      branchid: (this as any).branchid ?? null, // numbering runs per branch
      status: true,
      productgroupcode: { $regex: /^#PRDG\d{4}$/ }
    }).sort({ productgroupcode: -1 }).exec();

    let nextNumber = 1;
    if (lastGroup?.productgroupcode) {
      const lastNumber = parseInt(lastGroup.productgroupcode.replace('#PRDG', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    this.productgroupcode = `#PRDG${nextNumber.toString().padStart(4, '0')}`;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
productGroupSchema.add({ clientRequestId: { type: String } });
productGroupSchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const ProductGroup = mongoose.model('ProductGroup', productGroupSchema);

// The old rules (name and code unique in the whole business) are dropped once; no record changes.
const dropOldNameIndex = () => Promise.all(["admin_1_productgroupname_1", "admin_1_productgroupcode_1"]
  .map((n) => ProductGroup.collection.dropIndex(n).catch(() => undefined)));
if (mongoose.connection.readyState === 1) dropOldNameIndex();
else mongoose.connection.once("open", dropOldNameIndex);
