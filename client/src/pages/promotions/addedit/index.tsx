import React, { useEffect, useMemo, useState } from "react";
import { FormRules } from "../../../hooks/useformmode";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery } from "@apollo/client";
import HomeLayout from "../../../layouts/home";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import { FaTrash } from "react-icons/fa";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import { todayYMD, normalizeToYMD } from "../../../utils/helper";
import { partyLabel } from "../../../utils/partylabel";
import { useAddNew, ITEM_QUERIES } from "../../../hooks/useaddnew";
import { PartyQuickAdd } from "../../../components/posaddcustomer";
import { useAccountsLiteQuery } from "../../../graphql/hooks/accounts";
import { useStaffQuery } from "../../../graphql/hooks/staffaccounts";
import { ADD_PROMOTION, EDIT_PROMOTION, GET_PROMOTION_BY_ID, GET_PROMOTION_PRODUCTS } from "../../../graphql/queries/promotion";

type Line = { productid: string; variantid: string; quantity: number; rate: number };
const emptyLine = (): Line => ({ productid: "", variantid: "", quantity: 0, rate: 0 });
const BOX = "flex items-center h-8 rounded-md border border-slate-300 bg-white px-2.5 text-[13px] focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500";

// Targets are counted in sales value, so a promotion is valued at the sale rate.
const rateOf = (v: any) => Number(v?.unitprices?.[0]?.salesrate) || 0;

