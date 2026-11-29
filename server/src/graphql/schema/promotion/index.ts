import { gql } from "apollo-server-express";

export const promotionTypeDefs = gql`
  type PromotionParty {
    id: ID!
    name: String
    mobile: String
    city: String
  }

  type PromotionItem {
    id: ID
    productid: ProductRef
    variantid: ID
    variantname: String
    quantity: Float!
    rate: Float
    amount: Float
  }

  type ProductRef {
    id: ID!
    name: String
  }

  "Products a staff member gives a store to try (promotion / sampling)."
  type Promotion {
    id: ID!
    adminid: ID!
    branchid: ID!
    billnumber: String
    promotiondate: String!
    staffid: StaffAccount
    partyid: PromotionParty
    storename: String
    items: [PromotionItem!]!
    totalamount: Float
    "Stock was taken out when saved (Settings at that time)."
    deductstock: Boolean
    "Value counts against the staff member's monthly target (Settings at that time)."
    reducetarget: Boolean
    notes: String
    createdby_name: String
    createdby_type: String
    status: Boolean
    createdAt: String
    updatedAt: String
  }

  type PromotionPage {
    items: [Promotion!]!
    total: Int!
  }

  input PromotionItemInput {
    productid: ID!
    variantid: ID
    quantity: Float!
    rate: Float
  }

  input PromotionInput {
    adminid: ID
    branchid: ID
    promotiondate: String
    "Staff member; a staff login always saves its own."
    staffid: ID
    partyid: ID
    storename: String
    items: [PromotionItemInput!]
    notes: String
    createdby_name: String
    clientRequestId: String
  }

  input PromotionFilterInput {
    adminid: ID
    branchid: ID
    staffid: ID
    partyid: ID
    dateFrom: String
    dateTo: String
  }

  extend type Query {
    getPromotionsPage(filter: PromotionFilterInput, page: Int, pageSize: Int, search: String, columnFilters: [ColumnFilter!], deleted: Boolean): PromotionPage!
    getPromotionById(id: ID!): Promotion
  }

  extend type Mutation {
    addPromotion(input: PromotionInput!): Promotion!
    editPromotion(id: ID!, input: PromotionInput!): Promotion!
    deletePromotion(id: ID!): Boolean!
    resetPromotion(id: ID!): Boolean!
  }
`;
