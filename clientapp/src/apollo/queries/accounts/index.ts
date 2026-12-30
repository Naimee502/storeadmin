import { gql } from '@apollo/client';

export const GET_PRODUCTS = gql`
  query GetProducts($adminid: ID!, $limit: Int, $offset: Int, $name_contains: String, $categoryid: ID, $instockfirst: Boolean, $allMyBranches: Boolean) {
    getProductServices(
      filter: { adminid: $adminid, name_contains: $name_contains, categoryid: $categoryid, instockfirst: $instockfirst, allMyBranches: $allMyBranches }
      limit: $limit
      offset: $offset
    ) {
      id
      name
      description
      imageurl
      imageurls
      status
      cansell
      categoryid { id categoryname image }
      subcategoryid { id subcategoryname }
      productvariants {
        id
        name
        sku
        gst
        liveprice
        currentstock
        unitconversions {
          factor
          unitid { id }
        }
        unitprices {
          mrp
          salesrate
          offerprice
          discount
          discounttype
          quantity
          unitid { id unitname }
        }
      }
    }
  }
`;

/**
 * One product, by id — what the detail screen needs.
 *
 * It used to open by fetching the WHOLE catalogue with no limit and running
 * .find() over it for a single row. On the server that is every product, every
 * variant, and a stock aggregate for each of them, so the wait grew with the
 * catalogue while what was shown never changed.
 *
 * The selection is deliberately identical to GET_PRODUCTS. Apollo normalises
 * both into the same ProductService entity, so a product the grid has already
 * loaded is complete in the cache and this query answers from it with no
 * request at all — see the getProductServiceById field policy in apollo/client.
 */
export const GET_PRODUCT_BY_ID = gql`
  query GetProductById($id: ID!, $adminId: ID) {
    getProductServiceById(id: $id, adminId: $adminId) {
      id
      name
      description
      imageurl
      imageurls
      status
      categoryid { id categoryname image }
      subcategoryid { id subcategoryname }
      productvariants {
        id
        name
        sku
        gst
        liveprice
        currentstock
        unitconversions {
          factor
          unitid { id }
        }
        unitprices {
          mrp
          salesrate
          offerprice
          discount
          discounttype
          quantity
          unitid { id unitname }
        }
      }
    }
  }
`;

export const GET_SALES_ORDERS = gql`
  query GetSalesOrders($adminid: ID, $partyacc: ID, $salesmenid: ID, $includeDownline: Boolean) {
    getSalesOrders(filter: { adminid: $adminid, partyacc: $partyacc, salesmenid: $salesmenid, includeConverted: true, includeDownline: $includeDownline }) {
      id
      billnumber
      billdate
      totalamount
      subtotal
      totaldiscount
      totalgst
      cancelStatus
      isConverted
      invoicenumber
      outstanding
      orderStatus
      deliveryStatus
      deliveredAt
      status
      partyacc   { id accountname mobile channelName }
      salesmenid { id name }
      productservice {
        productserviceid { id name }
        variantid        { id name }
        qty
        rate
        discount
        amount
        gst
      }
      createdAt
    }
  }
`;

export const GET_SALES_ORDER_BY_ID = gql`
  query GetSalesOrderById($id: ID!) {
    getSalesOrderById(id: $id) {
      id
      billnumber
      billdate
      totalamount
      subtotal
      totaldiscount
      invoicediscount
      invoicediscounttype
      totalgst
      cancelStatus
      isConverted
      invoicenumber
      invoiceid
      outstanding
      partyPreviousBalance
      partyCurrentBalance
      orderStatus
      deliveryStatus
      deliveredAt
      status
      paymenttype
      billtype
      taxorsupplytype
      isservice
      createdby_type
      partyacc   { id accountname mobile channelName }
      salesmenid { id name }
      productservice {
        productserviceid { id name imageurl }
        variantid        { id name }
        salesunitid      { id unitname }
        unitqty
        qty
        rate
        discount
        amount
        gst
      }
      deliverydate
      duedate
      transportname
      vehiclenumber
      ewaybillno
      othercharges {
        ledgerid { id ledgername }
        amount
        gstpercent
        gstamount
        totalamount
        remarks
      }
      createdAt
    }
  }
`;