const PromotionAddEdit: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const { type, staff } = useAppSelector((s: any) => s.auth);
  const settings = useAppSelector((s: any) => s.adminsettings?.settings);

  const [date, setDate] = useState(todayYMD());
  const [staffid, setStaffid] = useState(type === "staff" ? staff?.id || "" : "");
  const [partyid, setPartyid] = useState("");
  const [storename, setStorename] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);

  const { data: accountData } = useAccountsLiteQuery();
  const { data: staffData } = useStaffQuery();
  const { data: productData } = useQuery(GET_PROMOTION_PRODUCTS, { variables: { filter: { status: true } }, fetchPolicy: "cache-and-network" });
  const products: any[] = useMemo(() => productData?.getProductServices || [], [productData]);
  const [partyOpen, setPartyOpen] = useState(false);
  const addItem = useAddNew("/products/addedit", ITEM_QUERIES);
  const { data: editData } = useQuery(GET_PROMOTION_BY_ID, { variables: { id }, skip: !id, fetchPolicy: "network-only" });
  const [addPromotion] = useMutation(ADD_PROMOTION);
  const [editPromotion] = useMutation(EDIT_PROMOTION);
  const saved = editData?.getPromotionById;

  useEffect(() => {
    if (!saved) return;
    setDate(normalizeToYMD(saved.promotiondate) || todayYMD());
    setStaffid(saved.staffid?.id || "");
    setPartyid(saved.partyid?.id || "");
    setStorename(saved.storename || "");
    setNotes(saved.notes || "");
    setLines((saved.items || []).map((l: any) => ({ productid: l.productid?.id || "", variantid: l.variantid || "", quantity: Number(l.quantity) || 0, rate: Number(l.rate) || 0 })));
  }, [saved]);

  const productOptions = useMemo(() => products.map((p) => ({ value: p.id, label: p.name })), [products]);
  const partyOptions = useMemo(() => (accountData?.getAccounts || []).map((a: any) => ({ value: a.id, label: partyLabel(a) })), [accountData]);
  const staffOptions = useMemo(
    // Promotions are run by staff, not salesmen or delivery boys.
    () => (staffData?.getStaffAccounts || []).filter((s: any) => s.status !== false && (!s.role || s.role === "staff")).map((s: any) => ({ value: s.id, label: s.name })),
    [staffData]
  );
  const total = lines.reduce((t, l) => t + l.quantity * l.rate, 0);
  // Switch values a new entry is saved with; an edit keeps the ones it was saved with.
  const deducts = isEdit ? !!saved?.deductstock : settings?.promotionDeductStock === true;
  const reduces = isEdit ? !!saved?.reducetarget : settings?.promotionReducesTarget === true;

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickProduct = (i: number, pid: string) => {
    const v = products.find((p) => p.id === pid)?.productvariants?.[0];
    setLine(i, { productid: pid, variantid: v?.id || "", rate: rateOf(v) });
  };

  const save = async () => {
    const items = lines.filter((l) => l.productid && l.quantity > 0).map(({ productid, variantid, quantity, rate }) => ({ productid, variantid: variantid || undefined, quantity, rate }));
    if (!staffid) return dispatch(showMessage({ message: "Select the staff member.", type: "error" }));
    if (!items.length) return dispatch(showMessage({ message: "Add at least one product with a quantity.", type: "error" }));
    const input = { promotiondate: date, staffid, partyid: partyid || null, storename: storename.trim(), notes: notes.trim(), items };
    setSaving(true);
    try {
      if (isEdit) await editPromotion({ variables: { id, input } });
      else await addPromotion({ variables: { input: { ...input, clientRequestId: `promo-${Date.now()}` } } });
      dispatch(showMessage({ message: isEdit ? "Promotion updated." : "Promotion saved.", type: "success" }));
      navigate("/promotions");
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Could not save the promotion.", type: "error" }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <HomeLayout>
      <FormRules module="promotions">
      <FormPage
        breadcrumb="Promotions"
        title={isEdit ? `Edit Promotion ${saved?.billnumber || ""}` : "New Promotion"}
        onSave={save}
        onCancel={() => navigate("/promotions")}
        saveLabel={saving ? "Saving…" : isEdit ? "Update Promotion" : "Save Promotion"}
        saveDisabled={saving}
      >
        <div className="space-y-5 text-[13px]">
          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-semibold px-2">Promotion Details</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField label="Date" name="promotiondate" type="date" value={date} onChange={(e: any) => setDate(e.target.value)} required />
              <FormField label="Staff Member" name="staffid" type="select" searchable value={staffid} options={staffOptions}
                onChange={(e: any) => setStaffid(e.target.value)} disabled={type === "staff"} required />
              <FormField label="Party (Store)" name="partyid" type="select" searchable addable onAddNew={() => setPartyOpen(true)} value={partyid}
                options={partyOptions} onChange={(e: any) => setPartyid(e.target.value)} />
              <FormField label="Store Name (if not a party)" name="storename" value={storename} onChange={(e: any) => setStorename(e.target.value)} />
              <div className="sm:col-span-2">
                <FormField label="Notes" name="notes" value={notes} onChange={(e: any) => setNotes(e.target.value)} placeholder="e.g. tasting at counter, feedback" />
              </div>
            </div>
            <p className="mt-3 text-[12px] text-slate-500">
              Stock: <b>{deducts ? "taken out" : "not changed"}</b> · Staff target: <b>{reduces ? "value comes off the achievement" : "no effect"}</b>
              {!isEdit && " (Business Settings → Promotions)"}
            </p>
          </fieldset>

          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-semibold px-2">Products Given</legend>
            <div className="hidden sm:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_100px_120px_120px_32px] gap-2 px-1 pb-2 mb-2 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
              <div>Product</div><div>Variant</div><div className="text-right">Qty</div><div className="text-right">Rate (₹)</div><div className="text-right">Value (₹)</div><div />
            </div>
            {lines.map((l, i) => {
              const variants: any[] = products.find((p) => p.id === l.productid)?.productvariants || [];
              const stock = Number(variants.find((v) => v.id === l.variantid)?.currentstock) || 0;
              const short = deducts && !!l.productid && l.quantity > stock;
              return (
                <div key={i} className="grid grid-cols-2 sm:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_100px_120px_120px_32px] gap-2 items-start py-2 px-1 border-b border-slate-100 last:border-0">
                  <div className="col-span-2 sm:col-span-1 min-w-0">
                    <FormField label="" name={`product-${i}`} type="select" searchable addable onAddNew={addItem} value={l.productid}
                      options={productOptions} onChange={(e: any) => pickProduct(i, e.target.value)} placeholder="Search product…" />
                  </div>
                  <div className="col-span-2 sm:col-span-1 min-w-0">
                    <FormField label="" name={`variant-${i}`} type="select" searchable value={l.variantid}
                      options={variants.map((v) => ({ value: v.id, label: v.name || "Default" }))}
                      onChange={(e: any) => setLine(i, { variantid: e.target.value, rate: rateOf(variants.find((v) => v.id === e.target.value)) })}
                      disabled={variants.length <= 1} />
                  </div>
                  <div>
                    <div className={`${BOX} ${short ? "border-rose-500" : ""}`}>
                      <input type="number" min="0" step="0.01" value={l.quantity || ""} placeholder="0"
                        onChange={(e) => setLine(i, { quantity: Number(e.target.value) || 0 })} className="w-full min-w-0 text-right bg-transparent outline-none" />
                    </div>
                    {short && <p className="mt-0.5 text-[11px] text-rose-600">Only {stock} in stock</p>}
                  </div>
                  <div className={BOX}>
                    <input type="number" min="0" step="0.01" value={l.rate || ""} placeholder="0.00"
                      onChange={(e) => setLine(i, { rate: Number(e.target.value) || 0 })} className="w-full min-w-0 text-right bg-transparent outline-none" />
                  </div>
                  <div className={`${BOX} justify-end bg-slate-50 font-semibold`}>{(l.quantity * l.rate).toFixed(2)}</div>
                  <button type="button" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [emptyLine()]))}
                    className="h-8 w-8 flex items-center justify-center rounded-md border border-rose-200 text-rose-400 hover:bg-rose-500 hover:text-white" aria-label="Remove row">
                    <FaTrash size={11} />
                  </button>
                </div>
              );
            })}
            <div className="mt-3 flex items-center justify-between">
              <button type="button" onClick={() => setLines((ls) => [...ls, emptyLine()])}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-dashed border-indigo-300 text-[13px] font-medium text-indigo-600 hover:bg-indigo-50">
                + Add Product Row
              </button>
              <span className="text-slate-500">Total Value: <b className="text-indigo-600">₹{total.toFixed(2)}</b></span>
            </div>
          </fieldset>
        </div>
        <PartyQuickAdd open={partyOpen} onClose={() => setPartyOpen(false)} onPicked={(id) => setPartyid(id)} />
      </FormPage>
      </FormRules>
    </HomeLayout>
  );
};

export default PromotionAddEdit;
