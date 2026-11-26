import { gql } from "apollo-server-express";

export const insightTypeDefs = gql`
  "One row the card was read from, so the owner can check the claim."
  type InsightEvidence {
    label: String!
    detail: String
    amount: Float
  }

  type Insight {
    id: ID!
    kind: String!
    title: String
    reason: String
    evidence: [InsightEvidence!]!
    "Rupees at stake; the list is ranked by this."
    value: Float
    score: Int
    partyacc: ID
    productid: ID
    name: String
    mobile: String
    city: String
    dueAt: String
    lastorderAt: String
    draftmessage: String
    state: String
    foundAt: String
  }

  type BusinessPulse {
    insights: [Insight!]!
    "How many open rows of each kind."
    counts: JSON
    "Total rupees at stake across the open rows."
    value: Float
    "Rupees at stake for each kind."
    values: JSON
    scannedAt: String
  }

  type SalesmanRow {
    id: ID!
    name: String!
    billed: Float
    bills: Int
    customers: Int
    newCustomers: Int
    discount: Float
    discountPercent: Int
    "Billed money actually collected, counter payments and later receipts together."
    collected: Float
    collectionPercent: Int
    previousBilled: Float
    changePercent: Int
  }

  type DashboardTotal {
    amount: Float!
    count: Int!
  }

  type DashboardOrders {
    "Open now, whatever their date."
    pendingNow: Int!
    pending: Int!
    converted: Int!
  }

  type DashboardAttendance {
    date: String!
    present: Int!
    halfDay: Int!
    leave: Int!
    absent: Int!
    late: Int!
  }

  type DashboardLeaves {
    "Waiting for approval now, whatever their date."
    pending: Int!
    approved: Int!
    rejected: Int!
    pendingInRange: Int!
  }

  type DashboardMonth {
    "YYYY-MM"
    month: String!
    sales: Float!
    salesCount: Int!
    units: Float!
    "Sales without GST."
    netSales: Float!
    "Cost of goods sold at the current purchase rate."
    cogs: Float!
    salesReturns: Float!
    returnsNet: Float!
    returnCogs: Float!
    purchases: Float!
    purchaseReturns: Float!
    orders: Float!
    expenses: Float!
    expensesNet: Float!
    "Income ledgers, net (sales after returns and discounts, other income); GST excluded."
    income: Float!
    "Expense ledgers other than the Purchase Account group."
    otherExpenses: Float!
    "income - (cogs - returnCogs) - otherExpenses"
    profit: Float!
  }

  type DashboardDay {
    date: String!
    sales: Float!
    count: Int!
    units: Float!
  }

  type DashboardShare {
    id: ID
    name: String!
    sales: Float!
    orders: Float!
  }

  type DashboardPnlRow {
    "income or expenses"
    section: String!
    group: String!
    amount: Float!
  }

  type DashboardSummary {
    from: String!
    to: String!
    sales: DashboardTotal!
    salesReturns: DashboardTotal!
    purchases: DashboardTotal!
    purchaseReturns: DashboardTotal!
    expenses: DashboardTotal!
    cashIn: Float!
    cashOut: Float!
    profit: Float!
    "Profit & Loss by account group for the range; the Purchase Account group is replaced by the cost of goods sold."
    pnl: [DashboardPnlRow!]!
    "Items sold without a purchase rate; their cost is taken as 0."
    costMissing: Int!
    salesOrders: DashboardOrders!
    purchaseOrders: DashboardOrders!
    products: Int!
    currentStock: Float!
    lowStock: Int!
    purchasedIn: Float!
    soldOut: Float!
    transferredOut: Float!
    transfers: Int!
    parties: Int!
    staffActive: Int!
    staffInactive: Int!
    monthlyTarget: Float!
    attendance: DashboardAttendance!
    leaves: DashboardLeaves!
    months: [DashboardMonth!]!
    days: [DashboardDay!]!
    categories: [DashboardShare!]!
    salesmen: [DashboardShare!]!
  }

  extend type Query {
    getBusinessPulse(kind: String, limit: Int): BusinessPulse!
    "How each salesman did over the last N days. A staff login only sees its own row."
    getSalesmanScorecard(days: Int): [SalesmanRow!]!
    "Home dashboard totals for a date range (YYYY-MM-DD); defaults to the current financial year."
    getDashboardSummary(branchid: ID, from: String, to: String): DashboardSummary!
  }

  extend type Mutation {
    "Look through the business's own data again; no AI is used."
    scanBusinessPulse: BusinessPulse!
    "open, done or dismissed."
    setInsightState(id: ID!, state: String!): Insight
  }
`;
