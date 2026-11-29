// Add / Edit a Purchase Return; same structure as Sales Return.

import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router";
import HomeLayout from "../../../layouts/home";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import ReturnItemsTable from "../../../components/returnitemstable";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import {
  usePurchaseReturnByIDQuery,
  usePurchaseReturnMutations,
  usePurchaseReturnsFormQuery,
} from "../../../graphql/hooks/purchasereturn";
import {
  usePurchaseInvoicesHistoryQuery,
  usePurchaseInvoiceByIDQuery,
} from "../../../graphql/hooks/purchaseinvoice";
import OtherChargesSection from "../../../components/othercharges";
import SerialLines, { serialMismatch, type SerialItem } from "../../../components/seriallines";
import { useOptInOn } from "../../../hooks/useoptin";
import { useProductServicesPickerQuery } from "../../../graphql/hooks/products";
import { partyLabel } from "../../../utils/partylabel";
import { OfflineNumberNote, savedOffline as wasSavedOffline, useOfflineNumber } from "../../../offline/billing";
import { OFFLINE_SAVED_MESSAGE } from "../../../offline/billing";
import { isOfflineEnabled } from "../../../offline/settings";
import { isOwnDeviceNumber } from "../../../offline/device";
import { fieldOn, useFormMode, FormRules } from "../../../hooks/useformmode";

type Line = {
  productserviceid: string;
  productName: string;
  variantid?: string;
  variantName?: string;
  purchaseunitid?: string;
  unitqty: number;
  gst: number;
  rate: number;
  discount: number;
  qty: number;
  originalQty: number;
  amount: number;
  serials?: string[] | null;
};

