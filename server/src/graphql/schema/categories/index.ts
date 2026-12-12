import { gql } from 'apollo-server-express';

export const categoryTypeDefs = gql`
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

  "A spec field a category asks every product in it to fill in."
  type SpecDef {
    key: String!
    label: String!
    "text, number, select, date"
    type: String!
    options: [String!]
    print: Boolean
    required: Boolean
  }

  input SpecDefInput {
    key: String!
    label: String!
    type: String!
    options: [String!]
    print: Boolean
    required: Boolean
  }

  type Category {
    "Branch it belongs to; empty = shared by all branches."
    branchid: ID

    "ISO date"

    updatedAt: String
    id: ID!
    categorycode: String!
    categoryname: String!
    image: String
    "Banner picture shown when the category is opened on the app / website."
    banner: String
    "Short video (e.g. installation) shown when the category is opened."
    video: String
    "YouTube or direct MP4 link; plays when no video is uploaded."
    videourl: String
    status: Boolean!
    sortorder: Int
    specdefs: [SpecDef!]
    admin: Admin
  }

  input CategoryInput {
    branchid: ID

    "Set by offline sync so a retried save returns the same document."

    clientRequestId: String
    categoryname: String!
    image: String
    banner: String
    video: String
    videourl: String
    status: Boolean!
    specdefs: [SpecDefInput!]
    admin: ID
  }

  type Query {
    getCategories(adminId: ID): [Category!]!
    getCategoryById(id: ID!, adminId: ID): Category
    getDeletedCategories(adminId: ID): [Category!]!
  }

  type Mutation {
    addCategory(input: CategoryInput!): Category!
    editCategory(id: ID!, input: CategoryInput!, expectedUpdatedAt: String): Category!
    deleteCategory(id: ID!, expectedUpdatedAt: String): Boolean!
    resetCategory(id: ID!): Boolean!
    # Saves the storefront order: \`ids\` is every active category of the
    # business, first to last.
    reorderCategories(adminId: ID!, ids: [ID!]!): Boolean!
  }
`;
