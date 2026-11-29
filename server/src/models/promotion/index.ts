import mongoose from "mongoose";
import { billNumberGuard } from "../../utils/billnumber";

// Products a staff member gives a store to try (promotion / sampling).
const promotionItemSchema = new mongoose.Schema({
  productid: { type: mongoose.Schema.Types.ObjectId, ref: "ProductService", required: true },
  variantid: { type: mongoose.Schema.Types.ObjectId },
  quantity: { type: Number, required: true },
  rate: { type: Number, default: 0 },
  amount: { type: Number, default: 0 },
});

const promotionSchema = new mongoose.Schema(
  {
    adminid: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true, index: true },
    branchid: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", required: true },
    billnumber: { type: String },
    promotiondate: { type: String, required: true }, // YYYY-MM-DD
    staffid: { type: mongoose.Schema.Types.ObjectId, ref: "StaffAccount", required: true },
    partyid: { type: mongoose.Schema.Types.ObjectId, ref: "Account" },
    storename: { type: String },
    items: { type: [promotionItemSchema], default: [] },
    totalamount: { type: Number, default: 0 },
    // Copied from Settings when saved, so a later change of the switch never rewrites old entries.
    deductstock: { type: Boolean, default: false },
    reducetarget: { type: Boolean, default: false },
    notes: { type: String },
    clientRequestId: { type: String },
    createdby_id: { type: mongoose.Schema.Types.ObjectId },
    createdby_name: { type: String },
    createdby_type: { type: String },
    status: { type: Boolean, default: true },
    cleared: { type: Boolean },
  },
  { timestamps: true }
);

promotionSchema.index({ adminid: 1, promotiondate: -1 });
promotionSchema.index({ adminid: 1, staffid: 1, promotiondate: 1 });
promotionSchema.index({ adminid: 1, clientRequestId: 1 }, { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } });
promotionSchema.plugin(billNumberGuard("Promotion"));

export const Promotion = mongoose.model("Promotion", promotionSchema);