export const GET_SALES_INVOICE_BY_ID = gql`
  query GetSalesInvoiceById($id: ID!) {
    getSalesInvoiceById(id: $id) {
      id
      billnumber
      billdate
      totalamount
      subtotal
      totaldiscount
      totalgst
      deliveryStatus
      deliveredAt
      deliveredByName
      status
      partyacc   { id accountname mobile }
      salesmenid { id name }
      productservice {
        productserviceid { id name imageurl }
        variantid        { id name }
        qty
        rate
        discount
        amount
        gst
      }
      deliverydate
      duedate
      transportname
      vehiclenumber
      ewaybillno
      othercharges {
        ledgerid { id ledgername }
        amount
        gstpercent
        gstamount
        totalamount
        remarks
      }
      createdAt
      partyPreviousBalance
      partyCurrentBalance
    }
  }
`;

export const GET_ACCOUNTS = gql`
  query GetAccounts($admin: ID!, $salesmanid: ID, $directOnly: Boolean) {
    getAccounts(filter: { admin: $admin, salesmanid: $salesmanid, directOnly: $directOnly }) {
      id
      accountcode
      name
      mobile
      city
      address
      latitude
      longitude
      outstanding
      salesmanid { id name }
      ledgerid { id ledgername }
      accountgroupid { id }
      channel { id channelName }
    }
  }
`;

export const GET_ACCOUNT = gql`
  query GetAccount($id: ID!, $adminId: ID!) {
    getAccountById(id: $id, adminId: $adminId) {
      id
      accountcode
      name
      mobile
      email
      address
      city
      state
      pincode
      gstnumber
      creditlimit
      openingbalance
      openingbalancetype
      outstanding
      shopimage
      latitude
      longitude
      accountgroupid { id }
      channel    { id channelName }
      region
      salesmanid { id name }
      ledgerid   { id ledgername }
    }
  }
`;

export const RESOLVE_PRICE = gql`
  query ResolvePrice(
    $productid: ID!
    $variantid: ID!
    $unitid: ID!
    $adminid: ID
    $accountid: ID
    $channelid: ID
    $region: String
  ) {
    resolvePrice(
      productid: $productid
      variantid: $variantid
      unitid: $unitid
      adminid: $adminid
      accountid: $accountid
      channelid: $channelid
      region: $region
    ) {
      rate
      discount
      discounttype
    }
  }
`;

export const GET_ACCOUNT_GROUPS = gql`
  query GetAccountGroups($adminId: ID) {
    getAccountGroups(adminId: $adminId) {
      id
      accountgroupname
      category
    }
  }
`;

export const GET_CHANNELS = gql`
  query GetChannels($adminId: ID) {
    getChannels(adminId: $adminId) {
      id
      channelName
      isDefault
      handlesChannels { id channelName }
      status
    }
  }
`;

export const GET_PAYMENTS = gql`
  query GetPayments($adminid: ID, $ledgerid: ID, $partyid: ID, $includeDownline: Boolean) {
    getPayments(filter: { adminid: $adminid, ledgerid: $ledgerid, partyid: $partyid, includeDownline: $includeDownline }) {
      id
      paymentcode
      paymentdate
      type
      mode
      amount
      reference
      remarks
      status
      ledgerid { id ledgername }
      partyid  { id name }
      invoices { invoiceid invoicemodel settledamount }
      createdby_id
      createdby_name
      createdAt
    }
  }
`;

