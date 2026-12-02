// Stock Transfer Voucher: debit from-branch, credit to-branch per line.

import React, { useState, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router";
import HomeLayout from "../../../layouts/home";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import { FaTrash, FaExchangeAlt, FaCalendarAlt, FaFileAlt } from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import { todayYMD } from "../../../utils/helper";
import {
  useTransferStockMutations,
  useTransferStockByIDQuery,
  useTransferStockProductsQuery,
  useTransferStockBranchesQuery,
} from "../../../graphql/hooks/transferstock";
import { BRANCH_REQUIRED } from "../../../utils/branch";
import { useOfflineNumber, savedOffline } from "../../../offline/billing";
import { OFFLINE_SAVED_MESSAGE } from "../../../offline/billing";
import { FormRules } from "../../../hooks/useformmode";
import SerialLines, { serialMismatch, type SerialItem } from "../../../components/seriallines";
import { useOptInOn } from "../../../hooks/useoptin";

// Types

interface Variant {
  id: string;
  name?: string;
  currentstock?: number;
  purchaserate?: number;
  baseunitid?: any;
  unitconversions?: { unitid: any; factor: number }[];
}

interface Product {
  id: string;
  name: string;
  productvariants?: Variant[];
}

interface TransferItem {
  productid: string;
  productname: string;
  variantid: string;
  variantname: string;
  availablestock: number;
  transferunitid: string;
  unitOptions: { label: string; value: string }[];
  transferqty: number;
  rate: number;
  amount: number;
  _variants: Variant[];
  serials?: string[] | null;
}

const emptyItem = (): TransferItem => ({
  productid: "",
  productname: "",
  variantid: "",
  variantname: "",
  availablestock: 0,
  transferunitid: "",
  unitOptions: [],
  transferqty: 0,
  rate: 0,
  amount: 0,
  _variants: [],
});

// Component

const TransferStockAddEdit: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);

  const { type, admin, branch, staff } = useAppSelector((state: any) => state.auth);
  const selectedBranchId = useAppSelector((state: any) => state.selectedBranch.branchId);
  const storedBranchId = localStorage.getItem("branchid") || "";
  const storedAdminId = localStorage.getItem("adminid") || "";

  const adminId =
    type === "admin" ? admin?.id
    : type === "branch" ? (branch?.admin?.id || admin?.id || storedAdminId)
    : type === "staff" ? (staff?.admin?.id || admin?.id || storedAdminId)
    : (admin?.id || storedAdminId);

  const { data: branchesData } = useTransferStockBranchesQuery();
  // firstBranchId fallback is for staff without a branch only; admin uses the chosen branch.
  const firstBranchId = branchesData?.getBranches?.[0]?.id || "";

  const fromBranchId =
    type === "admin" ? selectedBranchId
    : type === "branch" ? (branch?.id || selectedBranchId || storedBranchId || firstBranchId)
    : type === "staff" ? (staff?.branchid?.id || selectedBranchId || storedBranchId || firstBranchId)
    : (selectedBranchId || storedBranchId);

  const branches = branchesData?.getBranches || [];
  const fromBranchName = branches.find((b: any) => b.id === fromBranchId)?.branchname || fromBranchId;

  const { data: productData } = useTransferStockProductsQuery(true, 500, 0);
  const allProducts: Product[] = productData?.getProductServices ?? [];

  const { addTransferStockMutation, editTransferStockMutation } = useTransferStockMutations();
  const { data: editData, loading: editLoading } = useTransferStockByIDQuery(id || "");

  // ── Header state
  const [tobranchid, setTobranchid] = useState("");
  const [transferdate, setTransferdate] = useState(todayYMD());
  const [narration, setNarration] = useState("");

  // ── Items state
  const [items, setItems] = useState<TransferItem[]>([emptyItem()]);

  // ── Totals
  const totalAmount = items.reduce((s, i) => s + i.amount, 0);
  const totalQty = items.reduce((s, i) => s + i.transferqty, 0);

  // Load edit data once per voucher, so a second cache-and-network emit doesn't wipe user input.
  const hydratedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isEdit || !editData?.getTransferStockById || allProducts.length === 0) return;
    if (hydratedIdRef.current === id) return;
    hydratedIdRef.current = id ?? null;
    const doc = editData.getTransferStockById;

    setTobranchid(doc.tobranchid || "");
    setTransferdate(doc.transferdate || todayYMD());
    setNarration(doc.narration || "");

    const mapped: TransferItem[] = (doc.items || []).map((item: any) => {
      const product = allProducts.find((p) => p.id === item.productid);
      const variants = product?.productvariants ?? [];
      const variant = variants.find((v) => v.id === item.variantid);
      const unitOptions = buildUnitOptions(variant);

      return {
        productid: item.productid,
        productname: product?.name || "",
        variantid: item.variantid || "",
        variantname: variant?.name || "",
        availablestock: variant?.currentstock ?? 0,
        transferunitid: item.transferunitid || unitOptions[0]?.value || "",
        unitOptions,
        transferqty: item.transferqty,
        rate: item.rate ?? 0,
        amount: item.amount ?? 0,
        _variants: variants,
        serials: item.serials || null,
      };
    });

    setItems(mapped.length > 0 ? mapped : [emptyItem()]);
  }, [isEdit, id, editData, allProducts]);

  // ── Helpers

  const buildUnitOptions = (variant?: Variant): { label: string; value: string }[] => {
    if (!variant) return [];
    const opts: { label: string; value: string }[] = [];

    (variant.unitconversions || []).forEach((uc) => {
      const unitId = typeof uc.unitid === "object" ? uc.unitid.id : uc.unitid;
      const unitName = typeof uc.unitid === "object" ? uc.unitid.unitname : "Unit";
      if (unitId) opts.push({ label: unitName, value: unitId });
    });

    if (opts.length === 0 && variant.baseunitid) {
      const baseId = typeof variant.baseunitid === "object" ? variant.baseunitid.id : variant.baseunitid;
      const baseName = typeof variant.baseunitid === "object" ? variant.baseunitid.unitname : "Base Unit";
      if (baseId) opts.push({ label: baseName, value: baseId });
    }

    return opts;
  };

  const productOptions = allProducts.map((p) => ({
    label:
      p.name +
      (p.productvariants && p.productvariants.length > 1
        ? ` (${p.productvariants.length} variants)`
        : ""),
    value: p.id,
  }));

  const applyProduct = (rowIdx: number, product: Product, variant?: Variant) => {
    const v = variant ?? product.productvariants?.[0];
    const unitOptions = buildUnitOptions(v);
    setItems((prev) => {
      const next = [...prev];
      next[rowIdx] = {
        productid: product.id,
        productname: product.name,
        variantid: v?.id ?? "",
        variantname: v?.name ?? "",
        availablestock: v?.currentstock ?? 0,
        transferunitid: unitOptions[0]?.value ?? "",
        unitOptions,
        transferqty: 0,
        rate: v?.purchaserate ?? 0,
        amount: 0,
        _variants: product.productvariants ?? [],
      };
      return next;
    });
  };

  const applyVariant = (rowIdx: number, variantId: string) => {
    setItems((prev) => {
      const next = [...prev];
      const item = next[rowIdx];
      const product = allProducts.find((p) => p.id === item.productid);
      const v = item._variants.find((v) => v.id === variantId);
      if (!v || !product) return prev;
      const unitOptions = buildUnitOptions(v);
      next[rowIdx] = {
        ...item,
        variantid: v.id,
        variantname: v.name ?? "",
        availablestock: v.currentstock ?? 0,
        transferunitid: unitOptions[0]?.value ?? "",
        unitOptions,
        transferqty: 0,
        rate: v.purchaserate ?? 0,
        amount: 0,
      };
      return next;
    });
  };

  const updateField = (rowIdx: number, field: "transferqty" | "rate", raw: string) => {
    const val = Math.max(0, Number(raw) || 0);
    setItems((prev) => {
      const next = [...prev];
      const item = { ...next[rowIdx], [field]: val };
      item.amount = item.transferqty * item.rate;
      next[rowIdx] = item;
      return next;
    });
  };

  const addRow = () => setItems((prev) => [...prev, emptyItem()]);
  const removeRow = (idx: number) =>
    setItems((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      return next.length === 0 ? [emptyItem()] : next;
    });

  // ── Validation
  // IMEI / Serial No. module: the units that move to the To branch.
  const serialsOn = useOptInOn("serials");
  const isSerialised = (pid: string) => !!(allProducts as any[]).find((p) => p.id === pid)?.isserialised;
  const serialItems: SerialItem[] = items.map((i) => ({ productid: i.productid, variantid: i.variantid || null, name: [i.productname, i.variantname].filter(Boolean).join(" - "), qty: Number(i.transferqty) || 0, serials: i.serials }));

  const validate = (): string | null => {
    // Source branch comes from the header; on "All Branches" there is none.
    if (!fromBranchId) return BRANCH_REQUIRED;
    if (!tobranchid) return "Please select a destination branch.";
    if (tobranchid === fromBranchId) return "From and To branch cannot be the same.";
    if (!transferdate) return "Transfer date is required.";

    const validItems = items.filter((i) => i.productid && i.transferqty > 0);
    if (validItems.length === 0) return "Add at least one item with quantity > 0.";
    const serialGap = serialsOn && serialMismatch(serialItems, isSerialised);
    if (serialGap) return `${serialGap.name}: pick one IMEI / Serial No. for each of the ${serialGap.qty} units.`;

    // Compare in base units, summed per variant, adding back what this voucher already moved.
    const toBase = (it: TransferItem) => {
      const v = it._variants.find((x) => x.id === it.variantid);
      const baseId = typeof v?.baseunitid === "object" ? v?.baseunitid?.id : v?.baseunitid;
      if (!v || !it.transferunitid || it.transferunitid === baseId) return it.transferqty;
      const conv = (v.unitconversions || []).find(
        (u) => (typeof u.unitid === "object" ? u.unitid?.id : u.unitid) === it.transferunitid
      );
      const f = Number(conv?.factor) || 0;
      return f > 0 ? it.transferqty * f : it.transferqty;
    };
    const keyOf = (pid: string, vid: string) => `${pid}_${vid || ""}`;
    const giveBack = new Map<string, number>();
    const original = isEdit ? editData?.getTransferStockById : null;
    if (original && original.frombranchid === fromBranchId) {
      for (const it of original.items || []) {
        const prod = allProducts.find((p) => p.id === it.productid);
        const v = prod?.productvariants?.find((x) => x.id === it.variantid);
        const tmp = { ...emptyItem(), variantid: it.variantid || "", transferunitid: it.transferunitid || "", transferqty: Number(it.transferqty) || 0, _variants: v ? [v] : [] };
        const k = keyOf(it.productid, it.variantid);
        giveBack.set(k, (giveBack.get(k) || 0) + toBase(tmp));
      }
    }
    const need = new Map<string, { qty: number; item: TransferItem }>();
    for (const item of validItems) {
      const k = keyOf(item.productid, item.variantid);
      const cur = need.get(k) || { qty: 0, item };
      cur.qty += toBase(item);
      need.set(k, cur);
    }
    for (const [k, { qty, item }] of need) {
      const available = (Number(item.availablestock) || 0) + (giveBack.get(k) || 0);
      if (qty > available) {
        return `"${item.productname}${item.variantname ? ` (${item.variantname})` : ""}" — transfer qty (${qty} base units) exceeds available stock (${available}).`;
      }
    }
    return null;
  };

  // ── Submit
  // Offline without network: this device's provisional TR- number (OFFLINE.md).
  const { number: offlineNo } = useOfflineNumber("transferstock", !isEdit);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validate();
    if (err) {
      dispatch(showMessage({ message: err, type: "error" }));
      return;
    }

    const creatorName =
      type === "admin" ? admin?.name
      : type === "branch" ? branch?.branchname || branch?.name
      : type === "staff" ? staff?.name
      : undefined;

    const validItems = items.filter((i) => i.productid && i.transferqty > 0);

    const input = {
      frombranchid: fromBranchId,
      tobranchid,
      transferdate,
      narration,
      admin: adminId,
      totalamount: totalAmount,
      createdby_id: admin?.id || branch?.id || staff?.id,
      createdby_name: creatorName,
      createdby_type: type || "admin",
      items: validItems.map((i) => ({
        productid: i.productid,
        variantid: i.variantid || undefined,
        transferunitid: i.transferunitid || undefined,
        transferqty: i.transferqty,
        rate: i.rate,
        amount: i.amount,
        ...(serialsOn && isSerialised(i.productid) ? { serials: (i.serials || []).slice(0, i.transferqty) } : {}),
      })),
    };

    try {
      if (isEdit && id) {
        const r = await editTransferStockMutation({ variables: { id, input } });
        dispatch(showMessage({ message: savedOffline(r?.data?.editTransferStock) ? OFFLINE_SAVED_MESSAGE : "Transfer voucher updated successfully!", type: "success" }));
      } else {
        const r = await addTransferStockMutation({ variables: { input: { ...input, ...(offlineNo ? { vouchernumber: offlineNo } : {}) } } });
        dispatch(showMessage({ message: savedOffline(r?.data?.addTransferStock) ? OFFLINE_SAVED_MESSAGE : "Stock transferred successfully!", type: "success" }));
      }
      navigate("/transferstock");
    } catch (error: any) {
      dispatch(showMessage({ message: error.message || "Operation failed!", type: "error" }));
    }
  };

  // Render
  if (isEdit && editLoading) {
    return (
      <HomeLayout>
        <div className="flex items-center justify-center h-64 text-gray-500 text-sm">
          Loading transfer voucher…
        </div>
      </HomeLayout>
    );
  }

  const toBranchOptions = branches
    .filter((b: any) => b.id !== fromBranchId)
    .map((b: any) => ({ label: `${b.branchname} (${b.branchcode})`, value: b.id }));

  return (
    <HomeLayout>
      <FormPage
        breadcrumb="Transfer Stock"
        title={isEdit ? "Edit Transfer Stock" : "Add Transfer Stock"}
        onSave={() => handleSubmit({ preventDefault() {} } as React.FormEvent)}
        onCancel={() => navigate("/transferstock")}
        saveLabel={isEdit ? "Update Transfer" : "Save Transfer"}
      >
        <div className="space-y-5 text-sm">

          {/* ── Voucher Header ──────────────────────────────────────────────── */}
          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-semibold px-2">Voucher Details</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

              {/* From Branch — read-only display */}
              <FormField label="From Branch" name="frombranch" type="text" value={fromBranchName || "—"} onChange={() => {}} disabled />

              {/* To Branch */}
              <FormField
                label="To Branch"
                name="tobranchid"
                type="select"
                searchable
                value={tobranchid}
                onChange={(e: any) => setTobranchid(e.target.value)}
                options={toBranchOptions}
                placeholder="Select destination branch…"
                icon={<FaExchangeAlt />}
                required
              />

              {/* Date */}
              <FormField
                label="Transfer Date"
                name="transferdate"
                type="date"
                value={transferdate}
                onChange={(e: any) => setTransferdate(e.target.value)}
                icon={<FaCalendarAlt />}
                required
              />

              {/* Narration */}
              <FormField
                label="Narration / Remarks"
                name="narration"
                type="text"
                value={narration}
                onChange={(e: any) => setNarration(e.target.value)}
                placeholder="Reason for transfer…"
                icon={<FaFileAlt />}
              />
            </div>
          </fieldset>

          {/* ── Items ───────────────────────────────────────────────────────── */}
          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-semibold px-2">Transfer Items</legend>

            {/* Desktop column headers */}
            <div className="hidden lg:grid lg:grid-cols-[2fr_1fr_90px_100px_100px_90px_90px_32px] gap-2 mb-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wide border-b border-slate-200 pb-1.5">
              <div>Product</div>
              <div>Variant</div>
              <div className="text-center">Avail. Stock</div>
              <div className="text-center">Unit</div>
              <div className="text-center">Transfer Qty</div>
              <div className="text-right">Rate (₹)</div>
              <div className="text-right">Amount (₹)</div>
              <div />
            </div>

            {/* Item rows */}
            {items.map((item, rowIdx) => {
              const variantOptions = item._variants.map((v) => ({
                label: v.name || "Default",
                value: v.id,
              }));
              const overStock = item.transferqty > 0 && item.transferqty > item.availablestock;

              return (
                <div
                  key={rowIdx}
                  className="grid grid-cols-1 lg:grid-cols-[2fr_1fr_90px_100px_100px_90px_90px_32px] gap-2 items-start mb-2 pb-2 border-b border-slate-100 last:border-0 last:pb-0 last:mb-0"
                >
                  {/* Product */}
                  <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-medium text-slate-600 lg:hidden">Product</span>
                  <FormField
                    label=""
                    name={`productid-${rowIdx}`}
                    type="select"
                    searchable
                    value={item.productid}
                    onChange={(e: any) => {
                      const prod = allProducts.find((p) => p.id === e.target.value);
                      if (prod) applyProduct(rowIdx, prod);
                      else setItems((prev) => { const n=[...prev]; n[rowIdx]=emptyItem(); return n; });
                    }}
                    options={productOptions}
                    placeholder="Search product…"
                  />
                  </div>

                  {/* Variant */}
                  <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-medium text-slate-600 lg:hidden">Variant</span>
                  <FormField
                    label=""
                    name={`variantid-${rowIdx}`}
                    type="select"
                    searchable={item._variants.length > 6}
                    value={item.variantid}
                    onChange={(e: any) => applyVariant(rowIdx, e.target.value)}
                    options={variantOptions}
                    disabled={!item.productid || item._variants.length <= 1}
                    placeholder="Variant"
                  />
                  </div>

                  {/* Available Stock */}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[12px] font-medium text-slate-600 lg:hidden">Avail. Stock</span>
                    <div className={`flex items-center justify-center border rounded-md px-2 h-8 ${
                      overStock ? "border-rose-400 bg-rose-50" : "border-slate-200 bg-slate-50"
                    }`}>
                      <span className={`font-medium text-[13px] ${overStock ? "text-rose-600" : "text-slate-600"}`}>
                        {item.availablestock}
                      </span>
                    </div>
                    {overStock && (
                      <span className="text-[11px] text-rose-600">Exceeds stock</span>
                    )}
                  </div>

                  {/* Unit */}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[12px] font-medium text-slate-600 lg:hidden">Unit</span>
                    {item.unitOptions.length > 1 ? (
                      <FormField label="" name={`unit${rowIdx}`} type="select" value={item.transferunitid} options={item.unitOptions}
                        onChange={(e: any) =>
                          e.target.value && setItems((prev) => {
                            const next = [...prev];
                            next[rowIdx] = { ...next[rowIdx], transferunitid: e.target.value };
                            return next;
                          })
                        } />
                    ) : (
                      <div className="flex items-center border border-slate-200 rounded-md px-2 h-8 bg-slate-50">
                        <span className="text-slate-600 text-[13px] truncate">
                          {item.unitOptions[0]?.label || "—"}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Transfer Qty */}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[12px] font-medium text-slate-600 lg:hidden">Transfer Qty</span>
                    <div className={`flex items-center border rounded-md px-2 h-8 ${
                      overStock
                        ? "border-rose-400 focus-within:ring-1 focus-within:ring-rose-400"
                        : "border-slate-300 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500"
                    }`}>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.transferqty === 0 ? "" : item.transferqty}
                        onChange={(e) => updateField(rowIdx, "transferqty", e.target.value)}
                        onFocus={(e) => e.target.select()}
                        placeholder="0"
                        className={`w-full text-right bg-transparent outline-none text-[13px] font-semibold ${
                          overStock ? "text-rose-700" : "text-slate-800"
                        }`}
                      />
                    </div>
                  </div>

                  {/* Rate */}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[12px] font-medium text-slate-600 lg:hidden">Rate (₹)</span>
                    <div className="flex items-center border border-slate-300 rounded-md px-2 h-8 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.rate}
                        onChange={(e) => updateField(rowIdx, "rate", e.target.value)}
                        onFocus={(e) => e.target.select()}
                        className="w-full text-right bg-transparent outline-none text-[13px]"
                      />
                    </div>
                  </div>

                  {/* Amount */}
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[12px] font-medium text-slate-600 lg:hidden">Amount (₹)</span>
                    <div className="flex items-center justify-end border border-slate-200 rounded-md px-2 h-8 bg-slate-50">
                      <span className="text-slate-800 font-semibold text-[13px]">
                        {item.amount.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Delete */}
                  <div className="flex items-start justify-center">
                    <button
                      type="button"
                      onClick={() => removeRow(rowIdx)}
                      className="w-8 h-8 flex items-center justify-center border border-rose-200 text-rose-500 hover:bg-rose-50 rounded-md transition-colors"
                      title="Remove row"
                    >
                      <FaTrash size={12} />
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={addRow}
              className="mt-2 inline-flex h-8 items-center rounded-md border border-indigo-300 bg-white px-3 text-[13px] font-medium text-indigo-600 hover:bg-indigo-50"
            >
              + Add Row
            </button>
          </fieldset>
          <SerialLines mode="transfer" items={serialItems} serialised={isSerialised} branchId={fromBranchId || null}
            onChange={(i, serials) => setItems((list) => list.map((x, j) => (j === i ? { ...x, serials } : x)))} />

          {/* ── Summary ─────────────────────────────────────────────────────── */}
          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-semibold px-2">Summary</legend>
            <div className="flex flex-wrap gap-6 justify-end items-center text-[13px]">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Total Items:</span>
                <span className="font-semibold text-slate-800">
                  {items.filter((i) => i.productid).length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Total Qty Transferred:</span>
                <span className="font-semibold text-slate-800">{totalQty.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Total Value:</span>
                <span className="font-semibold text-indigo-700 text-[15px]">₹{totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </fieldset>
        </div>
      </FormPage>
    </HomeLayout>
  );
};

const TransferStockAddEditWithRules = (props: any) => (
  <FormRules module="transferstock">
    <TransferStockAddEdit {...props} />
  </FormRules>
);

export default TransferStockAddEditWithRules;
