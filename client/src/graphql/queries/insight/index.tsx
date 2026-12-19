import { gql } from "@apollo/client";

const PULSE_FIELDS = `
  insights {
    id kind title reason value score partyacc productid name mobile city
    dueAt lastorderAt draftmessage state foundAt
    evidence { label detail amount }
  }
  counts
  value
  values
  scannedAt
`;

export const GET_BUSINESS_PULSE = gql`
  query GetBusinessPulse($kind: String, $limit: Int) {
    getBusinessPulse(kind: $kind, limit: $limit) { ${PULSE_FIELDS} }
  }
`;

export const SCAN_BUSINESS_PULSE = gql`
  mutation ScanBusinessPulse { scanBusinessPulse { ${PULSE_FIELDS} } }
`;

export const SET_INSIGHT_STATE = gql`
  mutation SetInsightState($id: ID!, $state: String!) {
    setInsightState(id: $id, state: $state) { id state }
  }
`;

export const GET_SALESMAN_SCORECARD = gql`
  query GetSalesmanScorecard($days: Int) {
    getSalesmanScorecard(days: $days) {
      id name billed bills customers newCustomers
      discount discountPercent collected collectionPercent previousBilled changePercent
    }
  }
`;

export const GET_DASHBOARD_SUMMARY = gql`
  query GetDashboardSummary($branchid: ID, $from: String, $to: String) {
    getDashboardSummary(branchid: $branchid, from: $from, to: $to) {
      from
      to
      sales { amount count }
      salesReturns { amount count }
      purchases { amount count }
      purchaseReturns { amount count }
      expenses { amount count }
      cashIn
      cashOut
      profit
      itemProfit
      costMissing
      salesOrders { pendingNow pending converted }
      purchaseOrders { pendingNow pending converted }
      products
      currentStock
      lowStock
      purchasedIn
      soldOut
      transferredOut
      transfers
      parties
      staffActive
      staffInactive
      monthlyTarget
      attendance { date present halfDay leave absent late }
      leaves { pending approved rejected pendingInRange }
      months {
        month sales salesCount units netSales cogs salesReturns returnsNet returnCogs
        purchases purchaseReturns orders expenses expensesNet income otherExpenses profit
        itemSales itemCost itemProfit
      }
      pnl { section group amount }
      days { date sales count units }
      categories { id name sales orders }
      salesmen { id name sales orders }
    }
  }
`;

export const GET_BOOKS = gql`
  query GetBooks($branchid: ID, $from: String!, $to: String!) {
    getBooks(branchid: $branchid, from: $from, to: $to) {
      pnl {
        from to openingStock closingStock grossProfit netProfit stockEstimated costMissing
        tradingIncome { group amount }
        purchases { group amount }
        directExpenses { group amount }
        indirectIncome { group amount }
        indirectExpenses { group amount }
      }
      balanceSheet {
        asOf closingStock openingStock profitToDate totalLiabilities totalAssets difference
        stockEstimated costMissing openingBalancesIncluded
        liabilities { group amount }
        assets { group amount }
      }
    }
  }
`;

// Profit on items sold, grouped by product, category, party or staff.
export const GET_PROFIT_REPORT = gql`
  query GetProfitReport(
    $branchid: ID, $from: String!, $to: String!, $groupBy: String, $costMethod: String,
    $partyIds: [ID!], $staffIds: [ID!], $categoryIds: [ID!], $productIds: [ID!]
  ) {
    getProfitReport(
      branchid: $branchid, from: $from, to: $to, groupBy: $groupBy, costMethod: $costMethod,
      partyIds: $partyIds, staffIds: $staffIds, categoryIds: $categoryIds, productIds: $productIds
    ) {
      key
      name
      product
      category
      party
      staff
      soldQty
      sales
      cost
      profit
      margin
      purchasedQty
      purchaseAmount
      stockNow
      costMissing
      masterRateLines
      costLines
    }
  }
`;
