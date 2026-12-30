import { gql } from "apollo-server-express";

export const staffAccountTypeDefs = gql`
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
    businesstype: String
    companyName: String
    mobile: String
    noOfBranches: Int
    isMultibranch: Boolean
    isChannelCustomers: Boolean
    isExpiringSoon: Boolean
    allowedmodules: [String]
  }

  type Branch {
    id: ID!
    branchname: String
    admin: Admin
    allowedmodules: [String]
  }

  type AccountGroup {
    id: ID!
    accountgroupname: String!
  }

  type AccountLedger {
    id: ID!
    ledgername: String!
  }

  type StaffAccount {
    id: ID!
    admin: Admin
    branchid: Branch
    "Other branches this staff member works for (branch-wise masters)."
    branchids: [ID!]
    accountgroupid: AccountGroup
    ledgerid: AccountLedger
    staffcode: String
    name: String
    mobile: String
    email: String
    password: String        
    profilepicture: String
    imageurl: String
    address: String
    commission: Float
    salary: Float
    target: Float
    role: String
    status: Boolean!
    allowedmodules: [String]
    assignedChannels: [Channel]
    departmentid: ID
    accessroleid: ID
    sellsonly: SellsOnly
    cities: [String!]
    fcmtoken: String
    createdAt: String
    updatedAt: String
  }

  input StaffAccountInput {
    admin: ID
    branchid: ID
    branchids: [ID!]
    accountgroupid: ID
    name: String
    mobile: String
    email: String
    password: String        
    profilepicture: String
    imageurl: String
    address: String
    commission: Float
    salary: Float
    target: Float
    role: String           
    status: Boolean
    allowedmodules: [String]
    assignedChannels: [ID]
    "Optional department (Settings -> Departments). Null clears it."
    departmentid: ID
    "Optional access role; its permissions sit between the branch and this staff member."
    accessroleid: ID
    "Salesman sells only these (business switch on); empty lists = all products."
    sellsonly: SellsOnlyInput
    "Salesman sees parties of these cities (business switch on)."
    cities: [String!]
  }

  type SellsOnly {
    categoryids: [ID!]
    brandids: [ID!]
    groupids: [ID!]
    productids: [ID!]
  }

  input SellsOnlyInput {
    categoryids: [ID!]
    brandids: [ID!]
    groupids: [ID!]
    productids: [ID!]
  }

  input StaffFilterInput {
    adminId: ID
    branchid: ID
    role: String
    accountgroupid: ID
    ledgerid: ID
    mobile: String
    email: String
    salary: Float
    commission: Float
    createdFrom: String
    createdTo: String
  }

  type LoginStaffResponse {
    accessToken: String!
    staff: StaffAccount!
  }

  # One page of the Staff Accounts list.
  type StaffAccountPage {
    items: [StaffAccount!]!
    total: Int!
  }

  type Query {
    getStaffAccounts(filter: StaffFilterInput): [StaffAccount!]!
    getStaffAccountsPage(filter: StaffFilterInput, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!]): StaffAccountPage!
    getDeletedStaffAccounts(filter: StaffFilterInput): [StaffAccount!]!
    getStaffAccountById(id: ID!, adminId: ID): StaffAccount
  }

  type Mutation {
    addStaffAccount(input: StaffAccountInput!): StaffAccount!
    editStaffAccount(id: ID!, input: StaffAccountInput!): StaffAccount!
    loginStaff(email: String!, password: String!, otp: String): LoginStaffResponse
    loginStaffByMobile(adminId: ID!, mobile: String!, password: String!): LoginStaffResponse
    deleteStaffAccount(id: ID!): Boolean!
    resetStaffAccount(id: ID!): Boolean!
    saveDeviceToken(id: ID!, token: String!): Boolean!
  }
`;
