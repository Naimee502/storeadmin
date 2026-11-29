// Add / Edit a Sales Return: ?fromInvoice=<id>, /:id, or pick an invoice; qty also checked server-side.

import React, { useEffect, useMemo, useState } from "react";
import SerialLines from "../../../components/seriallines";
import { useNavigate, useParams, useLocation } from "react-router";
import HomeLayout from "../../../layouts/home";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import ReturnItemsTable from "../../../components/returnitemstable";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import {
  useSalesReturnByIDQuery,
  useSalesReturnMutations,
  useSalesReturnsFormQuery,
} from "../../../graphql/hooks/salesreturn";
import {
  useSalesInvoicesHistoryQuery,
  useSalesInvoiceByIDQuery,
} from "../../../graphql/hooks/salesinvoice";
import OtherChargesSection, { type OtherCharge } from "../../../components/othercharges";
import { OfflineNumberNote, savedOffline as wasSavedOffline, useOfflineNumber } from "../../../offline/billing";
import { OFFLINE_SAVED_MESSAGE } from "../../../offline/billing";
import { isOfflineEnabled } from "../../../offline/settings";
import { isOwnDeviceNumber } from "../../../offline/device";
import { partyLabel } from "../../../utils/partylabel";
import { fieldOn, useFormMode, FormRules } from "../../../hooks/useformmode";

type Line = {
  productserviceid: string;
  productName: string;
  variantid?: string;
  variantName?: string;
  salesunitid?: string;
  unitqty: number;
  gst: number;
  rate: number;
  discount: number;
  qty: number;        // returnable qty entered by user
  originalQty: number;
  amount: number;
  serials?: string[] | null;
};

