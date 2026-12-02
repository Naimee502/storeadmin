import { gql } from '@apollo/client';

const PERF = `
  plannedCalls productiveCalls unproductiveCalls missedCalls pendingCalls offRouteCalls totalCalls
  productivityPct coveragePct orders orderAmount avgOrderValue collections km
  targetMonth monthTarget monthAchieved monthAchievedPct monthRemaining
`;

// Salesman home: today, this month (target) and the last 7 days — computed on
// the server with the same rules as the admin Salesman Field Report.
export const GET_SALESMAN_DASHBOARD = gql`
  query GetSalesmanDashboard($adminid: ID!, $salesmanid: ID!, $date: String) {
    getSalesmanDashboard(adminid: $adminid, salesmanid: $salesmanid, date: $date) {
      today { ${PERF} }
      month { ${PERF} }
      last7 { date planned productive unproductive missed pending orders amount collections }
    }
  }
`;

// Is the salesman (lat/lng) inside the business's geo-fence for this party?
export const CHECK_GEO_FENCE = gql`
  query CheckGeoFence($adminid: ID!, $partyacc: ID!, $latitude: Float, $longitude: Float, $accuracy: Float) {
    checkGeoFence(adminid: $adminid, partyacc: $partyacc, latitude: $latitude, longitude: $longitude, accuracy: $accuracy) {
      enabled allowed radiusM distanceM partyHasLocation message
    }
  }
`;

// Team ranking for a month — target achievement % (then order value).
export const GET_SALESMAN_LEADERBOARD = gql`
  query GetSalesmanLeaderboard($adminid: ID!, $month: String, $salesmanid: ID) {
    getSalesmanLeaderboard(adminid: $adminid, month: $month, salesmanid: $salesmanid) {
      enabled
      month
      rows {
        rank salesmanid salesmanname isMe
        monthTarget monthAchieved monthAchievedPct
        orders productiveCalls totalCalls productivityPct collections
      }
    }
  }
`;

// Salesman's own report (server always returns the logged-in salesman's figures).
export const GET_SALESMAN_REPORT = gql`
  query GetSalesmanReport($dateFrom: String!, $dateTo: String!) {
    getSalesmanReport(dateFrom: $dateFrom, dateTo: $dateTo) {
      dateFrom dateTo geoRadiusM
      rows {
        salesmanid workingDays plannedVisits visitsDone productive noOrder missed pending orders phoneOrders
        atShopOrders awayOrders orderValue returns netSales collections avgOrder target targetPct monthTarget km partyOrders partyOrderValue
      }
      entries {
        key date time partyid partyname partycity result reason orderid orderNo items amount location distanceM
      }
      daily { date orders orderValue collections productive noOrder missed target }
      lines { orderid partyid productid productname baseunitname unitname qty baseqty gst amount }
    }
  }
`;

// Delivery boy's own report (server always returns the logged-in delivery boy's figures).
export const GET_DELIVERY_REPORT = gql`
  query GetDeliveryReport($dateFrom: String!, $dateTo: String!) {
    getDeliveryReport(dateFrom: $dateFrom, dateTo: $dateTo) {
      dateFrom dateTo geoRadiusM
      rows { deliveryboyid workingDays delivered deliveredValue out pending openValue collections avgMinutes atShop away km }
      entries { key invoiceid invoiceNo billdate deliveredAt partyid partyname partycity status items amount paymenttype minutes location distanceM }
      daily { date delivered deliveredValue collections km }
      lines { orderid productname qty unitname baseunitname }
    }
  }
`;
