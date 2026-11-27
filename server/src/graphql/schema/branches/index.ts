import { gql } from 'apollo-server-express';

export const branchTypeDefs = gql`
  type Admin {
    id: ID!
    name: String!
    email: String!
    subscriptionType: String
    subscribed: Boolean
    subscribedAt: String
    subscriptionEnd: String
    transactionId: String
    businesstype: String
    isMultibranch: Boolean
    isChannelCustomers: Boolean
    allowedmodules: [String]
    needsReview: Boolean!
    rejected: Boolean!
    isExpiringSoon: Boolean
  }

  type Branch {
    id: ID!
    branchcode: String!
    branchname: String!
    mobile: String!
    password: String!
    logo: String!
    imageurl: String!
    location: String!
    address: String!
    city: String!
    pincode: String!
    phone: String!
    email: String!
    status: Boolean!
    admin: Admin  
    allowedmodules: [String]
    isMain: Boolean
    gstin: String
    state: String
    legalName: String
  }

  input BranchInput {
    branchname: String
    mobile: String
    password: String
    logo: String
    imageurl: String
    location: String
    address: String
    city: String
    pincode: String
    phone: String
    email: String
    status: Boolean
    admin: ID  
    allowedmodules: [String]
    gstin: String
    state: String
    legalName: String
  }

  type LoginBranchResponse {
    accessToken: String!
    branch: Branch!
  }

  # One page of the Branches list.
  type BranchPage {
    items: [Branch!]!
    total: Int!
  }

  type Query {
    getBranches(adminId: ID): [Branch!]!
    getBranchesPage(adminId: ID, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!]): BranchPage!
    getBranch(id: ID!, adminId: ID): Branch
    getDeletedBranches(adminId: ID): [Branch!]!
  }

  type Mutation {
    addBranch(input: BranchInput!): Branch!
    addBranches(inputs: [BranchInput!]!): [Branch!]!
    editBranch(id: ID!, input: BranchInput!): Branch!
    loginBranch(email: String!, password: String!, otp: String): LoginBranchResponse
    deleteBranch(id: ID!): Boolean!
    resetBranch(id: ID!): Boolean!
  }
`;
