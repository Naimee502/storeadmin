import { gql } from 'apollo-server-express';

export const productGroupTypeDefs = gql`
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

  type ProductGroup {
    "Branch it belongs to; empty = shared by all branches."
    branchid: ID

    "ISO date"

    updatedAt: String
    id: ID!
    productgroupcode: String!
    productgroupname: String!
    status: Boolean!
    admin: Admin
  }

  input ProductGroupInput {
    branchid: ID

    "Set by offline sync so a retried save returns the same document."

    clientRequestId: String
    productgroupname: String!
    status: Boolean!
    admin: ID
  }

  type ProductGroupPage {
    items: [ProductGroup!]!
    total: Int!
  }

  type Query {
    getProductGroups(adminId: ID): [ProductGroup!]!
    getProductGroupsPage(adminId: ID, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!]): ProductGroupPage!
    getDeletedProductGroups(adminId: ID): [ProductGroup!]!
    getProductGroupById(id: ID!, adminId: ID): ProductGroup
  }

  type Mutation {
    addProductGroup(input: ProductGroupInput!): ProductGroup!
    editProductGroup(id: ID!, input: ProductGroupInput!, expectedUpdatedAt: String): ProductGroup!
    deleteProductGroup(id: ID!, expectedUpdatedAt: String): Boolean!
    resetProductGroup(id: ID!): Boolean!
  }
`;
