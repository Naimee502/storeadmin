import React, { useEffect, useState, useMemo } from "react";
import LoyaltyRedeem from "../../../components/loyaltyredeem";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import ProductSection from "../../../components/productsection";
import type { InvoiceProduct } from "../../../components/productsection";
import HomeLayout from "../../../layouts/home";
import { useParams, useNavigate, useLocation } from "react-router";
import { useQuotationMutations, quotationNo } from "../../../graphql/hooks/quotation";
import { useAccountsLiteQuery } from "../../../graphql/hooks/accounts";
import { useProductServicesPickerQuery } from "../../../graphql/hooks/products";
import { useSalesOrderByIDQuery, useSalesOrderMutations, useSalesOrdersHistoryQuery } from "../../../graphql/hooks/salesorder";
import { getLastPartyDocRows } from "../../../utils/helper";
import { useBranchesQuery } from "../../../graphql/hooks/branches";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import PosAddCustomer from "../../../components/posaddcustomer";
import PartyBalanceNote from "../../../components/partybalance";
import { partyLabel } from "../../../utils/partylabel";
import { isCustomerParty } from "../../../utils/partytype";
import { BRANCH_REQUIRED } from "../../../utils/branch";
import { isOfflineSaved, OFFLINE_SAVED_MESSAGE } from "../../../offline/billing";
import { OfflineNumberNote, savedOffline as wasSavedOffline, useOfflineNumber, useOfflineStock } from "../../../offline/billing";
import { getBelowCostLines } from "../../../utils/rates";
import { fieldOn, useFormMode, FormRules } from "../../../hooks/useformmode";
import { forUse } from "../../../config/itemtypes";

