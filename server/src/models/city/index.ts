import mongoose from "mongoose";

/** City master of one business; `key` keeps "Surat" and "surat" one row. */
const citySchema = new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
  name: { type: String, required: true },
  key: { type: String, required: true },
  status: { type: Boolean }, // false = removed from the list
}, { timestamps: true });

citySchema.index({ admin: 1, key: 1 }, { unique: true });

export const City = mongoose.model("City", citySchema);
