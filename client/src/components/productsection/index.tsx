import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import Select, { components } from "react-select";
import { FaHistory } from "react-icons/fa";
import FormField, { HistoryTable } from "../formfiled";
import Button from "../button";
import { getBaseQuantity, getInvoiceLineBaseQty, formatDateDMY } from "../../utils/helper";
import { belowCostError, getBelowCostLines, lineBelowCostError } from "../../utils/rates";
import { useAppSelector } from "../../redux/hooks";
import { usePriceResolvers } from "../../graphql/hooks/pricelists";
import { getStockShortfalls } from "../../utils/products/stockcheck";
import { fieldOn, useFormMode } from "../../hooks/useformmode";
import QuickItemModal from "../quickitem";

/* * Invoice line type */
export type InvoiceProduct = {
  productserviceid: string;
  variantid?: string | null;
  salesunitid?: string | null;
  purchaseunitid?: string | null;
  productname: string;
  unitquantity?: number | null;
  quantity: number;
  rate: number;
  discount?: number;
  gst?: number;
  total: number;
  salesaccountid?: string | null;
  purchaseaccountid?: string | null;
  serviceaccountid?: string | null;
  selectedUnitValue?: string | null;
  /** Batch & Expiry module. */
  batchno?: string | null;
  expirydate?: string | null;
  mfgdate?: string | null;
  batchauto?: boolean | null;
  /** IMEI / Serial No. module. */
  serials?: string[] | null;
  /** Jewellery module: weight, rate and making behind the line's rate. */
  jewel?: Record<string, any> | null;
};

type ProductSectionProps = {
  products: InvoiceProduct[];
  setProducts: React.Dispatch<React.SetStateAction<InvoiceProduct[]>>;
  productData: any[];
  partyAccount: any;
  type: "purchase" | "sales";
  onProductsChange?: (products: InvoiceProduct[]) => void;
  navigate: (path: string) => void;
  iservice?: boolean;
  /** Past invoices — powers "last 5 sale rates" history inside the product dropdown */
  invoiceHistory?: any[];
  /** Optional override for which module's permissions to check (e.g., salesorder instead of salesinvoice) */
  permissionModuleId?: string;
  /** Saved lines of the invoice being edited; their stock still counts as this bill's. */
  originalProducts?: InvoiceProduct[];
};

/* * Safely convert unit value (string | object | null) → string | null */
const getUnitId = (value: any): string | null => {
  if (!value) return null;
  if (typeof value === "string") return value;
  if (typeof value === "object" && "id" in value) return value.id ?? null;
  return null;
};

/** Unit name for an id, looked up wherever the variant happens to carry it. */
const unitNameFor = (variant: any, unitid?: string | null): string => {
  if (!unitid) return "";
  const fromPrice = variant?.unitprices?.find(
    (up: any) => (up.unitid?.id ?? up.unitid) === unitid
  );
  if (fromPrice?.unitname) return fromPrice.unitname;
  const fromConv = variant?.unitconversions?.find(
    (uc: any) => (uc.unitid?.id ?? uc.unitid) === unitid
  );
  return fromConv?.unitname || "";
};

/* * Normalize backend product */
// Service variants take the product-variant shape (SAC as HSN, rate without GST when the rate includes it).
const serviceAsVariants = (product: any) =>
  (product.servicevariants || []).map((v: any) => ({
    id: v.id,
    name: v.name,
    gst: v.gst ?? 0,
    hsncode: v.saccode || "",
    servicerate: v.taxinclusive && v.gst ? Number(v.servicerate || 0) / (1 + Number(v.gst) / 100) : Number(v.servicerate || 0),
    unitprices: [],
    unitconversions: [],
  }));

const normalizeProduct = (product: any) => ({
  ...product,
  productvariants: product.isservice ? serviceAsVariants(product) : product.productvariants?.map((v: any) => ({
    ...v,
    baseunitid: v.baseunitid?.id,
    purchaseunitid: v.purchaseunitid?.id,
    unitconversions: v.unitconversions?.map((uc: any) => ({
      unitid: uc.unitid?.id,
      unitname: uc.unitid?.unitname,
      factor: uc.factor,
    })),
    unitprices: v.unitprices?.map((up: any) => ({
      ...up,
      unitid: up.unitid?.id,
      unitname: up.unitid?.unitname,
    })),
  })),
});

type Option = { label: string; value: string };

