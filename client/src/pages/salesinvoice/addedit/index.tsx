import React, { useEffect, useState, useMemo } from "react";
import { useMutation } from "@apollo/client";
import { BILL_TABLE_ORDER } from "../../../graphql/queries/restaurant";
import { JewelLines, OldGoldPanel, oldGoldValue, type OldGold } from "../../../components/jewellines";
import { useOptInOn } from "../../../hooks/useoptin";
import SerialLines, { serialMismatch, type SerialItem } from "../../../components/seriallines";
import BatchLines from "../../../components/batchlines";
import LoyaltyRedeem from "../../../components/loyaltyredeem";
import FormField from "../../../components/formfiled";
import FormPage from "../../../components/formpage";
import ProductSection from "../../../components/productsection";
import type { InvoiceProduct } from "../../../components/productsection";
import OtherChargesSection, { type OtherCharge } from "../../../components/othercharges";
import HomeLayout from "../../../layouts/home";
import { useParams, useNavigate, useLocation } from "react-router";
import { useAccountsLiteQuery } from "../../../graphql/hooks/accounts";
import { useProductServicesPickerQuery } from "../../../graphql/hooks/products";
import { useSalesInvoiceByIDQuery, useSalesInvoiceMutations, useSalesInvoicesHistoryQuery } from "../../../graphql/hooks/salesinvoice";
import { formatDateDMY, todayYMD, gstSplit } from "../../../utils/helper";
import { useSalesOrderByIDQuery, useSalesOrderMutations } from "../../../graphql/hooks/salesorder";
import { useDeliveryChallanByIdQuery } from "../../../graphql/hooks/deliverychallan";
import { useBranchesQuery } from "../../../graphql/hooks/branches";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import { selectModuleActions } from "../../../redux/slices/permissions";
import FormSwitch from "../../../components/formswitch";
import PosAddCustomer from "../../../components/posaddcustomer";
import PartyBalanceNote from "../../../components/partybalance";
import { partyLabel } from "../../../utils/partylabel";
import { getStockShortfalls } from "../../../utils/products/stockcheck";
import { getBelowCostLines } from "../../../utils/rates";
import { isCustomerParty } from "../../../utils/partytype";
import { BRANCH_REQUIRED } from "../../../utils/branch";
import { isOfflineSaved, OFFLINE_SAVED_MESSAGE } from "../../../offline/billing";
import { OfflineNumberNote, savedOffline as wasSavedOffline, useOfflineNumber, useOfflineStock } from "../../../offline/billing";
import { useServiceMutations } from "../../../graphql/hooks/service";
import { fieldOn, useFormMode, FormRules } from "../../../hooks/useformmode";
import { forUse } from "../../../config/itemtypes";

// Numbers of a line's jewellery details, as the server stores them.
const jewelInput = (j: any) => {
  const n = (v: any) => (v === "" || v === null || v === undefined ? null : Number(v));
  return { metal: j.metal, purity: j.purity, grossweight: n(j.grossweight), stoneweight: n(j.stoneweight), netweight: n(j.netweight), metalrate: n(j.metalrate),
    metalvalue: n(j.metalvalue), makingtype: j.makingtype || "pergram", making: n(j.making), makingamount: n(j.makingamount), stonecharge: n(j.stonecharge),
    othercharge: n(j.othercharge), huid: j.huid || null };
};

