import { gql } from 'apollo-server-express';

export const sizeTypeDefs = gql`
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

  type Size {
    "Branch it belongs to; empty = shared by all branches."
    branchid: ID

    "ISO date"

    updatedAt: String
    id: ID!
    sizecode: String!
    sizename: String!
    status: Boolean!
    admin: Admin
  }

  input SizeInput {
    branchid: ID

    "Set by offline sync so a retried save returns the same document."

    clientRequestId: String
    sizename: String!
    status: Boolean!
    admin: ID
  }

  type SizePage {
    items: [Size!]!
    total: Int!
  }

  type Query {
    getSizes(adminId: ID): [Size!]!
    getSizesPage(adminId: ID, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!]): SizePage!
    getDeletedSizes(adminId: ID): [Size!]!
    getSizeById(id: ID!, adminId: ID): Size
  }

  type Mutation {
    addSize(input: SizeInput!): Size!
    editSize(id: ID!, input: SizeInput!, expectedUpdatedAt: String): Size!
    deleteSize(id: ID!, expectedUpdatedAt: String): Boolean!
    resetSize(id: ID!): Boolean!
  }
`;
