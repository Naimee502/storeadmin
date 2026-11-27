import mongoose from 'mongoose';

const modelSchema = new mongoose.Schema(
  {
    modelcode: { type: String }, 
    modelname: { type: String, required: true }, 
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

modelSchema.index({ admin: 1, modelcode: 1 }, { unique: true });
modelSchema.index({ admin: 1, modelname: 1 }, { unique: true });

// Auto-generate modelcode before saving
modelSchema.pre('save', async function (next) {
  if (!this.modelcode) {
    const Model = mongoose.model('Model');
    const lastModel = await Model.findOne({
        admin: this.admin,                   
        modelcode: { $regex: /^#MODL\d{4}$/ }
      }).sort({ modelcode: -1 }).exec();

    let nextNumber = 1;
    if (lastModel?.modelcode) {
      const lastNumber = parseInt(lastModel.modelcode.replace('#MODL', ''), 10);
      if (!isNaN(lastNumber)) {
        nextNumber = lastNumber + 1;
      }
    }

    this.modelcode = `#MODL${nextNumber.toString().padStart(4, '0')}`;
  }
  next();
});


// Offline sync: one document per request id; only rows that carry one are indexed.
modelSchema.add({ clientRequestId: { type: String } });
modelSchema.index({ admin: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
export const Model = mongoose.model('Model', modelSchema);
