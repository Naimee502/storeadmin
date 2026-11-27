import { Types } from "mongoose";
import { IProductVariant } from "../../models/products";
import { ProductBranchStock } from "../../models/productbranchstock";
import { recordStockMove, type MoveInfo } from "../../models/stockmove";
import { convertToBaseUnit } from "../unitconversation";

export type StockAction = "SET" | "PURCHASE" | "SALE" | "TRANSFER_IN" | "TRANSFER_OUT" | "ADJUST";

interface StockManagerParams {
  adminId: Types.ObjectId;
  productId: Types.ObjectId;
  branchId: Types.ObjectId;
  variant: IProductVariant;
  qty: number;
  unitId?: Types.ObjectId;
  action: StockAction;
  allowCreate?: boolean;
  rate?: number;
  /** The given `rate` is already per BASE unit (stock adjustments enter qty in
   *  base units), so it must not be divided by the purchase-unit factor again. */
  rateIsBase?: boolean;
  /** Ledger context (which document moved the stock). */
  move?: MoveInfo;
}

function getPurchaseRate(variant: IProductVariant, overrideRate?: number): number {
  let rate = overrideRate ?? variant.purchaserate ?? 0;

  const purchaseUnitId = variant.purchaseunitid?.toString();
  const baseUnitId = variant.baseunitid?.toString();

  if (purchaseUnitId && baseUnitId && variant.unitconversions?.length) {
    const purchaseConversion = variant.unitconversions.find(
      (u) => u.unitid?.toString() === purchaseUnitId
    );
    if (purchaseConversion && purchaseConversion.factor > 0) {
      rate = rate / purchaseConversion.factor;
    }
  }
  return rate;
}

/** Stock quantity to 3 decimals; fractional Kg / Ltr sums otherwise pile up float noise (206.39999). */
export const roundQty = (n: any) => Math.round((Number(n) || 0) * 1000) / 1000;

