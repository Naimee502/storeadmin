import { gql } from "apollo-server-express";

export const productServiceTypeDefs = gql`
  type ListingExtra { key: String, value: String }
  input ListingExtraInput { key: String, value: String }
  type Listing { channel: ID, sku: String, listingid: String, extra: [ListingExtra!] }
  input ListingInput { channel: ID, sku: String, listingid: String, extra: [ListingExtraInput!] }
  type PackageSize { weight: Float, length: Float, width: Float, height: Float }
  input PackageSizeInput { weight: Float, length: Float, width: Float, height: Float }

  scalar Date

  "A certificate, datasheet or any file kept with the product."
  type ProductDocument {
    name: String
    url: String!
  }

  input ProductDocumentInput {
    name: String
    url: String!
  }

  enum VariantStatus {
    available
    sold
    returned
    damaged
    transferred
  }

  # Sub Types
  type UnitConversion {
    unitid: Unit
    factor: Float
  }

  type Serial {
    id: ID
    imei: String
    serialnumber: String
    lotnumber: String
    status: VariantStatus
    addedon: Date
    soldon: Date
    returnedon: Date
    remarks: String
  }

  type UnitPrice {
    quantity: Float! 
    unitid: Unit
    mrp: Float
    salesrate: Float
    minsalesrate: Float
    discount: Float
    discounttype: String
    offerprice: Float
    productbarcode: String
  }

  type ProductVariant {
    id: ID
    name: String
    sku: String
    productcode: String
    batchnumber: String
    manufacturedate: Date
    expirydate: Date
    baseunitid: Unit
    purchaseunitid: Unit
    purchaserate: Float       
    unitconversions: [UnitConversion]
    gst: Float
    hsncode: String
    openingstock: Float
    openingstockamount: Float
    currentstock: Float
    currentstockamount: Float
    closingstock: Float
    closingstockamount: Float
    minimumstock: Float
    reorderlevel: Float
    racklocation: String
    "Smallest sellable quantity, and the step it must be sold in."
    moq: Float
    salemultiple: Float
    warrantymonths: Int
    "Marketplace listings (Marketplace module)."
    listings: [Listing!]
    "Shipping size: kg and cm."
    package: PackageSize
    "Values for the category's spec fields."
    customfields: [CustomFieldValue!]
    serials: [Serial]
    unitprices: [UnitPrice]
    productlikecount: Int
  }

  type ServiceDuration {
    amount: Float
    unit: String
  }

  type AvailabilitySlot {
    day: String
    from: String
    to: String
  }

  type Recurrence {
    interval: String
    count: Int
  }

  type ServiceVariant {
    id: ID
    name: String
    servicecode: String
    servicebarcode: String
    servicerate: Float
    uom: String
    duration: ServiceDuration
    requiresappointment: Boolean
    availabilityslots: [AvailabilitySlot]
    locationType: String
    isRecurring: Boolean
    recurrence: Recurrence
    servicelikecount: Int
    remarks: String
    gst: Float
    saccode: String
    "visit, hour, sqft, room, unit, session or fixed"
    pricingunit: String
    taxinclusive: Boolean
    visitcharge: Float
    materials: [ServiceMaterial!]
    nextduedays: Int
    warrantydays: Int
    staffids: [ID!]
    commission: Float
    capacity: Int
    bufferminutes: Int
    checklist: [String!]
  }

  type ServiceMaterial {
    productserviceid: ID!
    variantid: ID
    salesunitid: ID
    qty: Float!
  }

  input ServiceMaterialInput {
    productserviceid: ID!
    variantid: ID
    salesunitid: ID
    qty: Float!
  }

  type SEO {
    metatitle: String
    metadescription: String
    keywords: [String]
    slug: String
  }

  type ProductService {
    id: ID!
    adminid: ID!
    vendorid: ID
    branchid: ID!
    isservice: Boolean
    isserialised: Boolean
    "raw, semifinished, finished, consumable, spare, service, kit"
    itemtype: String
    "Where the item may be picked; null means everywhere."
    cansell: Boolean
    canbuy: Boolean
    canmake: Boolean
    "Items a buyer can take instead, and the machines this spare fits."
    alternateids: [ID!]
    fitsids: [ID!]
    documents: [ProductDocument!]
    customfields: [CustomFieldValue!]
    name: String!
    description: String
    imageurl: String
    imagename: String
    # Full gallery — imageurl mirrors imageurls[0] for older consumers.
    imageurls: [String]

    categoryid: Category
    subcategoryid: SubCategory
    groupid: ProductGroup
    modelid: Model
    brandid: Brand
    sizeid: Size

    seo: SEO
    servicevariants: [ServiceVariant]
    productvariants: [ProductVariant]

    salesaccountid: AccountLedger
    purchaseaccountid: AccountLedger
    serviceaccountid: AccountLedger

    status: Boolean
    createdAt: Date
    updatedAt: Date
  }

  # Filter Input
  type StoreCategoryCount {
    categoryid: ID
    count: Int!
  }

  input ProductServiceFilterInput {
    "Salesman app with branch-wise masters: items of every branch the staff member works for."
    allMyBranches: Boolean
    adminid: ID
    vendorid: ID
    branchid: ID
    isservice: Boolean
    categoryid: ID
    subcategoryid: ID
    groupid: ID
    modelid: ID
    brandid: ID
    sizeid: ID
    status: Boolean
    name_contains: String
    itemtype: String
    "Item types to keep; blank itemtype counts as finished."
    itemtype_in: [String!]
    productcode: String
    productbarcode: String
    servicecode: String
    servicebarcode: String
    createdFrom: Date
    createdTo: Date
    updatedFrom: Date
    updatedTo: Date
    # Storefront ordering (client app + website): products with stock come
    # first and out-of-stock ones last, applied BEFORE limit/offset so a
    # paginated list never shows an out-of-stock item above an in-stock one.
    # Services have no stock and count as available. Off (default) keeps the
    # plain newest-first order the admin panel uses.
    instockfirst: Boolean
    "Only these products (storefront picks and detail page)."
    ids: [ID!]
  }

  # Input Types
  input ProductServiceInput {
    "Set by offline sync so a retried save returns the same document."
    clientRequestId: String
    id: ID
    # adminid / branchid are resolved from the caller's token server-side and
    # whatever arrives here is discarded. Kept on the input (nullable) so the
    # existing web panel and mobile app keep compiling unchanged.
    adminid: ID
    vendorid: ID
    branchid: ID
    isservice: Boolean
    isserialised: Boolean
    itemtype: String
    cansell: Boolean
    canbuy: Boolean
    canmake: Boolean
    alternateids: [ID!]
    fitsids: [ID!]
    documents: [ProductDocumentInput!]
    customfields: [CustomFieldInput!]
    name: String!
    description: String
    imageurl: String
    imagename: String
    imageurls: [String]
    categoryid: ID
    subcategoryid: ID
    groupid: ID
    modelid: ID
    brandid: ID
    sizeid: ID
    seo: SEOInput
    servicevariants: [ServiceVariantInput]
    productvariants: [ProductVariantInput]
    salesaccountid: ID
    purchaseaccountid: ID
    serviceaccountid: ID
    status: Boolean
  }

  input SEOInput {
    metatitle: String
    metadescription: String
    keywords: [String]
    slug: String
  }

  input ServiceVariantInput {
    name: String
    servicecode: String
    servicebarcode: String
    servicerate: Float
    uom: String
    duration: ServiceDurationInput
    requiresappointment: Boolean
    availabilityslots: [AvailabilitySlotInput]
    locationType: String
    isRecurring: Boolean
    recurrence: RecurrenceInput
    servicelikecount: Int
    remarks: String
    gst: Float
    saccode: String
    pricingunit: String
    taxinclusive: Boolean
    visitcharge: Float
    materials: [ServiceMaterialInput!]
    nextduedays: Int
    warrantydays: Int
    staffids: [ID!]
    commission: Float
    capacity: Int
    bufferminutes: Int
    checklist: [String!]
  }

  input ServiceDurationInput {
    amount: Float
    unit: String
  }

  input AvailabilitySlotInput {
    day: String
    from: String
    to: String
  }

  input RecurrenceInput {
    interval: String
    count: Int
  }

  input ProductVariantInput {
    id: ID
    name: String
    sku: String
    productcode: String
    batchnumber: String
    manufacturedate: Date
    expirydate: Date
    baseunitid: ID
    purchaseunitid: ID       
    purchaserate: Float
    unitconversions: [UnitConversionInput]
    gst: Float
    hsncode: String
    openingstock: Float
    openingstockamount: Float
    currentstock: Float
    currentstockamount: Float
    closingstock: Float
    closingstockamount: Float
    minimumstock: Float
    reorderlevel: Float
    racklocation: String
    moq: Float
    salemultiple: Float
    warrantymonths: Int
    listings: [ListingInput!]
    package: PackageSizeInput
    customfields: [CustomFieldInput!]
    serials: [SerialInput]
    unitprices: [UnitPriceInput]
    productlikecount: Int
  }

  input UnitConversionInput {
    unitid: ID
    factor: Float
  }

  input SerialInput {
    id: ID
    imei: String
    serialnumber: String
    lotnumber: String
    status: VariantStatus
    addedon: Date
    soldon: Date
    returnedon: Date
    remarks: String
  }

  input UnitPriceInput {
    quantity: Float!
    unitid: ID
    mrp: Float
    salesrate: Float
    minsalesrate: Float
    purchaserate: Float
    discount: Float
    discounttype: String
    offerprice: Float
    productbarcode: String
  }

  # ---------------- Import / Export ----------------

  type ImportMasterOption {
    id: ID!
    name: String!
    parentid: ID
  }

  """Every dropdown list the spreadsheet template needs, in one round trip."""
  type ProductImportMasters {
    adminid: ID!
    branchid: ID
    categories: [ImportMasterOption!]!
    subcategories: [ImportMasterOption!]!
    brands: [ImportMasterOption!]!
    models: [ImportMasterOption!]!
    sizes: [ImportMasterOption!]!
    groups: [ImportMasterOption!]!
    units: [ImportMasterOption!]!
    ledgers: [ImportMasterOption!]!
  }

  type ProductImportIssue {
    ref: String
    sheet: String
    row: Int
    field: String
    message: String!
  }

  """A master (Category, Brand...) the import creates because the sheet named a new one."""
  type ProductImportNewMaster {
    label: String!
    name: String!
  }

  type ProductImportResult {
    total: Int!
    created: Int!
    updated: Int!
    skipped: Int!
    dryRun: Boolean!
    """Dry run: masters that WILL be created. Real run: masters that WERE created."""
    newmasters: [ProductImportNewMaster!]
    errors: [ProductImportIssue!]!
  }

  """Typed master names for one product, used to find or create the record by name."""
  input ProductImportMasterNamesInput {
    categoryname: String
    categoryimage: String
    subcategoryname: String
    subcategoryimage: String
    brandname: String
    modelname: String
    sizename: String
    groupname: String
    salesaccountname: String
    purchaseaccountname: String
    """Unit names typed in the variant sheets, by payload path e.g. "0.baseunitid", "0.unitprices.2"."""
    units: [ProductImportUnitNameInput]
  }

  input ProductImportUnitNameInput {
    path: String!
    name: String!
  }

  input ProductImportInput {
    """CREATE (default) refuses rows whose product code already exists; UPSERT overwrites them."""
    mode: String
    """Validate and report without writing anything. Powers the review screen."""
    dryRun: Boolean
    """Write nothing at all if any row fails, instead of importing the good ones."""
    abortOnError: Boolean
    products: [ProductServiceInput!]!
    """Row labels, parallel to products, used in the error report."""
    refs: [String!]
    """Typed master names, parallel to products."""
    masters: [ProductImportMasterNamesInput]
  }

  # One page of the products list. lowStock keeps products with a variant below its minimum stock.
  type ProductServicePage {
    items: [ProductService!]!
    total: Int!
  }

  type Query {
    getProductServices(filter: ProductServiceFilterInput, limit: Int, offset: Int): [ProductService]!
    "Storefront: active product count per category (no product data)."
    getStoreCategoryCounts(adminid: ID): [StoreCategoryCount!]!
    getProductServicesPage(filter: ProductServiceFilterInput, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!], lowStock: Boolean): ProductServicePage!
    getProductServiceById(id: ID!, adminId: ID, branchId: ID): ProductService
    getProductImportMasters: ProductImportMasters!
  }

  type Mutation {
    addProductService(input: ProductServiceInput!): ProductService
    updateProductService(id: ID!, input: ProductServiceInput!, expectedUpdatedAt: String): ProductService
    deleteProductService(id: ID!, expectedUpdatedAt: String): Boolean!
    resetProductService(id: ID!): Boolean!
    importProductServices(input: ProductImportInput!): ProductImportResult!
  }
`;
