import { gql } from "@apollo/client";

const DAILY = `date planned productive unproductive missed pending orders amount collections`;

export const GET_SALESMAN_PERFORMANCE = gql`
  query GetSalesmanPerformance($filter: SalesmanReportFilter!) {
    getSalesmanPerformance(filter: $filter) {
      salesmanid salesmanname mobile
      routes
      plannedCalls productiveCalls unproductiveCalls missedCalls pendingCalls offRouteCalls totalCalls
      productivityPct coveragePct
      orders ordersOnRoute ordersOffRoute orderAmount avgOrderValue totalQty linesSold
      collections km workingDays
      targetMonth monthTarget monthAchieved monthAchievedPct monthRemaining
      daily { ${DAILY} }
    }
  }
`;

export const GET_SALESMAN_CALL_LOG = gql`
  query GetSalesmanCallLog($filter: SalesmanReportFilter!) {
    getSalesmanCallLog(filter: $filter) {
      date day salesmanid salesmanname routeid routename partyid partyname partymobile partycity
      status onRoute reason notes visitTime orderNo orderAmount distanceM
    }
  }
`;

export const GET_SALESMAN_PRODUCT_SALES = gql`
  query GetSalesmanProductSales($filter: SalesmanReportFilter!) {
    getSalesmanProductSales(filter: $filter) {
      salesmanid salesmanname productid productname categoryid categoryname qty amount orders
    }
  }
`;

export const GET_SALESMAN_ORDER_LINES = gql`
  query GetSalesmanOrderLines($filter: SalesmanReportFilter!) {
    getSalesmanOrderLines(filter: $filter) {
      orderid billnumber date salesmanid salesmanname routename partyid partyname partycity partymobile
      productid productname categoryid categoryname variantname unitname baseunitname
      unitqty qty baseqty rate discount gst amount
    }
  }
`;

export const GET_SALESMAN_REPORT = gql`
  query GetSalesmanReport($dateFrom: String!, $dateTo: String!, $salesmanid: ID) {
    getSalesmanReport(dateFrom: $dateFrom, dateTo: $dateTo, salesmanid: $salesmanid) {
      dateFrom dateTo geoRadiusM
      rows {
        salesmanid salesmanname mobile workingDays plannedVisits visitsDone productive noOrder missed pending
        orders phoneOrders atShopOrders awayOrders orderValue returns netSales collections avgOrder target targetPct monthTarget km partyOrders partyOrderValue
      }
      entries {
        key date time salesmanid salesmanname routename partyid partyname partymobile partycity result reason
        orderid orderNo items qty amount source location distanceM latitude longitude
      }
      daily { date orders orderValue collections productive noOrder missed target km }
      lines {
        orderid billnumber date salesmanid partyid partyname partymobile partycity
        productid productname categoryname variantname unitname baseunitname qty baseqty gst amount
      }
    }
  }
`;

export const GET_DELIVERY_REPORT = gql`
  query GetDeliveryReport($dateFrom: String!, $dateTo: String!, $deliveryboyid: ID) {
    getDeliveryReport(dateFrom: $dateFrom, dateTo: $dateTo, deliveryboyid: $deliveryboyid) {
      dateFrom dateTo geoRadiusM
      rows { deliveryboyid deliveryboyname mobile workingDays delivered deliveredValue out pending openValue collections avgMinutes atShop away km }
      entries {
        key invoiceid invoiceNo billdate deliveredDate deliveredAt dispatchedAt deliveryboyid deliveryboyname
        partyid partyname partymobile partycity status items amount paymenttype minutes location distanceM latitude longitude
      }
      daily { date delivered deliveredValue collections km }
      lines { orderid partyid productid productname categoryname variantname unitname baseunitname qty baseqty amount }
    }
  }
`;
