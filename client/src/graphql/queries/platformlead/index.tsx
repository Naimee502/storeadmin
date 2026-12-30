import { gql } from "@apollo/client";

export const PLATFORM_LEAD_FIELDS = `
  id
  company
  name
  mobile
  email
  city
  state
  country
  website
  businesstype
  source
  stage
  nextfollowupAt
  lastcontactAt
  notes
  lostreason
  adminid
  createdAt
`;

// Sales leads for this software; needs the platform key.
export const GET_PLATFORM_LEADS = gql`
  query GetPlatformLeads($deleted: Boolean) {
    getPlatformLeads(deleted: $deleted) {
      ${PLATFORM_LEAD_FIELDS}
    }
  }
`;
