// AdminSettings
//
// One document per admin. Holds the org-wide flags that used to live as
// per-invoice / per-module toggles. The Sales Invoice and Purchase Invoice
// resolvers consult this on save so users no longer have to remember to
// flip "auto-create ledger / stock" on every voucher.
//
// `getOrCreateForAdmin(adminid)` is the canonical accessor — it lazy-creates
// the row with sane defaults the first time an admin reads it, so existing
// admins on legacy data don't blow up.

import mongoose from "mongoose";

// Every product-image-ratio field below is a "w:h" string ("1:1", "3:4",
// "16:9", ...) or "" for "not picked, keep the previous fixed height".
// Validated by shape rather than a fixed list on purpose: the admin panel
// owns the menu of ratios, so adding one there never needs a server change.
const PRODUCT_IMAGE_RATIO_RULE = {
  type: String,
  default: "",
  match: [/^(\d{1,2}:\d{1,2})?$/, 'Ratio must look like "3:4"'],
};

const adminSettingsSchema = new mongoose.Schema(
  {
    adminid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      unique: true,
      index: true,
    },

    /* ============================================================
       AUTO-POSTING FLAGS — invoices/vouchers consult these instead
       of asking the user "autocreate yes/no?" on every save.
       ============================================================ */
    autoCreateStockOnSalesInvoice: { type: Boolean, default: true },
    autoCreateStockOnPurchaseInvoice: { type: Boolean, default: true },
    // Stock movement on returns is its own switch, exactly like the invoice
    // side. It used to ride on the ledger flag, so switching journals off also
    // stopped returned goods from coming back on the shelf.
    autoCreateStockOnSalesReturn: { type: Boolean, default: true },
    autoCreateStockOnPurchaseReturn: { type: Boolean, default: true },

    /* ============================================================
       INVENTORY POLICIES
       ============================================================ */
    allowNegativeStock: { type: Boolean, default: false },
    // Storefront quantity cap. On (the default, and what the website has
    // always done in practice): a customer cannot put more of a product in
    // the cart than there is stock on hand. Off: they may order past it and
    // the shortfall is sorted out at fulfilment.
    //
    // NOTE: nothing reads this yet -- the storefronts are wired up
    // separately. The agreed cap rule for whoever does that: compare
    // qty x unitqty against the product's stock (a "12 x Piece" line eats
    // 12), and pool one product's stock across every cart line using it.
    restrictQuantityByStock: { type: Boolean, default: true },
    preventDuplicateInvoiceNumbers: { type: Boolean, default: true },

    /* ============================================================
       DEFAULTS used by add-form pre-populate logic
       ============================================================ */
    defaultGstPercent: { type: Number, default: 0 },
    defaultPaymentType: {
      type: String,
      enum: ["cash", "bank", "credit", "upi", "card", "cheque"],
      default: "cash",
    },
    defaultTaxOrSupplyType: { type: String, default: "exclusive" },
    defaultBillType: { type: String, default: "tax" },

    /* ============================================================
       INVOICE NUMBER PREFIXES (Tally-style series control)
       ============================================================ */
    salesInvoicePrefix: { type: String, default: "INV-" },
    purchaseInvoicePrefix: { type: String, default: "PINV-" },
    salesReturnPrefix: { type: String, default: "CN-" },
    purchaseReturnPrefix: { type: String, default: "DN-" },
    salesOrderPrefix: { type: String, default: "SO-" },
    purchaseOrderPrefix: { type: String, default: "PO-" },
    expenseNotePrefix: { type: String, default: "#EXP" },

    /* ============================================================
       FEATURE TOGGLES — switch off whole subsystems for SMB admins
       who only want order-taking, not full accounting.
       ============================================================ */
    enableGst: { type: Boolean, default: true },

    // New Features
    displayProductPriceOnWebsite: { type: Boolean, default: true },
    // Whether product stock ("In stock (N)", "Only X left", "Out of
    // stock") is shown on the app/website — same idea as the price flag
    // above, gating the visible text only. The underlying stock number
    // still blocks ordering past what's on hand regardless of this flag.
    displayStockOnWebsite: { type: Boolean, default: true },
    // App / website shoppers do not see items with no stock; admin and POS still do.
    hideOutOfStockOnWebsite: { type: Boolean, default: false },
    encryptInvoicePrices: { type: Boolean, default: false },
    // Show every catalogue price on the app/website at twice the stored
    // rate. Display-only vanity markup for admins who quote a padded
    // "list price" up front and settle at the real one: sales rate, offer
    // price and MRP are all rendered x2 on Home, Shop/Catalog and Product
    // Detail. Nothing downstream is touched — cart lines, cart totals,
    // checkout and the placed order all use the real stored rate, so the
    // invoice and the accounts stay correct.
    doubleDisplayPrice: { type: Boolean, default: false },
    companyState: { type: String, default: "gujarat" }, // For IGST vs CGST/SGST detection
    // GST profile used by e-Invoice / e-Way Bill (seller details). No defaults: blank until filled.
    gstin: { type: String },
    legalName: { type: String },
    tradeName: { type: String },
    gstAddress: { type: String },
    gstCity: { type: String },
    gstPincode: { type: String },
    // Opt-in (no default, old admins unchanged): IGST for inter-state purchases and the tax split in forms.
    gstStateSplit: { type: Boolean },
    // CRM lists; unset means the built-in defaults (no array default, old documents stay as they are).
    crmStages: { type: [{ _id: false, key: String, label: String, kind: String }], default: undefined },
    crmSources: { type: [String], default: undefined },
    crmLostReasons: { type: [String], default: undefined },
    // Custom fields per entity (product, lead): key, label, type, options, shown on quotation print.
    // Category spec templates on products; off keeps the forms as they were.
    productSpecsOn: { type: Boolean },
    // MOQ, alternates, spare fitment, warranty and documents on products.
    productExtrasOn: { type: Boolean },
    customFieldDefs: {
      type: [{ _id: false, key: String, label: String, entity: String, type: { type: String }, options: [String], print: Boolean, required: Boolean }],
      default: undefined,
    },
    // Quotation format (Business Settings → Quotation Format). Unset = built-in layout.
    quoteTitle: { type: String },
    quoteIntro: { type: String },
    quoteTerms: { type: String },
    quoteFooter: { type: String },
    quoteValidityDays: { type: Number },
    quoteAccent: { type: String },
    quoteShowImages: { type: Boolean },
    quoteShowHsn: { type: Boolean },
    quoteShowDiscount: { type: Boolean },
    quoteShowGst: { type: Boolean },
    quoteShowTaxSplit: { type: Boolean },
    quoteShowSignature: { type: Boolean },

    // AI (Business Settings -> AI Assistant). Off unless switched on; the key is
    // encrypted and never read back. Blank key = the platform key, when there is one.
    aiEnabled: { type: Boolean },
    aiApiKey: { type: String },
    aiModel: { type: String },
    // AI actions this business may run in a month.
    aiMonthlyCap: { type: Number },
    // The agent may prepare work (drafts, follow-ups); sending stays a person's tap.
    aiAgentOn: { type: Boolean },
    // Main dashboard extras, off until switched on (no default, so old businesses stay off).
    dashboardPulseOn: { type: Boolean },
    dashboardSalesmenOn: { type: Boolean },
    dashboardAgentOn: { type: Boolean },

    /* ============================================================
       WEBSITE STOREFRONT — controls for the customer-facing website.
       ============================================================ */
    // When true, clientweb's checkout only offers Cash on Delivery — UPI,
    // Card, Net Banking and Party/Business-account billing are hidden.
    websiteCodOnly: { type: Boolean, default: false },
    // Which payment options the website checkout shows. Supersedes
    // websiteCodOnly (still written alongside for older readers):
    //   "all"      → every method
    //   "cod_only" → only Cash on Delivery
    //   "hide_cod" → every method except Cash on Delivery
    //   "none"     → no payment section at all; the order is saved as cash,
    //                same as an order placed from the party app's cart
    // Unset on rows predating it — then websiteCodOnly decides.
    websitePaymentMode: { type: String, enum: ["all", "cod_only", "hide_cod", "none"] },

    // Human-picked, URL-friendly handle for this admin's public website —
    // e.g. "rudra" → yourdomain.com/rudra. Distinct from `admincode`
    // (#ADM0001, auto-generated, used by clientapp's one-time device
    // setup) — this one is editable by the admin and meant to be shared
    // with customers, so it needs to be short and memorable, not a code.
    // Resolved by the public getStorefrontByStoreSlug query below, with no
    // login/mobile check — browsing a storefront is not sensitive like the
    // app's staff/party data access is.
    storeslug: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9-]*$/, "Only lowercase letters, numbers and hyphens allowed"],
    },

    // Business's own domain for the customer website, e.g. "dkmarketing.com"
    // (stored normalised: lowercase, no protocol/path/"www."). When a visitor
    // opens that domain, clientweb looks the store up by it instead of by the
    // /<storeslug> path. Unset = only the storeslug link works. One domain can
    // belong to one business only. See utils/customdomain.
    customDomain: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
    },

    // Business's own mailbox for outgoing OTP mails (Business Settings ->
    // Email (SMTP)), e.g. veer@dkmarketing.co.in on smtp.hostinger.com:465.
    // All three + the password set = this business's OTP mails go from it;
    // otherwise the platform mailbox from .env is used. The password is kept
    // encrypted (utils/secret) and is never sent back to the panel.
    smtpHost: { type: String, trim: true, lowercase: true, default: "" },
    smtpPort: { type: Number, default: 465 },
    smtpUser: { type: String, trim: true, lowercase: true, default: "" },
    smtpPassEnc: { type: String, default: "" },

    /* ============================================================
       INVOICE PRINT LAYOUT — lets an admin switch off parts of the
       printed Sales/Purchase Invoice header & footer, and customise the
       Terms & Conditions text shown on it.
       ============================================================ */
    printShowCompanyHeader: { type: Boolean, default: true }, // Company name/address/city/mobile block
    printShowCompanyNameInSignature: { type: Boolean, default: true }, // "For, <Company>" in the signature block
    printShowTermsAndConditions: { type: Boolean, default: true }, // Whether the T&C block prints at all
    printTermsAndConditions: {
      type: String,
      default:
        '1. Goods once sold will not be taken back.\n' +
        '2. Interest @18% p.a. will be charged if payment is not made within due date.\n' +
        '3. Our risk and responsibility ceases as soon as the goods leave our premises.\n' +
        '4. "Subject to RAJKOT Jurisdiction only. E.&.O.E"',
    },
    // Party's Previous Balance / Current Balance rows below Grand Total on
    // the printed Sales Invoice (like a running-account statement). New,
    // opt-in feature — off by default so existing invoices don't change.
    printShowPartyBalance: { type: Boolean, default: false },
    printShowEwayBillDistance: { type: Boolean, default: true },
    printShowDeliveryDueDate: { type: Boolean, default: true },
    printShowGstin: { type: Boolean, default: true },
    printShowHsnColumn: { type: Boolean, default: true },
    printShowGstColumn: { type: Boolean, default: true },
    printShowTotalGst: { type: Boolean, default: true },
    printShowTaxSplit: { type: Boolean }, // CGST / SGST / IGST amounts; opt-in
    printShowNotes: { type: Boolean }, // Sales Invoice notes; opt-in, old notes may be internal

    /* ============================================================
       FULFILMENT — who delivers orders for this business.
       "salesman"   → salesman hands over on the route (no delivery boy)
       "deliveryboy"→ end-user/party/website orders go to a delivery boy
       Channel-partner orders taken by a salesman are always salesman-fulfilled.
       ============================================================ */
    deliveryMode: {
      type: String,
      enum: ["salesman", "deliveryboy"],
      default: "salesman",
    },

    /* ============================================================
       CHANNEL DOWNLINE — when true, a channel party (e.g. wholesaler) can
       see/manage the orders & payments of the sub-parties under it
       (assignaccountid chain). Also drives the "Assign parent party" field
       on party add. Default off so existing tenants are unaffected.
       ============================================================ */
    partyManagesDownline: { type: Boolean, default: false },
    // With downline on: the back office (admin / branch / office staff) sees
    // ONLY orders of its direct parties (no parent party — e.g. Super
    // Stockist), not the whole channel below them. Sub-party orders are the
    // parent party's to handle. Off = whole channel, exactly as before.
    directPartyOrdersOnly: { type: Boolean, default: false },
    // With downline on: keep a stock figure per PARTY. A Sales Invoice to a
    // direct party adds to that party's stock (company branch stock goes down
    // as always); an invoice to a sub-party moves stock from its parent party
    // to it and leaves the company's stock alone. Off = no party stock at all.
    trackPartyStock: { type: Boolean, default: false },
    // Promotion: products given to a store to try take stock out / count against the staff target.
    promotionDeductStock: { type: Boolean },
    // Salesman sells only the products assigned on his staff account.
    salesmanProductLimit: { type: Boolean },
    // Salesman can book a phone order from the visit screen without being at the shop.
    salesmanPhoneOrder: { type: Boolean },
    // Every salesman sees all customer parties, not only his own.
    salesmanAllParties: { type: Boolean },
    // With the switch above: only parties in the cities on his staff account, plus his own.
    salesmanCityParties: { type: Boolean },
    promotionReducesTarget: { type: Boolean },
    // No default: existing businesses stay off; new settings rows get true.
    offlineBilling: { type: Boolean },
    // Self-registered customers land as "pending" and cannot sign in — on the
    // app or the website — until an admin approves them from Party Accounts.
    // Off by default: turning it on is a deliberate choice to gate signups.
    requirePartyApproval: { type: Boolean, default: false },

    /* ============================================================
       PAYMENT DISCOUNT / COMMISSION — when true, the Add Payment screen
       lets the user enter a per-invoice Discount and Commission while
       settling a bill. The bill is fully cleared while cash received is
       lower; the difference posts to "Discount Allowed" / "Commission".
       Off by default so existing tenants are unaffected (feature is opt-in).
       ============================================================ */
    enablePaymentDiscountCommission: { type: Boolean, default: false },

    // Masters and products belong to a branch (or are shared); unset = off, as before.
    branchWiseMasters: { type: Boolean },

    /* Party Statement shows when the party last paid (date, amount, ref and
       how many days ago). Off by default — a one-click need for some
       businesses, noise for the rest. */
    showLastPaymentOnStatement: { type: Boolean, default: false },

    /* Sales / Purchase Invoices: delete only from inside the invoice. On →
       the trash icon is hidden on the invoice lists and a Delete button
       appears on the invoice's edit page instead. Off by default, so every
       other business keeps the delete icon on the list as before. */
    deleteInvoiceFromInsideOnly: { type: Boolean, default: false },

    /* ============================================================
       DIRECT / ON-ACCOUNT SETTLEMENT — how a payment entered as a plain
       amount (no invoice ticked) is spread over the party's open bills.
         "off"    → nothing is allocated; the cash sits On Account until
                    somebody adjusts it by hand.
         "ask"    → allocation is proposed and shown for confirmation
                    before saving (default — Tally never allocates silently).
         "always" → allocated on save without a prompt.
       ============================================================ */
    paymentAutoSettlement: { type: String, enum: ["off", "ask", "always"], default: "ask" },
    paymentAllocationOrder: { type: String, enum: ["fifo", "lifo"], default: "fifo" },

    // When a new invoice is raised, apply any advance the party has already
    // paid. Allocation-only: the ledger was credited when the advance arrived.
    autoAdjustAdvanceOnInvoice: { type: Boolean, default: true },

    /* ============================================================
       SAAS GATING — allow/disallow the admin from seeing core tabs
       ============================================================ */
    allowAdminToManageBusinessSettings: { type: Boolean, default: true },
    allowAdminToManageModules: { type: Boolean, default: true },
    allowAdminToManagePermissions: { type: Boolean, default: true },

    /* ============================================================
       SCREEN CAPTURE PROTECTION — stops someone screen-sharing or
       recording the product to give an unauthorised demo.
       Default OFF everywhere, so the owner can still demo it themselves
       by leaving these off (or flipping one off temporarily).

       ⚠️  What each flag can ACTUALLY do differs by platform, and the
       difference matters — do not assume "on" means "safe":

       secureScreenApp
         Android: real. Sets FLAG_SECURE on the activity window, so
         screen share, screen recording AND screenshots all come out
         black. Enforced by the OS; nothing in JS can bypass it.
         iOS: best-effort. There is no FLAG_SECURE. We watch
         UIScreen.isCaptured and cover the app with a black view while a
         recording/mirroring session is live. A still screenshot cannot
         be blocked, only detected after the fact.

       secureScreenAdmin
         In a plain browser tab: NOT enforceable. No browser exposes
         "am I being screen-shared" to the page — the isScreenCaptured
         proposal is still just a proposal, and is planned to be
         allowlisted to financial institutions. So here this flag only
         drives the tiled watermark (who is logged in + when), which
         makes a leaked recording traceable rather than impossible.
         In the Electron desktop build: real. The renderer calls
         setContentProtection(true), which on Windows 10 2004+ removes
         the window from capture entirely.

       secureScreenWebsite
         Customer-facing storefront in a browser — watermark only, same
         browser limitation as above.
       ============================================================ */
    secureScreenApp: { type: Boolean, default: false },
    secureScreenAdmin: { type: Boolean, default: false },
    secureScreenWebsite: { type: Boolean, default: false },

    /* ============================================================
       APP SUPPORT & LEGAL — drives the mobile app's Help & Support
       contact cards and Privacy Policy / Terms & Conditions pages, so
       each business can point these at their own details/pages instead
       of the app's hardcoded placeholders.
       ============================================================ */
    supportEmail: { type: String, default: "" },
    supportPhone: { type: String, default: "" }, // e.g. "+91 98765 43210"
    supportWhatsapp: { type: String, default: "" }, // digits only, e.g. "919876543210"
    privacyPolicyUrl: { type: String, default: "" },
    termsConditionsUrl: { type: String, default: "" },

    // Link for the "Get the app" card on the website (Home page + footer
    // "Order & track on the go" prompt) — e.g. Play Store / App Store link.
    // Blank by default; the card just isn't clickable until this is set.
    appDownloadUrl: { type: String, default: "" },

    /* ============================================================
       WEBSITE CONTENT — the actual About Us / Privacy Policy / Terms
       text shown directly on the clientweb pages (/about, /privacy,
       /terms), instead of only linking out via the URLs above. Fully
       admin-editable, blank by default — nothing static/hardcoded.
       ============================================================ */
    websiteAboutContent: { type: String, default: "" },
    websitePrivacyContent: { type: String, default: "" },
    websiteTermsContent: { type: String, default: "" },

    // Short one-line footer/about tagline describing the business — e.g.
    // "A multi-category marketplace & B2B ordering platform — one storefront
    // for retail shoppers and wholesale/manufacturer party accounts alike."
    // Blank by default; clientweb falls back to a generic sentence when empty.
    websiteTagline: { type: String, default: "" },

    // The business's own logo, uploaded from Settings → General. Shown in the
    // website header, footer and login page, and on the app's login screen
    // once a business has been activated there. Blank = each surface falls
    // back to the lettered avatar it drew before, so nothing looks broken for
    // a business that has not uploaded one.
    brandLogo: { type: String, default: "" },

    // The business's primary brand colour, as a #rrggbb hex.
    //
    // One colour, not a palette: the website and the app each build their own
    // full ramp from it (tints, hover states, gradients, the app's tab bar) so
    // an admin picks once and every surface follows. This replaced a table of
    // hand-written palettes keyed by business code, which meant a new business
    // wanting its own colours needed a code change and a deploy.
    //
    // Blank = the built-in green/teal, exactly as before.
    themeBrandColor: { type: String, default: "" },

    /* ============================================================
       PRODUCT IMAGE RATIO — the shape of the picture box on product
       cards. One value per surface, because these grids were never the
       same size: the app's cards are small and square-ish, the website's
       Deal of the Day strip is a narrow carousel tile, and the Shop grid
       is wider again. A single shared ratio would have squashed one of
       them to fit the others.

       The photo itself still fills its box cropped (cover), so a
       catalogue of differently proportioned uploads stays aligned.
       Blank = the fixed height that surface used before this setting
       existed, so nothing moves for a business that never touches it.
       ============================================================ */
    // App — Home and Shop product cards (one value for both; the phone
    // grid is the same two-column card on either screen).
    appProductImageRatio: { ...PRODUCT_IMAGE_RATIO_RULE },
    // Website — Deal of the Day carousel tiles.
    websiteDealProductImageRatio: { ...PRODUCT_IMAGE_RATIO_RULE },
    // Website — Featured Products and New Arrivals on the Home page. Also
    // the fallback for every other card on the site (related products on a
    // product page, the account page's reorder grid).
    websiteHomeProductImageRatio: { ...PRODUCT_IMAGE_RATIO_RULE },
    // Website — the Shop / All Products grid.
    websiteShopProductImageRatio: { ...PRODUCT_IMAGE_RATIO_RULE },
    // Website — Shop / All Products: load more cards as the shopper scrolls
    // (infinite scroll) instead of numbered pages. Off = the pager.
    websiteShopInfiniteScroll: { type: Boolean, default: false },

    /**
     * Party app Home shows a catalogue to browse rather than a storefront.
     *
     * Off (default): the shopper Home — hero banner, category circles, a grid
     * of product cards with prices and Add buttons.
     *
     * On: Category tiles → sub-categories → an order sheet listing every
     * product with a quantity box, the way a wholesale counter is worked. Some
     * businesses sell hundreds of near-identical parts (sizes of the same
     * nipple, say) where a picture grid is useless and a typed quantity per
     * line is the whole job.
     */
    appCatalogBrowseMode: { type: Boolean, default: false },

    /**
     * App category row (the chips / circles above the product grid on Home
     * and Shop) scrolls itself sideways so customers notice categories that
     * sit off-screen. Off (default): the row only moves when swiped. Only
     * some businesses want the motion, so it is opt-in per business.
     */
    appCategoryAutoScroll: { type: Boolean, default: false },

    // Salesman/staff order screen shows a sub-category chip row under the category row.
    appSubCategoryChips: { type: Boolean },

    /**
     * Party Profile (app + website) shows the device's LIVE location (GPS /
     * browser geolocation, turned into an address) below the saved address.
     * Off (default): no location row and no location prompt.
     */
    showPartyLiveLocation: { type: Boolean, default: false },

    /**
     * Product list scrolls itself slowly (app Home / Shop grid, website Deal of
     * the Day row) so customers see more of the range without touching the
     * screen. Manual scrolling always works; touching pauses it. Opt-in.
     */
    appProductAutoScroll: { type: Boolean, default: false },

    /**
     * Billing panel (web) login needs an email OTP. After the email + password
     * check passes for Admin / Branch / Staff login, an OTP is mailed to that
     * login's email (same SMTP mailbox as the app registration OTP) and the
     * session is only opened once it is entered. Off (default): password
     * alone logs in, as before. The mobile app logins are not affected.
     */
    loginEmailOtp: { type: Boolean, default: false },
    // Tabs on this business's login link (/login?b=code): admin, branch, staff. Unset = all.
    loginTabs: { type: [String], default: undefined },

    /**
     * Geo-fencing for salesmen. On: the salesman app only lists parties
     * within geoFenceRadiusM metres of the salesman's live GPS, and an order /
     * visit can only be recorded from inside that radius — so orders cannot be
     * punched from home. A party with no saved location is still listed but
     * cannot be ordered for until its location is captured at the shop.
     */
    geoFenceEnabled: { type: Boolean, default: false },
    geoFenceRadiusM: { type: Number, default: 200 },

    /**
     * Staff app: a selfie (front camera) is required to Punch In. The photo is
     * stored on the punch (selfieUrl) and shown in the admin attendance log.
     * Only mobile self-punches are checked — back-office / manual entries are not.
     */
    attendanceSelfieRequired: { type: Boolean, default: false },
    // Online booking from the website and app. The platform allows it per business; the owner then
    // turns it on and sets hours (used when a service has none). Unset = off.
    onlineBookingAllowed: { type: Boolean },
    // Clinic: the owner's own doctor profile (a doctor running the clinic alone).
    ownerDoctor: {
      type: new mongoose.Schema({
        name: { type: String },
        specialization: { type: String },
        qualification: { type: String },
        regno: { type: String },
        experience: { type: Number },
        fee: { type: Number },
        about: { type: String },
        photo: { type: String },
        online: { type: Boolean },
      }, { _id: false }),
      default: undefined,
    },
    // Loyalty rules (Loyalty module); blank uses the defaults in utils/loyalty.
    loyaltyEarnPer100: { type: Number },
    loyaltyPointValue: { type: Number },
    loyaltyMinBill: { type: Number },
    loyaltyMaxEarn: { type: Number },
    loyaltyExpiryDays: { type: Number },
    loyaltyMinRedeem: { type: Number },
    loyaltyMaxRedeemPercent: { type: Number },
    bookingOn: { type: Boolean },
    bookingFrom: { type: String },
    bookingTo: { type: String },
    bookingStepMinutes: { type: Number },
    bookingDaysAhead: { type: Number },

    /**
     * Salesman app: the salesman may give an extra discount on the whole order
     * (₹ or %) from the cart — stored as the order's invoicediscount. Off by
     * default; when off the server rejects an app order carrying one.
     */
    salesmanOrderDiscountEnabled: { type: Boolean, default: false },
    // Price-list discount on orders taken by a SALESMAN / staff (app). Off:
    // their orders get the price-list rate with no discount — the discount is
    // only for parties ordering themselves (app / website). On = everyone.
    salesmanPriceListDiscount: { type: Boolean, default: true },

    /** Salesman app "Team Leaderboard": salesmen see each other's monthly target & achievement. */
    salesmanLeaderboardEnabled: { type: Boolean, default: true },

    /**
     * Party (customer) login on the app and the website needs an email OTP.
     * After the mobile number is accepted, a 4-digit OTP is mailed to the
     * party's email and the session opens only once it is entered. Off
     * (default): mobile number alone logs in, as before. Registration keeps
     * its own OTP either way.
     */
    partyLoginEmailOtp: { type: Boolean, default: false },

    /**
     * Auto punch-out. A salesman / delivery boy / staff who forgets to punch
     * out is punched out by the server at this time (IST, "HH:mm") — which also
     * stops their live location tracking, since the app only tracks while a
     * punch is open. The punch is stamped AT this time, not when the job ran,
     * so worked hours stop there. On by default at 22:00.
     */
    autoPunchOutEnabled: { type: Boolean, default: true },
    autoPunchOutTime: { type: String, default: "22:00" },

    /* ============================================================
       SOCIAL LINKS — website footer only shows an icon for a network
       once its URL is filled in here. No dummy/placeholder icons.
       ============================================================ */
    socialFacebookUrl: { type: String, default: "" },
    socialInstagramUrl: { type: String, default: "" },
    socialTwitterUrl: { type: String, default: "" },
    socialLinkedinUrl: { type: String, default: "" },

    /* ============================================================
       HOME PAGE PRODUCT SELECTIONS — Featured Products, New Arrivals
       and Deal of the Day are each independently admin-curated
       (product + optional unit/variant pick list), same idea as a
       normal ecommerce admin panel. Any list left empty falls back to
       a sensible catalog-driven default so the section is never blank.
       ============================================================ */
    featuredProductItems: {
      type: [
        {
          _id: false,
          productid: { type: mongoose.Schema.Types.ObjectId, ref: "ProductService", required: true },
          unitid: { type: mongoose.Schema.Types.ObjectId, ref: "Unit", default: null },
        },
      ],
      default: [],
    },
    newArrivalItems: {
      type: [
        {
          _id: false,
          productid: { type: mongoose.Schema.Types.ObjectId, ref: "ProductService", required: true },
          unitid: { type: mongoose.Schema.Types.ObjectId, ref: "Unit", default: null },
        },
      ],
      default: [],
    },
    dealOfDayEnabled: { type: Boolean, default: true },
    dealOfDayTitle: { type: String, default: "" },
    dealOfDaySubtitle: { type: String, default: "" },
    dealOfDayItems: {
      type: [
        {
          _id: false,
          productid: { type: mongoose.Schema.Types.ObjectId, ref: "ProductService", required: true },
          // Which unit/variant (Piece, Dozen, ...) to feature for this
          // product — optional; blank = product's default/first unit.
          unitid: { type: mongoose.Schema.Types.ObjectId, ref: "Unit", default: null },
        },
      ],
      default: [],
    },

    /* ============================================================
       HERO BANNER — admin-managed list of Home page carousel slides
       (image + copy, add/edit/remove any number of them). Empty list
       keeps the automatic catalog-driven slides instead.
       ============================================================ */
    // The two category tiles beside the Home page hero. Off means the hero
    // takes the full width instead — some businesses run one wide banner and
    // do not want their catalogue advertised next to it. Default true, so
    // nothing changes for anyone who never touches the switch.
    heroBannerShowCategoryTiles: { type: Boolean, default: true },

    heroBannerSlides: {
      type: [
        {
          _id: false,
          image: { type: String, default: "" },
          // Optional short clip (uploaded file, served from /uploads). When set
          // it plays in place of the picture; `image` stays as its poster.
          video: { type: String, default: "" },
          title: { type: String, default: "" },
          subtitle: { type: String, default: "" },
          cta: { type: String, default: "" },
          link: { type: String, default: "" },
        },
      ],
      default: [],
    },

    // Promo tiles shown between Featured Products and New Arrivals on the
    // Home page (same shape as hero banner slides) — add/edit/remove any
    // number; empty list keeps the built-in default two tiles.
    promoBanners: {
      type: [
        {
          _id: false,
          image: { type: String, default: "" },
          title: { type: String, default: "" },
          subtitle: { type: String, default: "" },
          cta: { type: String, default: "" },
          link: { type: String, default: "" },
        },
      ],
      default: [],
    },

    // "Trust bar" stat tiles on the Home page (e.g. "12,400+ / Active retail
    // partners") — admin-managed, add/edit/remove any number; empty list
    // keeps clientweb's built-in placeholder stats instead.
    // Show/hide switches for Home page blocks (default on = existing behaviour).
    websiteShowTrustBar: { type: Boolean, default: true },
    websiteShowPromoBanners: { type: Boolean, default: true },
    websiteShowAppSection: { type: Boolean, default: true },
    // Download button on the product detail image (website + party app).
    // Default on; an admin who doesn't want customers saving product photos
    // turns it off in Settings → General → Product Image Download.
    allowProductImageDownload: { type: Boolean, default: true },
    // Floating WhatsApp chat button (website + party app). Opens a chat with
    // supportWhatsapp; hidden anyway while that number is blank.
    showWhatsappChat: { type: Boolean, default: true },

    businessStats: {
      type: [
        {
          _id: false,
          label: { type: String, default: "" },
          value: { type: String, default: "" },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

adminSettingsSchema.statics.getOrCreateForAdmin = async function (adminid: any) {
  const existing = await this.findOne({ adminid });
  if (existing) return existing;
  return this.create({ adminid });
};

interface AdminSettingsModel extends mongoose.Model<any> {
  getOrCreateForAdmin(adminid: any): Promise<any>;
}

export const AdminSettings = mongoose.model<any, AdminSettingsModel>(
  "AdminSettings",
  adminSettingsSchema
);