const AddEditSalesOrder = () => {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { addSalesOrderMutation, editSalesOrderMutation } = useSalesOrderMutations();
  // Convert to Sales Order from a quotation: party and lines come filled in; the quotation is marked converted on save.
  const fromQuotation: any = (useLocation().state as any)?.fromQuotation;
  const { setQuotationStatus } = useQuotationMutations();
  const quotationFilled = React.useRef(false);

  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);
  const storedBranchId = localStorage.getItem("branchid") || "";
  const storedAdminId = localStorage.getItem("adminid") || "";

  // Fetch branches to auto-detect when staff has no branch assigned
  const { data: branchesData } = useBranchesQuery();
  // firstBranchId fallback is for staff without a branch only; admin uses the chosen branch.
  const firstBranchId = branchesData?.getBranches?.[0]?.id || "";

  const adminId = type === 'admin' ? admin?.id
    : type === 'branch' ? (branch?.admin?.id || admin?.id || storedAdminId)
    : type === 'staff' ? (staff?.admin?.id || admin?.id || storedAdminId)
    : (admin?.id || storedAdminId);
  const branchId = type === 'admin' ? selectedBranchId
    : type === 'branch' ? (branch?.id || selectedBranchId || storedBranchId || firstBranchId)
    : type === 'staff' ? (staff?.branchid?.id || selectedBranchId || storedBranchId || firstBranchId)
    : (selectedBranchId || storedBranchId);

  const creatorInfo = useMemo(() => {
    if (type === 'admin' && admin) return { id: admin.id, name: admin.name, type: 'admin' };
    if (type === 'branch' && branch) return { id: branch.id, name: branch.branchname || branch.name || 'Branch', type: 'branch' };
    if (type === 'staff' && staff) return { id: staff.id, name: staff.name, type: 'staff' };
    return { id: '', name: 'Unknown', type: 'unknown' };
  }, [type, admin, branch, staff]);
  const [addCustomerOpen, setAddCustomerOpen] = useState(false);

  const [paymentType, setPaymentType] = useState("");
  const [partyAccount, setPartyAccount] = useState<any>(null);
  const [taxOrSupplyType, setTaxOrSupplyType] = useState("");
  const [billDate, setBillDate] = useState(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  });
  const [billType, setBillType] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [isService, setIsService] = useState(false);
  const [orderType, setOrderType] = useState("retail");
  const [products, setProducts] = useState<InvoiceProduct[]>([]);
  const [status, setStatus] = useState(true);
  const [productsTotal, setProductsTotal] = useState(0.0);
  const [totalDiscount, setTotalDiscount] = useState(0.0);
  const [taxAmount, setTaxAmount] = useState(0.0);
  const [grandTotal, setGrandTotal] = useState(0.0);
  // Order-level discount (₹ / %), same maths as the invoice discount.
  const [invoiceDiscount, setInvoiceDiscount] = useState<number | "">("");
  const [invoiceDiscountType, setInvoiceDiscountType] = useState("amount");
  const [loyaltyPoints, setLoyaltyPoints] = useState<number | "">("");
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);
  const [loyaltyHeld, setLoyaltyHeld] = useState(0);
  const [beforePoints, setBeforePoints] = useState(0);
  const [invoiceDiscountAmt, setInvoiceDiscountAmt] = useState(0);

  const [notes, setNotes] = useState("");

  const { data } = useSalesOrderByIDQuery(id || "");
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  // One lite query feeds the next order number and the party / item history.
  const { data: allOrdersData } = useSalesOrdersHistoryQuery();
  const salesOrders: any[] = useMemo(() => allOrdersData?.getSalesOrders || [], [allOrdersData]);

  const { data: accountData, refetch: accountRefetch } = useAccountsLiteQuery();
  const customerAccounts = useMemo(() => accountData?.getAccounts?.filter((acc: any) => isCustomerParty(acc.type)) || [], [accountData]);
  const accountOptions = useMemo(() => customerAccounts.map((acc: any) => ({
    value: acc.id,
    label: partyLabel(acc),
  })), [customerAccounts]);

  const { data: producData } = useProductServicesPickerQuery();
  // Offline mode adds unsynced stock moves; otherwise the list as fetched.
  const salesProductData = useOfflineStock(forUse(producData?.getProductServices ?? [], "sell"), branchId);
  const { number: offlineNo, noDevice } = useOfflineNumber("salesorder", !isEdit);

  const salesorderFormPermissions = useAppSelector(state => state.permissions.permissions?.formPermissions?.salesorder || {});
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => fieldOn(salesorderFormPermissions, fieldId, formMode);

  // Party's last 5 orders — powers dropdown history
  const partyOrderHistory = useMemo(
    () => getLastPartyDocRows(salesOrders, partyAccount?.id, id, "SO"),
    [salesOrders, partyAccount?.id, id]
  );

  useEffect(() => {
    const q = fromQuotation;
    if (isEdit || !q || quotationFilled.current) return;
    quotationFilled.current = true;
    if (q.partyacc?.id) setPartyAccount({ id: q.partyacc.id, accountname: q.partyacc.accountname || q.partyacc.name || "", mobile: q.partyacc.mobile || "" });
    setNotes(`Against Quotation ${quotationNo(q)}${q.subject ? ` - ${q.subject}` : ""}`);
    // Optional items stay out of the order.
    setProducts((q.productservice || []).filter((p: any) => !p.optional && p.productserviceid?.id).map((p: any) => ({
      productserviceid: p.productserviceid.id,
      variantid: p.variantid?.id || null,
      salesunitid: p.salesunitid?.id || null,
      productname: `${p.productserviceid?.name || ""}${p.variantid?.name ? ` - ${p.variantid.name}` : ""}`,
      unitquantity: p.unitqty ?? 1,
      quantity: p.qty,
      rate: p.rate,
      total: p.amount,
      discount: p.discount || 0,
      gst: p.gst || 0,
      selectedUnitValue: p.salesunitid?.id && p.unitqty ? `${p.salesunitid.id}--${p.unitqty}` : null,
    })));
  }, [isEdit, fromQuotation]);

  // Fill once per order: a later cache refresh of the same order must not wipe edits.
  const filledId = React.useRef<string | null>(null);
  useEffect(() => {
    if (isEdit && data?.getSalesOrderById && filledId.current !== data.getSalesOrderById.id) {
      const order = data.getSalesOrderById;
      filledId.current = order.id;
      setPaymentType(order.paymenttype || "");
      setPartyAccount({
        id: order.partyacc?.id || "",
        accountname: order.partyacc?.accountname || "",
        mobile: order.partyacc?.mobile || "",
        // Note: These might not be populated in basic ref, may need account query refinement if needed
      });
      setTaxOrSupplyType(order.taxorsupplytype || "");
      setBillDate(order.billdate || "");
      setBillType(order.billtype || "");
      setBillNumber(order.billnumber || "");
      setNotes(order.notes || "");
      setOrderType(order.ordertype || "");
      setStatus(order.status ?? true);
      setInvoiceDiscount(order.invoicediscount || "");
      setInvoiceDiscountType(order.invoicediscounttype || "amount");
      setLoyaltyPoints(order.loyaltyredeempoints || "");
      setLoyaltyDiscount(Number(order.loyaltydiscount) || 0);
      setLoyaltyHeld(Number(order.loyaltyredeempoints) || 0);
      setIsService(order.isservice ?? false);

      const mappedProducts = order.productservice.map((p: any) => ({
        productserviceid: p.productserviceid.id,
        variantid: p.variantid?.id || null,
        salesunitid: p.salesunitid?.id || null,
        productname: `${p.productserviceid?.name || ""}${p.variantid?.name ? ` - ${p.variantid.name}` : ""}`,
        unitquantity: p.unitqty,
        quantity: p.qty,
        rate: p.rate,
        total: p.amount,
        discount: p.discount || 0,
        gst: p.gst || 0,
        salesaccountid: p.salesaccountid?.id || null,
        purchaseaccountid: p.purchaseaccountid?.id || null,
        serviceaccountid: p.serviceaccountid?.id || null,
        selectedUnitValue: p.salesunitid && p.unitqty ? `${p.salesunitid.id}--${p.unitqty}` : null,
      }));
      setProducts(mappedProducts);
    }
  }, [isEdit, data]);

  // Kept apart from the edit fill so a history refresh never resets typed changes.
  useEffect(() => {
    if (!isEdit) {
      // NEW ORDER MODE - Auto-calculate next bill number
      // Offline mode without network: this device's own series.
      if (offlineNo || noDevice) {
        setBillNumber(offlineNo || "");
        return;
      }
      if (salesOrders.length > 0) {
        const billNumbers = salesOrders.map((order) => order.billnumber);
        // Main series only: offline device numbers ("A/000001") are not counted.
        const lastBillNumber = Math.max(0, ...billNumbers.filter((n: any) => /^\d+$/.test(String(n ?? ""))).map(Number));
        const nextBillNumber = (lastBillNumber + 1)
          .toString()
          .padStart(6, "0");
        setBillNumber(nextBillNumber);
      } else {
        setBillNumber("000001");
      }
    }
  }, [isEdit, salesOrders, offlineNo, noDevice]);

  useEffect(() => {
    let productsTotalCalc = 0;
    let totalLineDiscount = 0;
    let taxableSubtotal = 0;
    let totalGSTAmount = 0;
    let grandTotalCalc = 0;

    products.forEach((p) => {
      const qty = Number(p.quantity || 0);
      const rate = Number(p.rate || 0);
      const discount = Number(p.discount || 0);
      const gst = Number(p.gst || 0);

      const lineProductTotal = qty * rate;
      const lineDiscount = discount;
      const taxable = (rate - discount) * qty;
      const gstAmount = (taxable * gst) / 100;
      const lineTotal = taxable + gstAmount;

      productsTotalCalc += lineProductTotal;
      totalLineDiscount += lineDiscount;
      taxableSubtotal += taxable;
      totalGSTAmount += gstAmount;
      grandTotalCalc += lineTotal;
    });

    const invDisc = Number(invoiceDiscount) || 0;
    const computedInvDisc = Math.min(
      taxableSubtotal,
      Math.max(0, invoiceDiscountType === "percent" ? (taxableSubtotal * invDisc) / 100 : invDisc),
    );

    setProductsTotal(productsTotalCalc);
    setTotalDiscount(totalLineDiscount + computedInvDisc);
    setTaxAmount(totalGSTAmount);
    setInvoiceDiscountAmt(computedInvDisc);
    setBeforePoints(grandTotalCalc - computedInvDisc);
    setGrandTotal(grandTotalCalc - computedInvDisc - (Number(loyaltyPoints) ? loyaltyDiscount : 0));
  }, [products, invoiceDiscount, invoiceDiscountType, loyaltyPoints, loyaltyDiscount]);

  const belowCostLines = useMemo(
    () => (isService ? new Map<number, string>() : getBelowCostLines(products, salesProductData)),
    [products, salesProductData, isService]
  );

  const validate = () => {
    const newErrors: { [key: string]: string } = {};
    if (!paymentType) newErrors.paymentType = "Payment type is required";
    if (!partyAccount) newErrors.partyAccount = "Party account is required";
    if (!billDate) newErrors.billDate = "Date is required";
    if (products.length === 0) newErrors.products = "At least one product is required";
    return newErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    // No line may sell below its purchase rate; offending Rate cells are marked red.
    if (belowCostLines.size > 0) {
      dispatch(
        showMessage({
          message: `Rate is below purchase rate on ${belowCostLines.size} line(s) — fix the Rate marked in red.`,
          type: "error",
        })
      );
      return;
    }

    // A missing branch usually means "All Branches" is selected.
    if (!branchId) {
      dispatch(showMessage({ message: BRANCH_REQUIRED, type: "error" }));
      return;
    }
    if (!adminId) {
      dispatch(showMessage({ message: "Session error: Admin ID is missing. Please re-login.", type: "error" }));
      return;
    }

    const input = {
      branchid: branchId,
      adminid: adminId,
      createdby_id: creatorInfo.id,
      createdby_name: creatorInfo.name,
      createdby_type: creatorInfo.type,
      paymenttype: paymentType,
      partyacc: partyAccount?.id || partyAccount,
      taxorsupplytype: taxOrSupplyType || "taxInvoice",
      billdate: billDate,
      billtype: billType || "taxInvoice",
      billnumber: billNumber,
      notes,
      ordertype: orderType,
      subtotal: productsTotal,
      totaldiscount: totalDiscount,
      totalgst: taxAmount,
      totalamount: grandTotal,
      invoicediscount: invoiceDiscount ? Number(invoiceDiscount) : 0,
      invoicediscounttype: invoiceDiscountType,
      ...(Number(loyaltyPoints) || loyaltyHeld ? { loyaltyredeempoints: Number(loyaltyPoints) || 0, loyaltydiscount: Number(loyaltyPoints) ? loyaltyDiscount : 0 } : {}),
      isservice: isService,
      productservice: products.map((p) => ({
        productserviceid: p.productserviceid,
        variantid: p.variantid,
        salesunitid: p.salesunitid,
        unitqty: p.unitquantity ?? 1,
        gst: p.gst ?? 0,
        qty: p.quantity ?? 0,
        rate: p.rate ?? 0,
        amount: p.total ?? 0,
        discount: p.discount ?? 0,
        salesaccountid: p.salesaccountid,
        purchaseaccountid: p.purchaseaccountid,
        serviceaccountid: p.serviceaccountid,
      })),
      status,
    };

    try {
      if (isEdit && id) {
        const r = await editSalesOrderMutation({ variables: { id, input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.editSalesOrder) ? OFFLINE_SAVED_MESSAGE : "Order updated successfully", type: "success" }));
      } else {
        const res = await addSalesOrderMutation({ variables: { input } });
        const savedOffline = isOfflineSaved(res?.data?.addSalesOrder);
        if (fromQuotation?.id && res?.data?.addSalesOrder?.id) {
          await setQuotationStatus({ variables: { id: fromQuotation.id, quotationStatus: "converted", convertedorderid: res.data.addSalesOrder.id, expectedUpdatedAt: fromQuotation.updatedAt } })
            .catch(() => dispatch(showMessage({ message: "Order saved; mark the quotation converted from its list.", type: "error" })));
        }
        dispatch(showMessage({ message: savedOffline ? OFFLINE_SAVED_MESSAGE : "Order added successfully", type: "success" }));
      }
      navigate(-1);
    } catch (error: any) {
      console.error("Error:", error);
      dispatch(showMessage({ message: "An error occurred", type: "error" }));
    }
  };

  return (
    <HomeLayout>
      <FormRules module="salesorder">
      <FormPage
        breadcrumb="Sales Orders"
        title={isEdit ? "Edit Sales Order" : "Add Sales Order"}
        onSave={() => handleSubmit({ preventDefault() {} } as React.FormEvent)}
        onCancel={() => navigate(-1)}
        saveLabel={isEdit ? "Update Order" : "Save Order"}
        saveDisabled={belowCostLines.size > 0}
        saveTitle={belowCostLines.size > 0 ? "Rate is below purchase rate on a line marked in red above." : undefined}
      >
        <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Order Details</legend>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {isFieldEnabled("paymenttype") && (<FormField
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
                error={errors.paymentType}
                searchable
              />)}
              {isFieldEnabled("partyacc") && (<div><FormField
                label="Party Account"
                name="partyAccount"
                type="select"
                value={partyAccount?.id || ""}
                onChange={(e) => {
                  const acc = customerAccounts.find((a: any) => a.id === e.target.value);
                  setPartyAccount(acc ? { id: acc.id, ...acc } : null);
                }}
                options={accountOptions}
                error={errors.partyAccount}
                searchable
                addable
                onAddNew={() => setAddCustomerOpen(true)}
                historyTitle={partyAccount?.id ? "Last 5 Orders of this Party" : "Party Order History"}
                historyHeaders={["Order No", "Date", "Qty", "Disc (₹)", "Total (₹)"]}
                historyRows={partyOrderHistory}
                historyEmptyText={
                  partyAccount?.id
                    ? "No previous orders — this is their first order."
                    : "Select a party first to see their order history."
                }
              />
              <PartyBalanceNote partyId={partyAccount?.id || null} total={grandTotal} />
              </div>)}
              {isFieldEnabled("billdate") && (<FormField
                label="Order Date"
                name="billDate"
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
                error={errors.billDate}
              />)}
              {isFieldEnabled("billnumber") && (<FormField
                label="Order Number"
                name="billNumber"
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="Auto-generated"
                disabled={!isEdit && billNumber !== ""}
              />)}
              <OfflineNumberNote show={!isEdit && noDevice} />
            </div>
          </fieldset>

          <ProductSection
            permissionModuleId="salesorder"
            products={products}
            setProducts={setProducts}
            productData={salesProductData}
            invoiceHistory={salesOrders}
            partyAccount={partyAccount}
            type="sales"
            navigate={navigate}
            iservice={isService}
          />

          <fieldset className="border rounded-xl p-4">
            <legend className="text-sm font-medium px-2">Order Discount</legend>
            <div className="flex flex-wrap gap-4 items-end">
              <div className="flex gap-1.5 items-end w-full sm:w-72">
                <div className="flex-1">
                  <FormField
                    label="Extra discount on order"
                    name="invoiceDiscount"
                    type="number"
                    value={invoiceDiscount}
                    onChange={(e: any) => setInvoiceDiscount(e.target.value === "" ? "" : Number(e.target.value))}
                    placeholder="0"
                  />
                </div>
                <select
                  className="h-8 w-14 shrink-0 rounded-md border border-slate-300 bg-white px-1.5 text-[13px] outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  title="Discount in ₹ or %"
                  value={invoiceDiscountType}
                  onChange={(e) => setInvoiceDiscountType(e.target.value)}
                >
                  <option value="amount">₹</option>
                  <option value="percent">%</option>
                </select>
              </div>
              <div className="w-full sm:w-72">
                <LoyaltyRedeem partyId={partyAccount?.id || partyAccount || null} billTotal={beforePoints} points={loyaltyPoints} heldPoints={loyaltyHeld}
                  onChange={(p, d) => { setLoyaltyPoints(p || ""); setLoyaltyDiscount(d); }} />
              </div>
              <div className="flex h-8 items-center text-[13px] text-slate-600">
                {invoiceDiscountAmt > 0 && <span className="text-green-700 mr-4">− ₹{invoiceDiscountAmt.toFixed(2)}</span>}
                Order total (before extra charges): <span className="font-semibold text-gray-900">₹{grandTotal.toFixed(2)}</span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              Taken off the value after item discounts, before GST — same as the invoice discount. A salesman's extra
              discount from the app shows here.
            </p>
          </fieldset>
        </form>

        <PosAddCustomer
          open={addCustomerOpen}
          onClose={() => setAddCustomerOpen(false)}
          onCreated={async () => {
            await accountRefetch();
          }}
          mode="customer"
        />
      </FormPage>
      </FormRules>
    </HomeLayout>
  );
};

export default AddEditSalesOrder;
