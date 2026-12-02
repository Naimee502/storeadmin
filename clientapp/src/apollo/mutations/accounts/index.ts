import { gql } from '@apollo/client';

// (Re)send the registration OTP — it goes to the account's email only.
export const SEND_OTP = gql`
  mutation SendOTP($adminId: ID!, $mobile: String!) {
    sendOTP(adminId: $adminId, mobile: $mobile) {
      success
      message
    }
  }
`;

// Party login — mobile number. With Business Settings -> "Party login needs an
// email OTP" on, the first call (no otp) fails with LOGIN_OTP_REQUIRED after
// mailing an OTP; OTPVerification (purpose 'login') repeats it with the otp.
export const LOGIN_PARTY = gql`
  mutation LoginParty($adminId: ID!, $mobile: String!, $otp: String, $email: String, $accountCode: String) {
    loginParty(adminId: $adminId, mobile: $mobile, otp: $otp, email: $email, accountCode: $accountCode) {
      accessToken
      account {
        id
        name
        mobile
        email
        type
        channel { id channelName }
        admin { id }
      }
    }
  }
`;

export const VERIFY_OTP = gql`
  mutation VerifyOTP($adminId: ID!, $mobile: String!, $otp: String!) {
    verifyOTP(adminId: $adminId, mobile: $mobile, otp: $otp) {
      accessToken
      account {
        id
        name
        mobile
        email
        # Which Home the app shows is decided by the party's sales channel —
        # see utils/enduser.ts.
        type
        channel { id channelName }
        admin { id }
      }
    }
  }
`;

// Self-service signup — Name + Email (required: the OTP is emailed).
export const REGISTER_ACCOUNT = gql`
  mutation RegisterAccount($adminId: ID!, $name: String!, $mobile: String!, $email: String!) {
    registerAccount(adminId: $adminId, name: $name, mobile: $mobile, email: $email) {
      success
      message
    }
  }
`;

export const ADD_SALES_ORDER = gql`
  mutation AddSalesOrder($input: SalesOrderInput!) {
    addSalesOrder(input: $input) {
      id
      billnumber
      totalamount
      cancelStatus
    }
  }
`;

// One cart, one order per branch (branch-wise masters); online only, offline uses ADD_SALES_ORDER.
export const SALES_ORDER_PRINT_LINK = gql`
  mutation SalesOrderPrintLink($id: ID!) {
    salesOrderPrintLink(id: $id)
  }
`;

export const ADD_SALES_ORDERS_BY_BRANCH = gql`
  mutation AddSalesOrdersByBranch($input: SalesOrderInput!) {
    addSalesOrdersByBranch(input: $input) {
      id
      billnumber
      totalamount
      cancelStatus
    }
  }
`;

export const EDIT_SALES_ORDER = gql`
  mutation EditSalesOrder($id: ID!, $input: SalesOrderInput!) {
    editSalesOrder(id: $id, input: $input) {
      id billnumber totalamount orderStatus
    }
  }
`;

export const CANCEL_SALES_ORDER = gql`
  mutation CancelSalesOrder($id: ID!) {
    cancelSalesOrder(id: $id) {
      id
      cancelStatus
    }
  }
`;

export const CONFIRM_SALES_ORDER = gql`
  mutation ConfirmSalesOrder($id: ID!) {
    confirmSalesOrder(id: $id) {
      id orderStatus isConverted
    }
  }
`;

export const CONVERT_SALES_ORDER_TO_INVOICE = gql`
  mutation ConvertSalesOrderToInvoice($id: ID!) {
    convertSalesOrderToInvoice(id: $id) {
      id billnumber totalamount
    }
  }
`;

export const MARK_SALES_ORDER_DELIVERED = gql`
  mutation MarkSalesOrderDelivered($id: ID!, $byId: ID, $byName: String, $byType: String) {
    markSalesOrderDelivered(id: $id, byId: $byId, byName: $byName, byType: $byType) {
      id deliveryStatus deliveredAt
    }
  }
`;

export const ASSIGN_ORDER_DELIVERY_BOY = gql`
  mutation AssignOrderDeliveryBoy($id: ID!, $deliveryboyid: ID!) {
    assignOrderDeliveryBoy(id: $id, deliveryboyid: $deliveryboyid) {
      id deliveryStatus deliveryboyid
    }
  }
`;

export const MARK_SALES_INVOICE_DELIVERED = gql`
  mutation MarkSalesInvoiceDelivered($id: ID!, $byId: ID, $byName: String, $byType: String, $latitude: Float, $longitude: Float, $accuracy: Float) {
    markSalesInvoiceDelivered(id: $id, byId: $byId, byName: $byName, byType: $byType, latitude: $latitude, longitude: $longitude, accuracy: $accuracy) {
      id deliveryStatus deliveredAt
    }
  }
`;

export const MARK_SALES_ORDER_DISPATCHED = gql`
  mutation MarkSalesOrderDispatched($id: ID!, $deliveryboyid: ID) {
    markSalesOrderDispatched(id: $id, deliveryboyid: $deliveryboyid) {
      id deliveryStatus
    }
  }
`;

export const MARK_SALES_INVOICE_DISPATCHED = gql`
  mutation MarkSalesInvoiceDispatched($id: ID!, $deliveryboyid: ID) {
    markSalesInvoiceDispatched(id: $id, deliveryboyid: $deliveryboyid) {
      id deliveryStatus
    }
  }
`;

export const ASSIGN_INVOICE_DELIVERY_BOY = gql`
  mutation AssignInvoiceDeliveryBoy($id: ID!, $deliveryboyid: ID!) {
    assignInvoiceDeliveryBoy(id: $id, deliveryboyid: $deliveryboyid) {
      id deliveryStatus deliveryboyid
    }
  }
`;

export const ADD_ACCOUNT = gql`
  mutation AddAccount($input: AccountInput!) {
    addAccount(input: $input) {
      id
      accountcode
      name
      type
      mobile
      accountgroupid { id accountgroupname }
      channel { id channelName }
      region
      status
    }
  }
`;

// Used to save the salesman's live GPS fix onto a party that has no
// latitude/longitude yet ("Add location" button in My Parties / My Routes).
// AccountInput requires name + accountgroupid even though the resolver only
// $sets the fields actually sent, so callers must pass those through too.
export const EDIT_ACCOUNT = gql`
  mutation EditAccount($id: ID!, $input: AccountInput!) {
    editAccount(id: $id, input: $input) {
      id
      latitude
      longitude
      address
      city
      state
      pincode
    }
  }
`;

export const ADD_PAYMENTS_BY_BRANCH = gql`
  mutation AddPaymentsByBranch($input: PaymentInput!) {
    addPaymentsByBranch(input: $input) {
      id
      paymentcode
      amount
      branchid
    }
  }
`;

export const ADD_PAYMENT = gql`
  mutation AddPayment($input: PaymentInput!) {
    addPayment(input: $input) {
      id
      paymentcode
      amount
      mode
      type
      partyid  { id name }
      ledgerid { id ledgername }
    }
  }
`;

// Manual journal / ledger entry (party "New Ledger Entry"). Mirrors the admin
// Transaction page: balanced entries + optional Tally bill allocation.
export const ADD_TRANSACTION = gql`
  mutation AddTransaction($input: TransactionInput!) {
    addTransaction(input: $input) {
      id
      transactioncode
      totaldebit
      totalcredit
      partyid
      invoices { invoiceid invoicemodel settledamount }
    }
  }
`;

export const DELETE_SALES_ORDER = gql`
  mutation DeleteSalesOrder($id: ID!) {
    deleteSalesOrder(id: $id)
  }
`;
