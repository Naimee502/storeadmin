import mongoose from 'mongoose';

const sizeSchema = new mongoose.Schema(
  {
    sizecode: { type: String },
    sizename: { type: String, required: true },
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

sizeSchema.index({ admin: 1, branchid: 1, sizecode: 1 }, { unique: true, partialFilterExpression: { status: true } });
// Name is unique per branch among active rows; a deleted row does not hold its name.
sizeSchema.index({ admin: 1, branchid: 1, sizename: 1 }, { unique: true, partialFilterExpression: { status: true } });

sizeSchema.pre('save', async function (next) {
  if (!this.sizecode) {
    const Size = mongoose.model('Size');
    const lastSize = await Size.findOne({
        admin: this.admin,
        branchid: (this as any).branchid ?? null, // numbering runs per branch
        status: true,
        sizecode: { $regex: /^#SIZE\d{4}$/ }
      }).sort({ sizecode: -1 }).exec();

    let nextNumber = 1;
    if (lastSize?.sizecode) {
      const lastNumber = parseInt(lastSize.sizecode.replace('#SIZE', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    this.sizecode = `#SIZE${nextNumber.toString().padStart(4, '0')}`;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
sizeSchema.add({ clientRequestId: { type: String } });
sizeSchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const Size = mongoose.model('Size', sizeSchema);

// The old rules (name and code unique in the whole business) are dropped once; no record changes.
const dropOldNameIndex = () => Promise.all(["admin_1_sizename_1", "admin_1_sizecode_1"]
  .map((n) => Size.collection.dropIndex(n).catch(() => undefined)));
if (mongoose.connection.readyState === 1) dropOldNameIndex();
else mongoose.connection.once("open", dropOldNameIndex);
