import mongoose, { Model, Schema, Document, Types } from 'mongoose';
import { ProductBranchStock, writeStockRow } from '../productbranchstock';
import { moveOf } from "../stockmove";
import { convertToBaseUnit } from '../../utils/unitconversation';
import { ProductService } from '../products';
import { NUMERIC_COLLATION } from '../../utils/billnumber';
import { branchWiseOn } from '../../utils/branchwise';

// ─── Interfaces ────────────────────────────────────────────────────────────────

export interface ITransferStockItem {
  productid: Types.ObjectId;
  variantid?: Types.ObjectId;
  transferunitid?: Types.ObjectId;
  transferqty: number;
  rate: number;
  amount: number;
  costrate?: number;
  serials?: string[];
}

interface ITransferStock extends Document {
  vouchernumber?: string;
  clientRequestId?: string;
  offlineNumber?: string;
  frombranchid: Types.ObjectId;
  tobranchid: Types.ObjectId;
  transferdate: string;
  narration?: string;
  items: ITransferStockItem[];
  totalamount: number;
  createdby_id?: Types.ObjectId;
  createdby_name?: string;
  createdby_type?: string;
  status: boolean;
  admin: Types.ObjectId;
}

interface TransferStockModel extends Model<ITransferStock> {
  adjustStock(oldDoc: ITransferStock | null, newDoc: ITransferStock | null): Promise<void>;
}

// ─── Sub-schema for each transferred item ─────────────────────────────────────

const transferStockItemSchema = new Schema<ITransferStockItem>(
  {
    productid:      { type: Schema.Types.ObjectId, ref: 'ProductService', required: true },
    variantid:      { type: Schema.Types.ObjectId },
    transferunitid: { type: Schema.Types.ObjectId, ref: 'Unit' },
    transferqty:    { type: Number, required: true, min: 0 },
    rate:           { type: Number, default: 0 },
    amount:         { type: Number, default: 0 },
    // Cost per base unit moved with the qty (branch-wise on); unset on older transfers.
    costrate:       { type: Number },
    serials:        { type: [String], default: undefined },
  },
  { _id: false }
);

// ─── Main schema ──────────────────────────────────────────────────────────────

const transferStockSchema = new Schema<ITransferStock, TransferStockModel>(
  {
    vouchernumber: { type: String },
    clientRequestId: { type: String }, // offline sync de-duplication
    offlineNumber: { type: String }, // provisional device number the document was made offline with
    frombranchid:  { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    tobranchid:    { type: Schema.Types.ObjectId, ref: 'Branch', required: true },
    transferdate:  { type: String, required: true },
    narration:     { type: String },
    items:         { type: [transferStockItemSchema], default: [] },
    totalamount:   { type: Number, default: 0 },

    createdby_id:   { type: Schema.Types.ObjectId },
    createdby_name: { type: String },
    createdby_type: { type: String },

    status: { type: Boolean, default: true },
    admin:  { type: Schema.Types.ObjectId, ref: 'Admin', required: true },
  },
  { timestamps: true }
);

// ─── Auto-generate vouchernumber (#TS0001) ────────────────────────────────────

transferStockSchema.pre('save', async function (next) {
  if (!this.vouchernumber) {
    const Model = mongoose.model('TransferStock');
    // Highest main-series number; device numbers ("TR-A/000001") never match.
    const last = await Model.findOne({ admin: this.admin, vouchernumber: { $regex: /^#TS\d{4,}$/ } })
      .collation(NUMERIC_COLLATION)
      .sort({ vouchernumber: -1 });
    let nextNum = 1;
    if (last?.vouchernumber && /^#TS\d{4,}$/.test(last.vouchernumber)) {
      nextNum = parseInt(last.vouchernumber.replace('#TS', ''), 10) + 1;
    }
    this.vouchernumber = `#TS${String(nextNum).padStart(4, '0')}`;
  }
  next();
});

// ─── Static: adjust stock across both branches for all items ─────────────────

transferStockSchema.statics.adjustStock = async function (
  oldDoc: ITransferStock | null,
  newDoc: ITransferStock | null
) {
  const adminId: Types.ObjectId = (newDoc?.admin || oldDoc?.admin) as Types.ObjectId;

  // Adjust a single branch-stock record by `delta` (positive = increase, negative = decrease)
  const adjustBranchStock = async (
    branchId: Types.ObjectId,
    productId: Types.ObjectId,
    variantId: Types.ObjectId | undefined,
    delta: number,
    cost?: number
  ) => {
    await writeStockRow(
      { adminid: adminId, productid: productId, branchid: branchId, variantid: variantId || null },
      (stock) => {
        const next = (stock ? stock.currentstock : 0) + delta;
        if (cost === undefined) return { currentstock: next, closingstock: next };
        const amount = Math.max(0, Number(stock?.currentstockamount || 0) + delta * cost);
        const averagecost = next > 0 ? amount / next : Number(stock?.averagecost || cost);
        return { currentstock: next, closingstock: next, currentstockamount: amount, closingstockamount: amount, averagecost };
      },
      { upsert: true, onInsert: { openingstock: 0, openingstockamount: 0, currentstockamount: 0, closingstockamount: 0, averagecost: 0 }, move: moveOf(newDoc || oldDoc, "TransferStock") }
    );
  };

  // Convert transfer qty to base units using product variant's unit conversions
  const toBaseQty = async (item: ITransferStockItem): Promise<number> => {
    if (!item.variantid || !item.transferunitid) return item.transferqty;
    const product = await ProductService.findById(item.productid);
    if (!product) return item.transferqty;
    const variant = product.productvariants?.find(
      (v: any) => String(v._id) === String(item.variantid)
    );
    if (!variant) return item.transferqty;
    return convertToBaseUnit(item.transferqty, item.transferunitid, variant);
  };

  // Revert old transfer: return stock to from-branch, remove from to-branch
  if (oldDoc) {
    for (const item of oldDoc.items) {
      const qty = await toBaseQty(item);
      const cost = typeof item.costrate === "number" ? item.costrate : undefined;
      await adjustBranchStock(oldDoc.frombranchid, item.productid, item.variantid, +qty, cost);
      await adjustBranchStock(oldDoc.tobranchid,   item.productid, item.variantid, -qty, cost);
    }
  }

  // Apply new transfer: deduct from from-branch, add to to-branch
  if (newDoc) {
    const wise = await branchWiseOn(adminId);
    const costs: Record<string, number> = {};
    for (const [i, item] of newDoc.items.entries()) {
      const qty = await toBaseQty(item);
      let cost: number | undefined;
      if (wise) {
        const from: any = await ProductBranchStock.findOne({ productid: item.productid, branchid: newDoc.frombranchid, variantid: item.variantid || null }).select("averagecost").lean();
        cost = Number(from?.averagecost) || Number(item.rate) || 0;
        costs[`items.${i}.costrate`] = cost;
      }
      await adjustBranchStock(newDoc.frombranchid, item.productid, item.variantid, -qty, cost);
      await adjustBranchStock(newDoc.tobranchid,   item.productid, item.variantid, +qty, cost);
    }
    if (Object.keys(costs).length && (newDoc as any)._id) {
      await mongoose.model('TransferStock').updateOne({ _id: (newDoc as any)._id }, { $set: costs });
    }
  }
};

// One document per offline request id; only rows that carry one are indexed.
transferStockSchema.index(
  { admin: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: "string" } } }
);

// ─── Export ───────────────────────────────────────────────────────────────────

export const TransferStock = mongoose.model<ITransferStock, TransferStockModel>(
  'TransferStock',
  transferStockSchema
);
