import { gql } from '@apollo/client';

// Category images are NOT available through GET_PRODUCTS: the server populates
// a product's categoryid with `select: "id categoryname"` only (see
// server/src/graphql/resolvers/products/index.ts). Rather than depend on a
// server change, the screens that need images fetch the categories directly
// and join them to the products by id on the client.
export const GET_CATEGORIES = gql`
  query GetCategories($adminId: ID!) {
    getCategories(adminId: $adminId) {
      id
      categoryname
      image
      banner
      video
      videourl
      status
    }
  }
`;

// Sub-categories for the catalogue browse mode (Business Settings → "App Home
// browses a catalogue"). `image` is optional, same as a category's: a tile with
// one shows it through AppImage at IMG.thumb (the same sized, disk-cached path
// the category tiles use); a tile without one shows the placeholder icon.
export const GET_SUBCATEGORIES = gql`
  query GetSubCategories($adminId: ID!, $categoryId: ID) {
    getSubCategories(adminId: $adminId, categoryId: $categoryId) {
      id
      subcategoryname
      image
      status
      category { id }
    }
  }
`;

// Items for sale per category (raw material and other not-for-sale items left out by the server).
export const GET_STORE_CATEGORY_COUNTS = gql`
  query GetStoreCategoryCounts($adminid: ID) {
    getStoreCategoryCounts(adminid: $adminid) {
      categoryid
      count
    }
  }
`;
