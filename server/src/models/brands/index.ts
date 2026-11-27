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

brandSchema.index({ admin: 1, brandcode: 1 }, { unique: true });
brandSchema.index({ admin: 1, brandname: 1 }, { unique: true });

brandSchema.pre('save', async function (next) {
  if (!this.brandcode) {
    const Brand = mongoose.model('Brand');
    const lastBrand = await Brand.findOne({
      admin: this.admin,                    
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
