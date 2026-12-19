import { gql } from "apollo-server-express";

export const platformLeadTypeDefs = gql`
  "A sales lead for this software (platform owner only)."
  type PlatformLead {
    id: ID!
    company: String
    name: String!
    mobile: String
    email: String
    city: String
    state: String
    businesstype: String
    source: String
    "new, contacted, demo, trial, won, lost"
    stage: String!
    nextfollowupAt: String
    lastcontactAt: String
    notes: String
    lostreason: String
    adminid: ID
    status: Boolean!
    createdAt: String
    updatedAt: String
  }

  input PlatformLeadInput {
    company: String
    name: String
    mobile: String
    email: String
    city: String
    state: String
    businesstype: String
    source: String
    stage: String
    "YYYY-MM-DD or ISO; blank clears it."
    nextfollowupAt: String
    notes: String
    lostreason: String
    adminid: ID
  }

  type PlatformLeadImportError {
    "1-based row in the file (row 1 is the header)."
    row: Int!
    column: String
    value: String
    message: String!
  }

  type PlatformLeadImportResult {
    total: Int!
    created: Int!
    updated: Int!
    skipped: Int!
    errors: [PlatformLeadImportError!]!
  }

  extend type Query {
    "Deleted ones when deleted is true."
    getPlatformLeads(deleted: Boolean): [PlatformLead!]!
  }

  extend type Mutation {
    addPlatformLead(input: PlatformLeadInput!): PlatformLead!
    editPlatformLead(id: ID!, input: PlatformLeadInput!): PlatformLead!
    deletePlatformLead(id: ID!): Boolean!
    resetPlatformLead(id: ID!): Boolean!
    "Rows from the import file; an existing lead (same mobile, else same email) is updated. dryRun only checks."
    importPlatformLeads(rows: [PlatformLeadInput!]!, dryRun: Boolean): PlatformLeadImportResult!
  }
`;
