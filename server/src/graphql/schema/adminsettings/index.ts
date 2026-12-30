import { gql } from "apollo-server-express";

export const adminSettingsTypeDefs = gql`
  type CustomFieldDef {
    key: String!
    label: String!
    "product or lead"
    entity: String!
    "text, number, select, date"
    type: String!
    options: [String!]
    print: Boolean
    required: Boolean
  }

  input CustomFieldDefInput {
    key: String!
    label: String!
    entity: String!
    type: String!
    options: [String!]
    print: Boolean
    required: Boolean
  }

  type CrmStage {
    key: String!
    label: String!
    kind: String!
  }

  input CrmStageInput {
    key: String!
    label: String!
    kind: String!
  }

  type HeroBannerSlide {
    image: String
    video: String
    title: String
    subtitle: String
    cta: String
    link: String
  }

  input HeroBannerSlideInput {
    image: String
    video: String
    title: String
    subtitle: String
    cta: String
    link: String
  }

  # "Trust bar" stat tile — e.g. { label: "Active retail partners", value: "12,400+" }.
  type BusinessStat {
    label: String
    value: String
  }

  input BusinessStatInput {
    label: String
    value: String
  }

  # A single product+variant pick — used independently by Featured
  # Products, New Arrivals and Deal of the Day, so each Home page
  # section can have its own curated list.
  type ProductPickItem {
    productid: ID!
    unitid: ID
  }

  input ProductPickItemInput {
    productid: ID!
    unitid: ID
  }

  type AdminSettings {
    id: ID!
    adminid: ID!

    autoCreateStockOnSalesInvoice: Boolean!
    autoCreateStockOnPurchaseInvoice: Boolean!
    autoCreateStockOnSalesReturn: Boolean!
    autoCreateStockOnPurchaseReturn: Boolean!

    allowNegativeStock: Boolean!
    restrictQuantityByStock: Boolean!
    preventDuplicateInvoiceNumbers: Boolean!

    defaultGstPercent: Float!
    defaultPaymentType: String!
    defaultTaxOrSupplyType: String!
    defaultBillType: String!

    salesInvoicePrefix: String!
    purchaseInvoicePrefix: String!
    salesReturnPrefix: String!
    purchaseReturnPrefix: String!
    salesOrderPrefix: String!
    purchaseOrderPrefix: String!
    expenseNotePrefix: String!

    enableGst: Boolean!
    displayProductPriceOnWebsite: Boolean!
    displayStockOnWebsite: Boolean!
    hideOutOfStockOnWebsite: Boolean
    encryptInvoicePrices: Boolean!
    doubleDisplayPrice: Boolean!
    deliveryMode: String
    partyManagesDownline: Boolean
    directPartyOrdersOnly: Boolean
    trackPartyStock: Boolean
    promotionDeductStock: Boolean
    salesmanProductLimit: Boolean
    salesmanPhoneOrder: Boolean
    salesmanAllParties: Boolean
    salesmanCityParties: Boolean
    promotionReducesTarget: Boolean
    offlineBilling: Boolean
    requirePartyApproval: Boolean
    enablePaymentDiscountCommission: Boolean
    "Masters and products belong to a branch or are shared by all branches."
    branchWiseMasters: Boolean
    showLastPaymentOnStatement: Boolean
    deleteInvoiceFromInsideOnly: Boolean
    paymentAutoSettlement: String
    paymentAllocationOrder: String
    autoAdjustAdvanceOnInvoice: Boolean
    allowAdminToManageBusinessSettings: Boolean!
    allowAdminToManageModules: Boolean!
    allowAdminToManagePermissions: Boolean!

    # Screen-capture protection. See the model for what each one can
    # actually enforce per platform — "on" does NOT mean the same thing
    # on Android (OS-enforced black screen) as in a browser tab
    # (watermark only; browsers expose no capture-detection API).
    secureScreenApp: Boolean
    secureScreenAdmin: Boolean
    secureScreenWebsite: Boolean

    printShowCompanyHeader: Boolean
    printShowCompanyNameInSignature: Boolean
    printShowTermsAndConditions: Boolean
    printTermsAndConditions: String
    printShowPartyBalance: Boolean
    # Party Profile (app + website): show the device's live location under the address.
    showPartyLiveLocation: Boolean
    printShowEwayBillDistance: Boolean
    printShowDeliveryDueDate: Boolean
    printShowGstin: Boolean
    "GST profile for e-Invoice / e-Way Bill."
    gstin: String
    legalName: String
    tradeName: String
    gstAddress: String
    gstCity: String
    gstPincode: String
    gstStateSplit: Boolean
    crmStages: [CrmStage!]
    crmSources: [String!]
    crmLostReasons: [String!]
    productSpecsOn: Boolean
    productExtrasOn: Boolean
    customFieldDefs: [CustomFieldDef!]
    aiEnabled: Boolean
    aiModel: String
    aiMonthlyCap: Int
    aiAgentOn: Boolean
    "Main dashboard: Business Pulse and Today's Briefing."
    dashboardPulseOn: Boolean
    "Main dashboard: Salesman Performance."
    dashboardSalesmenOn: Boolean
    "Main dashboard: Business Assistant chat (needs aiEnabled)."
    dashboardAgentOn: Boolean
    "True when a key is saved; the key itself is never returned."
    aiApiKeySet: Boolean
    quoteTitle: String
    quoteIntro: String
    quoteTerms: String
    quoteFooter: String
    quoteValidityDays: Int
    quoteAccent: String
    quoteShowImages: Boolean
    quoteShowHsn: Boolean
    quoteShowDiscount: Boolean
    quoteShowGst: Boolean
    quoteShowTaxSplit: Boolean
    quoteShowSignature: Boolean
    companyState: String
    printShowHsnColumn: Boolean
    printShowGstColumn: Boolean
    printShowTotalGst: Boolean
    printShowTaxSplit: Boolean
    printShowNotes: Boolean

    supportEmail: String
    supportPhone: String
    supportWhatsapp: String
    privacyPolicyUrl: String
    termsConditionsUrl: String

    # "Get the app" link on the website (Home page + footer prompt).
    appDownloadUrl: String

    # Website storefront — whether checkout offers online payments or
    # Cash on Delivery only, and this admin's public website link.
    websiteCodOnly: Boolean
    websitePaymentMode: String
    storeslug: String
    customDomain: String
    # Own mailbox for OTP mails; the password is never returned.
    smtpHost: String
    smtpPort: Int
    smtpUser: String
    smtpPassSet: Boolean

    # Website content (rich HTML) shown directly on the clientweb
    # About/Privacy/Terms pages.
    websiteAboutContent: String
    websitePrivacyContent: String
    websiteTermsContent: String

    # Short one-line footer/about tagline describing the business.
    websiteTagline: String

    # Uploaded business logo. Blank = the surface draws its lettered avatar.
    brandLogo: String

    # Primary brand colour (#rrggbb). The website and app each build their own
    # full palette from it. Blank = the built-in green/teal.
    themeBrandColor: String

    # Aspect ratio of the product image box, one per surface — "1:1" | "3:4" |
    # "4:3" | "16:9". Blank = that surface's previous fixed card image height.
    appProductImageRatio: String
    websiteDealProductImageRatio: String
    websiteHomeProductImageRatio: String
    websiteShopProductImageRatio: String
    # Shop page loads more on scroll instead of numbered pages. Off by default.
    websiteShopInfiniteScroll: Boolean

    # Party app Home browses a catalogue (category -> sub-category -> order
    # sheet) instead of showing the storefront. Off by default.
    appCatalogBrowseMode: Boolean
    # App Home/Shop category row auto-scrolls sideways. Off by default.
    appCategoryAutoScroll: Boolean
    appSubCategoryChips: Boolean
    appProductAutoScroll: Boolean
    # Billing-panel login (Admin/Branch/Staff) needs an email OTP. Off by default.
    loginEmailOtp: Boolean
    loginTabs: [String]
    onlineBookingAllowed: Boolean
    loyaltyEarnPer100: Float
    loyaltyPointValue: Float
    loyaltyMinBill: Float
    loyaltyMaxEarn: Float
    loyaltyExpiryDays: Int
    loyaltyMinRedeem: Float
    loyaltyMaxRedeemPercent: Float
    bookingOn: Boolean
    bookingFrom: String
    bookingTo: String
    bookingStepMinutes: Int
    bookingDaysAhead: Int
    geoFenceEnabled: Boolean
    geoFenceRadiusM: Int
    # Staff app: selfie required to Punch In. Off by default.
    attendanceSelfieRequired: Boolean
    # Salesman app: extra discount on the whole order from the cart. Off by default.
    salesmanOrderDiscountEnabled: Boolean
    salesmanPriceListDiscount: Boolean
    salesmanLeaderboardEnabled: Boolean
    # Party login on the app + website needs an email OTP. Off by default.
    partyLoginEmailOtp: Boolean

    # Auto punch-out for anyone still punched in at this time (IST, "HH:mm").
    autoPunchOutEnabled: Boolean
    autoPunchOutTime: String

    # Social links — footer only shows an icon once a URL is set here.
    socialFacebookUrl: String
    socialInstagramUrl: String
    socialTwitterUrl: String
    socialLinkedinUrl: String

    # Home page product selections — each section independently curated.
    featuredProductItems: [ProductPickItem!]
    newArrivalItems: [ProductPickItem!]

    # Deal of the Day (Home page) — enable/disable, header copy, and the
    # admin's explicit product+variant pick list.
    dealOfDayEnabled: Boolean
    dealOfDayTitle: String
    dealOfDaySubtitle: String
    dealOfDayItems: [ProductPickItem!]

    # Hero banner — admin-managed list of Home page carousel slides.
    heroBannerShowCategoryTiles: Boolean
    heroBannerSlides: [HeroBannerSlide!]

    # Promo tiles between Featured Products and New Arrivals.
    promoBanners: [HeroBannerSlide!]

    # Home page "trust bar" stat tiles.
    businessStats: [BusinessStat!]
    websiteShowTrustBar: Boolean
    websiteShowPromoBanners: Boolean
    websiteShowAppSection: Boolean
    # Download button on the product detail image (website + app). Default on.
    allowProductImageDownload: Boolean
    # Floating WhatsApp chat button (website + app). Default on.
    showWhatsappChat: Boolean

    createdAt: String
    updatedAt: String
  }

  # Minimal, public-safe shape returned to an anonymous website visitor when
  # resolving which admin a storefront link (yourdomain.com/<storeslug>)
  # belongs to. Deliberately doesn't reuse the full AdminSettings/Admin
  # types — clientweb only ever needs these fields to boot the site.
  type StorefrontInfo {
    adminid: ID!
    branchid: ID
    companyName: String!
    address: String
    codOnly: Boolean!
    hideCod: Boolean!
    hidePayment: Boolean!
    displayProductPriceOnWebsite: Boolean!
    displayStockOnWebsite: Boolean!
    "Branch-wise masters and products: the cart is saved as one order per branch."
    branchWiseMasters: Boolean

    # Whether the storefront must cap cart quantity at the stock on hand.
    # Exposed here so wiring the website up later is a client-only change.
    restrictQuantityByStock: Boolean!
    "Bulk ordering (order sheet): the cart takes a typed quantity instead of plus / minus."
    appCatalogBrowseMode: Boolean

    # Render every catalogue price at twice the stored rate (display only —
    # cart totals and the placed order still use the real rate).
    doubleDisplayPrice: Boolean!

    # Whether the storefront should render the tiled watermark. Safe to
    # expose publicly — it reveals nothing about the business, and the
    # visitor's browser has to know in order to draw it.
    secureScreenWebsite: Boolean

    supportEmail: String
    supportPhone: String
    supportWhatsapp: String
    appDownloadUrl: String

    websiteAboutContent: String
    websitePrivacyContent: String
    websiteTermsContent: String
    websiteTagline: String
    brandLogo: String
    themeBrandColor: String
    websiteDealProductImageRatio: String
    websiteHomeProductImageRatio: String
    websiteShopProductImageRatio: String
    websiteShopInfiniteScroll: Boolean!
    # Category row auto-scrolls (ticker) on the app and the website.
    appCategoryAutoScroll: Boolean
    appProductAutoScroll: Boolean

    socialFacebookUrl: String
    socialInstagramUrl: String
    socialTwitterUrl: String
    socialLinkedinUrl: String

    featuredProductItems: [ProductPickItem!]
    newArrivalItems: [ProductPickItem!]

    dealOfDayEnabled: Boolean
    dealOfDayTitle: String
    dealOfDaySubtitle: String
    dealOfDayItems: [ProductPickItem!]

    heroBannerShowCategoryTiles: Boolean
    heroBannerSlides: [HeroBannerSlide!]
    promoBanners: [HeroBannerSlide!]

    businessStats: [BusinessStat!]
    websiteShowTrustBar: Boolean
    websiteShowPromoBanners: Boolean
    websiteShowAppSection: Boolean
    # Download button on the product detail image (website + app). Default on.
    allowProductImageDownload: Boolean
    # Floating WhatsApp chat button (website + app). Default on.
    showWhatsappChat: Boolean
  }

  # Partial input — only sends fields that changed. Server merges over the
  # existing document so toggling one switch doesn't reset the rest.
  input AdminSettingsInput {
    autoCreateStockOnSalesInvoice: Boolean
    autoCreateStockOnPurchaseInvoice: Boolean
    autoCreateStockOnSalesReturn: Boolean
    autoCreateStockOnPurchaseReturn: Boolean

    allowNegativeStock: Boolean
    restrictQuantityByStock: Boolean
    preventDuplicateInvoiceNumbers: Boolean

    defaultGstPercent: Float
    defaultPaymentType: String
    defaultTaxOrSupplyType: String
    defaultBillType: String

    salesInvoicePrefix: String
    purchaseInvoicePrefix: String
    salesReturnPrefix: String
    purchaseReturnPrefix: String
    salesOrderPrefix: String
    purchaseOrderPrefix: String
    expenseNotePrefix: String

    enableGst: Boolean
    displayProductPriceOnWebsite: Boolean
    displayStockOnWebsite: Boolean
    hideOutOfStockOnWebsite: Boolean
    encryptInvoicePrices: Boolean
    doubleDisplayPrice: Boolean
    deliveryMode: String
    partyManagesDownline: Boolean
    directPartyOrdersOnly: Boolean
    trackPartyStock: Boolean
    promotionDeductStock: Boolean
    salesmanProductLimit: Boolean
    salesmanPhoneOrder: Boolean
    salesmanAllParties: Boolean
    salesmanCityParties: Boolean
    promotionReducesTarget: Boolean
    offlineBilling: Boolean
    requirePartyApproval: Boolean
    enablePaymentDiscountCommission: Boolean
    "Masters and products belong to a branch or are shared by all branches."
    branchWiseMasters: Boolean
    showLastPaymentOnStatement: Boolean
    deleteInvoiceFromInsideOnly: Boolean
    paymentAutoSettlement: String
    paymentAllocationOrder: String
    autoAdjustAdvanceOnInvoice: Boolean
    allowAdminToManageBusinessSettings: Boolean
    allowAdminToManageModules: Boolean
    allowAdminToManagePermissions: Boolean

    secureScreenApp: Boolean
    secureScreenAdmin: Boolean
    secureScreenWebsite: Boolean

    printShowCompanyHeader: Boolean
    printShowCompanyNameInSignature: Boolean
    printShowTermsAndConditions: Boolean
    printTermsAndConditions: String
    printShowPartyBalance: Boolean
    # Party Profile (app + website): show the device's live location under the address.
    showPartyLiveLocation: Boolean
    printShowEwayBillDistance: Boolean
    printShowDeliveryDueDate: Boolean
    printShowGstin: Boolean
    "GST profile for e-Invoice / e-Way Bill."
    gstin: String
    legalName: String
    tradeName: String
    gstAddress: String
    gstCity: String
    gstPincode: String
    gstStateSplit: Boolean
    crmStages: [CrmStageInput!]
    crmSources: [String!]
    crmLostReasons: [String!]
    productSpecsOn: Boolean
    productExtrasOn: Boolean
    customFieldDefs: [CustomFieldDefInput!]
    aiEnabled: Boolean
    aiModel: String
    aiMonthlyCap: Int
    aiAgentOn: Boolean
    dashboardPulseOn: Boolean
    dashboardSalesmenOn: Boolean
    dashboardAgentOn: Boolean
    "Blank keeps the saved key; the word clear removes it."
    aiApiKey: String
    quoteTitle: String
    quoteIntro: String
    quoteTerms: String
    quoteFooter: String
    quoteValidityDays: Int
    quoteAccent: String
    quoteShowImages: Boolean
    quoteShowHsn: Boolean
    quoteShowDiscount: Boolean
    quoteShowGst: Boolean
    quoteShowTaxSplit: Boolean
    quoteShowSignature: Boolean
    companyState: String
    printShowHsnColumn: Boolean
    printShowGstColumn: Boolean
    printShowTotalGst: Boolean
    printShowTaxSplit: Boolean
    printShowNotes: Boolean

    supportEmail: String
    supportPhone: String
    supportWhatsapp: String
    privacyPolicyUrl: String
    termsConditionsUrl: String
    appDownloadUrl: String

    websiteCodOnly: Boolean
    websitePaymentMode: String
    storeslug: String
    customDomain: String
    # Own mailbox for OTP mails. smtpPass: blank = keep the saved one.
    smtpHost: String
    smtpPort: Int
    smtpUser: String
    smtpPass: String
    # Read-only flag echoed back by panels that save the whole settings object; ignored.
    smtpPassSet: Boolean

    websiteAboutContent: String
    websitePrivacyContent: String
    websiteTermsContent: String
    websiteTagline: String
    brandLogo: String
    themeBrandColor: String
    appProductImageRatio: String
    websiteDealProductImageRatio: String
    websiteHomeProductImageRatio: String
    websiteShopProductImageRatio: String
    websiteShopInfiniteScroll: Boolean
    appCatalogBrowseMode: Boolean
    appCategoryAutoScroll: Boolean
    appSubCategoryChips: Boolean
    appProductAutoScroll: Boolean
    loginEmailOtp: Boolean
    loginTabs: [String]
    onlineBookingAllowed: Boolean
    loyaltyEarnPer100: Float
    loyaltyPointValue: Float
    loyaltyMinBill: Float
    loyaltyMaxEarn: Float
    loyaltyExpiryDays: Int
    loyaltyMinRedeem: Float
    loyaltyMaxRedeemPercent: Float
    bookingOn: Boolean
    bookingFrom: String
    bookingTo: String
    bookingStepMinutes: Int
    bookingDaysAhead: Int
    geoFenceEnabled: Boolean
    geoFenceRadiusM: Int
    # Staff app: selfie required to Punch In. Off by default.
    attendanceSelfieRequired: Boolean
    # Salesman app: extra discount on the whole order from the cart. Off by default.
    salesmanOrderDiscountEnabled: Boolean
    salesmanPriceListDiscount: Boolean
    salesmanLeaderboardEnabled: Boolean
    partyLoginEmailOtp: Boolean
    autoPunchOutEnabled: Boolean
    autoPunchOutTime: String

    socialFacebookUrl: String
    socialInstagramUrl: String
    socialTwitterUrl: String
    socialLinkedinUrl: String

    featuredProductItems: [ProductPickItemInput!]
    newArrivalItems: [ProductPickItemInput!]

    dealOfDayEnabled: Boolean
    dealOfDayTitle: String
    dealOfDaySubtitle: String
    dealOfDayItems: [ProductPickItemInput!]

    heroBannerShowCategoryTiles: Boolean
    heroBannerSlides: [HeroBannerSlideInput!]
    promoBanners: [HeroBannerSlideInput!]

    businessStats: [BusinessStatInput!]
    websiteShowTrustBar: Boolean
    websiteShowPromoBanners: Boolean
    websiteShowAppSection: Boolean
    # Download button on the product detail image (website + app). Default on.
    allowProductImageDownload: Boolean
    # Floating WhatsApp chat button (website + app). Default on.
    showWhatsappChat: Boolean
  }

  extend type Query {
    getAdminSettings(adminid: ID!): AdminSettings!
    # Look a storefront up by its /<storeslug> link OR by the business's own
    # domain (dkmarketing.com). Pass one of the two.
    getStorefrontByStoreSlug(storeslug: String, domain: String): StorefrontInfo
  }

  extend type Mutation {
    updateAdminSettings(adminid: ID!, input: AdminSettingsInput!): AdminSettings!
    # Test mail through the business's saved SMTP mailbox; returns a message.
    testBusinessSmtp(adminid: ID!, to: String!): String!
  }
`;