export const GET_TRANSACTIONS = gql`
  query GetTransactions($adminid: ID!, $ledgerid: ID) {
    getTransactions(filter: { adminid: $adminid, ledgerid: $ledgerid }) {
      id
      transactioncode
      transactiondate
      narration
      totaldebit
      totalcredit
      partyid
      invoices { invoiceid invoicemodel settledamount }
      source { docmodel docid }
      entries {
        ledgerid { id ledgername }
        debit
        credit
        remarks
      }
      createdAt
    }
  }
`;

// All transactions for an admin (used to compute outstanding allocations across
// the whole tenant — payments + transactions both settle invoices).
export const GET_ALL_TRANSACTIONS = gql`
  query GetAllTransactions($adminid: ID!) {
    getTransactions(filter: { adminid: $adminid }) {
      id
      partyid
      invoices { invoiceid invoicemodel settledamount }
    }
  }
`;

// Invoice fields needed for Tally-style bill allocation in the app.
const BILL_INVOICE_FIELDS = `
  id
  billnumber
  billdate
  paymenttype
  subtotal
  totalgst
  totalamount
  outstanding
  status
  partyacc { id }
  othercharges { ledgername totalamount }
`;

export const GET_PARTY_SALES_INVOICES = gql`
  query GetPartySalesInvoices($adminid: ID, $partyacc: ID) {
    getSalesInvoices(filter: { adminid: $adminid, partyacc: $partyacc }) {
      ${BILL_INVOICE_FIELDS}
    }
  }
`;

export const GET_PARTY_PURCHASE_INVOICES = gql`
  query GetPartyPurchaseInvoices($adminid: ID, $partyacc: ID) {
    getPurchaseInvoices(filter: { adminid: $adminid, partyacc: $partyacc }) {
      ${BILL_INVOICE_FIELDS}
    }
  }
`;

// Compute (without saving) the full accounting journal a document would post —
// reused for the party "Full Journal" manual entry.
export const PREVIEW_INVOICE_JOURNAL = gql`
  query PreviewInvoiceJournal($invoiceid: ID!, $invoicemodel: String!) {
    previewInvoiceJournal(invoiceid: $invoiceid, invoicemodel: $invoicemodel) {
      ledgerid
      ledgername
      debit
      credit
      remarks
    }
  }
`;

const DELIVERY_INVOICE_FIELDS = `
  id
  billnumber
  billdate
  totalamount
  outstanding
  paymenttype
  deliveryStatus
  deliveredAt
  deliveryboyid
  partyacc { id accountname mobile address city latitude longitude }
`;

// Available pool — unassigned, undelivered invoices.
export const GET_DELIVERY_POOL = gql`
  query GetDeliveryPool($filter: SalesInvoiceFilterInput) {
    getSalesInvoices(filter: $filter) { ${DELIVERY_INVOICE_FIELDS} }
  }
`;

// Invoices assigned to the logged-in delivery boy.
export const GET_MY_DELIVERIES = gql`
  query GetMyDeliveries($filter: SalesInvoiceFilterInput) {
    getSalesInvoices(filter: $filter) { ${DELIVERY_INVOICE_FIELDS} }
  }
`;

// Back-compat alias (pool).
export const GET_DELIVERY_INVOICES = GET_DELIVERY_POOL;

export const GET_DELIVERY_ORDERS = gql`
  query GetDeliveryOrders($filter: SalesOrderFilterInput) {
    getSalesOrders(filter: $filter) {
      id
      billnumber
      billdate
      totalamount
      paymenttype
      cancelStatus
      isConverted
      invoicenumber
      outstanding
      orderStatus
      deliveryStatus
      deliveredAt
      partyacc {
        id accountname mobile address city latitude longitude
      }
      productservice { productserviceid { id } }
    }
  }
`;

export const GET_DOWNLINE_PARTY_BALANCES = gql`
  query GetDownlinePartyBalances($partyid: ID!) {
    getDownlinePartyBalances(partyid: $partyid) {
      id
      name
      mobile
      outstanding
      city
      channelName
      parentId
      parentName
    }
  }
`;

