import { gql } from "@apollo/client";
import { PLATFORM_LEAD_FIELDS } from "../../queries/platformlead";

export const ADD_PLATFORM_LEAD = gql`
  mutation AddPlatformLead($input: PlatformLeadInput!) {
    addPlatformLead(input: $input) {
      ${PLATFORM_LEAD_FIELDS}
    }
  }
`;

export const EDIT_PLATFORM_LEAD = gql`
  mutation EditPlatformLead($id: ID!, $input: PlatformLeadInput!) {
    editPlatformLead(id: $id, input: $input) {
      ${PLATFORM_LEAD_FIELDS}
    }
  }
`;

export const DELETE_PLATFORM_LEAD = gql`
  mutation DeletePlatformLead($id: ID!) {
    deletePlatformLead(id: $id)
  }
`;

export const RESET_PLATFORM_LEAD = gql`
  mutation ResetPlatformLead($id: ID!) {
    resetPlatformLead(id: $id)
  }
`;

export const IMPORT_PLATFORM_LEADS = gql`
  mutation ImportPlatformLeads($rows: [PlatformLeadInput!]!, $dryRun: Boolean, $skipExisting: Boolean) {
    importPlatformLeads(rows: $rows, dryRun: $dryRun, skipExisting: $skipExisting) {
      total
      created
      updated
      skipped
      errors { row column value message }
    }
  }
`;

export const FIND_PLATFORM_LEADS = gql`
  mutation FindPlatformLeads($product: String!, $city: String!, $country: String) {
    findPlatformLeads(product: $product, city: $city, country: $country) {
      company
      name
      mobile
      email
      city
      state
      country
      grade
      about
      url
      website
      exists
    }
  }
`;
