import { gql } from "apollo-server-express";

// ─────────────────────────────────────────────────────────────────────────────
// Salesman field analytics (admin panel reports + salesman app dashboard).
// Everything is computed on the server from routes, visits, orders, payments
// and GPS pings — see utils/fieldreport for the rules (productive /
// unproductive / missed calls, target, geo-fence).
// ─────────────────────────────────────────────────────────────────────────────
export const salesmanReportTypeDefs = gql`
  input SalesmanReportFilter {
    adminid: ID!
    branchid: ID
    salesmanid: ID
    dateFrom: String!
    dateTo: String!
  }

  type SalesmanDaily {
    date: String!
    planned: Int!
    productive: Int!
    unproductive: Int!
    missed: Int!
    pending: Int!
    orders: Int!
    amount: Float!
    collections: Float!
  }

  type SalesmanPerformance {
    salesmanid: ID!
    salesmanname: String!
    mobile: String
    routes: [String!]
    plannedCalls: Int!
    productiveCalls: Int!
    unproductiveCalls: Int!
    missedCalls: Int!
    pendingCalls: Int!
    offRouteCalls: Int!
    totalCalls: Int!
    productivityPct: Float!
    coveragePct: Float!
    orders: Int!
    ordersOnRoute: Int!
    ordersOffRoute: Int!
    orderAmount: Float!
    avgOrderValue: Float!
    totalQty: Float!
    linesSold: Int!
    collections: Float!
    km: Float!
    workingDays: Int!
    targetMonth: String!
    monthTarget: Float!
    monthAchieved: Float!
    "Sales returns taken off this month's achievement."
    monthReturns: Float
    "Promotions counted against the target this month."
    monthPromotions: Float
    monthAchievedPct: Float!
    monthRemaining: Float!
    daily: [SalesmanDaily!]!
  }

  type SalesmanCallLogRow {
    date: String!
    day: String
    salesmanid: ID!
    salesmanname: String!
    routeid: ID
    routename: String
    partyid: ID!
    partyname: String!
    partymobile: String
    partycity: String
    status: String!
    onRoute: Boolean!
    reason: String
    notes: String
    visitTime: String
    orderNo: String
    orderAmount: Float
    distanceM: Float
  }

  type SalesmanReportRow {
    salesmanid: ID!
    salesmanname: String!
    mobile: String
    workingDays: Int!
    plannedVisits: Int!
    visitsDone: Int!
    productive: Int!
    noOrder: Int!
    missed: Int!
    pending: Int!
    orders: Int!
    phoneOrders: Int!
    atShopOrders: Int!
    awayOrders: Int!
    orderValue: Float!
    returns: Float!
    netSales: Float!
    collections: Float!
    avgOrder: Float!
    target: Float!
    targetPct: Float!
    monthTarget: Float!
    km: Float!
    "Orders of his parties he did not book (party app, website, office); not in his sales or target."
    partyOrders: Int!
    partyOrderValue: Float!
  }

  "One order or one call. result: order | noorder | missed | pending | partyorder. location: atshop | away | noshop | nogps | phone | none."
  type SalesmanReportEntry {
    key: ID!
    date: String!
    time: String
    salesmanid: ID!
    salesmanname: String!
    routename: String
    partyid: ID
    partyname: String
    partymobile: String
    partycity: String
    result: String!
    reason: String
    orderid: ID
    orderNo: String
    items: Int!
    qty: Float!
    amount: Float!
    source: String
    location: String!
    distanceM: Float
    latitude: Float
    longitude: Float
  }

  type SalesmanReportDay {
    date: String!
    orders: Int!
    orderValue: Float!
    collections: Float!
    productive: Int!
    noOrder: Int!
    missed: Int!
    target: Float!
    km: Float!
  }

  type SalesmanReport {
    dateFrom: String!
    dateTo: String!
    geoRadiusM: Float!
    rows: [SalesmanReportRow!]!
    entries: [SalesmanReportEntry!]!
    daily: [SalesmanReportDay!]!
    lines: [SalesmanOrderLine!]!
  }

  type DeliveryReportRow {
    deliveryboyid: ID!
    deliveryboyname: String!
    mobile: String
    workingDays: Int!
    delivered: Int!
    deliveredValue: Float!
    out: Int!
    pending: Int!
    openValue: Float!
    collections: Float!
    avgMinutes: Int!
    atShop: Int!
    away: Int!
    km: Float!
  }

  "One bill. status: delivered | out | pending. location: atshop | away | noshop | nogps | none."
  type DeliveryReportEntry {
    key: ID!
    invoiceid: ID!
    invoiceNo: String
    billdate: String!
    deliveredDate: String
    deliveredAt: String
    dispatchedAt: String
    deliveryboyid: ID!
    deliveryboyname: String!
    partyid: ID
    partyname: String
    partymobile: String
    partycity: String
    status: String!
    items: Int!
    amount: Float!
    paymenttype: String
    minutes: Int
    location: String!
    distanceM: Float
    latitude: Float
    longitude: Float
  }

  type DeliveryReportDay {
    date: String!
    delivered: Int!
    deliveredValue: Float!
    collections: Float!
    km: Float!
  }

  type DeliveryReport {
    dateFrom: String!
    dateTo: String!
    geoRadiusM: Float!
    rows: [DeliveryReportRow!]!
    entries: [DeliveryReportEntry!]!
    daily: [DeliveryReportDay!]!
    lines: [SalesmanOrderLine!]!
  }

  type SalesmanOrderLine {
    orderid: ID!
    billnumber: String
    date: String!
    salesmanid: ID!
    salesmanname: String!
    routename: String
    partyid: ID
    partyname: String
    partycity: String
    partymobile: String
    productid: ID!
    productname: String!
    categoryid: ID
    categoryname: String
    variantname: String
    unitname: String
    baseunitname: String
    unitqty: Float!
    qty: Float!
    baseqty: Float!
    rate: Float!
    discount: Float!
    gst: Float
    amount: Float!
  }

  type SalesmanProductSalesRow {
    salesmanid: ID!
    salesmanname: String!
    productid: ID!
    productname: String!
    categoryid: ID
    categoryname: String
    qty: Float!
    amount: Float!
    orders: Int!
  }

  type GeoFenceCheck {
    enabled: Boolean!
    allowed: Boolean!
    radiusM: Int!
    distanceM: Float
    partyHasLocation: Boolean!
    message: String
  }

  type SalesmanDashboard {
    today: SalesmanPerformance!
    month: SalesmanPerformance!
    last7: [SalesmanDaily!]!
  }

  type SalesmanLeaderboardRow {
    rank: Int!
    salesmanid: ID!
    salesmanname: String!
    isMe: Boolean!
    monthTarget: Float!
    monthAchieved: Float!
    "Sales returns taken off this month's achievement."
    monthReturns: Float
    "Promotions counted against the target this month."
    monthPromotions: Float
    monthAchievedPct: Float!
    orders: Int!
    productiveCalls: Int!
    totalCalls: Int!
    productivityPct: Float!
    collections: Float!
  }

  type SalesmanLeaderboard {
    enabled: Boolean!
    month: String!
    rows: [SalesmanLeaderboardRow!]!
  }

  input MarkVisitInput {
    adminid: ID!
    branchid: ID
    salesmanid: ID!
    partyacc: ID!
    routeid: ID
    day: String
    outcome: String!
    reason: String
    notes: String
    orderid: ID
    latitude: Float
    longitude: Float
    "GPS accuracy (metres) of latitude/longitude — used as drift allowance by the geo-fence."
    accuracy: Float
  }

  "What comes off a salesman's sales: returns of his bills and promotions counted against the target."
  type SalesmanDeduction {
    salesmanid: ID!
    returns: Float!
    promotions: Float!
  }

  extend type Query {
    "Returns and target promotions per salesman, dateFrom..dateTo (YYYY-MM-DD), for the header branch."
    getSalesmanDeductions(dateFrom: String!, dateTo: String!): [SalesmanDeduction!]!
    getSalesmanPerformance(filter: SalesmanReportFilter!): [SalesmanPerformance!]!
    getSalesmanCallLog(filter: SalesmanReportFilter!): [SalesmanCallLogRow!]!
    getSalesmanProductSales(filter: SalesmanReportFilter!): [SalesmanProductSalesRow!]!
    getSalesmanOrderLines(filter: SalesmanReportFilter!): [SalesmanOrderLine!]!
    # Business and branch come from the login; a salesman login always gets his own figures.
    getSalesmanReport(dateFrom: String!, dateTo: String!, salesmanid: ID): SalesmanReport!
    # A delivery boy login always gets his own figures.
    getDeliveryReport(dateFrom: String!, dateTo: String!, deliveryboyid: ID): DeliveryReport!
    getSalesmanDashboard(adminid: ID!, salesmanid: ID!, date: String): SalesmanDashboard!
    # Team ranking for a month (YYYY-MM): achievement % of target, then order value.
    getSalesmanLeaderboard(adminid: ID!, month: String, salesmanid: ID): SalesmanLeaderboard!
    checkGeoFence(adminid: ID!, partyacc: ID!, latitude: Float, longitude: Float, accuracy: Float): GeoFenceCheck!
  }

  extend type Mutation {
    markVisit(input: MarkVisitInput!): Visit!
  }
`;