const AddEditSalesInvoice = () => {
  const { id } = useParams<{ id?: string }>();
  console.log("ID", id)
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { addSalesInvoiceMutation, editSalesInvoiceMutation, deleteSalesInvoiceMutation } = useSalesInvoiceMutations();

  // Business setting: delete invoices only from inside the invoice (still needs Delete permission).
  const deleteInsideOnly = useAppSelector((state: any) => !!state.adminsettings.settings?.deleteInvoiceFromInsideOnly);
  const canDeleteInvoice = useAppSelector(state => selectModuleActions(state, "salesinvoice")).showDelete;
  const [deletingInvoice, setDeletingInvoice] = useState(false);
  const { editSalesOrderMutation } = useSalesOrderMutations();
  const location = useLocation();
  const queryParams = new URLSearchParams(location.search);
  const orderId = queryParams.get("orderId");
  // Convert a Delivery Challan (no source order) into its invoice.
  const challanId = queryParams.get("challanId");
  // Bill made from an Appointment or a Job Card (Service): { kind, id, partyacc, products, notes }.
  const fromService: any = (location.state as any)?.fromService;
  const serviceFilled = React.useRef(false);
  const { setAppointmentStatus, setJobCardStatus, linkServiceInvoice } = useServiceMutations();
  const [billTableOrder] = useMutation(BILL_TABLE_ORDER);

  const { type, admin, branch, staff } = useAppSelector((state) => state.auth);
  const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);
  const storedBranchId = localStorage.getItem("branchid") || "";
  const storedAdminId = localStorage.getItem("adminid") || "";

  // Fetch branches to auto-detect when staff has no branch assigned
  const { data: branchesData } = useBranchesQuery();
  // firstBranchId is only a fallback for staff with no branch; admin uses the chosen branch.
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

  const salesInvoiceFormPermissions = useAppSelector(state => state.permissions.permissions?.formPermissions?.salesinvoice || {});
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => {
    return fieldOn(salesInvoiceFormPermissions, fieldId, formMode);
  };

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
  const [invoiceType, setInvoiceType] = useState("retail");
  const [products, setProducts] = useState<InvoiceProduct[]>([]);
  const [taxPercent, setTaxPercent] = useState<number | "">("");
  const [status, setStatus] = useState(true);
  const [productsTotal, setProductsTotal] = useState(0.0);
  const [totalDiscount, setTotalDiscount] = useState(0.0);
  const [taxAmount, setTaxAmount] = useState(0.0);
  const [grandTotal, setGrandTotal] = useState(0.0);

  // Amount settled now: 0 = credit, grand total = fully paid, between = rest outstanding.
  const [received, setReceived] = useState<string | number>("");

  // Jewellery: old gold the customer gives counts as paid (its own receipt).
  const [oldGold, setOldGold] = useState<OldGold[]>([]);
  const [invoice0HasOldGold, setInvoice0HasOldGold] = useState(false);
  const oldGoldAmount = Math.min(parseFloat(oldGold.reduce((t, l) => t + oldGoldValue(l), 0).toFixed(2)), grandTotal);

  // Credit means received = 0; clamp here too so Balance stays right.
  const isCreditBill = String(paymentType).toLowerCase() === "credit";
  const receivedNum = isCreditBill
    ? 0
    : Math.min(Math.max(Number(received) || 0, 0), Math.max(0, grandTotal - oldGoldAmount));
  const balanceDue = parseFloat((grandTotal - oldGoldAmount - receivedNum).toFixed(2));
  // One lite query: bill numbers from the full list (cancelled included), history from the rest.
  const { all: salesInvoices, active: activeInvoices } = useSalesInvoicesHistoryQuery();

  const [otherCharges, setOtherCharges] = useState<OtherCharge[]>([]);
  const [showCharges, setShowCharges] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [transportName, setTransportName] = useState("");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [ewayBillNo, setEwayBillNo] = useState("");
  const [distance, setDistance] = useState<number | "">("");
  const [roundOff, setRoundOff] = useState<number | "">("");
  const [invoiceDiscount, setInvoiceDiscount] = useState<number | "">("");
  const [invoiceDiscountType, setInvoiceDiscountType] = useState("amount");
  const [loyaltyPoints, setLoyaltyPoints] = useState<number | "">("");
  const [loyaltyDiscount, setLoyaltyDiscount] = useState(0);
  // Points this bill (or the order it comes from) already holds.
  const [loyaltyHeld, setLoyaltyHeld] = useState(0);
  const [billBeforePoints, setBillBeforePoints] = useState(0);

  const [notes, setNotes] = useState("");
  // Fetch invoice if editing
  const { data } = useSalesInvoiceByIDQuery(id || "");
  // Fetch order if converting
  const { data: orderData, refetch: refetchOrder } = useSalesOrderByIDQuery(orderId || "");
  const { data: challanData } = useDeliveryChallanByIdQuery(challanId);
  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  // Party Accounts
  const { data: accountData, refetch: accountRefetch } = useAccountsLiteQuery();
  const accountsList = useMemo(() => accountData?.getAccounts || [], [accountData]);
  const customerAccounts = useMemo(() => accountsList.filter((acc: any) => isCustomerParty(acc.type)), [accountsList]);
  const accountOptions = useMemo(() => customerAccounts.map((acc: any) => ({
    value: acc.id,
    label: partyLabel(acc),
  })), [customerAccounts]);

  const lastPartyBills = useMemo(() => {
    const partyId = partyAccount?.id;
    if (!partyId) return [];
    const list = activeInvoices;
    return list
      .filter((inv: any) => inv.partyacc?.id === partyId && inv.id !== id)
      .slice()
      .sort((a: any, b: any) => {
        const ta = new Date(a.billdate).getTime() || Number(a.createdAt) || 0;
        const tb = new Date(b.billdate).getTime() || Number(b.createdAt) || 0;
        return tb - ta;
      })
      .slice(0, 5)
      .map((inv: any) => {
        const items = inv.productservice || [];
        const qty = items.reduce((s: number, p: any) => s + (p.qty || 0), 0);
        const names = items
          .map((p: any) => `${p.productserviceid?.name || ""}${p.variantid?.name ? ` - ${p.variantid.name}` : ""}`)
          .filter(Boolean)
          .join(", ");
        return {
          id: inv.id,
          billNo: `INV-${inv.billnumber}`,
          date: formatDateDMY(inv.billdate),
          products: names || "-",
          qty,
          discount: Number(inv.totaldiscount || 0) + Number(inv.invoicediscount || 0),
          total: Number(inv.totalamount || 0),
        };
      });
  }, [activeInvoices, partyAccount, id]);

  // Product List
  const { data: producData, refetch } = useProductServicesPickerQuery();
  // Offline mode adds unsynced stock moves; otherwise the list as fetched.
  const salesProductData = useOfflineStock(forUse(producData?.getProductServices ?? [], "sell"), branchId);
  const { number: offlineNo, noDevice } = useOfflineNumber("salesinvoice", !isEdit);

  const { settings } = useAppSelector((state: any) => state.adminsettings);

  // Re-check stock for lines loaded from an order; on edit, net off this bill's own lines first.
  const originalProducts = useMemo<InvoiceProduct[]>(() => {
    if (!isEdit) return [];
    return (data?.getSalesInvoiceById?.productservice || []).map((p: any) => ({
      productserviceid: p.productserviceid?.id ?? p.productserviceid,
      variantid: p.variantid?.id ?? p.variantid ?? null,
      salesunitid: p.salesunitid?.id ?? p.salesunitid ?? null,
      productname: "",
      unitquantity: p.unitqty,
      quantity: p.qty,
      rate: p.rate,
      total: p.amount,
    })) as InvoiceProduct[];
  }, [isEdit, data]);

  const stockShortfalls = useMemo(
    () => getStockShortfalls(products, salesProductData, { isService, originalProducts }),
    [products, salesProductData, isService, originalProducts]
  );
  const belowCostLines = useMemo(
    () => (isService ? new Map<number, string>() : getBelowCostLines(products, salesProductData)),
    [products, salesProductData, isService]
  );
  // "Allow negative stock": short lines still show red but the bill can save.
  const blockOnShortStock =
    stockShortfalls.length > 0 && !settings?.allowNegativeStock;

  // Refresh the party list once on open.
  useEffect(() => {
    accountRefetch().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A cancelled bill opens read-only until re-opened from the list.
  const isCancelledBill = data?.getSalesInvoiceById?.cancelStatus === "cancelled";
  const cancelledInfo = data?.getSalesInvoiceById;

  // Fill once per source: a list or cache refresh must not wipe typed changes.
  const filledFrom = React.useRef("");
  useEffect(() => {
    if (isEdit && data?.getSalesInvoiceById) {
      // EDIT MODE
      if (filledFrom.current === `e${id}`) return;
      filledFrom.current = `e${id}`;
      const invoice = data.getSalesInvoiceById;

      // Header fields
      setPaymentType(invoice.paymenttype || "");
      setReceived(invoice.received ? String(invoice.received) : "");
      setOldGold((invoice.oldgold || []).map(({ __typename, ...l }: any) => l));
      setInvoice0HasOldGold(!!invoice.oldgold?.length);
      setPartyAccount({
        id: invoice.partyacc?.id || "",
        state: invoice.partyacc?.state || "",
        accounttype: invoice.partyacc?.accounttype || "",
        channel: invoice.partyacc?.channel?.id || invoice.partyacc?.channel || "",
        region: invoice.partyacc?.region || "default",
      });
      setTaxOrSupplyType(invoice.taxorsupplytype || "");
      setBillDate(invoice.billdate || "");
      setBillType(invoice.billtype || "");
      setBillNumber(invoice.billnumber || "");
      setNotes(invoice.notes || "");
      setInvoiceType(invoice.invoicetype || "");
      setTaxPercent(invoice.totalgst || 0);
      setStatus(invoice.status ?? true);
      setIsService(invoice.isservice ?? false);

      setOtherCharges(invoice.othercharges?.map((c: any) => ({
        ledgerid: c.ledgerid?.id || "",
        ledgername: c.ledgerid?.ledgername || c.ledgername || "",
        amount: c.amount || 0,
        gstpercent: c.gstpercent || 0,
        gstamount: c.gstamount || 0,
        totalamount: c.totalamount || 0,
        remarks: c.remarks || "",
      })) || []);
      setDeliveryDate(invoice.deliverydate || "");
      setDueDate(invoice.duedate || "");
      setTransportName(invoice.transportname || "");
      setVehicleNumber(invoice.vehiclenumber || "");
      setEwayBillNo(invoice.ewaybillno || "");
      setDistance(invoice.distance || "");
      setRoundOff(invoice.roundoff || "");
      setInvoiceDiscount(invoice.invoicediscount || "");
      setInvoiceDiscountType(invoice.invoicediscounttype || "amount");
      setLoyaltyPoints(invoice.loyaltyredeempoints || "");
      setLoyaltyDiscount(Number(invoice.loyaltydiscount) || 0);
      setLoyaltyHeld(Number(invoice.loyaltyredeempoints) || 0);

      // Products
      const mappedProducts = invoice.productservice.map((p: any) => {
        const productName = `${p.productserviceid?.name || ""}${p.variantid?.name ? ` - ${p.variantid.name}` : ""
          }`;

        // Prepare unit options
        const unitOptions = (p.salesunitid ? [{
          value: p.salesunitid.id,
          label: p.salesunitid.unitname || "Unit",
          unitid: p.salesunitid.id,
          quantity: p.unitqty,
          salesrate: p.rate,
          discount: p.discount,
          offerprice: 0,
        }] : []);

        return {
          productserviceid: p.productserviceid.id,
          variantid: p.variantid?.id || null,
          salesunitid: p.salesunitid?.id || null,
          productname: productName,
          unitquantity: p.unitqty,
          quantity: p.qty,
          rate: p.rate,
          total: p.amount,
          discount: p.discount || 0,
          gst: p.gst || 0,
          salesaccountid: p.salesaccountid?.id || null,
          purchaseaccountid: p.purchaseaccountid?.id || null,
          serviceaccountid: p.serviceaccountid?.id || null,
          batchno: p.batchno || null,
          expirydate: p.expirydate || null,
          batchauto: p.batchauto || null,
          serials: p.serials || null,
          jewel: p.jewel ? (({ __typename, ...j }: any) => j)(p.jewel) : null,
          salesUnits: unitOptions,
          selectedUnitValue: p.salesunitid && p.unitqty ? `${p.salesunitid.id}--${p.unitqty}` : null,
        };
      });

      setProducts(mappedProducts);
    } else if (orderData?.getSalesOrderById) {
      // CONVERT FROM ORDER MODE
      if (filledFrom.current === `o${orderId}`) return;
      filledFrom.current = `o${orderId}`;
      const order = orderData.getSalesOrderById;
      setPaymentType(order.paymenttype || "");
      setPartyAccount({
        id: order.partyacc?.id || "",
        name: order.partyacc?.accountname || "",
        mobile: order.partyacc?.mobile || "",
      });
      setTaxOrSupplyType(order.taxorsupplytype || "");
      setBillDate(order.billdate || todayYMD());
      setBillType(order.billtype || "");
      setInvoiceType(order.ordertype || "retail");
      setNotes(order.notes || "");
      setIsService(order.isservice || false);
      setBillNumber(offlineNo || ""); // Allow auto-generate for the new invoice

      setOtherCharges(order.othercharges?.map((c: any) => ({
        ledgerid: c.ledgerid?.id || "",
        ledgername: c.ledgerid?.ledgername || c.ledgername || "",
        amount: c.amount || 0,
        gstpercent: c.gstpercent || 0,
        gstamount: c.gstamount || 0,
        totalamount: c.totalamount || 0,
        remarks: c.remarks || "",
      })) || []);
      setDeliveryDate(order.deliverydate || "");
      setDueDate(order.duedate || "");
      setTransportName(order.transportname || "");
      setVehicleNumber(order.vehiclenumber || "");
      setEwayBillNo(order.ewaybillno || "");
      setDistance(order.distance || "");
      setRoundOff(order.roundoff || "");
      setInvoiceDiscount(order.invoicediscount || "");
      setInvoiceDiscountType(order.invoicediscounttype || "amount");
      setLoyaltyPoints(order.loyaltyredeempoints || "");
      setLoyaltyDiscount(Number(order.loyaltydiscount) || 0);
      setLoyaltyHeld(Number(order.loyaltyredeempoints) || 0);

      const mappedProducts: InvoiceProduct[] = (order.productservice || []).map((p: any) => ({
        productserviceid: p.productserviceid?.id || "",
        variantid: p.variantid?.id || null,
        salesunitid: p.salesunitid?.id || null,
        productname: p.productserviceid?.name || "Unknown",
        unitquantity: p.unitqty || 1,
        quantity: p.qty || 0,
        rate: p.rate || 0,
        gst: p.gst || 0,
        discount: p.discount || 0,
        total: p.amount || 0,
        salesaccountid: p.salesaccountid?.id || null,
        purchaseaccountid: p.purchaseaccountid?.id || null,
        serviceaccountid: p.serviceaccountid?.id || null,
      }));
      setProducts(mappedProducts);
    } else if (!isEdit && challanData?.getDeliveryChallanById) {
      // CONVERT FROM DELIVERY CHALLAN
      if (filledFrom.current === `c${challanId}`) return;
      filledFrom.current = `c${challanId}`;
      const c = challanData.getDeliveryChallanById;
      setPartyAccount({ id: c.partyacc?.id || "", name: c.partyacc?.accountname || c.partyacc?.name || "", mobile: c.partyacc?.mobile || "" });
      setBillDate(todayYMD());
      setNotes(c.notes || "");
      setBillNumber(offlineNo || "");
      setDeliveryDate(c.deliverydate || "");
      setTransportName(c.transportname || "");
      setVehicleNumber(c.vehiclenumber || "");
      setEwayBillNo(c.ewaybillno || "");
      setDistance(c.distance || "");
      setProducts((c.productservice || []).map((p: any) => ({
        productserviceid: p.productserviceid?.id || "",
        variantid: p.variantid?.id || null,
        salesunitid: p.salesunitid?.id || null,
        productname: p.productserviceid?.name || "Unknown",
        unitquantity: p.unitqty || 1,
        quantity: p.qty || 0,
        rate: p.rate || 0,
        gst: p.gst || 0,
        discount: p.discount || 0,
        total: p.amount || 0,
      })));
    } else if (!isEdit && !orderId && !challanId) {
      // NEW INVOICE MODE - Auto-calculate next bill number
      // Offline mode without network: this device's own series.
      if (offlineNo || noDevice) {
        setBillNumber(offlineNo || "");
        return;
      }
      if (salesInvoices.length > 0) {
        const billNumbers = salesInvoices.map((inv) => inv.billnumber);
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
  }, [isEdit, data, orderId, orderData, challanId, challanData, salesInvoices, offlineNo, noDevice]);

  useEffect(() => {
    const s = fromService;
    if (isEdit || !s || serviceFilled.current) return;
    serviceFilled.current = true;
    if (s.partyacc?.id) setPartyAccount({ id: s.partyacc.id, name: s.partyacc.name || "", accountname: s.partyacc.name || "", mobile: s.partyacc.mobile || "" });
    if (s.notes) setNotes(s.notes);
    if (s.isservice) setIsService(true);
    setProducts(s.products || []);
  }, [isEdit, fromService]);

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
    const computedInvDisc = invoiceDiscountType === "percent" ? (taxableSubtotal * invDisc) / 100 : invDisc;

    let otherChargesTotal = 0;
    otherCharges.forEach((c) => {
      otherChargesTotal += c.totalamount;
    });

    const beforePoints = grandTotalCalc - computedInvDisc + otherChargesTotal + (Number(roundOff) || 0);
    const finalGrandTotal = beforePoints - (Number(loyaltyPoints) ? loyaltyDiscount : 0);
    setBillBeforePoints(beforePoints);

    setProductsTotal(productsTotalCalc);
    setTotalDiscount(totalLineDiscount + computedInvDisc);
    setTaxAmount(totalGSTAmount);
    setGrandTotal(finalGrandTotal);
  }, [products, otherCharges, roundOff, invoiceDiscount, invoiceDiscountType, loyaltyPoints, loyaltyDiscount]);

  const validate = () => {
    const newErrors: { [key: string]: string } = {};

    if (!paymentType) newErrors.paymentType = "Payment type is required";
    if (!partyAccount) newErrors.partyAccount = "Party account is required";
    if (!taxOrSupplyType) newErrors.taxOrSupplyType = "Tax/Supply type is required";
    if (!billDate) newErrors.billDate = "Bill date is required";
    if (!billType) newErrors.billType = "Bill type is required";
    if (!products || products.length === 0) newErrors.products = "At least one product is required";

    return newErrors;
  };

  const getUnitId = (value: any): string | null => {
    if (!value) return null;
    if (typeof value === "string") return value;
    if (typeof value === "object" && "id" in value) return value.id ?? null;
    return null;
  };

  // IMEI / Serial No. module: units of serialised items.
  const serialsOn = useOptInOn("serials");
  const isSerialised = (id: string) => !!(salesProductData || []).find((x: any) => x.id === id)?.isserialised;
  const serialItems: SerialItem[] = products.map((p) => ({ productid: p.productserviceid, variantid: p.variantid, name: p.productname, qty: Number(p.quantity || 0) * Number(p.unitquantity || 1), serials: p.serials }));
  const setSerials = (i: number, serials: string[]) => setProducts((list) => list.map((x, j) => (j === i ? { ...x, serials } : x)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    const serialGap = serialsOn && serialMismatch(serialItems, isSerialised);
    if (serialGap) {
      dispatch(showMessage({ message: `${serialGap.name}: enter one IMEI / Serial No. for each of the ${serialGap.qty} units.`, type: "error" }));
      return;
    }

    // Document needs a real branch, not "All Branches"; warn with a toast.
    if (!branchId) {
      dispatch(showMessage({ message: BRANCH_REQUIRED, type: "error" }));
      return;
    }

    if (products.length === 0) {
      alert("Please add at least one product/service");
      return;
    }

    // No line may sell below its purchase rate.
    if (belowCostLines.size > 0) {
      dispatch(
        showMessage({
          message: `Rate is below purchase rate on ${belowCostLines.size} line(s) — fix the Rate marked in red.`,
          type: "error",
        })
      );
      return;
    }

    // Block short stock here too; the server refuses it anyway.
    if (blockOnShortStock) {
      // List the first few short items and count the rest.
      const named = stockShortfalls
        .slice(0, 3)
        .map(
          (s) =>
            `${s.productname}${s.variantname ? ` - ${s.variantname}` : ""} ` +
            `(need ${s.required}, have ${s.available})`
        )
        .join(", ");
      const rest = stockShortfalls.length - 3;
      dispatch(
        showMessage({
          message:
            `Not enough stock: ${named}${rest > 0 ? ` and ${rest} more item${rest > 1 ? "s" : ""}` : ""}. ` +
            "Reduce the quantity or add stock first.",
          type: "error",
        })
      );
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
      taxorsupplytype: taxOrSupplyType,
      billdate: billDate,
      billtype: billType,
      billnumber: billNumber,
      notes,
      invoicetype: invoiceType,
      subtotal: productsTotal,
      totaldiscount: totalDiscount,
      totalgst: taxAmount,
      totalamount: grandTotal,
      received: receivedNum,
      ...(oldGold.length || invoice0HasOldGold ? { oldgold: oldGold.map((l) => ({ description: l.description || "", metal: l.metal || "", purity: l.purity || "", weight: Number(l.weight) || 0, deduction: Number(l.deduction) || 0, rate: Number(l.rate) || 0 })), oldgoldamount: oldGoldAmount } : {}),
      othercharges: otherCharges.map(c => ({
        ledgerid: c.ledgerid,
        amount: c.amount,
        gstpercent: c.gstpercent,
        gstamount: c.gstamount,
        totalamount: c.totalamount,
        remarks: c.remarks,
      })),
      deliverydate: deliveryDate || null,
      duedate: dueDate || null,
      transportname: transportName || null,
      vehiclenumber: vehicleNumber || null,
      ewaybillno: ewayBillNo || null,
      distance: distance ? Number(distance) : null,
      roundoff: roundOff ? Number(roundOff) : 0,
      invoicediscount: invoiceDiscount ? Number(invoiceDiscount) : 0,
      invoicediscounttype: invoiceDiscountType,
      // Sent only when points are used (or were), so older bills stay as they are.
      ...(Number(loyaltyPoints) || loyaltyHeld ? { loyaltyredeempoints: Number(loyaltyPoints) || 0, loyaltydiscount: Number(loyaltyPoints) ? loyaltyDiscount : 0 } : {}),
      isservice: isService,
      // New service bills move stock for their goods lines; old bills keep their rule.
      // Job card spares already left stock, so its bill moves none.
      ...(isService && !isEdit && !fromService?.stockdone ? { linestock: true } : {}),
      productservice: products.map((p) => ({
        productserviceid: p.productserviceid,
        variantid: p.variantid,
        salesunitid: getUnitId(p.salesunitid) ?? null,
        unitqty: p.unitquantity ?? 1,
        gst: p.gst ?? 0,
        qty: p.quantity ?? 0,
        rate: p.rate ?? 0,
        amount: p.total ?? 0,
        discount: p.discount ?? 0,
        salesaccountid: getUnitId(p.salesaccountid) ?? null,
        purchaseaccountid: getUnitId(p.purchaseaccountid) ?? null,
        serviceaccountid: getUnitId(p.serviceaccountid) ?? null,
        ...(p.batchno ? { batchno: p.batchno, expirydate: p.expirydate || null, batchauto: !!p.batchauto } : {}),
        ...(p.serials?.length ? { serials: p.serials } : {}),
        ...(p.jewel?.metal ? { jewel: jewelInput(p.jewel) } : {}),
      })),
      status,
    };

    // Order to invoice: keep the original order creator separately.
    if (orderId && orderData?.getSalesOrderById) {
      const o: any = orderData.getSalesOrderById;
      (input as any).sourceorderid = orderId;
      (input as any).orderedby_id = o.createdby_id || null;
      (input as any).orderedby_name = o.createdby_name || null;
      (input as any).orderedby_type = o.createdby_type || null;
    }

    // The challan already moved the stock; the server posts this invoice to the ledger only.
    if (challanId) (input as any).sourcechallanid = challanId;

    console.log("Input Data:", JSON.stringify(input, null, 2));

    try {
      if (isEdit && id) {
        const r = await editSalesInvoiceMutation({ variables: { id, input } });
        dispatch(showMessage({ message: wasSavedOffline(r?.data?.editSalesInvoice) ? OFFLINE_SAVED_MESSAGE : "Invoice updated successfully", type: "success" }));
      } else {
        const res = await addSalesInvoiceMutation({ variables: { input } });
        // Queued offline: the order update needs the server, so it is skipped.
        const savedOffline = isOfflineSaved(res?.data?.addSalesInvoice);
        const invoiceId = res?.data?.addSalesInvoice?.id;
        if (fromService?.id && invoiceId && !savedOffline) {
          const link = { id: fromService.id, invoiceid: invoiceId };
          await (fromService.kind === "tableorder"
            ? billTableOrder({ variables: { ...link, lines: fromService.billlines || [] } })
            : fromService.kind === "jobcard"
            ? setJobCardStatus({ variables: { ...link, jobStatus: "delivered" } })
            : fromService.kind === "membership" || fromService.kind === "contract" || fromService.kind === "tailororder"
              ? linkServiceInvoice({ variables: { kind: fromService.kind, ...link } })
              : setAppointmentStatus({ variables: { ...link, apptStatus: "done" } })
          ).catch(() => undefined);
        }
        if (orderId && !savedOffline) {
          // The invoice save already updated the order; fetch its new version before editing it.
          await refetchOrder().catch(() => undefined);
          const orderInput = {
            paymenttype: paymentType,
            partyacc: partyAccount?.id || partyAccount,
            taxorsupplytype: taxOrSupplyType,
            billdate: billDate,
            billtype: billType,
            billnumber: orderData?.getSalesOrderById?.billnumber,
            notes,
            ordertype: invoiceType,
            subtotal: productsTotal,
            totaldiscount: totalDiscount,
            totalgst: taxAmount,
            totalamount: grandTotal,
            othercharges: input.othercharges,
            deliverydate: input.deliverydate,
            duedate: input.duedate,
            transportname: input.transportname,
            vehiclenumber: input.vehiclenumber,
            ewaybillno: input.ewaybillno,
            distance: input.distance,
            roundoff: input.roundoff,
            invoicediscount: input.invoicediscount,
            invoicediscounttype: input.invoicediscounttype,
            ...((input as any).loyaltyredeempoints !== undefined ? { loyaltyredeempoints: (input as any).loyaltyredeempoints, loyaltydiscount: (input as any).loyaltydiscount } : {}),
            adminid: adminId,
            branchid: branchId,
            productservice: input.productservice,
            isservice: isService,
            isConverted: true,
            status,
          };
          await editSalesOrderMutation({ variables: { id: orderId, input: orderInput } });
        }
        dispatch(showMessage({ message: savedOffline ? OFFLINE_SAVED_MESSAGE : "Invoice added successfully", type: "success" }));
      }
      // Refresh product stock in the background; don't await it.
      refetch().catch(() => {});
      navigate(-1);
    } catch (error: any) {
      console.error("Error:", error);
      // Show the server's message (names product and shortfall).
      const serverMessage =
        error?.graphQLErrors?.[0]?.message || error?.message || "An error occurred";
      dispatch(showMessage({ message: serverMessage, type: "error" }));
    }
  };

  return (
    <HomeLayout>
      <FormRules module="salesinvoice">
      <FormPage
        breadcrumb="Sales Invoices"
        title={isCancelledBill ? "Cancelled Sales Invoice" : isEdit ? "Edit Sales Invoice" : "Add Sales Invoice"}
        onSave={() => handleSubmit({ preventDefault() {} } as React.FormEvent)}
        onCancel={() => navigate(-1)}
        cancelLabel={isCancelledBill ? "Back" : "Cancel"}
        saveLabel={isEdit ? "Update Invoice" : "Save Invoice"}
        saveTitle={
          belowCostLines.size > 0
            ? "Rate is below purchase rate on a line marked in red above."
            : blockOnShortStock
            ? "Not enough stock on one or more lines — fix the quantity marked in red above."
            : !isEdit && Object.keys(validate()).length > 0
            ? `Still needed: ${Object.values(validate()).join(", ")}`
            : undefined
        }
        saveDisabled={
          isCancelledBill ||
          blockOnShortStock ||
          belowCostLines.size > 0 ||
          (isEdit ? products.length === 0 : Object.keys(validate()).length > 0)
        }
        actions={
          isEdit && deleteInsideOnly && canDeleteInvoice && (
            <button
              type="button"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 text-[13px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50"
              disabled={deletingInvoice}
              onClick={async () => {
                if (!id || !window.confirm("Are you sure you want to delete this invoice?")) return;
                setDeletingInvoice(true);
                try {
                  await deleteSalesInvoiceMutation({ variables: { id } });
                  dispatch(showMessage({ message: "Invoice deleted successfully.", type: "success" }));
                  navigate("/salesinvoice");
                } catch (error) {
                  console.error("Delete error:", error);
                  dispatch(showMessage({ message: "Failed to delete invoice.", type: "error" }));
                } finally {
                  setDeletingInvoice(false);
                }
              }}
            >
              {deletingInvoice ? "Deleting…" : "Delete"}
            </button>
          )
        }
      >

        {isCancelledBill && (
          <div className="mb-6 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="font-semibold">This invoice is cancelled — you are viewing it read-only.</div>
            <div className="mt-1">
              Its stock was returned and its journal and receipt were removed.
              {cancelledInfo?.cancelReason ? <> Reason: <span className="font-medium">{cancelledInfo.cancelReason}</span>.</> : null}
              {cancelledInfo?.cancelledByName ? <> Cancelled by {cancelledInfo.cancelledByName}.</> : null}
            </div>
            <div className="mt-1">To change anything, re-open it from the Sales Invoices list first.</div>
          </div>
        )}

        {/* fieldset disabled seals every input at once. */}
        <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        <fieldset disabled={isCancelledBill} className={`space-y-6 ${isCancelledBill ? "opacity-90" : ""}`}>
          {/* Main Details */}
          {(isFieldEnabled("partyacc") || isFieldEnabled("invoicedate") || isFieldEnabled("billnumber") || isFieldEnabled("duedays") || isFieldEnabled("salesman") || isFieldEnabled("paymenttype") || isFieldEnabled("placeofsupply") || isFieldEnabled("billtype") || isFieldEnabled("shipto") || isFieldEnabled("notes")) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Main Details</legend>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                error={errors.paymentType}
                searchable
              />}
              {isFieldEnabled("partyacc") && <div><div className="flex items-end gap-2">
                <FormField
                  label="Party Account (Name - Mobile)"
                  name="partyAccount"
                  type="select"
                  value={partyAccount?.id || ""}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    if (!selectedId) {
                      setPartyAccount(null); // clear → unselect party
                      return;
                    }
                    const acc = customerAccounts.find(a => a.id === selectedId);

                    if (acc) {
                      setPartyAccount({
                        id: acc.id,
                        state: acc.state,
                        accounttype: acc.accounttype,
                        channel: acc.channel?.id || acc.channel || "",
                        region: acc.region || "default",
                      });
                    }
                  }}
                  options={accountOptions}
                  searchable
                  error={errors.partyAccount}
                  addable
                  onAddNew={() => setAddCustomerOpen(true)}
                  historyTitle={
                    partyAccount?.id
                      ? `Last ${lastPartyBills.length || 5} Bills of this Party`
                      : "Party Bill History"
                  }
                  historyHeaders={["Bill No", "Date", "Qty", "Disc (₹)", "Total (₹)"]}
                  historyRows={lastPartyBills.map((b) => [
                    b.billNo,
                    b.date,
                    String(b.qty),
                    b.discount.toFixed(2),
                    b.total.toFixed(2),
                  ])}
                  historyEmptyText={
                    partyAccount?.id
                      ? "No previous bills — this is their first invoice."
                      : "Select a party first to see their bill history."
                  }
                />
              </div>
              <PartyBalanceNote partyId={partyAccount?.id || null} total={grandTotal} excludeInvoiceId={id || null} />
              </div>}
              {isFieldEnabled("placeofsupply") && <FormField
                label="Tax/Supply Type"
                name="taxOrSupplyType"
                type="select"
                value={taxOrSupplyType}
                onChange={(e) => setTaxOrSupplyType(e.target.value)}
                options={[
                  { value: "taxInvoice", label: "Tax Invoice" },
                  { value: "billOfSupply", label: "Bill of Supply" },
                  { value: "other", label: "Other" },
                ]}
                error={errors.taxOrSupplyType}
                searchable
              />}
              {isFieldEnabled("billdate") && <FormField
                label="Bill Date"
                name="billDate"
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
              />}
              {isFieldEnabled("billnumber") && <FormField
                label="Bill Number"
                name="billNumber"
                type="text"
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="Auto-generated"
                disabled={!isEdit && billNumber !== ""}
                error={errors.billNumber}
              />}
              <OfflineNumberNote show={!isEdit && noDevice} />
              {isFieldEnabled("billtype") && <FormField
                label="Bill Type"
                name="billType"
                type="select"
                value={billType}
                onChange={(e) => setBillType(e.target.value)}
                options={[
                  { value: "taxInvoice", label: "Tax Invoice" },
                  { value: "billOfSupply", label: "Bill Of Supply" },
                  { value: "creditNote", label: "Credit Note" },
                  { value: "debitNote", label: "Debit Note" },
                ]}
                error={errors.billType}
                searchable
              />}
              {isFieldEnabled("notes") && <FormField
                label="Notes"
                name="notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="#"
              />}
              {isFieldEnabled("status") && (
                <div className="flex flex-col">
                  <FormSwitch
                    label="Status"
                    name="status"
                    checked={status}
                    onChange={(checked) => setStatus(checked)}
                  />
                </div>
              )}
            </div>
          </fieldset>
          )}

          {/* Product section; short-stock lines are flagged inside the list. */}
          <ProductSection
            products={products}
            setProducts={setProducts}
            productData={salesProductData}
            invoiceHistory={activeInvoices}
            partyAccount={partyAccount}
            type="sales"
            navigate={navigate}
            iservice={isService}
            originalProducts={originalProducts}
          />
          <BatchLines mode="out" products={products} setProducts={setProducts} branchId={branchId} />
          <SerialLines mode="out" items={serialItems} onChange={setSerials} serialised={isSerialised} />
          <JewelLines products={products} setProducts={setProducts} autofill={!isEdit && !orderId && !challanId} />
          <OldGoldPanel lines={oldGold} setLines={setOldGold} />

          <PosAddCustomer
            open={addCustomerOpen}
            onClose={() => setAddCustomerOpen(false)}
            onCreated={async (newId) => {
              await accountRefetch();
              setErrors((prev) => ({ ...prev, partyAccount: undefined }));
              setPartyAccount(newId);
            }}
            mode="customer"
          />

          {/* Transport & Delivery */}
          {(() => {
            // Service bills skip goods-only fields unless an old bill already has them.
            const on = (id: string, v: any) => isFieldEnabled(id) && (!isService || !!v);
            const tOn = { deliverydate: on("deliverydate", deliveryDate), transportname: on("transportname", transportName), vehiclenumber: on("vehiclenumber", vehicleNumber), ewaybill: on("ewaybill", ewayBillNo), distance: on("distance", distance) };
            return (
          (tOn.deliverydate || isFieldEnabled("duedate") || tOn.transportname || tOn.vehiclenumber || tOn.ewaybill || tOn.distance) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">{isService && !tOn.transportname && !tOn.vehiclenumber ? "Payment Terms" : "Transport & Delivery"}</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:grid-cols-6">
              {tOn.deliverydate && <FormField
                label="Delivery Date"
                name="deliveryDate"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
              />}
              {isFieldEnabled("duedate") && <FormField
                label="Due Date"
                name="dueDate"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />}
              {tOn.transportname && <FormField
                label="Transport Name"
                name="transportName"
                type="text"
                placeholder="e.g., ABC Logistics"
                value={transportName}
                onChange={(e) => setTransportName(e.target.value)}
              />}
              {tOn.vehiclenumber && <FormField
                label="Vehicle Number"
                name="vehicleNumber"
                type="text"
                placeholder="e.g., MH-01-AB-1234"
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
              />}
              {tOn.ewaybill && <FormField
                label="E-Way Bill No."
                name="ewayBillNo"
                type="text"
                value={ewayBillNo}
                onChange={(e) => setEwayBillNo(e.target.value)}
              />}
              {tOn.distance && <FormField
                label="Distance (km)"
                name="distance"
                type="number"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
              />}
            </div>
          </fieldset>
          ));
          })()}

          {/* Other Charges; on a service bill only when added or asked for. */}
          {!isService || showCharges || otherCharges.length > 0 ? (
            <OtherChargesSection
              otherCharges={otherCharges}
              setOtherCharges={setOtherCharges}
              type="sales"
            />
          ) : (
            <button type="button" onClick={() => setShowCharges(true)} className="self-start text-[13px] font-medium text-indigo-600 hover:underline">
              + Other Charges (visit fee, travel)
            </button>
          )}

          {/* Summary */}
          {(isFieldEnabled("productstotal") || isFieldEnabled("totaldiscount") || isFieldEnabled("taxamount") || isFieldEnabled("summary_othercharges") || isFieldEnabled("invoicediscount") || isFieldEnabled("roundoff") || isFieldEnabled("grandtotal") || isFieldEnabled("received")) && (
          <fieldset className="border rounded-xl p-4 space-y-4">
            <legend className="text-sm font-medium px-2">Summary</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {isFieldEnabled("productstotal") && <FormField label="Products Total" name="productsTotal" onChange={() => ""} type="text" value={productsTotal.toFixed(2)} disabled />}
              {isFieldEnabled("totaldiscount") && <FormField label="Total Discount" name="totalDiscount" onChange={() => ""} type="text" value={totalDiscount.toFixed(2)} disabled />}
              {isFieldEnabled("taxamount") && <FormField label="Tax Amount" name="taxAmount" onChange={() => ""} type="text" value={taxAmount.toFixed(2)} disabled />}
              {settings?.gstStateSplit === true && isFieldEnabled("taxsplit") && (() => {
                // Shown only with "GST by state" on in Business Settings.
                const t = gstSplit(settings?.companyState, partyAccount?.state, taxAmount);
                return <FormField label={t.inter ? "IGST" : "CGST + SGST"} name="taxSplit" onChange={() => ""} type="text" disabled
                  value={t.inter ? t.igst.toFixed(2) : `${t.cgst.toFixed(2)} + ${t.sgst.toFixed(2)}`} />;
              })()}
              {isFieldEnabled("summary_othercharges") && <FormField label="Other Charges" name="otherCharges" onChange={() => ""} type="text" value={otherCharges.reduce((sum, c) => sum + (c.totalamount || 0), 0).toFixed(2)} disabled />}

              {isFieldEnabled("invoicediscount") && <div className="flex gap-1.5 items-end">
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
                  className="h-8 w-14 shrink-0 rounded-md border border-slate-300 bg-white px-1.5 text-[13px] outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                  title="Discount in ₹ or %"
                  value={invoiceDiscountType}
                  onChange={(e) => setInvoiceDiscountType(e.target.value)}
                >
                  <option value="amount">₹</option>
                  <option value="percent">%</option>
                </select>
              </div>}

              <LoyaltyRedeem partyId={partyAccount?.id || partyAccount || null} billTotal={billBeforePoints} points={loyaltyPoints} heldPoints={loyaltyHeld}
                onChange={(p, d) => { setLoyaltyPoints(p || ""); setLoyaltyDiscount(d); }} />

              {isFieldEnabled("roundoff") && <FormField
                label="Round Off"
                name="roundOff"
                onChange={(e) => setRoundOff(parseFloat(e.target.value) || 0)}
                type="number"
                value={roundOff}
              />}

              {isFieldEnabled("grandtotal") && <FormField label="Grand Total" name="grandTotal" onChange={() => ""} type="text" value={grandTotal.toFixed(2)} disabled />}

              {isFieldEnabled("received") && <FormField
                label="Received (₹)"
                name="received"
                type="number"
                value={isCreditBill ? "" : received}
                disabled={isCreditBill}
                onChange={(e) => setReceived(e.target.value)}
              />}

              {oldGoldAmount > 0 && <FormField label="Old Gold (₹)" name="oldGoldAmount" onChange={() => ""} type="text" value={oldGoldAmount.toFixed(2)} disabled />}

              {isFieldEnabled("received") && <FormField
                label="Balance Due"
                name="balanceDue"
                type="text"
                value={balanceDue.toFixed(2)}
                onChange={() => ""}
                disabled
              />}
            </div>
          </fieldset>
          )}

          </fieldset>

        </form>
      </FormPage>
      </FormRules>
    </HomeLayout>
  );
};

export default AddEditSalesInvoice;
