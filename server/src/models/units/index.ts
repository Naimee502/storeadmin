import mongoose from 'mongoose';

const unitSchema = new mongoose.Schema(
  {
    unitcode: { type: String },
    unitname: { type: String, required: true },
    // GST unit code (UQC) for e-Invoice / e-Way Bill, e.g. PCS, KGS, BOX.
    uqc: { type: String },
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

unitSchema.index({ admin: 1, branchid: 1, unitcode: 1 }, { unique: true, partialFilterExpression: { status: true } });
// Name is unique per branch among active rows; a deleted row does not hold its name.
unitSchema.index({ admin: 1, branchid: 1, unitname: 1 }, { unique: true, partialFilterExpression: { status: true } });

unitSchema.pre('save', async function (next) {
  if (!this.unitcode) {
    const Unit = mongoose.model('Unit');
    const lastUnit = await Unit.findOne({
        admin: this.admin,
        branchid: (this as any).branchid ?? null, // numbering runs per branch
        status: true,
        unitcode: { $regex: /^#UNIT\d{4}$/ }
      })
        .sort({ unitcode: -1 })
        .exec();

    let nextNumber = 1;
    if (lastUnit?.unitcode) {
      const lastNumber = parseInt(lastUnit.unitcode.replace('#UNIT', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    this.unitcode = `#UNIT${nextNumber.toString().padStart(4, '0')}`;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
unitSchema.add({ clientRequestId: { type: String } });
unitSchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const Unit = mongoose.model('Unit', unitSchema);

// The old rules (name and code unique in the whole business) are dropped once; no record changes.
const dropOldNameIndex = () => Promise.all(["admin_1_unitname_1", "admin_1_unitcode_1"]
  .map((n) => Unit.collection.dropIndex(n).catch(() => undefined)));
if (mongoose.connection.readyState === 1) dropOldNameIndex();
else mongoose.connection.once("open", dropOldNameIndex);