const todayStr = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const AddEditSalesReturn: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const isEdit = Boolean(id);

  const queryParams = new URLSearchParams(location.search);
  const fromInvoiceParam = queryParams.get("fromInvoice");

  const { type, admin, branch, staff } = useAppSelector((s: any) => s.auth);
  const adminId =
    type === "admin" ? admin?.id :
    type === "branch" ? branch?.admin?.id :
    type === "staff" ? staff?.admin?.id : undefined;
  const selectedBranchId = useAppSelector((s: any) => s.selectedBranch?.branchId);
  const branchId = type === "branch" ? branch?.id :
                   type === "staff" ? staff?.branchid?.id :
                   selectedBranchId;

  const creator = useMemo(() => {
    if (type === "admin" && admin) return { id: admin.id, name: admin.name, type: "admin" };
    if (type === "branch" && branch) return { id: branch.id, name: branch.branchname || "Branch", type: "branch" };
    if (type === "staff" && staff) return { id: staff.id, name: staff.name, type: "staff" };
    return { id: "", name: "Unknown", type: "unknown" };
  }, [type, admin, branch, staff]);

  const { data: salesReturnsData } = useSalesReturnsFormQuery();
  // Memoised: a fresh [] each render re-ran the source fill and reset ticked qty.
  const salesReturns: any[] = useMemo(() => salesReturnsData?.getSalesReturns || [], [salesReturnsData]);

  // Source invoice selection
  const [sourceInvoiceId, setSourceInvoiceId] = useState(fromInvoiceParam || "");

  // Form state
  const [returndate, setReturndate] = useState(todayStr());
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [refundMode, setRefundMode] = useState("auto");   // auto | advance | skip
  const [paymentType, setPaymentType] = useState("");
  const [partyacc, setPartyacc] = useState<any>(null);
  const [billtype, setBilltype] = useState("");
  const [taxorsupplytype, setTaxOrSupplyType] = useState("");
  const [invoicetype, setInvoiceType] = useState("retail");
  const [isservice, setIsService] = useState(false);
  const [salesmenid, setSalesmenid] = useState<string | undefined>(undefined);
  const [billnumber, setBillnumber] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [otherCharges, setOtherCharges] = useState<OtherCharge[]>([]);
  const [roundOff, setRoundOff] = useState<number | "">("");
  const [invoiceDiscount, setInvoiceDiscount] = useState<number | "">("");
  const [invoiceDiscountType, setInvoiceDiscountType] = useState("amount");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [transportName, setTransportName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [ewayBillNo, setEwayBillNo] = useState("");
  const [distance, setDistance] = useState<number | "">("");

  // Existing return (edit mode)
  const { data: existingData } = useSalesReturnByIDQuery(id || "");
  // Source invoice details
  const { data: sourceInvData } = useSalesInvoiceByIDQuery(sourceInvoiceId || "");
  // List of invoices for the picker
  // Lite invoice list (cancelled left out, as before) for the picker.
  const { active: activeInvoices } = useSalesInvoicesHistoryQuery();
  const invoiceOptions = useMemo(() => {
    // Calculate how much has been returned for each item in each invoice
    const returnedByInvoiceAndItem = new Map<string, Record<string, number>>();

    salesReturns
      .filter((ret: any) => ret.status === true)  // Only active returns
      .forEach((ret: any) => {
        const invoiceId = ret.sourceInvoiceId;
        if (!returnedByInvoiceAndItem.has(invoiceId)) {
          returnedByInvoiceAndItem.set(invoiceId, {});
        }
        const itemMap = returnedByInvoiceAndItem.get(invoiceId)!;

        (ret.productservice ?? []).forEach((line: any) => {
          const pid = line.productserviceid?.id ?? line.productserviceid ?? "";
          const vid = line.variantid?.id ?? line.variantid ?? "";
          const key = `${pid}_${vid}`;
          itemMap[key] = (itemMap[key] || 0) + (line.qty || 0);
        });
      });

    // Filter invoices: only exclude if ALL items have been fully returned
    return activeInvoices
      .filter((inv: any) => {
        const returnedItems = returnedByInvoiceAndItem.get(inv.id);

        // If no returns for this invoice, include it
        if (!returnedItems) return true;

        // Check if ALL items have been fully returned
        const allItemsFullyReturned = (inv.productservice ?? []).every((line: any) => {
          const pid = line.productserviceid?.id ?? line.productserviceid ?? "";
          const vid = line.variantid?.id ?? line.variantid ?? "";
          const key = `${pid}_${vid}`;
          const invoicedQty = line.qty || 0;
          const returnedQty = returnedItems[key] || 0;
          return returnedQty >= invoicedQty;
        });

        // Include invoice if NOT all items are fully returned (still has returnable items)
        return !allItemsFullyReturned;
      })
      .map((inv: any) => {
        const returnedItems = returnedByInvoiceAndItem.get(inv.id) || {};
        const remainingQty = (inv.productservice ?? []).reduce((sum: number, line: any) => {
          const pid = line.productserviceid?.id ?? line.productserviceid ?? "";
          const vid = line.variantid?.id ?? line.variantid ?? "";
          const key = `${pid}_${vid}`;
          const invoicedQty = line.qty || 0;
          const returnedQty = returnedItems[key] || 0;
          return sum + Math.max(0, invoicedQty - returnedQty);
        }, 0);

        return {
          value: inv.id,
          label: `INV-${inv.billnumber} · ${inv.partyacc?.accountname ?? "?"} · ₹${inv.totalamount} · Remaining: ${remainingQty}`,
        };
      });
  }, [activeInvoices, salesReturns]);

  // Mutations
  const { addSalesReturnMutation, editSalesReturnMutation } = useSalesReturnMutations();

  const salesReturnFormPermissions = useAppSelector(state => state.permissions.permissions?.formPermissions?.salesreturn || {});
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => {
    return fieldOn(salesReturnFormPermissions, fieldId, formMode);
  };

  // Hydrate from existing return when editing (once per return).
  const filledEdit = React.useRef("");
  useEffect(() => {
    if (!isEdit) return;
    const ret = existingData?.getSalesReturnById;
    if (!ret || filledEdit.current === ret.id) return;
    filledEdit.current = ret.id;
    setSourceInvoiceId(ret.sourceInvoiceId);
    setReturndate(ret.returndate || todayStr());
    setReason(ret.reason || "");
    setNotes(ret.notes || "");
    setRefundMode(ret.refundMode || "auto");
    setPaymentType(ret.paymenttype || "");
    setPartyacc(ret.partyacc);
    setBilltype(ret.billtype || "");
    setBillnumber(ret.billnumber || "");
    setTaxOrSupplyType(ret.taxorsupplytype || "");
    setInvoiceType(ret.invoicetype || "retail");
    setIsService(!!ret.isservice);
    setSalesmenid(ret.salesmenid?.id);

    setOtherCharges(ret.othercharges?.map((c: any) => ({
      ledgerid: c.ledgerid?.id || "",
      ledgername: c.ledgerid?.ledgername || c.ledgername || "",
      amount: c.amount || 0,
      gstpercent: c.gstpercent || 0,
      gstamount: c.gstamount || 0,
      totalamount: c.totalamount || 0,
      remarks: c.remarks || "",
    })) || []);
    setRoundOff(ret.roundoff || "");
    setInvoiceDiscount(ret.invoicediscount || "");
    setInvoiceDiscountType(ret.invoicediscounttype || "amount");
    setDeliveryDate(ret.deliverydate || "");
    setDueDate(ret.duedate || "");
    setTransportName(ret.transportname || "");
    setVehicleNumber(ret.vehiclenumber || "");
    setEwayBillNo(ret.ewaybillno || "");
    setDistance(ret.distance || "");

    setLines(
      (ret.productservice ?? []).map((p: any) => ({
        productserviceid: p.productserviceid?.id ?? p.productserviceid,
        productName: p.productserviceid?.name ?? "Item",
        variantid: p.variantid?.id ?? undefined,
        variantName: p.variantid?.name,
        salesunitid: p.salesunitid?.id,
        unitqty: p.unitqty || 1,
        gst: p.gst || 0,
        rate: p.rate || 0,
        discount: p.discount || 0,
        qty: p.qty || 0,
        originalQty: p.qty || 0,
        amount: p.amount || 0,
        serials: p.serials || null,
      }))
    );
  }, [isEdit, existingData]);

  const { number: offlineNo, noDevice } = useOfflineNumber("salesreturn", !isEdit);

  // Auto-calculate bill number for new returns
  useEffect(() => {
    if (isEdit) return;
    // Offline mode without network: this device's own series (null and false otherwise).
    if (offlineNo || noDevice) {
      setBillnumber(offlineNo || "");
      return;
    }
    // Back online: drop the device number shown while offline.
    if (isOfflineEnabled() && isOwnDeviceNumber("salesreturn", billnumber)) {
      setBillnumber("");
      return;
    }
    if (sourceInvoiceId) return; // Wait for source invoice to be selected
    if (billnumber) return; // Already set

    // When no source invoice is selected in new mode, auto-calculate bill number
    if (salesReturns.length > 0) {
      const billNumbers = salesReturns.map((ret) => ret.billnumber).filter(Boolean);
      const lastBillNumber = [...billNumbers].sort().pop();
      const nextBillNumber = (parseInt(lastBillNumber || "0", 10) + 1)
        .toString()
        .padStart(6, "0");
      setBillnumber(nextBillNumber);
    } else {
      setBillnumber("000001");
    }
  }, [isEdit, sourceInvoiceId, billnumber, offlineNo, noDevice]);

  // Hydrate from source invoice when adding/converting: once per invoice, again when returns first load.
  const filledSource = React.useRef("");
  useEffect(() => {
    if (isEdit) return;
    const inv = sourceInvData?.getSalesInvoiceById;
    if (!inv) return;
    const key = `${sourceInvoiceId}|${salesReturnsData ? 1 : 0}`;
    if (filledSource.current === key) return;
    filledSource.current = key;

    setReturndate(todayStr());
    setPaymentType(inv.paymenttype || "");
    setPartyacc(inv.partyacc);
    setBilltype(inv.billtype || "");
    setTaxOrSupplyType(inv.taxorsupplytype || "");
    setInvoiceType(inv.invoicetype || "retail");
    setIsService(!!inv.isservice);
    setSalesmenid(inv.salesmenid?.id);

    setOtherCharges(inv.othercharges?.map((c: any) => ({
      ledgerid: c.ledgerid?.id || "",
      ledgername: c.ledgerid?.ledgername || c.ledgername || "",
      amount: c.amount || 0,
      gstpercent: c.gstpercent || 0,
      gstamount: c.gstamount || 0,
      totalamount: c.totalamount || 0,
      remarks: c.remarks || "",
    })) || []);
    setRoundOff(inv.roundoff || "");
    setInvoiceDiscount(inv.invoicediscount || "");
    setInvoiceDiscountType(inv.invoicediscounttype || "amount");
    setDeliveryDate(inv.deliverydate || "");
    setDueDate(inv.duedate || "");
    setTransportName(inv.transportname || "");
    setVehicleNumber(inv.vehiclenumber || "");
    setEwayBillNo(inv.ewaybillno || "");
    setDistance(inv.distance || "");

    // Build a map of already-returned qty per item for this invoice
    const returnedQtyMap: Record<string, number> = {};
    salesReturns
      .filter((ret: any) => ret.status === true && ret.sourceInvoiceId === sourceInvoiceId)
      .forEach((ret: any) => {
        (ret.productservice ?? []).forEach((line: any) => {
          const pid = line.productserviceid?.id ?? line.productserviceid ?? "";
          const vid = line.variantid?.id ?? line.variantid ?? "";
          const key = `${pid}_${vid}`;
          returnedQtyMap[key] = (returnedQtyMap[key] || 0) + (line.qty || 0);
        });
      });

    // Pre-populate remaining returnable qty per line (invoice qty minus already returned)
    setLines(
      (inv.productservice ?? [])
        .map((p: any) => {
          const rate = Number(p.rate) || 0;
          const discount = Number(p.discount) || 0;
          const invoicedQty = Number(p.qty) || 0;
          const pid = p.productserviceid?.id ?? p.productserviceid ?? "";
          const vid = p.variantid?.id ?? p.variantid ?? "";
          const key = `${pid}_${vid}`;
          const alreadyReturned = returnedQtyMap[key] || 0;
          const remainingQty = Math.max(0, invoicedQty - alreadyReturned);

          return {
            productserviceid: p.productserviceid?.id ?? p.productserviceid,
            productName: p.productserviceid?.name ?? "Item",
            variantid: p.variantid?.id ?? undefined,
            variantName: p.variantid?.name,
            salesunitid: p.salesunitid?.id,
            unitqty: p.unitqty || 1,
            gst: p.gst || 0,
            rate: rate,
            discount: discount,
            // Nothing is selected until the user ticks it — see ReturnItemsTable.
            qty: 0,
            originalQty: remainingQty,
            amount: 0,
          };
        })
        .filter((l) => l.originalQty > 0) // hide fully-returned items
        // A one-line invoice can only be returning that line — pre-select it.
        .map((l, _i, all) =>
          all.length === 1
            ? { ...l, qty: l.originalQty, amount: parseFloat(((l.rate - l.discount) * l.originalQty).toFixed(2)) }
            : l
        )
    );
  }, [isEdit, sourceInvData, salesReturns, sourceInvoiceId]);

  // Set return qty on several lines at once and recompute amounts.
  const setQtys = (updates: Record<number, number>) => {
    setLines((prev) =>
      prev.map((line, idx) => {
        if (!(idx in updates)) return line;
        const qty = Math.max(0, Number(updates[idx]) || 0);
        const rate = Number(line.rate) || 0;
        const discount = Number(line.discount) || 0;
        return { ...line, qty, amount: parseFloat(((rate - discount) * qty).toFixed(2)) };
      })
    );
    const touched = Object.keys(updates).map((k) => `qty_${k}`);
    if (touched.some((k) => errors[k]) || errors.lines) {
      setErrors((prev) => {
        const n = { ...prev };
        touched.forEach((k) => delete n[k]);
        delete n.lines;
        return n;
      });
    }
  };

  const totals = useMemo(() => {
    let subtotal = 0;
    let totaldiscount = 0;
    let totalgst = 0;
    for (const l of lines) {
      const taxable = (Number(l.rate) - Number(l.discount)) * Number(l.qty);
      subtotal += taxable;
      totaldiscount += Number(l.discount) * Number(l.qty);
      totalgst += (taxable * Number(l.gst)) / 100;
    }

    const invDisc = Number(invoiceDiscount) || 0;
    const computedInvDisc = invoiceDiscountType === "percent" ? (subtotal * invDisc) / 100 : invDisc;

    let otherChargesTotal = 0;
    otherCharges.forEach((c) => {
      otherChargesTotal += c.totalamount;
    });

    const totalamount = subtotal + totalgst - computedInvDisc + otherChargesTotal + (Number(roundOff) || 0);
    return {
      subtotal: parseFloat(subtotal.toFixed(2)),
      totaldiscount: parseFloat((totaldiscount + computedInvDisc).toFixed(2)),
      totalgst: parseFloat(totalgst.toFixed(2)),
      totalamount: parseFloat(totalamount.toFixed(2)),
    };
  }, [lines, otherCharges, roundOff, invoiceDiscount, invoiceDiscountType]);

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!sourceInvoiceId) e.sourceInvoiceId = "Source invoice is required";
    if (!returndate) e.returndate = "Return date is required";
    if (!partyacc?.id) e.partyacc = "Party account missing";
    if (!lines.length || lines.every((l) => Number(l.qty) <= 0)) {
      e.lines = "Select at least one item to return (tick it in Return Items)";
    }
    lines.forEach((l, i) => {
      const q = Number(l.qty || 0);
      if (q < 0) e[`qty_${i}`] = "Qty cannot be negative";
      if (q > l.originalQty) e[`qty_${i}`] = `Cannot exceed original ${l.originalQty}`;
    });
    setErrors(e);
    if (Object.keys(e).length > 0) {
      dispatch(showMessage({ message: "Please fix highlighted fields", type: "error" }));
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    // Strip out lines with qty <= 0 so we don't post zero-value lines
    const filteredLines = lines.filter((l) => Number(l.qty) > 0);

    const input: any = {
      sourceInvoiceId,
      salesmenid: salesmenid || undefined,
      paymenttype: paymentType,
      partyacc: partyacc?.id,
      taxorsupplytype: taxorsupplytype || "exclusive",
      returndate,
      billtype: billtype || "tax",
      billnumber: isEdit ? billnumber : offlineNo || null,  // ✅ Let server generate for new records
      notes: notes || undefined,
      reason: reason || undefined,
      refundMode,
      invoicetype,
      subtotal: totals.subtotal,
      totaldiscount: totals.totaldiscount,
      totalgst: totals.totalgst,
      totalamount: totals.totalamount,
      othercharges: otherCharges
        .filter(c => c.ledgerid && c.amount > 0)
        .map((c) => ({
          ledgerid: c.ledgerid,
          amount: c.amount,
          gstpercent: c.gstpercent,
          gstamount: c.gstamount,
          totalamount: c.totalamount,
          remarks: c.remarks,
        })),
      roundoff: roundOff ? Number(roundOff) : 0,
      invoicediscount: invoiceDiscount ? Number(invoiceDiscount) : 0,
      invoicediscounttype: invoiceDiscountType,
      deliverydate: deliveryDate || null,
      duedate: dueDate || null,
      transportname: transportName || null,
      vehiclenumber: vehicleNumber || null,
      ewaybillno: ewayBillNo || null,
      distance: distance ? Number(distance) : null,
      adminid: adminId,
      branchid: branchId,
      isservice,
      createdby_id: creator.id,
      createdby_name: creator.name,
      createdby_type: creator.type,
      productservice: filteredLines.map((l) => ({
        productserviceid: l.productserviceid,
        variantid: l.variantid || undefined,
        salesunitid: l.salesunitid || undefined,
        unitqty: l.unitqty,
        gst: l.gst,
        qty: Number(l.qty),
        rate: l.rate,
        amount: l.amount,
        discount: l.discount,
        ...(l.serials?.length ? { serials: l.serials } : {}),
      })),
    };

    try {
      if (isEdit && id) {
        const r = await editSalesReturnMutation({ variables: { id, input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.editSalesReturn) ? OFFLINE_SAVED_MESSAGE : "Sales return updated.", type: "success" }));
      } else {
        const r = await addSalesReturnMutation({ variables: { input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.addSalesReturn) ? OFFLINE_SAVED_MESSAGE : "Sales return saved.", type: "success" }));
      }
      navigate(-1);
    } catch (err: any) {
      dispatch(
        showMessage({
          message: err?.message || "Failed to save sales return",
          type: "error",
        })
      );
    }
  };

  return (
    <HomeLayout>
      <FormRules module="salesreturn">
      <FormPage
        breadcrumb="Sales Returns"
        title={isEdit ? "Edit Sales Return" : "Add Sales Return (Credit Note)"}
        onSave={() => handleSubmit({ preventDefault() {} } as React.FormEvent)}
        onCancel={() => navigate(-1)}
        saveLabel={isEdit ? "Update Return" : "Save Return"}
        saveDisabled={lines.length === 0 || lines.every((l) => Number(l.qty) <= 0)}
      >
        <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
          {/* Main Details */}
          {(isFieldEnabled("sourceinvoice") || isFieldEnabled("returndate") || isFieldEnabled("billnumber") || isFieldEnabled("paymenttype") || isFieldEnabled("refundmode") || isFieldEnabled("placeofsupply") || isFieldEnabled("reason") || isFieldEnabled("notes")) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Main Details</legend>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {isFieldEnabled("sourceinvoice") && <FormField
                label="Source Invoice"
                name="sourceInvoiceId"
                type="select"
                options={invoiceOptions}
                value={sourceInvoiceId}
                onChange={(e: any) => setSourceInvoiceId(e.target.value)}
                searchable
                disabled={isEdit}
                required
                error={errors.sourceInvoiceId}
              />}
              {isFieldEnabled("returndate") && <FormField
                label="Return Date"
                name="returndate"
                type="date"
                value={returndate}
                onChange={(e: any) => setReturndate(e.target.value)}
                required
                error={errors.returndate}
              />}
              {isFieldEnabled("billnumber") && <FormField
                label="Return Number"
                name="billnumber"
                type="text"
                value={billnumber}
                onChange={(e: any) => setBillnumber(e.target.value)}
                placeholder="Auto-generated"
                disabled={!isEdit && billnumber !== ""}
              />}
              <OfflineNumberNote show={!isEdit && noDevice} />
              {isFieldEnabled("paymenttype") && <FormField
                label="Payment Type"
                name="paymentType"
                type="select"
                value={paymentType}
                onChange={(e) => setPaymentType(e.target.value)}
                options={[
                  { value: "cash", label: "Cash" },
                  { value: "bank", label: "Bank" },
                  { value: "credit", label: "Credit" },
                  { value: "upi", label: "UPI" },
                  { value: "card", label: "Card" },
                  { value: "cheque", label: "Cheque" },
                  { value: "other", label: "Other" },
                ]}
                searchable
              />}
              {isFieldEnabled("refundmode") && <FormField
                label="Refund Mode"
                name="refundMode"
                type="select"
                options={[
                  { value: "auto", label: "Auto-refund (Cash/Bank only)" },
                  { value: "advance", label: "Hold as Customer Advance" },
                  { value: "skip", label: "Skip — journal entry only" },
                ]}
                value={refundMode}
                onChange={(e: any) => setRefundMode(e.target.value)}
              />}
              {isFieldEnabled("placeofsupply") && <FormField
                label="Tax/Supply Type"
                name="taxOrSupplyType"
                type="select"
                value={taxorsupplytype}
                onChange={(e) => setTaxOrSupplyType(e.target.value)}
                options={[
                  { value: "taxInvoice", label: "Tax Invoice" },
                  { value: "billOfSupply", label: "Bill of Supply" },
                  { value: "other", label: "Other" },
                ]}
                searchable
              />}
              {isFieldEnabled("reason") && <FormField
                label="Reason"
                name="reason"
                value={reason}
                onChange={(e: any) => setReason(e.target.value)}
                placeholder="Damaged, wrong item, etc."
              />}
              {isFieldEnabled("notes") && <FormField
                label="Notes"
                name="notes"
                value={notes}
                onChange={(e: any) => setNotes(e.target.value)}
              />}

              {partyacc && (
                <div className="col-span-1 md:col-span-3 text-sm text-gray-600 bg-gray-50 p-3 rounded">
                  <span className="font-medium">Customer:</span>{" "}
                  {partyLabel(partyacc, "·")}
                </div>
              )}
            </div>
          </fieldset>
          )}

          {/* Line Items */}
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Return Items</legend>
            <ReturnItemsTable
              lines={lines}
              errors={errors}
              onSetQtys={setQtys}
              rowKey={(l: any, i: number) => `${l.productserviceid}_${l.variantid ?? "v"}_${i}`}
              emptyText={sourceInvoiceId ? "Loading invoice…" : "Select a source invoice to load line items."}
            />
            {errors.lines && <div className="text-red-600 text-sm">{errors.lines}</div>}
          </fieldset>
          <SerialLines mode="return" invoiceId={sourceInvoiceId || null}
            items={lines.map((l) => ({ productid: l.productserviceid, variantid: l.variantid || null, name: [l.productName, l.variantName].filter(Boolean).join(" - "), qty: Number(l.qty || 0) * Number(l.unitqty || 1), serials: l.serials }))}
            onChange={(i, serials) => setLines((list) => list.map((x, j) => (j === i ? { ...x, serials } : x)))} />

          {/* Other Charges */}
          <OtherChargesSection
            moduleId="salesreturn"
            otherCharges={otherCharges}
            setOtherCharges={setOtherCharges}
            type="sales"
          />

          {/* Transport & Delivery */}
          {(isFieldEnabled("deliverydate") || isFieldEnabled("duedate") || isFieldEnabled("transportname") || isFieldEnabled("vehiclenumber") || isFieldEnabled("ewaybill") || isFieldEnabled("distance")) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Transport & Delivery</legend>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {isFieldEnabled("deliverydate") && <FormField
                label="Delivery Date"
                name="deliveryDate"
                type="date"
                value={deliveryDate}
                onChange={(e: any) => setDeliveryDate(e.target.value)}
              />}
              {isFieldEnabled("duedate") && <FormField
                label="Due Date"
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(e: any) => setDueDate(e.target.value)}
              />}
              {isFieldEnabled("transportname") && <FormField
                label="Transport Name"
                name="transportName"
                type="text"
                value={transportName}
                onChange={(e: any) => setTransportName(e.target.value)}
                placeholder="e.g., ABC Logistics"
              />}
              {isFieldEnabled("vehiclenumber") && <FormField
                label="Vehicle Number"
                name="vehicleNumber"
                type="text"
                value={vehicleNumber}
                onChange={(e: any) => setVehicleNumber(e.target.value)}
                placeholder="e.g., MH-01-AB-1234"
              />}
              {isFieldEnabled("ewaybill") && <FormField
                label="E-Way Bill No."
                name="ewayBillNo"
                type="text"
                value={ewayBillNo}
                onChange={(e: any) => setEwayBillNo(e.target.value)}
                placeholder="e.g., EWB123456789"
              />}
              {isFieldEnabled("distance") && <FormField
                label="Distance (km)"
                name="distance"
                type="number"
                value={distance}
                onChange={(e: any) => setDistance(e.target.value)}
                placeholder="0"
              />}
            </div>
          </fieldset>
          )}

          {/* Summary */}
          {(isFieldEnabled("subtotal") || isFieldEnabled("totaldiscount") || isFieldEnabled("taxamount") || isFieldEnabled("summary_othercharges") || isFieldEnabled("invoicediscount") || isFieldEnabled("roundoff") || isFieldEnabled("totalamount")) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Summary</legend>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {isFieldEnabled("subtotal") && <FormField label="Subtotal" name="subtotal" onChange={() => ""} type="text" value={totals.subtotal.toFixed(2)} disabled />}
              {isFieldEnabled("totaldiscount") && <FormField label="Total Discount" name="totalDiscount" onChange={() => ""} type="text" value={totals.totaldiscount.toFixed(2)} disabled />}
              {isFieldEnabled("taxamount") && <FormField label="Tax Amount" name="taxAmount" onChange={() => ""} type="text" value={totals.totalgst.toFixed(2)} disabled />}
              {isFieldEnabled("summary_othercharges") && <FormField label="Other Charges" name="otherCharges" onChange={() => ""} type="text" value={otherCharges.reduce((sum, c) => sum + (c.totalamount || 0), 0).toFixed(2)} disabled />}

              {isFieldEnabled("invoicediscount") && <div className="flex gap-2 items-end">
                <div className="flex-1">
                  <FormField
                    label="Invoice Discount"
                    name="invoiceDiscount"
                    onChange={(e) => setInvoiceDiscount(e.target.value)}
                    type="number"
                    value={invoiceDiscount}
                  />
                </div>
                <select
                  className="border rounded p-2 text-sm h-10 mb-1"
                  value={invoiceDiscountType}
                  onChange={(e) => setInvoiceDiscountType(e.target.value)}
                >
                  <option value="amount">₹</option>
                  <option value="percent">%</option>
                </select>
              </div>}

              {isFieldEnabled("roundoff") && <FormField
                label="Round Off"
                name="roundOff"
                onChange={(e) => setRoundOff(e.target.value)}
                type="number"
                value={roundOff}
              />}

              {isFieldEnabled("totalamount") && <FormField label="Refund Amount" name="totalAmount" onChange={() => ""} type="text" value={totals.totalamount.toFixed(2)} disabled />}
            </div>
          </fieldset>
          )}
        </form>
      </FormPage>
      </FormRules>
    </HomeLayout>
  );
};

export default AddEditSalesReturn;
