import { gql } from "@apollo/client";

const FIELDS = `
  id billnumber promotiondate storename totalamount deductstock reducetarget notes status createdby_name branchid
  staffid { id name }
  partyid { id name mobile city }
  items { id productid { id name } variantid variantname quantity rate amount }
`;

export const GET_PROMOTIONS_PAGE = gql`
  query GetPromotionsPage($filter: PromotionFilterInput, $page: Int, $pageSize: Int, $search: String, $columnFilters: [ColumnFilter!], $deleted: Boolean) {
    getPromotionsPage(filter: $filter, page: $page, pageSize: $pageSize, search: $search, columnFilters: $columnFilters, deleted: $deleted) {
      items { ${FIELDS} }
      total
    }
  }
`;

export const GET_PROMOTION_BY_ID = gql`
  query GetPromotionById($id: ID!) {
    getPromotionById(id: $id) { ${FIELDS} }
  }
`;

export const ADD_PROMOTION = gql`
  mutation AddPromotion($input: PromotionInput!) {
    addPromotion(input: $input) { id billnumber }
  }
`;

export const EDIT_PROMOTION = gql`
  mutation EditPromotion($id: ID!, $input: PromotionInput!) {
    editPromotion(id: $id, input: $input) { id billnumber }
  }
`;

export const DELETE_PROMOTION = gql`
  mutation DeletePromotion($id: ID!) {
    deletePromotion(id: $id)
  }
`;

export const RESET_PROMOTION = gql`
  mutation ResetPromotion($id: ID!) {
    resetPromotion(id: $id)
  }
`;

// Picker: items with their variants, stock here and sale rate.
export const GET_PROMOTION_PRODUCTS = gql`
  query GetPromotionProducts($filter: ProductServiceFilterInput) {
    getProductServices(filter: $filter) {
      id
      name
      productvariants { id name currentstock unitprices { salesrate } }
    }
  }
`;
