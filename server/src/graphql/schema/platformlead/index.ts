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
    country: String
    "Own site, or the page the lead was found on."
    website: String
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
    country: String
    "Own site, or the page the lead was found on."
    website: String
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

  "A company AI found on the web; not saved yet."
  type FoundPlatformLead {
    company: String!
    name: String!
    mobile: String
    email: String
    city: String
    state: String
    country: String
    "A7, B5, C2: points from the lead plan."
    grade: String!
    about: String
    "The page it was found on."
    url: String!
    "The company's own site, when known."
    website: String
    "Already in Leads."
    exists: Boolean!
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
    "Rows from the import file; an existing lead (same mobile, else same email, else same company when either has no contact) is updated, or left alone when skipExisting is true. dryRun only checks."
    importPlatformLeads(rows: [PlatformLeadInput!]!, dryRun: Boolean, skipExisting: Boolean): PlatformLeadImportResult!
    "Searches the web for companies; saves nothing. City may be blank when a country is given; no country means India."
    findPlatformLeads(product: String!, city: String!, country: String): [FoundPlatformLead!]!
  }
`;
