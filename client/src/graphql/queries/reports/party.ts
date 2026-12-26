import { gql } from "@apollo/client";

// Party report invoice fields for outstanding/aging; all-time, no date filter.
const INVOICE_FIELDS = `
  id
  billnumber
  billdate
  duedate
  totalamount
  notes
  partyacc { id }
  cancelStatus
`;

// Line items for the Party Statement "Item details" toggle; skipped unless asked.
const itemFields = (unit: string) => `
  productservice @include(if: $withItems) {
    productserviceid { id name }
    variantid { id name }
    ${unit} { id unitname }
    qty
    rate
  }
  totaldiscount @include(if: $withItems)
  totalgst @include(if: $withItems)
  othercharges @include(if: $withItems) {
    ledgerid { id ledgername }
    ledgername
    gstpercent
    totalamount
    remarks
  }
`;

export const PARTY_REPORT_SALES_INVOICES = gql`
  query PartyReportSalesInvoices($filter: SalesInvoiceFilterInput, $withItems: Boolean = false) {
    getSalesInvoices(filter: $filter) {
      ${INVOICE_FIELDS}
      ${itemFields("salesunitid")}
    }
  }
`;

export const PARTY_REPORT_PURCHASE_INVOICES = gql`
  query PartyReportPurchaseInvoices($filter: PurchaseInvoiceFilterInput, $withItems: Boolean = false) {
    getPurchaseInvoices(filter: $filter) {
      ${INVOICE_FIELDS}
      ${itemFields("purchaseunitid")}
    }
  }
`;