const ProductSection: React.FC<ProductSectionProps> = ({
  products,
  setProducts,
  productData,
  type,
  onProductsChange,
  partyAccount,
  iservice = false,
  invoiceHistory = [],
  permissionModuleId,
  originalProducts,
}) => {
  // Memoised: the catalogue is large and the form re-renders on every keystroke.
  const normalizedProducts = useMemo(() => productData.map(normalizeProduct), [productData]);
  // Variant name only when the product has one (a single-variant item has none, which printed "null").
  const nameOf = (p: any, v: any) => [p?.name, v?.name && v.name !== p?.name ? v.name : null].filter(Boolean).join(" - ");
  const lineLabel = (p: any, v: any) => p?.isservice ? nameOf(p, v) : `${nameOf(p, v)} - (Stock: ${v?.currentstock ?? 0})`;
  // Services have no unit; the column shows only when a goods line is on the bill.
  const showUnit = type === "sales" && products.some((x) => !normalizedProducts.find((pd) => pd.id === x.productserviceid)?.isservice);
  // Product picker options; on sales forms nothing-in-stock items go to the bottom.
  const variantOptions = useMemo(() => {
    // Services only on a service bill (listed first); a goods bill lists goods as before.
    const opts = [...normalizedProducts.filter((p) => p.isservice && iservice), ...normalizedProducts.filter((p) => !p.isservice)].flatMap((p) =>
      p.productvariants.map((v: any) => ({
        value: `${p.id}--${v.id}`,
        label: p.isservice ? `${nameOf(p, v)} - ₹${Number(v.servicerate || 0).toFixed(2)}` : `${nameOf(p, v)} - (Stock: ${v.currentstock ?? 0})`,
        empty: !p.isservice && Number(v.currentstock ?? 0) <= 0,
      }))
    );
    return type === "sales" ? [...opts.filter((o) => !o.empty), ...opts.filter((o) => o.empty)] : opts;
  }, [normalizedProducts, iservice, type]);

  // Short-stock flags for pre-filled lines (app/website orders), shown inline on each row.
  const shortfallByLine = useMemo(() => {
    const map = new Map<number, { required: number; available: number }>();
    if (type !== "sales" || iservice) return map;
    getStockShortfalls(products, normalizedProducts, {
      isService: iservice,
      originalProducts,
    }).forEach((s) => {
      s.lineIndexes.forEach((i) => map.set(i, { required: s.required, available: s.available }));
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, productData, type, iservice, originalProducts]);

  // Sales lines priced below cost (purchase rate is the cost itself).
  const belowCostByLine = useMemo(() => {
    if (type !== "sales" || iservice) return new Map<number, string>();
    return getBelowCostLines(products, normalizedProducts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, productData, type, iservice]);

  const defaultModuleId = type === "sales" ? "salesinvoice" : "purchaseinvoice";
  const moduleId = permissionModuleId || defaultModuleId;
  const formPermissions = useAppSelector((state) => state.permissions.permissions?.formPermissions?.[moduleId] || {});
  const extrasOn = useAppSelector((state: any) => !!state.adminsettings.settings?.productExtrasOn);
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => {
    return fieldOn(formPermissions, fieldId, formMode);
  };

  const [selectedProduct, setSelectedProduct] = useState<Partial<InvoiceProduct>>({});

  /** Base units of the Add-box product this saved invoice already holds (0 on a new invoice). */
  const reservedBaseQtyFor = (variant: any): number => {
    if (type !== "sales" || !originalProducts?.length || !variant) return 0;
    return originalProducts
      .filter(
        (p) =>
          p.productserviceid === selectedProduct.productserviceid &&
          (p.variantid ?? null) === (selectedProduct.variantid ?? null)
      )
      .reduce((sum, p) => sum + getInvoiceLineBaseQty(p, variant), 0);
  };

  /** Last 5 times the selected product was sold/purchased — date, party, qty, rate, disc */
  const productSaleHistory = useMemo(() => {
    const pid = selectedProduct.productserviceid;
    if (!pid || !invoiceHistory.length) return [];
    const vid = selectedProduct.variantid;
    const selectedPartyId = partyAccount?.id;
    const rows: { time: number; cells: string[] }[] = [];
    invoiceHistory.forEach((inv: any) => {
      // If a party is selected, only show history for that party
      if (selectedPartyId) {
        const invPartyId = inv.partyacc?.id || inv.partyaccountid;
        if (invPartyId !== selectedPartyId) return;
      }
      (inv.productservice || []).forEach((line: any) => {
        const linePid = line.productserviceid?.id || line.productserviceid;
        const lineVid = line.variantid?.id || line.variantid;
        if (linePid !== pid) return;
        if (vid && lineVid && lineVid !== vid) return;
        rows.push({
          time: new Date(inv.billdate).getTime() || Number(inv.createdAt) || 0,
          cells: [
            formatDateDMY(inv.billdate),
            inv.partyacc?.accountname || "-",
            String(line.qty ?? 0),
            Number(line.rate || 0).toFixed(2),
            Number(line.discount || 0).toFixed(2),
          ],
        });
      });
    });
    return rows
      .sort((a, b) => b.time - a.time)
      .slice(0, 5)
      .map((r) => r.cells);
  }, [invoiceHistory, selectedProduct.productserviceid, selectedProduct.variantid, partyAccount?.id]);

  /** Get purchase/sale history for a specific product in the table */
  const getProductHistory = useMemo(() => {
    return (productId: string, variantId?: string) => {
      if (!productId || !invoiceHistory.length) return [];
      // With a party selected, only that party's past bills count.
      const selectedPartyId = partyAccount?.id;
      const rows: { time: number; cells: string[] }[] = [];
      invoiceHistory.forEach((inv: any) => {
        if (selectedPartyId) {
          const invPartyId = inv.partyacc?.id || inv.partyaccountid;
          if (invPartyId !== selectedPartyId) return;
        }
        (inv.productservice || []).forEach((line: any) => {
          const linePid = line.productserviceid?.id || line.productserviceid;
          const lineVid = line.variantid?.id || line.variantid;
          if (linePid !== productId) return;
          if (variantId && lineVid && lineVid !== variantId) return;
          rows.push({
            time: new Date(inv.billdate).getTime() || Number(inv.createdAt) || 0,
            cells: [
              formatDateDMY(inv.billdate),
              inv.partyacc?.accountname || "-",
              String(line.qty ?? 0),
              Number(line.rate || 0).toFixed(2),
              Number(line.discount || 0).toFixed(2),
            ],
          });
        });
      });
      return rows
        .sort((a, b) => b.time - a.time)
        .slice(0, 5)
        .map((r) => r.cells);
    };
  }, [invoiceHistory, partyAccount?.id]);

  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editingCell, setEditingCell] = useState<{ rowIndex: number; field: string } | null>(null);
  const [editingValue, setEditingValue] = useState<string>("");
  const [expandedHistoryIndex, setExpandedHistoryIndex] = useState<number | null>(null);

  const [qtyError, setQtyError] = useState<string | null>(null);

  // Minimum order qty and sale multiples: a note, never a block.
  const moqNote = useMemo(() => {
    if (type !== "sales" || iservice || !extrasOn) return null;
    const product = normalizedProducts.find((p: any) => p.id === selectedProduct?.productserviceid);
    const variant = product?.productvariants?.find((v: any) => v.id === selectedProduct?.variantid);
    const qty = Number(selectedProduct?.quantity) || 0;
    if (!variant || !qty) return null;
    const moq = Number(variant.moq) || 0;
    const step = Number(variant.salemultiple) || 0;
    if (moq && qty < moq) return `Minimum order quantity is ${moq}.`;
    if (step && Math.abs(qty / step - Math.round(qty / step)) > 1e-9) return `Usually sold in multiples of ${step}.`;
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, iservice, extrasOn, normalizedProducts, selectedProduct?.productserviceid, selectedProduct?.variantid, selectedProduct?.quantity]);

  // Selling below cost is blocked on sales lines; rates compared per base unit.
  const rateError = useMemo(() => {
    if (type !== "sales" || iservice) return null;
    if (!selectedProduct?.productserviceid) return null;

    const product = normalizedProducts.find(
      (p: any) => p.id === selectedProduct.productserviceid
    );
    const variant = product?.productvariants?.find(
      (v: any) => v.id === selectedProduct.variantid
    );
    if (!variant) return null;

    const unitId = selectedProduct.salesunitid || variant.baseunitid;
    return belowCostError(variant, unitId, selectedProduct.rate) || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    type,
    iservice,
    selectedProduct?.productserviceid,
    selectedProduct?.variantid,
    selectedProduct?.salesunitid,
    selectedProduct?.rate,
    productData,
  ]);
  // Live error for the Rate cell currently being typed into in Products List.
  const inlineRateError =
    type === "sales" && !iservice && editingCell?.field === "rate"
      ? lineBelowCostError(products[editingCell.rowIndex], normalizedProducts, editingValue) || null
      : null;
  const { resolvePrice, offlinePrice } = usePriceResolvers();

  useEffect(() => {
    onProductsChange?.(products);
  }, [products, onProductsChange]);

  useEffect(() => {
    setSelectedProduct({});
  }, [partyAccount]);

  /* * Calculate line total */
  const calculateLineTotal = () => {
    const qty = selectedProduct.quantity || 0;
    const rate = selectedProduct.rate || 0;
    const discount = selectedProduct.discount || 0;
    const gst = selectedProduct.gst || 0;

    const subtotal = qty * (rate - discount);
    const gstAmount = (subtotal * gst) / 100;

    return subtotal + gstAmount;
  };

  // Changing a row's unit re-prices it from that unit's own rate and discount.
  const handleUnitChange = (rowIndex: number, value: string, variant: any) => {
    const [unitid, rawQty] = String(value).split("--");
    const unitQty = Number(rawQty);
    if (!unitid || !Number.isFinite(unitQty)) return;

    const price =
      variant?.unitprices?.find(
        (up: any) => (up.unitid?.id ?? up.unitid) === unitid && Number(up.quantity) === unitQty
      ) ?? variant?.unitprices?.[0];

    const rate = price?.offerprice && price.offerprice > 0 ? price.offerprice : price?.salesrate ?? 0;
    const discount = price?.discount ?? 0;

    setProducts((prev) =>
      prev.map((p, i) => {
        if (i !== rowIndex) return p;
        const qty = Number(p.quantity) || 0;
        const subtotal = qty * (Number(rate) - Number(discount));
        const gst = Number(p.gst) || 0;
        return {
          ...p,
          salesunitid: unitid,
          unitquantity: unitQty,
          rate: Number(rate),
          discount: Number(discount),
          total: subtotal + (subtotal * gst) / 100,
        };
      })
    );
  };

  const handleCellBlur = (rowIndex: number, field: string, newValue: string) => {
    const numValue = parseFloat(newValue);
    if (isNaN(numValue)) return;

    // Same below-cost rule as the Add Products box; Esc cancels.
    if (
      field === "rate" &&
      type === "sales" &&
      !iservice &&
      lineBelowCostError(products[rowIndex], normalizedProducts, numValue)
    ) {
      return;
    }

    setProducts((prev) =>
      prev.map((p, i) => {
        if (i !== rowIndex) return p;

        const updatedProduct = { ...p };

        // Quantities are whole units only.
        if (field === "quantity") updatedProduct.quantity = Math.max(1, Math.floor(numValue));
        else if (field === "rate") updatedProduct.rate = numValue;
        else if (field === "discount") updatedProduct.discount = numValue;
        else if (field === "gst") updatedProduct.gst = numValue;

        // Recalculate total
        const qty = updatedProduct.quantity || 0;
        const rate = updatedProduct.rate || 0;
        const discount = updatedProduct.discount || 0;
        const gst = updatedProduct.gst || 0;
        const subtotal = qty * (rate - discount);
        const gstAmount = (subtotal * gst) / 100;
        updatedProduct.total = subtotal + gstAmount;

        return updatedProduct;
      })
    );

    setEditingCell(null);
    setEditingValue("");
  };

  // History icon component for inline product select
  const IndicatorsWithHistory = (props: any) => {
    const { historyTitle, onHistoryToggle, menuIsOpen } = props.selectProps as {
      historyTitle?: string;
      onHistoryToggle?: (e: React.MouseEvent) => void;
      menuIsOpen?: boolean;
    };
    return (
      <components.IndicatorsContainer {...props}>
        {historyTitle && onHistoryToggle && !menuIsOpen && (
          <div
            title={historyTitle}
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); onHistoryToggle(e); }}
            className="px-2 flex items-center cursor-pointer text-indigo-400 hover:text-indigo-600"
          >
            <FaHistory size={14} />
          </div>
        )}
        {props.children}
      </components.IndicatorsContainer>
    );
  };

  // Last 5 rates under a Rate box while it is being typed in (Add box or a list row).
  const [rateHistory, setRateHistory] = useState<{ top: number; left: number; width: number; rows: string[][] } | null>(null);
  const showRateHistory = (el: HTMLElement, rows: string[][]) => {
    if (!invoiceHistory.length) return;
    const r = el.getBoundingClientRect();
    setRateHistory({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 360), rows });
  };
  useEffect(() => {
    if (!rateHistory) return;
    const close = () => setRateHistory(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [rateHistory]);

  // Standalone history panel state for inline product editing
  const [inlineHistoryOpen, setInlineHistoryOpen] = useState(false);
  const [historyProductInfo, setHistoryProductInfo] = useState<{ productId: string; variantId?: string; rowIndex: number } | null>(null);
  // Panel is portalled to <body> so the table's overflow wrapper can't clip it.
  const [historyAnchor, setHistoryAnchor] = useState<{ top: number; left: number; width: number } | null>(null);
  const inlineHistoryRef = React.useRef<HTMLDivElement>(null);

  const closeInlineHistory = React.useCallback(() => {
    setInlineHistoryOpen(false);
    setHistoryProductInfo(null);
    setHistoryAnchor(null);
  }, []);

  /** Open the panel under whichever select control the clock icon was clicked in. */
  const openInlineHistory = (e: React.MouseEvent, rowIndex: number, productId: string, variantId?: string | null) => {
    const control = (e.currentTarget as HTMLElement).closest(".inline-product-select") as HTMLElement | null;
    const rect = control?.getBoundingClientRect();
    if (rect) setHistoryAnchor({ top: rect.bottom + 4, left: rect.left, width: rect.width });
    setHistoryProductInfo({ productId, variantId: variantId ?? undefined, rowIndex });
    setInlineHistoryOpen(true);
  };

  // Close on outside click, and on scroll/resize (the pinned rect goes stale).
  useEffect(() => {
    if (!inlineHistoryOpen) return;
    const onDown = (ev: MouseEvent) => {
      const t = ev.target as Node;
      if (inlineHistoryRef.current?.contains(t)) return;
      if ((t as HTMLElement)?.closest?.(".inline-product-select")) return;
      closeInlineHistory();
    };
    // Scrolling the panel's own list must not dismiss it.
    const onScroll = (ev: Event) => {
      if (inlineHistoryRef.current?.contains(ev.target as Node)) return;
      closeInlineHistory();
    };
    const onResize = () => closeInlineHistory();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [inlineHistoryOpen, closeInlineHistory]);

  /* * Handle inline product change in Products List table */
  const handleProductChange = (rowIndex: number, newValue: string) => {
    if (!newValue) {
      setEditingCell(null);
      setEditingValue("");
      return;
    }

    const [pid, vid] = newValue.split("--");
    const product = normalizedProducts.find((p) => p.id === pid);
    const variant = product?.productvariants.find((v: any) => v.id === vid);

    if (!product || !variant) return;

    // Update the product in the products list with the new variant
    setProducts((prev) =>
      prev.map((p, i) => {
        if (i !== rowIndex) return p;

        return {
          ...p,
          productserviceid: pid,
          variantid: vid,
          productname: product.name || "",
          gst: Number(variant.gst ?? 0),
          rate: type === "sales" ? p.rate : Number(variant.purchaserate ?? 0),
          // Keep quantity as is, or reset to 1
          quantity: p.quantity || 1,
        };
      })
    );

    closeInlineHistory();
    setEditingCell(null);
    setEditingValue("");
  };

  /* * Add or update product line */
  const handleAddOrUpdateProduct = () => {
    if (!selectedProduct.productserviceid) return alert("Please select a product");
    // A line needs a unit before it can be added.
    if (type === "sales" && !selectedProduct.selectedUnitValue) {
      return alert("Please select a unit for this product");
    }
    if (type === "purchase" && !selectedProduct.purchaseunitid) {
      return alert("Please select a unit for this product");
    }
    if (!selectedProduct.quantity || !selectedProduct.rate) return alert("Enter qty & rate");
    // Guards paths other than the (disabled) button.
    if (rateError) return;

     const product = normalizedProducts.find(
        (p) => p.id === selectedProduct.productserviceid
      );

      const variant = product?.productvariants.find(
        (v: any) => v.id === selectedProduct.variantid
      );

      if (!variant) return;

      const currentStock = Number(variant.currentstock ?? 0);
      const qty = Number(selectedProduct.quantity);

      const selectedUnitId =
        selectedProduct.salesunitid || variant.baseunitid;

      const newBaseQty = getBaseQuantity(qty, selectedUnitId!, variant);

      // TOTAL USED STOCK (exclude editing row)
      const usedBaseQty = products
        .filter((_, i) => i !== editIndex)
        .filter(p => p.variantid === selectedProduct.variantid)
        .reduce((sum, p) => sum + getInvoiceLineBaseQty(p, variant), 0);

      // Stock this bill already reserved is still its own to spend.
      const effectiveStock = currentStock + reservedBaseQtyFor(variant);

      // FINAL SALES VALIDATION
      if (type === "sales" && usedBaseQty + newBaseQty > effectiveStock) {
        setQtyError(
          `Sales quantity exceeds available stock (${effectiveStock} in base units)`
        );
        return;
      }

      // clear error
      setQtyError(null);

    const total = calculateLineTotal();

    const productLine: InvoiceProduct = {
      productserviceid: selectedProduct.productserviceid!,
      variantid: selectedProduct.variantid ?? null,
      salesunitid: type === "sales" ? getUnitId(selectedProduct.salesunitid) : null,
      purchaseunitid: type === "purchase" ? getUnitId(selectedProduct.purchaseunitid) : null,
      productname: selectedProduct.productname || "",
      unitquantity: selectedProduct.unitquantity ?? null,
      quantity: Number(selectedProduct.quantity),
      rate: Number(selectedProduct.rate),
      discount: Number(selectedProduct.discount ?? 0),
      gst: Number(selectedProduct.gst ?? 0),
      total,
      salesaccountid: selectedProduct.salesaccountid ?? null,
      purchaseaccountid: selectedProduct.purchaseaccountid ?? null,
      serviceaccountid: selectedProduct.serviceaccountid ?? null,
      selectedUnitValue: selectedProduct.selectedUnitValue ?? null,
    };

    setProducts((prev) =>
      editIndex !== null
        ? prev.map((p, i) => (i === editIndex ? productLine : p))
        : [...prev, productLine]
    );

    setSelectedProduct({});
    setEditIndex(null);
  };

  /* * Edit row safely */
  const editProduct = (i: number) => {
    const prod = products[i];

    setSelectedProduct({
      ...prod,
      purchaseunitid: getUnitId(prod.purchaseunitid),
      salesunitid: getUnitId(prod.salesunitid),

      // Needed to show selected unit on edit
      selectedUnitValue:
        prod.salesunitid && prod.unitquantity
          ? `${prod.salesunitid}--${prod.unitquantity}`
          : null,
    });

    setEditIndex(i);
  };

  /* * Remove */
  const removeProduct = (i: number) => {
    setProducts((prev) => prev.filter((_, idx) => idx !== i));
    if (editIndex === i) setEditIndex(null);
  };

  /* * Pick an item in the Add box; value is "productId--variantId" */
  const pickProduct = (value: string) => {
    if (!value) {
      setSelectedProduct({}); // clear → unselect product
      return;
    }
    const [pid, vid] = value.split("--");
    const product = normalizedProducts.find((p) => p.id === pid);
    const variant = product?.productvariants.find((v: any) => v.id === vid);

    const salesAccountId = getUnitId(product?.salesaccountid?.id) ?? null;
    const purchaseAccountId = getUnitId(product?.purchaseaccountid?.id) ?? null;
    const purchaseUnitId = getUnitId(variant?.purchaseunitid) ?? null;

    setSelectedProduct({
      productserviceid: pid,
      variantid: vid,
      productname: product?.name || "",
      rate: product?.isservice
        ? Number(variant?.servicerate ?? 0)
        : type === "sales"
          ? 0
          : Number(variant?.purchaserate ?? 0),
      quantity: 1,
      gst: Number(variant?.gst ?? 0),
      salesaccountid: salesAccountId,
      purchaseaccountid: purchaseAccountId,
      purchaseunitid: purchaseUnitId,
    });
  };

  // Dropdown "Add New": quick add in a modal, then the new item is picked here.
  const [quickOpen, setQuickOpen] = useState(false);
  const [made, setMade] = useState<string | null>(null);
  useEffect(() => {
    if (!made) return;
    const [pid, vid] = made.split("|");
    if (!normalizedProducts.some((p: any) => p.id === pid)) return;
    pickProduct(`${pid}--${vid}`);
    setMade(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made, normalizedProducts]);

  return (
    <fieldset className="border rounded-xl p-4 space-y-4">
      <legend className="text-sm font-medium px-2">
        {iservice ? "Add Services" : "Add Products"}
      </legend>

      {/* One line on a desktop: Product (wider) · Unit · Qty · Rate · Disc · GST · [Add] */}
      <div className="grid grid-cols-1 items-end gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-8 lg:[&>*:first-child]:col-span-2">

        {/* ✅ Product DropDown */}
        {isFieldEnabled("product") && (
          <FormField
            label={iservice ? "Service" : "Product"}
            name="productserviceid"
            type="select"
            value={selectedProduct.productserviceid ? `${selectedProduct.productserviceid}--${selectedProduct.variantid ?? ""}` : ""}
            onChange={(e) => pickProduct(e.target.value)}
            options={variantOptions}
            searchable
            addable
            onAddNew={() => setQuickOpen(true)}
            historyTitle={
              invoiceHistory.length
                ? selectedProduct.productserviceid
                  ? `Last 5 ${type === "purchase" ? "Purchase" : "Sale"} Rates of this Product`
                  : `Product ${type === "purchase" ? "Purchase" : "Sale"} History`
                : undefined
            }
            historyHeaders={["Date", "Party", "Qty", "Rate (₹)", "Disc (₹)"]}
            historyRows={productSaleHistory}
            historyEmptyText={
              selectedProduct.productserviceid
                ? `This product has no ${type === "purchase" ? "purchase" : "sale"} history yet.`
                : "Select a product first to see its history."
            }
          />
        )}

        {/* ✅ Sales Unit Select — FIXED */}
        {isFieldEnabled("unit") && type === "sales" && !iservice && (
          <FormField
            label="Unit"
            name="unit"
            type="select"
            value={selectedProduct.selectedUnitValue ?? ""}
            onChange={async (e) => {
              const [unitid, qtyStr] = e.target.value.split("--");
              const qty = parseFloat(qtyStr ?? "0");

              const product = normalizedProducts.find(
                (p) => p.id === selectedProduct.productserviceid
              );
              const variant = product?.productvariants.find(
                (v) => v.id === selectedProduct.variantid
              );

              if (!variant) return;

              // NEW RESOLUTION LOGIC
              let resolvedPrice = null;
              try {
                resolvedPrice = await resolvePrice({
                  productid: selectedProduct.productserviceid,
                  variantid: selectedProduct.variantid,
                  unitid,
                  accountid: partyAccount?.id,
                  // channel comes back as { id, channelName } — send the id.
                  channelid: partyAccount?.channel?.id ?? partyAccount?.channel ?? null,
                  region: partyAccount?.region
                });
              } catch (err) {
                console.error("Price resolution failed, falling back:", err);
              }

              let correctRate = 0;
              let discount = 0;

              if (resolvedPrice) {
                correctRate = resolvedPrice.rate;
                discount = resolvedPrice.discount;
              } else {
                // FALLBACK to product-embedded pricing
                let price = variant.unitprices?.find(
                  (up: any) =>
                    (up.unitid?.id ?? up.unitid) === unitid &&
                    parseFloat(up.quantity) === qty
                ) ?? null;

                if (!price) {
                  price = variant.unitprices?.[0];
                }
                correctRate =
                  price?.offerprice && price.offerprice > 0
                    ? price.offerprice
                    : price?.salesrate ?? 0;
                discount = price?.discount ?? 0;
              }

              setSelectedProduct((prev) => ({
                ...prev,
                salesunitid: unitid,
                rate: Number(correctRate),
                discount: Number(discount),
                gst: Number(variant?.gst ?? 0),
                unitquantity: Number(qty),
                selectedUnitValue: e.target.value,
              }));
            }}
            options={
              (() => {
                const product = normalizedProducts.find(
                  (p) => p.id === selectedProduct.productserviceid
                );
                const variant = product?.productvariants.find(
                  (v) => v.id === selectedProduct.variantid
                );

                if (!variant?.unitprices) return [] as Option[];

                const allUnits = variant.unitprices.map((up: any) => ({
                  value: `${up.unitid?.id ?? up.unitid}--${up.quantity}`,
                  label: `${up.quantity} ${
                    up.unitname || up.unitid?.unitname || "Unit"
                  }`,
                }));

                const unique = Array.from(new Map(allUnits.map((u) => [u.value, u])).values());

                return unique as Option[];
              })()
            }
            searchable
          />
        )}

        {/* ✅ Quantity */}
        {isFieldEnabled("quantity") && (
          <FormField
            label="Quantity"
            name="quantity"
            type="number"
            value={selectedProduct.quantity ?? ""}
            onChange={(e) => {
              // Whole units only.
              const raw = parseFloat(e.target.value);
              const qty = isNaN(raw) ? NaN : Math.max(0, Math.floor(raw));

              const product = normalizedProducts.find(
                (p) => p.id === selectedProduct.productserviceid
              );

              const variant = product?.productvariants.find(
                (v: any) => v.id === selectedProduct.variantid
              );

              if (!variant) return;

              const selectedUnitId = selectedProduct.salesunitid || variant.baseunitid;
              const baseQty = getBaseQuantity(qty, selectedUnitId, variant);

              const currentStock =
                Number(variant.currentstock ?? 0) + reservedBaseQtyFor(variant);

              // SALES ONLY validation
              if (type === "sales" && baseQty > currentStock) {
                setQtyError(
                  `Available stock (${currentStock} in base units)`
                );
              } else {
                setQtyError(null);
              }

              setSelectedProduct((prev) => ({
                ...prev,
                quantity: qty,
              }));
            }}
            error={qtyError}
          />
        )}
        {moqNote && !qtyError && (
          <div className="col-span-full -mt-1 text-[11px] text-amber-700">{moqNote}</div>
        )}

        {/* ✅ Rate */}
        {isFieldEnabled("rate") && (
          <div
            onFocus={(e) => selectedProduct.productserviceid && showRateHistory(e.currentTarget, productSaleHistory)}
            onBlur={() => setRateHistory(null)}
          >
          <FormField
            label="Rate"
            name="rate"
            type="number"
            value={selectedProduct.rate ?? ""}
            onChange={(e) =>
              setSelectedProduct({ ...selectedProduct, rate: parseFloat(e.target.value) })
            }
            error={rateError ?? undefined}
          />
          </div>
        )}
        {/* Offline mode only: price lists not on this device, so the product's own rate is used. */}
        {offlinePrice && type === "sales" && (
          <div className="self-end pb-2 text-[11px] font-medium text-amber-700" title="Price list not available offline; the product's own rate is used.">
            Offline price
          </div>
        )}

        {/* ✅ Discount */}
        {isFieldEnabled("discount") && (
          <FormField
            label="Discount"
            name="discount"
            type="number"
            value={selectedProduct.discount ?? ""}
            onChange={(e) =>
              setSelectedProduct({ ...selectedProduct, discount: parseFloat(e.target.value) })
            }
          />
        )}

        {/* ✅ GST */}
        {isFieldEnabled("gst") && (
          <FormField
            label="GST %"
            name="gst"
            type="number"
            value={selectedProduct.gst ?? ""}
            onChange={(e) =>
              setSelectedProduct({ ...selectedProduct, gst: parseFloat(e.target.value) })
            }
          />
        )}

      {/* ✅ Buttons — last cell of the same row */}
      <div className="flex items-end gap-2">
        {isFieldEnabled("add_product_button") && (
          <Button
            type="button"
            variant="outline"
            onClick={handleAddOrUpdateProduct}
            disabled={!!rateError}
            title={rateError || undefined}
          >
            {editIndex !== null ? "Update" : "Add"}
          </Button>
        )}

        {editIndex !== null && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSelectedProduct({});
              setEditIndex(null);
            }}
          >
            Cancel
          </Button>
        )}
      </div>
      </div>

      {/* ✅ Table */}
      <fieldset className="border rounded-xl p-4">
        <legend className="text-sm font-medium px-2">
          {iservice ? "Services List" : "Products List"}
        </legend>

        {products.length === 0 ? (
          <div className="py-4 text-center text-[13px] text-slate-400">
            No {iservice ? "services" : "products"} added.
          </div>
        ) : (
          <div className="overflow-x-auto border-collapse">
            <table className="w-full border-collapse text-[12.5px]" style={{ tableLayout: "fixed", overflow: "visible" }}>
              <thead>
                <tr>
                  <th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-80">Name</th>
                  {showUnit && (<th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-20">Unit</th>)}
                  {isFieldEnabled("quantity") && (<th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-16">Qty</th>)}
                  {isFieldEnabled("rate") && (<th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-24">Rate</th>)}
                  {isFieldEnabled("discount") && (<th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-20">Disc</th>)}
                  {isFieldEnabled("gst") && (<th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-16">GST%</th>)}
                  <th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-24">Total</th>
                  <th className="border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10.5px] font-semibold uppercase text-slate-500 w-32">Action</th>
                </tr>
              </thead>

            <tbody>
              {products.map((p, i) => {
                const product = normalizedProducts.find(
                  (pd) => pd.id === p.productserviceid
                );
                const variant = product?.productvariants.find((v: any) => v.id === p.variantid);

                const shortfall = shortfallByLine.get(i);

                const price = variant?.unitprices
                ?.find(
                  (up: any) =>
                    (up.unitid?.id ?? up.unitid) === p.salesunitid &&
                    Number(up.quantity) === Number(p.unitquantity)
                );

                return (
                  <React.Fragment key={i}>
                    <tr>
                      {/* Product Name */}
                    <td
                      className={`border border-slate-200 px-2 py-1 w-80 align-middle ${shortfall ? "bg-red-50 text-red-600" : ""}`}
                      style={
                        shortfall
                          ? { boxShadow: "inset 0 0 0 2px #ef4444", overflow: "visible" }
                          : { overflow: "visible" }
                      }
                    >
                      <div className="flex items-start gap-2 relative">
                        {editingCell?.rowIndex === i && editingCell?.field === "product" ? (
                          // Inline Select dropdown for product editing with history icon
                          <>
                            <Select
                              inputId={`product-select-${i}`}
                              options={variantOptions}
                              value={normalizedProducts.flatMap((prod) =>
                                prod.productvariants.map((v: any) => ({
                                  value: `${prod.id}--${v.id}`,
                                  label: lineLabel(prod, v),
                                }))
                              ).find((opt) => opt.value === `${p.productserviceid}--${p.variantid}`) || null}
                              onChange={(selected: any) => {
                                if (selected) {
                                  handleProductChange(i, selected.value);
                                } else {
                                  setEditingCell(null);
                                  setEditingValue("");
                                }
                              }}
                              onBlur={() => {
                                setEditingCell(null);
                                setEditingValue("");
                              }}
                              autoFocus
                              isClearable
                              isSearchable
                              menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
                              menuPosition="fixed"
                              menuShouldScrollIntoView={false}
                              styles={{ menuPortal: (base: any) => ({ ...base, zIndex: 9999 }) }}
                              components={{ IndicatorsContainer: IndicatorsWithHistory }}
                              historyTitle={
                                invoiceHistory.length && p.productserviceid
                                  ? `Last 5 ${type === "purchase" ? "Purchase" : "Sale"} Rates of this Product`
                                  : undefined
                              }
                              onHistoryToggle={(e: React.MouseEvent) => {
                                if (inlineHistoryOpen && historyProductInfo?.rowIndex === i) {
                                  closeInlineHistory();
                                } else {
                                  openInlineHistory(e, i, p.productserviceid, p.variantid);
                                }
                              }}
                              onMenuOpen={closeInlineHistory}
                              className="w-full inline-product-select"
                            />
                          </>
                        ) : (
                          <div
                            onDoubleClick={() => {
                              setEditingCell({ rowIndex: i, field: "product" });
                              setEditingValue(`${p.productserviceid}--${p.variantid}`);
                              setInlineHistoryOpen(false);
                            }}
                            style={{ cursor: "pointer" }}
                          >
                            {lineLabel(product, variant)}
                            {shortfall && (
                              <div className="text-xs font-medium text-red-600 mt-1">
                                Not enough stock — ordered {shortfall.required}, available{" "}
                                {shortfall.available} (base units), short by{" "}
                                {parseFloat((shortfall.required - shortfall.available).toFixed(2))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Unit (Sales only) - Double-click to edit */}
                    {showUnit && (
                      <td className="border border-slate-200 px-2 py-1 w-20 truncate text-center">
                        {product?.isservice ? (
                          <span className="text-slate-400">—</span>
                        ) : editingCell?.rowIndex === i && editingCell?.field === "unit" ? (
                          <select
                            autoFocus
                            // Driven by the row itself, so box and saved line always match.
                            value={`${p.salesunitid ?? ""}--${p.unitquantity ?? ""}`}
                            onChange={(e) => {
                              handleUnitChange(i, e.target.value, variant);
                              setEditingCell(null);
                              setEditingValue("");
                            }}
                            onBlur={() => {
                              setEditingCell(null);
                              setEditingValue("");
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") {
                                setEditingCell(null);
                                setEditingValue("");
                              }
                            }}
                            className="w-full border border-gray-300 px-1 py-1 rounded text-gray-700 text-sm"
                          >
                            {(() => {
                              const opts = (variant?.unitprices ?? []).map((up: any) => ({
                                value: `${up.unitid?.id ?? up.unitid}--${up.quantity}`,
                                label: `${up.quantity} ${up.unitname || up.unitid?.unitname || "Unit"}`,
                              }));
                              const unique = Array.from(
                                new Map(opts.map((o: any) => [o.value, o])).values()
                              ) as any[];
                              const current = `${p.salesunitid ?? ""}--${p.unitquantity ?? ""}`;
                              if (!p.salesunitid) {
                                // Old bills may have no unit; a real empty option lets any pick register.
                                unique.unshift({ value: "--", label: "— Select unit —" });
                              } else if (!unique.some((o) => o.value === current)) {
                                // The line's unit may no longer be among the current price rows.
                                unique.unshift({
                                  value: current,
                                  label: `${p.unitquantity ?? ""} ${unitNameFor(variant, p.salesunitid)}`.trim(),
                                });
                              }
                              return unique.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ));
                            })()}
                          </select>
                        ) : (
                          // Handler on the content, not the <td>, so clicks inside don't reset the editor.
                          <div
                            className="cursor-pointer hover:bg-gray-100"
                            onDoubleClick={() => {
                              setEditingCell({ rowIndex: i, field: "unit" });
                              setEditingValue(`${p.salesunitid ?? ""}--${p.unitquantity ?? ""}`);
                            }}
                          >
                            {!p.salesunitid ? (
                              <span className="text-red-600 font-medium">Select unit</span>
                            ) : price ? (
                              `${price.quantity} ${price.unitname ?? ""}`.trim()
                            ) : (
                              `${p.unitquantity ?? ""} ${unitNameFor(variant, p.salesunitid)}`.trim()
                            )}
                          </div>
                        )}
                      </td>
                    )}

                    {/* Quantity - Double-click to edit */}
                    {isFieldEnabled("quantity") && (
                      <td
                        className="border border-slate-200 px-2 py-1 w-16 cursor-pointer hover:bg-gray-100 text-center"
                        onDoubleClick={() => {
                          setEditingCell({ rowIndex: i, field: "quantity" });
                          setEditingValue(String(p.quantity));
                        }}
                      >
                        {editingCell?.rowIndex === i && editingCell?.field === "quantity" ? (
                          <input
                            type="number"
                            autoFocus
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onBlur={() => handleCellBlur(i, "quantity", editingValue)}
                            className="w-full border border-gray-300 px-2 py-1 rounded text-gray-700"
                            step="1"
                            min="1"
                            onKeyDown={(e) => {
                              // Block the decimal point instead of silently rounding.
                              if ([".", ",", "e", "E", "+", "-"].includes(e.key)) e.preventDefault();
                              if (e.key === "Enter") handleCellBlur(i, "quantity", editingValue);
                              if (e.key === "Escape") {
                                setEditingCell(null);
                                setEditingValue("");
                              }
                            }}
                          />
                        ) : (
                          p.quantity
                        )}
                      </td>
                    )}

                    {/* Rate - Double-click to edit */}
                    {isFieldEnabled("rate") && (
                      <td
                        className={`border border-slate-200 px-2 py-1 w-24 cursor-pointer hover:bg-gray-100 text-center align-middle ${
                          belowCostByLine.has(i) && !(editingCell?.rowIndex === i && editingCell?.field === "rate")
                            ? "bg-red-50 text-red-600"
                            : ""
                        }`}
                        title={belowCostByLine.get(i) || undefined}
                        onDoubleClick={() => {
                          setEditingCell({ rowIndex: i, field: "rate" });
                          setEditingValue(String(p.rate));
                        }}
                      >
                        {editingCell?.rowIndex === i && editingCell?.field === "rate" ? (
                          <input
                            type="number"
                            autoFocus
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onFocus={(e) => showRateHistory(e.currentTarget, getProductHistory(p.productserviceid, p.variantid ?? undefined))}
                            onBlur={() => { setRateHistory(null); handleCellBlur(i, "rate", editingValue); }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleCellBlur(i, "rate", editingValue);
                              if (e.key === "Escape") {
                                setEditingCell(null);
                                setEditingValue("");
                              }
                            }}
                            className={`w-full border px-2 py-1 rounded text-gray-700 ${
                              inlineRateError ? "border-red-500" : "border-gray-300"
                            }`}
                            step="0.01"
                          />
                        ) : (
                          p.rate.toFixed(2)
                        )}
                        {editingCell?.rowIndex === i && editingCell?.field === "rate"
                          ? inlineRateError && (
                              <div className="text-xs text-red-600 mt-1 text-left">{inlineRateError}</div>
                            )
                          : belowCostByLine.get(i) && (
                              <div className="text-xs text-red-600 mt-1 text-left">{belowCostByLine.get(i)}</div>
                            )}
                      </td>
                    )}

                    {/* Discount - Double-click to edit */}
                    {isFieldEnabled("discount") && (
                      <td
                        className="border border-slate-200 px-2 py-1 w-20 cursor-pointer hover:bg-gray-100 text-center"
                        onDoubleClick={() => {
                          setEditingCell({ rowIndex: i, field: "discount" });
                          setEditingValue(String(p.discount ?? 0));
                        }}
                      >
                        {editingCell?.rowIndex === i && editingCell?.field === "discount" ? (
                          <input
                            type="number"
                            autoFocus
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onBlur={() => handleCellBlur(i, "discount", editingValue)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleCellBlur(i, "discount", editingValue);
                              if (e.key === "Escape") {
                                setEditingCell(null);
                                setEditingValue("");
                              }
                            }}
                            className="w-full border border-gray-300 px-2 py-1 rounded text-gray-700"
                            step="0.01"
                          />
                        ) : (
                          (p.discount ?? 0).toFixed(2)
                        )}
                      </td>
                    )}

                    {/* GST - Double-click to edit */}
                    {isFieldEnabled("gst") && (
                      <td
                        className="border border-slate-200 px-2 py-1 w-16 cursor-pointer hover:bg-gray-100 text-center"
                        onDoubleClick={() => {
                          setEditingCell({ rowIndex: i, field: "gst" });
                          setEditingValue(String(p.gst ?? 0));
                        }}
                      >
                        {editingCell?.rowIndex === i && editingCell?.field === "gst" ? (
                          <input
                            type="number"
                            autoFocus
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onBlur={() => handleCellBlur(i, "gst", editingValue)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleCellBlur(i, "gst", editingValue);
                              if (e.key === "Escape") {
                                setEditingCell(null);
                                setEditingValue("");
                              }
                            }}
                            className="w-full border border-gray-300 px-2 py-1 rounded text-gray-700"
                            step="0.01"
                          />
                        ) : (
                          (p.gst ?? 0).toFixed(2)
                        )}
                      </td>
                    )}

                    {/* Total - Auto-calculated, read-only */}
                    <td className="border border-slate-200 px-2 py-1 w-24 text-center font-medium">{p.total.toFixed(2)}</td>

                    {/* Action Buttons */}
                    <td className="border border-slate-200 px-2 py-1 w-32">
                      <div className="flex gap-2 justify-center">
                        <button
                          type="button"
                          className="whitespace-nowrap text-[12px] font-medium text-indigo-600 hover:text-indigo-800"
                          onClick={() => editProduct(i)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="whitespace-nowrap text-[12px] font-medium text-rose-600 hover:text-rose-800"
                          onClick={() => removeProduct(i)}
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                    </tr>

                  </React.Fragment>
                );
              })}
            </tbody>

            {/* Totals; GST% is not summed. */}
            {products.length > 0 && (
              <tfoot>
                <tr className="bg-indigo-50/60 font-semibold">
                  <td className="border border-slate-200 px-2 py-1 w-80 text-right">Total</td>
                  {showUnit && <td className="border border-slate-200 px-2 py-1 w-20 text-center">—</td>}
                  {isFieldEnabled("quantity") && (
                    <td className="border border-slate-200 px-2 py-1 w-16 text-center">
                      {products.reduce((t, x) => t + (Number(x.quantity) || 0), 0).toFixed(2)}
                    </td>
                  )}
                  {isFieldEnabled("rate") && (
                    <td className="border border-slate-200 px-2 py-1 w-24 text-center">
                      {products.reduce((t, x) => t + (Number(x.rate) || 0), 0).toFixed(2)}
                    </td>
                  )}
                  {isFieldEnabled("discount") && (
                    <td className="border border-slate-200 px-2 py-1 w-20 text-center">
                      {products.reduce((t, x) => t + (Number(x.discount) || 0), 0).toFixed(2)}
                    </td>
                  )}
                  {isFieldEnabled("gst") && <td className="border border-slate-200 px-2 py-1 w-16 text-center">—</td>}
                  <td className="border border-slate-200 px-2 py-1 w-24 text-center">
                    {products.reduce((t, x) => t + (Number(x.total) || 0), 0).toFixed(2)}
                  </td>
                  <td className="border border-slate-200 px-2 py-1 w-32" />
                </tr>
              </tfoot>
            )}
            </table>
          </div>
        )}

        {/* Last 5 rates panel, portalled so overflow can't clip it. */}
        {inlineHistoryOpen && historyProductInfo && historyAnchor && typeof document !== "undefined" &&
          createPortal(
            (() => {
              const rows = getProductHistory(historyProductInfo.productId, historyProductInfo.variantId);
              return (
                <div
                  ref={inlineHistoryRef}
                  onMouseDown={(e) => e.preventDefault()}
                  className="fixed z-[9998] bg-white border border-indigo-200 rounded-lg shadow-lg overflow-hidden"
                  style={{
                    top: historyAnchor.top,
                    left: historyAnchor.left,
                    width: historyAnchor.width,
                    maxWidth: historyAnchor.width,
                    boxSizing: "border-box",
                  }}
                >
                  <div className="flex items-center justify-between px-3 py-2 bg-indigo-50 border-b border-indigo-100">
                    <span className="flex items-center gap-2 text-xs font-bold text-indigo-700">
                      <FaHistory size={12} /> Last 5 {type === "purchase" ? "Purchase" : "Sale"} Rates of this Product
                    </span>
                    <span
                      onClick={closeInlineHistory}
                      className="text-gray-400 hover:text-gray-600 cursor-pointer text-sm leading-none px-1"
                    >
                      ✕
                    </span>
                  </div>
                  <div className="max-h-48 overflow-auto">
                    {rows.length > 0 ? (
                      <table className="min-w-full text-xs">
                        <thead className="bg-indigo-50 text-gray-600 sticky top-0">
                          <tr>
                            <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-left">Date</th>
                            <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-right">Party</th>
                            <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-right">Qty</th>
                            <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-right">Rate (₹)</th>
                            <th className="px-2.5 py-1.5 font-semibold whitespace-nowrap text-right">Disc (₹)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row, ri) => (
                            <tr key={ri} className="border-t border-gray-100">
                              {row.map((cell, ci) => (
                                <td key={ci} className={`px-2.5 py-1.5 whitespace-nowrap ${ci === 0 ? "text-left font-medium" : "text-right"}`}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="px-3 py-2.5 text-xs text-gray-400">
                        This product has no {type === "purchase" ? "purchase" : "sale"} history yet.
                      </div>
                    )}
                  </div>
                </div>
              );
            })(),
            document.body
          )}

</fieldset>
      {rateHistory && createPortal(
        <div style={{ position: "fixed", top: rateHistory.top, left: rateHistory.left, width: rateHistory.width }}
          className="z-[9998] overflow-hidden rounded-lg border border-indigo-200 bg-white shadow-lg">
          <div className="border-b border-indigo-100 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700">
            Last 5 {type === "purchase" ? "Purchase" : "Sale"} Rates of this Product
          </div>
          <div className="max-h-48 overflow-y-auto">
            <HistoryTable headers={["Date", "Party", "Qty", "Rate (₹)", "Disc (₹)"]} rows={rateHistory.rows}
              emptyText={`This product has no ${type === "purchase" ? "purchase" : "sale"} history yet.`} />
          </div>
        </div>,
        document.body
      )}
      <QuickItemModal open={quickOpen} kind={iservice ? "all" : "goods"} onClose={() => setQuickOpen(false)} onCreated={setMade} />
    </fieldset>
  );
};

export default ProductSection;
