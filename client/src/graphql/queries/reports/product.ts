import { gql } from "@apollo/client";

// Product statement report fields only.

// Product picker, with variant id/name for transfer and adjustment lines.
export const PRODUCT_REPORT_PRODUCT_OPTIONS = gql`
  query ProductReportProductOptions($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      name
      productvariants { id name }
    }
  }
`;

const invoiceFields = (unit: string) => `
  id
  billnumber
  billdate
  paymenttype
  partyacc { id accountname mobile city }
  productservice {
    productserviceid { id }
    variantid { id name }
    ${unit} { id unitname }
    qty
    rate
    amount
    discount
  }
  cancelStatus
  cancelledAt
  cancelReason
`;

export const PRODUCT_REPORT_SALES_INVOICES = gql`
  query ProductReportSalesInvoices($filter: SalesInvoiceFilterInput) {
    getSalesInvoices(filter: $filter) {
      ${invoiceFields("salesunitid")}
    }
  }
`;

export const PRODUCT_REPORT_PURCHASE_INVOICES = gql`
  query ProductReportPurchaseInvoices($filter: PurchaseInvoiceFilterInput) {
    getPurchaseInvoices(filter: $filter) {
      ${invoiceFields("purchaseunitid")}
    }
  }
`;

// Sales orders with their status, converted ones included.
export const PRODUCT_REPORT_SALES_ORDERS = gql`
  query ProductReportSalesOrders($filter: SalesOrderFilterInput) {
    getSalesOrders(filter: $filter) {
      id
      billnumber
      billdate
      partyacc { id accountname mobile city }
      productservice {
        productserviceid { id }
        variantid { id name }
        salesunitid { id unitname }
        qty
        rate
        amount
        discount
      }
      paymenttype
      orderStatus
      isConverted
      invoicenumber
      cancelReason
    }
  }
`;

const returnFields = (unit: string) => `
  id
  billnumber
  returndate
  reason
  paymenttype
  partyacc { id accountname mobile city }
  productservice {
    productserviceid { id }
    variantid { id name }
    ${unit} { id unitname }
    qty
    rate
    amount
    discount
  }
  createdAt
`;

export const PRODUCT_REPORT_SALES_RETURNS = gql`
  query ProductReportSalesReturns($filter: SalesReturnFilterInput) {
    getSalesReturns(filter: $filter) {
      ${returnFields("salesunitid")}
    }
  }
`;

export const PRODUCT_REPORT_PURCHASE_RETURNS = gql`
  query ProductReportPurchaseReturns($filter: PurchaseReturnFilterInput) {
    getPurchaseReturns(filter: $filter) {
      ${returnFields("purchaseunitid")}
    }
  }
`;

// Stock transfers (one items[] line per product/variant).
export const PRODUCT_REPORT_TRANSFER_STOCKS = gql`
  query ProductReportTransferStocks($adminId: ID, $frombranchid: ID) {
    getTransferStocks(adminId: $adminId, frombranchid: $frombranchid) {
      id
      vouchernumber
      frombranchid
      tobranchid
      transferdate
      narration
      items {
        productid
        variantid
        transferqty
        rate
        amount
      }
    }
  }
`;

// Branch names for the transfer from/to column. Same as GET_BRANCHES' root.
export const PRODUCT_REPORT_BRANCHES = gql`
  query ProductReportBranches($adminId: ID) {
    getBranches(adminId: $adminId) {
      id
      branchname
    }
  }
`;

// Stock adjustments with their line items (Excess = stock in, Shortage = out).
export const PRODUCT_REPORT_STOCK_ADJUSTMENTS = gql`
  query ProductReportStockAdjustments($filter: StockAdjustmentFilterInput, $limit: Int, $offset: Int) {
    getStockAdjustments(filter: $filter, limit: $limit, offset: $offset) {
      id
      vouchernumber
      adjustmentdate
      type
      reason
      createdAt
      items {
        productid { id }
        variantid
        quantity
        rate
        amount
      }
    }
  }
`;