export async function manageStock(params: StockManagerParams, attempt = 0): Promise<any> {
  const {
    adminId,
    productId,
    branchId,
    variant,
    qty,
    unitId,
    action,
    allowCreate = true,
    rate: overrideRate,
    rateIsBase = false,
    move,
  } = params;
  const ids = { adminid: adminId, branchid: branchId, productid: productId, variantid: variant?._id };

  if (!variant._id) throw new Error("Variant _id required");

  // Find stock record scoped by admin & branch
  let stock = await ProductBranchStock.findOne({
    adminid: adminId,
    productid: productId,
    variantid: variant._id,
    branchid: branchId,
  });
  const seenAt = (stock as any)?.updatedAt;
  const seenStock = stock && !(stock as any).$isDefault("currentstock") ? stock.currentstock : null;

  // Normalize quantity to base unit
  const qtyInBase = convertToBaseUnit(qty, unitId, variant);

  const rate =
    rateIsBase && overrideRate != null ? Number(overrideRate) || 0 : getPurchaseRate(variant, overrideRate);

  // TRANSFER_IN / TRANSFER_OUT are used only by Stock Adjustments (Excess /
  // Shortage). They move stock by a quantity and value it like a perpetual
  // inventory: incoming at its rate (weighted average), outgoing at the
  // CURRENT average cost — instead of re-valuing the whole stock at the
  // voucher's rate (a ₹0 / typo rate used to wipe the stock value).
  const isMovement = action === "TRANSFER_IN" || action === "TRANSFER_OUT";

  if (!stock) {
    if (!allowCreate) return null;

    if (isMovement) {
      // No row yet: a decrease must create NEGATIVE stock, not +qty, and an
      // adjustment is not opening stock.
      const q = action === "TRANSFER_OUT" ? -qtyInBase : qtyInBase;
      stock = await ProductBranchStock.create({
        adminid: adminId,
        productid: productId,
        variantid: variant._id,
        branchid: branchId,
        openingstock: 0,
        openingstockamount: 0,
        currentstock: q,
        currentstockamount: q * rate,
        closingstock: q,
        closingstockamount: q * rate,
        minimumstock: variant.minimumstock || 0,
        reorderlevel: variant.reorderlevel || 0,
        averagecost: rate,
      });
      await recordStockMove(ids, 0, Number(stock.currentstock || 0), move);
      return stock;
    }

    stock = await ProductBranchStock.create({
      adminid: adminId,
      productid: productId,
      variantid: variant._id,
      branchid: branchId,
      openingstock: qtyInBase,
      openingstockamount: qtyInBase * rate,
      currentstock: qtyInBase,
      currentstockamount: qtyInBase * rate,
      closingstock: qtyInBase,
      closingstockamount: qtyInBase * rate,
      minimumstock: variant.minimumstock || 0,
      reorderlevel: variant.reorderlevel || 0,
      averagecost: rate,
    });
    await recordStockMove(ids, 0, Number(stock.currentstock || 0), move);
    return stock;
  }

  // --- Update stock based on action ---
  switch (action) {
    case "SET":      // overwrite stock
    case "ADJUST":   // manual adjustment
      stock.currentstock = qtyInBase;
      break;

    case "PURCHASE":     // incoming purchase
    case "TRANSFER_IN":  // stock received from another branch
      stock.currentstock += qtyInBase;
      break;

    case "SALE":         // outgoing sale
    case "TRANSFER_OUT": // stock sent to another branch
      stock.currentstock -= qtyInBase;
      break;

    default:
      throw new Error(`Unknown stock action: ${action}`);
  }
  stock.currentstock = roundQty(stock.currentstock);

  if (isMovement) {
    const prevAvg = Number(stock.averagecost) > 0 ? Number(stock.averagecost) : rate;
    let amt = Number(stock.currentstockamount) || 0;
    if (action === "TRANSFER_IN") amt += qtyInBase * rate;
    else amt -= qtyInBase * prevAvg;
    // Nothing (or less than nothing) left on hand: value what remains at the
    // last average so a zero/negative quantity never carries a stray amount.
    if (stock.currentstock <= 0) amt = stock.currentstock * prevAvg;
    amt = Math.round(amt * 100) / 100;
    stock.currentstockamount = amt;
    stock.closingstock = stock.currentstock;
    stock.closingstockamount = amt;
    stock.averagecost = stock.currentstock > 0 ? amt / stock.currentstock : prevAvg;
  } else {
    // Always recalc amounts and closing stock
    stock.currentstockamount = stock.currentstock * rate;
    stock.closingstock = stock.currentstock;
    stock.closingstockamount = stock.currentstock * rate;
    stock.averagecost = rate;
  }

  // Write only if nobody changed the row since it was read; otherwise redo the whole move.
  const changes = stock.getChanges();
  if (Object.keys(changes).length) {
    const res = await ProductBranchStock.updateOne(
      { _id: stock._id, updatedAt: seenAt ?? null, currentstock: seenStock },
      changes
    );
    if (!res.matchedCount) {
      if (attempt >= 30) throw new Error("Stock was being changed by another entry at the same moment. Please save again.");
      await new Promise((r) => setTimeout(r, Math.random() * 20 * Math.min(attempt + 1, 5)));
      return manageStock(params, attempt + 1);
    }
    await recordStockMove(ids, Number(seenStock ?? 0), Number(stock.currentstock ?? 0), move);
  }
  return stock;
}

export async function getStockDetails(
  productId: Types.ObjectId,
  adminId?: Types.ObjectId,
  branchId?: Types.ObjectId,
  variantId?: Types.ObjectId
): Promise<{
  openingstock: number;
  closingstock: number;
  currentstock: number;
  openingstockamount: number;
  currentstockamount: number;
  closingstockamount: number;
}> {
  if (!productId) {
    return {
      openingstock: 0,
      closingstock: 0,
      currentstock: 0,
      openingstockamount: 0,
      currentstockamount: 0,
      closingstockamount: 0,
    };
  }

  const match: any = { productid: productId };
  if (adminId) match.adminid = adminId;
  if (branchId) match.branchid = branchId;
  if (variantId) match.variantid = variantId;

  const result = await ProductBranchStock.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        openingstock: { $sum: "$openingstock" },
        closingstock: { $sum: "$closingstock" },
        currentstock: { $sum: "$currentstock" },
        openingstockamount: { $sum: "$openingstockamount" },
        currentstockamount: { $sum: "$currentstockamount" },
        closingstockamount: { $sum: "$closingstockamount" },
      },
    },
  ]);

  return {
    openingstock: roundQty(result[0]?.openingstock),
    closingstock: roundQty(result[0]?.closingstock),
    currentstock: roundQty(result[0]?.currentstock),
    openingstockamount: result[0]?.openingstockamount || 0,
    currentstockamount: result[0]?.currentstockamount || 0,
    closingstockamount: result[0]?.closingstockamount || 0,
  };
}