export const GET_ADMIN_SETTINGS = gql`
  query GetAdminSettings($adminid: ID!) {
    getAdminSettings(adminid: $adminid) {
      id
      branchWiseMasters
      promotionDeductStock
      onlineBookingAllowed
      bookingOn
      deliveryMode
      partyManagesDownline
      printShowPartyBalance
      trackPartyStock
      enablePaymentDiscountCommission
      secureScreenApp
      displayProductPriceOnWebsite
      displayStockOnWebsite
      restrictQuantityByStock
      doubleDisplayPrice
      supportEmail
      supportPhone
      supportWhatsapp
      privacyPolicyUrl
      termsConditionsUrl
      brandLogo
      themeBrandColor
      appProductImageRatio
      appCatalogBrowseMode
      appCategoryAutoScroll
      appProductAutoScroll
      appSubCategoryChips
      showPartyLiveLocation
      allowProductImageDownload
      showWhatsappChat
      geoFenceEnabled
      geoFenceRadiusM
      salesmanLeaderboardEnabled
      attendanceSelfieRequired
      salesmanOrderDiscountEnabled
      salesmanPhoneOrder
      salesmanAllParties
      heroBannerSlides {
        image
        video
        title
        subtitle
        cta
        link
      }
      promoBanners {
        image
        title
        subtitle
        cta
        link
      }
    }
  }
`;

// Active charge rules (delivery/handling/COD, etc.) — used to preview the
// auto-charges an order will pick up BEFORE it's placed, so the cart total
// matches what the server will actually charge (see computeAutoCharges on
// addSalesOrder).
export const GET_CHARGE_RULES = gql`
  query GetChargeRules($adminid: ID!) {
    getChargeRules(adminid: $adminid) {
      id
      name
      ledgerid { id ledgername }
      chargeType
      value
      gstpercent
      minOrderValue
      freeAboveValue
      applyToCreatorTypes
      paymentTypes
      onlyWhenDeliveryBoy
      priority
      active
    }
  }
`;

export const GET_ACCOUNT_LEDGERS = gql`
  query GetAccountLedgers($adminId: ID) {
    getAccountLedgers(adminId: $adminId) {
      id
      ledgername
      ledgertype
      status
    }
  }
`;

// Dry run before recording a collection: which bills does this amount clear,
// how much goes to the party's opening balance, and what stays On Account.
// Nothing is written — the collector approves the breakdown first, exactly
// like the admin panel's Confirm Auto Settlement dialog.
export const PREVIEW_ALLOCATION = gql`
  query PreviewAllocation(
    $partyid: ID!
    $invoicemodel: String!
    $adminid: ID!
    $branchid: ID
    $amount: Float!
    $priorityInvoiceId: ID
  ) {
    previewAllocation(
      partyid: $partyid
      invoicemodel: $invoicemodel
      adminid: $adminid
      branchid: $branchid
      amount: $amount
      priorityInvoiceId: $priorityInvoiceId
    ) {
      totaloutstanding
      allocated
      unallocated
      openingdue
      openingsettled
      lines {
        invoiceid
        invoicemodel
        billnumber
        billdate
        outstanding
        settledamount
        fullysettled
      }
    }
  }
`;

/** GPS point → postal address (server-side, OpenStreetMap). Pre-fills a new party's address. */
export const REVERSE_GEOCODE = gql`
  query ReverseGeocode($latitude: Float!, $longitude: Float!) {
    reverseGeocode(latitude: $latitude, longitude: $longitude) {
      address
      city
      state
      pincode
      country
    }
  }
`;

// Stock a party holds (Business Settings → "Track party stock"), base units.
export const GET_PARTY_STOCK = gql`
  query GetPartyStock($partyid: ID!) {
    getPartyStock(partyid: $partyid) {
      id productid variantid productname variantname productcode unitname qty
    }
  }
`;