const todayStr = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const AddEditPurchaseReturn: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const isEdit = Boolean(id);

  const queryParams = new URLSearchParams(location.search);
  const fromInvoiceParam = queryParams.get("fromInvoice");

  const purchaseReturnFormPermissions = useAppSelector((state: any) => state.permissions.permissions?.formPermissions?.purchasereturn || {});
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => {
    return fieldOn(purchaseReturnFormPermissions, fieldId, formMode);
  };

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

  const { data: purchaseReturnsData } = usePurchaseReturnsFormQuery();
  const purchaseReturns: any[] = useMemo(() => purchaseReturnsData?.getPurchaseReturns || [], [purchaseReturnsData]);

  const [sourceInvoiceId, setSourceInvoiceId] = useState(fromInvoiceParam || "");

  const [returndate, setReturndate] = useState(todayStr());
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [refundMode, setRefundMode] = useState("auto");
  const [paymentType, setPaymentType] = useState("");
  const [partyacc, setPartyacc] = useState<any>(null);
  const [billtype, setBilltype] = useState("");
  const [taxorsupplytype, setTaxOrSupplyType] = useState("");
  const [invoicetype, setInvoiceType] = useState("regular");
  const [isservice, setIsService] = useState(false);
  const [billnumber, setBillnumber] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [otherCharges, setOtherCharges] = useState<any[]>([]);
  const [transportName, setTransportName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [ewayBillNo, setEwayBillNo] = useState("");
  const [distance, setDistance] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [roundOff, setRoundOff] = useState(0.0);
  const [invoiceDiscount, setInvoiceDiscount] = useState(0.0);
  const [invoiceDiscountType, setInvoiceDiscountType] = useState("amount");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const { data: existingData } = usePurchaseReturnByIDQuery(id || "");
  const { data: sourceInvData } = usePurchaseInvoiceByIDQuery(sourceInvoiceId || "");
  // Lite list (cancelled left out): enough for the invoice picker and remaining qty.
  const { active: purchaseInvoices } = usePurchaseInvoicesHistoryQuery();

  const invoiceOptions = useMemo(() => {
    // Calculate how much has been returned for each item in each invoice
    const returnedByInvoiceAndItem = new Map<string, Record<string, number>>();

    purchaseReturns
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
    return purchaseInvoices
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
  }, [purchaseInvoices, purchaseReturns]);

  const { addPurchaseReturnMutation, editPurchaseReturnMutation } = usePurchaseReturnMutations();

  // Hydrate from existing return, once: a cache refresh must not wipe typed changes.
  const filledFrom = React.useRef("");
  useEffect(() => {
    if (!isEdit) return;
    const ret = existingData?.getPurchaseReturnById;
    if (!ret || filledFrom.current === `e${ret.id}`) return;
    filledFrom.current = `e${ret.id}`;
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
    setInvoiceType(ret.invoicetype || "regular");
    setIsService(!!ret.isservice);
    // Format Other Charges properly
    setOtherCharges(ret.othercharges?.map((c: any) => ({
      ledgerid: c.ledgerid?.id || c.ledgerid || "",
      ledgername: c.ledgerid?.ledgername || c.ledgername || "",
      amount: c.amount || 0,
      gstpercent: c.gstpercent || 0,
      gstamount: c.gstamount || 0,
      totalamount: c.totalamount || 0,
      remarks: c.remarks || "",
    })) || []);
    setTransportName(ret.transportname || "");
    setVehicleNumber(ret.vehiclenumber || "");
    setEwayBillNo(ret.ewaybillno || "");
    setDistance(ret.distance || "");
    setDeliveryDate(ret.deliverydate || "");
    setDueDate(ret.duedate || "");
    setRoundOff(ret.roundoff || 0);
    setInvoiceDiscount(ret.invoicediscount || 0);
    setInvoiceDiscountType(ret.invoicediscounttype || "amount");
    setLines(
      (ret.productservice ?? []).map((p: any) => ({
        productserviceid: p.productserviceid?.id ?? p.productserviceid,
        productName: p.productserviceid?.name ?? "Item",
        variantid: p.variantid?.id ?? undefined,
        variantName: p.variantid?.name,
        purchaseunitid: p.purchaseunitid?.id,
        unitqty: p.unitqty || 1,
        gst: p.gst || 0,
        rate: p.rate || 0,
        discount: p.discount || 0,
        qty: p.qty || 0,
        originalQty: p.qty || 0,
        serials: p.serials || null,
        amount: p.amount || 0,
      }))
    );
  }, [isEdit, existingData]);

  const { number: offlineNo, noDevice } = useOfflineNumber("purchasereturn", !isEdit);

  // Auto-calculate bill number for new returns
  useEffect(() => {
    if (isEdit) return;
    // Offline mode without network: this device's own series (null and false otherwise).
    if (offlineNo || noDevice) {
      setBillnumber(offlineNo || "");
      return;
    }
    // Back online: drop the device number shown while offline.
    if (isOfflineEnabled() && isOwnDeviceNumber("purchasereturn", billnumber)) {
      setBillnumber("");
      return;
    }
    if (sourceInvoiceId) return; // Wait for source invoice to be selected
    if (billnumber) return; // Already set

    // When no source invoice is selected in new mode, auto-calculate bill number
    if (purchaseReturns.length > 0) {
      const billNumbers = purchaseReturns.map((ret) => ret.billnumber).filter(Boolean);
      const lastBillNumber = [...billNumbers].sort().pop();
      const nextBillNumber = (parseInt(lastBillNumber || "0", 10) + 1)
        .toString()
        .padStart(6, "0");
      setBillnumber(nextBillNumber);
    } else {
      setBillnumber("000001");
    }
  }, [isEdit, sourceInvoiceId, billnumber, offlineNo, noDevice]);

  // Hydrate from source invoice
  useEffect(() => {
    if (isEdit) return;
    const inv = sourceInvData?.getPurchaseInvoiceById;
    if (!inv) return;
    // Once per invoice (and again when the returns list first arrives) so refreshes keep ticked qty.
    const key = `s${inv.id}|${purchaseReturnsData ? 1 : 0}`;
    if (filledFrom.current === key) return;
    filledFrom.current = key;

    setReturndate(todayStr());
    setPaymentType(inv.paymenttype || "");
    setPartyacc(inv.partyacc);
    setBilltype(inv.billtype || "");
    setTaxOrSupplyType(inv.taxorsupplytype || "");
    setInvoiceType(inv.invoicetype || "regular");
    setIsService(!!inv.isservice);

    // Populate Other Charges with proper structure
    setOtherCharges(inv.othercharges?.map((c: any) => ({
      ledgerid: c.ledgerid?.id || "",
      ledgername: c.ledgerid?.ledgername || c.ledgername || "",
      amount: c.amount || 0,
      gstpercent: c.gstpercent || 0,
      gstamount: c.gstamount || 0,
      totalamount: c.totalamount || 0,
      remarks: c.remarks || "",
    })) || []);

    // Populate Transport & Delivery fields
    setDeliveryDate(inv.deliverydate || "");
    setDueDate(inv.duedate || "");
    setTransportName(inv.transportname || "");
    setVehicleNumber(inv.vehiclenumber || "");
    setEwayBillNo(inv.ewaybillno || "");
    setDistance(inv.distance || "");

    // Populate Summary fields
    setRoundOff(inv.roundoff || 0);
    setInvoiceDiscount(inv.invoicediscount || 0);
    setInvoiceDiscountType(inv.invoicediscounttype || "amount");

    // Build a map of already-returned qty per item for this invoice
    const returnedQtyMap: Record<string, number> = {};
    purchaseReturns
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
            purchaseunitid: p.purchaseunitid?.id,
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
  }, [isEdit, sourceInvData, purchaseReturns, purchaseReturnsData, sourceInvoiceId]);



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
    const otherChargesTotal = otherCharges.reduce((sum, c) => sum + (c.totalamount || 0), 0);
    const computedInvDisc = invoiceDiscountType === "percent" ? (subtotal * invoiceDiscount) / 100 : invoiceDiscount;
    const totalamount = subtotal + totalgst - computedInvDisc + otherChargesTotal + roundOff;

    const result = {
      subtotal: parseFloat(subtotal.toFixed(2)),
      totaldiscount: parseFloat(totaldiscount.toFixed(2)),
      totalgst: parseFloat(totalgst.toFixed(2)),
      otherchargestotal: parseFloat(otherChargesTotal.toFixed(2)),
      invoicediscount: parseFloat(computedInvDisc.toFixed(2)),
      roundoff: parseFloat(roundOff.toFixed(2)),
      totalamount: parseFloat(totalamount.toFixed(2)),
    };

    console.log("=== TOTALS CALCULATION ===");
    console.log("Lines count:", lines.length);
    console.log("Subtotal:", result.subtotal);
    console.log("Total Discount:", result.totaldiscount);
    console.log("Total GST:", result.totalgst);
    console.log("Other Charges Total:", result.otherchargestotal);
    console.log("Invoice Discount:", result.invoicediscount);
    console.log("Round Off:", result.roundoff);
    console.log("Final Total Amount:", result.totalamount);

    return result;
  }, [lines, otherCharges, invoiceDiscount, invoiceDiscountType, roundOff]);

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

    console.log("=== VALIDATION RESULT ===");
    console.log("Errors:", e);
    console.log("sourceInvoiceId:", sourceInvoiceId);
    console.log("returndate:", returndate);
    console.log("partyacc:", partyacc);
    console.log("lines count:", lines.length);
    console.log("Lines with qty > 0:", lines.filter(l => Number(l.qty) > 0).length);

    if (Object.keys(e).length > 0) {
      console.log("❌ Validation failed");
      dispatch(showMessage({ message: "Please fix highlighted fields", type: "error" }));
      return false;
    }
    console.log("✅ Validation passed");
    return true;
  };

  // IMEI / Serial No. module: the units going back to the vendor.
  const serialsOn = useOptInOn("serials");
  const { data: itemData } = useProductServicesPickerQuery();
  const isSerialised = (pid: string) => !!(itemData?.getProductServices || []).find((x: any) => x.id === pid)?.isserialised;
  const serialItems: SerialItem[] = lines.map((l) => ({ productid: l.productserviceid, variantid: l.variantid || null,
    name: [l.productName, l.variantName].filter(Boolean).join(" - "), qty: Number(l.qty || 0) * Number(l.unitqty || 1), serials: l.serials }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    console.log("🔴 handleSubmit called");
    if (!validate()) {
      console.log("❌ Validation failed, stopping submission");
      return;
    }
    const serialGap = serialsOn && serialMismatch(serialItems, isSerialised);
    if (serialGap) {
      dispatch(showMessage({ message: `${serialGap.name}: pick one IMEI / Serial No. for each of the ${serialGap.qty} units.`, type: "error" }));
      return;
    }
    console.log("✅ Validation passed, proceeding with submission");
    const filteredLines = lines.filter((l) => Number(l.qty) > 0);
    console.log("Filtered lines with qty > 0:", filteredLines.length);

    const input: any = {
      sourceInvoiceId,
      paymenttype: paymentType,
      partyacc: partyacc?.id,
      taxorsupplytype: taxorsupplytype || "exclusive",
      returndate,
      billtype: billtype || "tax",
      billnumber: isEdit ? billnumber : offlineNo || null,  // ✅ Let server generate for new records
      notes: notes || undefined,
      reason: reason || undefined,
      refundMode,
      invoicetype: invoicetype || "regular",
      subtotal: totals.subtotal,
      totaldiscount: totals.totaldiscount,
      totalgst: totals.totalgst,
      totalamount: totals.totalamount,
      adminid: adminId,
      branchid: branchId,
      isservice,
      othercharges: otherCharges?.filter(c => c.ledgerid && c.amount > 0) || [],
      transportname: transportName || null,
      vehiclenumber: vehicleNumber || null,
      ewaybillno: ewayBillNo || null,
      distance: distance ? parseFloat(distance) : null,
      deliverydate: deliveryDate || null,
      duedate: dueDate || null,
      roundoff: roundOff ? Number(roundOff) : 0,
      invoicediscount: invoiceDiscount ? Number(invoiceDiscount) : 0,
      invoicediscounttype: invoiceDiscountType || "amount",
      createdby_id: creator.id,
      createdby_name: creator.name,
      createdby_type: creator.type,
      productservice: filteredLines.map((l) => ({
        productserviceid: l.productserviceid,
        variantid: l.variantid || undefined,
        purchaseunitid: l.purchaseunitid || undefined,
        unitqty: l.unitqty,
        gst: l.gst,
        qty: Number(l.qty),
        rate: l.rate,
        amount: l.amount,
        discount: l.discount,
        ...(serialsOn && isSerialised(l.productserviceid) ? { serials: (l.serials || []).slice(0, Number(l.qty) * Number(l.unitqty || 1)) } : {}),
      })),
    };

    try {
      console.log("=== PURCHASE RETURN SUBMISSION ===");
      console.log("Input Data:", JSON.stringify(input, null, 2));
      console.log("Mode:", isEdit ? "EDIT" : "ADD");

      if (isEdit && id) {
        console.log("Editing ID:", id);
        const r = await editPurchaseReturnMutation({ variables: { id, input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.editPurchaseReturn) ? OFFLINE_SAVED_MESSAGE : "Purchase return updated.", type: "success" }));
      } else {
        console.log("Creating new Purchase Return");
        const r = await addPurchaseReturnMutation({ variables: { input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.addPurchaseReturn) ? OFFLINE_SAVED_MESSAGE : "Purchase return saved.", type: "success" }));
      }
      console.log("✅ Success! Navigating back...");
      navigate(-1);
    } catch (err: any) {
      console.error("=== ERROR DETAILS ===");
      console.error("Error Message:", err?.message);
      console.error("Full Error:", err);
      console.error("GraphQL Errors:", err?.graphQLErrors);
      console.error("Network Error:", err?.networkError);
      if (err?.graphQLErrors && err.graphQLErrors.length > 0) {
        console.error("Detailed GraphQL Errors:", JSON.stringify(err.graphQLErrors, null, 2));
      }
      dispatch(
        showMessage({
          message: err?.message || "Failed to save purchase return",
          type: "error",
        })
      );
    }
  };

  return (
    <HomeLayout>
      <FormRules module="purchasereturn">
      <FormPage
        breadcrumb="Purchase Returns"
        title={isEdit ? "Edit Purchase Return" : "Add Purchase Return (Debit Note)"}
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
                  { value: "advance", label: "Hold as Vendor Advance" },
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
                  <span className="font-medium">Vendor:</span>{" "}
                  {partyLabel(partyacc, "·")}
                </div>
              )}
            </div>
          </fieldset>
          )}

          {/* Return Items */}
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
          <SerialLines mode="vendor" items={serialItems} serialised={isSerialised}
            onChange={(i, serials) => setLines((list) => list.map((x, j) => (j === i ? { ...x, serials } : x)))} />

          {/* Other Charges */}
          <OtherChargesSection
            moduleId="purchasereturn"
            otherCharges={otherCharges}
            setOtherCharges={setOtherCharges}
            type="purchase"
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
                    onChange={(e) => setInvoiceDiscount(parseFloat(e.target.value) || 0)}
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
                onChange={(e) => setRoundOff(parseFloat(e.target.value) || 0)}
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

export default AddEditPurchaseReturn;
