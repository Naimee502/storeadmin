import { gql } from '@apollo/client';

// Products a staff member gave a store to try; the server shows a staff login only its own.
export const GET_MY_PROMOTIONS = gql`
  query GetMyPromotions {
    getPromotionsPage(page: 1, pageSize: 50) {
      items {
        id billnumber promotiondate storename totalamount
        partyid { id name }
        items { productid { id name } quantity }
      }
      total
    }
  }
`;

export const GET_PROMOTION_PRODUCTS = gql`
  query GetPromotionProducts($filter: ProductServiceFilterInput) {
    getProductServices(filter: $filter) {
      id
      cansell
      name
      productvariants { id name currentstock unitprices { salesrate } }
    }
  }
`;

export const ADD_PROMOTION = gql`
  mutation AddPromotion($input: PromotionInput!) {
    addPromotion(input: $input) { id billnumber }
  }
`;
