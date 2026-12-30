import { gql } from 'apollo-server-express';

export const accountTypeDefs = gql`
  type Admin {
    id: ID!
    name: String!
    email: String!
    subscriptionType: String
    subscribed: Boolean
    subscribedAt: String
    subscriptionEnd: String
    transactionId: String
    needsReview: Boolean!
    rejected: Boolean!
  }

  type Branch {
    id: ID!
    branchname: String
  }

  type Salesman {
    id: ID!
    name: String!
  }

  type AccountGroup {
    id: ID!
    accountgroupname: String!
  }

  type AccountLedger {
    id: ID!
    ledgername: String!
  }

  type Account {
    id: ID!
    accountcode: String!
    approvalstatus: String
    approvedAt: String
    mobileverified: Boolean
    selfregistered: Boolean
    emailverified: Boolean
    name: String!
    type: String
    accountgroupid: AccountGroup
    ledgerid: AccountLedger
    mobile: String
    email: String
    gstnumber: String
    pan: String
    address: String
    city: String
    state: String
    country: String
    pincode: String
    openingbalance: Float
    openingbalancetype: String
    creditlimit: Float
    "Supplier can sign in to the website supplier portal."
    supplierlogin: Boolean
    bankname: String
    bankaccountnumber: String
    ifsc: String
    upiid: String
    billingcycle: String
    duedays: Int
    assignaccountid: Account
    # Live ledger balance (Dr−Cr across posted transactions). Populated only by
    # resolvers that need it (e.g. sales routes); null elsewhere.
    outstanding: Float
    salesmanid: Salesman
    latitude: Float
    longitude: Float
    shopimage: String
    # Never filled any more — the OTP only goes out by email. Kept so older
    # app builds that still select it do not fail validation.
    otp: String
    channel: Channel
    region: String
    status: Boolean!
    branchid: Branch
    admin: Admin
    createdAt: String
    updatedAt: String
  }

  input AccountInput {

    "Set by offline sync so a retried save returns the same document."

    clientRequestId: String
    name: String!
    type: String
    channel: ID
    region: String
    accountgroupid: ID!
    mobile: String
    email: String
    gstnumber: String
    pan: String
    address: String
    city: String
    state: String
    country: String
    pincode: String
    openingbalance: Float
    openingbalancetype: String
    creditlimit: Float
    "Supplier can sign in to the website supplier portal."
    supplierlogin: Boolean
    bankname: String
    bankaccountnumber: String
    ifsc: String
    upiid: String
    billingcycle: String
    duedays: Int
    assignaccountid: ID
    salesmanid: ID
    latitude: Float
    longitude: Float
    shopimage: String
    otp: String
    status: Boolean
    branchid: ID
    admin: ID
  }

  input AccountFilterInput {
    admin: ID
    # Company-side lists (staff / salesman app, Staff View): when the business
    # has "Company sees direct-party orders only" on, return only parties with
    # no parent party. Ignored when that setting is off.
    directOnly: Boolean
    branchid: ID
    type: String
    channel: ID
    region: String
    accountgroupid: ID
    ledgerid: ID
    salesmanid: ID
    assignaccountid: ID
    accountcode: String
    mobile: String
    email: String
    gstnumber: String
    pan: String
    city: String
    state: String
    country: String
    pincode: String
    billingcycle: String
    openingbalancetype: String
    status: Boolean
    createdFrom: String
    createdTo: String
    latitude: Float
    longitude: Float
  }

  type SendOTPResponse {
    success: Boolean!
    message: String!
    otp: String
    # True when the account exists but is waiting for an admin to approve it.
    # success is false in that case too, so an older client that only checks
    # success still shows the message instead of walking into an OTP screen
    # that will never receive a code.
    pendingApproval: Boolean
  }

  type VerifyOTPResponse {
    accessToken: String!
    account: Account!
  }

  type PartyBalance {
    id: ID!
    name: String
    mobile: String
    city: String
    outstanding: Float
    channelName: String
    parentId: ID
    parentName: String
  }

  # Stock a party holds (Business Settings → "Track party stock"), base units.
  type PartyStockRow {
    id: ID!
    productid: ID!
    variantid: ID
    productname: String
    variantname: String
    productcode: String
    unitname: String
    qty: Float
  }

  # One page of the Party Accounts list. subPartyCount counts parties with a parent in the whole list.
  type AccountPage {
    items: [Account!]!
    total: Int!
    subPartyCount: Int!
  }

  type Query {
    getPartyStock(partyid: ID!): [PartyStockRow!]!
    getAccounts(filter: AccountFilterInput): [Account!]!
    getAccountsPage(filter: AccountFilterInput, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!], directPartiesOnly: Boolean): AccountPage!
    getAccountById(id: ID!, adminId: ID): Account
    getPartyCities: [String!]!
    getDownlinePartyBalances(partyid: ID!): [PartyBalance!]!
    # Batched "what does each party still owe" for list screens. Same basis as
    # the payment screen and the party report, computed for every matching
    # party in a fixed number of queries instead of one round trip per row.
    getPartyOutstandingSummary(filter: AccountFilterInput): [PartyBalance!]!
  }

  type Mutation {
    # Adds a city once and returns its saved spelling.
    addCity(name: String!): String!
    # Takes a city off the list and returns the names of parties still using it.
    removeCity(name: String!): [String!]!
    addAccount(input: AccountInput!): Account!
    editAccount(id: ID!, input: AccountInput!, expectedUpdatedAt: String): Account!
    deleteAccount(id: ID!, expectedUpdatedAt: String): Boolean!
    resetAccount(id: ID!): Boolean!
    # Party login — mobile number only. When Business Settings -> "Party login
    # needs an email OTP" is on, the first call (no otp) mails an OTP and fails
    # with LOGIN_OTP_REQUIRED; the client repeats the call with the otp.
    # A party with no email on file gets LOGIN_OTP_NO_EMAIL; it then sends
    # accountCode (must match the party's Account Code, e.g. #ACC0001) and
    # email on both calls — the OTP goes to that email and, once verified,
    # the email is saved on the account.
    loginParty(adminId: ID!, mobile: String!, otp: String, email: String, accountCode: String): VerifyOTPResponse!
    # (Re)send the registration OTP to the account's email.
    sendOTP(adminId: ID!, mobile: String!): SendOTPResponse!
    verifyOTP(adminId: ID!, mobile: String!, otp: String!): VerifyOTPResponse!
    # Self-service signup for an unregistered mobile number (app/website "New
    # Customer" flow) — creates a real end-user Account (type "customer",
    # auto-assigned to the tenant's "Sundry Debtors" group, which triggers the
    # existing pre-save hook to auto-create its Ledger + accountcode too),
    # then sends an OTP exactly like sendOTP so the caller can go straight to
    # OTP verification afterwards.
    registerAccount(adminId: ID!, name: String!, mobile: String!, email: String!): SendOTPResponse!
    # Let a self-registered customer sign in. Back-office only — the party
    # cannot approve itself.
    approveAccount(id: ID!): Account!
  }
`;
