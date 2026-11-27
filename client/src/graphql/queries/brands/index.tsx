import { gql } from '@apollo/client';

export const GET_BRANDS = gql`
  query GetBrands($adminId: ID) {
    getBrands(adminId: $adminId) {
      id
      brandcode
      brandname
      status
      branchid
      admin {
        id
        name
        email
      }
    }
  }
`;

// Brands list page: grid + inline-form fields; shares the cache with GET_BRANDS.
export const GET_BRANDS_LIST = gql`
  query GetBrandsList($adminId: ID) {
    getBrands(adminId: $adminId) {
      id
      brandcode
      brandname
      status
      branchid
    }
  }
`;

export const GET_DELETED_BRANDS = gql`
  query GetDeletedBrands($adminId: ID) {
    getDeletedBrands(adminId: $adminId) {
      id
      brandcode
      brandname
      status
      branchid
      admin {
        id
        name
        email
      }
    }
  }
`;

export const GET_BRAND_BY_ID = gql`
  query GetBrandById($id: ID!, $adminId: ID) {
    getBrandById(id: $id, adminId: $adminId) {
      id
      brandcode
      brandname
      status
      branchid
      admin {
        id
        name
        email
      }
    }
  }
`;

// Brands list page: one server page with search and column filters.
export const GET_BRANDS_PAGE = gql`
  query GetBrandsPage(
    $adminId: ID
    $page: Int
    $pageSize: Int
    $search: String
    $columnFilters: [ColumnFilter!]
  ) {
    getBrandsPage(adminId: $adminId, page: $page, pageSize: $pageSize, search: $search, columnFilters: $columnFilters) {
      total
      items {
        id
        brandcode
        brandname
        status
        branchid
      }
    }
  }
`;
