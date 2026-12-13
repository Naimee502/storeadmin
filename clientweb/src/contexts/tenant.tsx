import { createContext, useContext, useLayoutEffect, type ReactNode } from "react";
import { useQuery } from "@apollo/client";
import { GET_STOREFRONT_BY_SLUG } from "../graphql/queries/storefront";
import { GET_ADMIN_BY_ID } from "../graphql/queries/accounts";
import { applyBrandTheme } from "../config/brandtheme";

interface TenantContextValue {
  storeSlug: string;
  loading: boolean;
  notFound: boolean;
  adminid: string | null;
  /** Business code, e.g. "#ADM0001" — drives the per-business brand override. */
  adminCode: string | null;
  branchid: string | null;
  companyName: string | null;
  address: string;
  codOnly: boolean;
  hideCod: boolean;
  hidePayment: boolean;
  displayProductPrice: boolean;
  displayStock: boolean;
  /** Branch-wise shop: one cart is saved as one order per branch. */
  branchWise: boolean;
  /**
   * Render every catalogue price at twice the stored rate (Business
   * Settings -> "Show Double Price on App/Website"). Display only: the cart,
   * the checkout summary and the order that gets placed all keep the real
   * rate, so this never reaches an invoice. Read it through
   * `useCatalogPrice()` in utils/catalogprice rather than reaching for the
   * multiplier by hand, so every price on the site doubles the same way.
   */
  doubleDisplayPrice: boolean;
  /**
   * Business Settings -> "Restrict quantity by stock". On: a customer cannot
   * put more of a product in the cart than the branch has on hand (and cannot
   * add an out-of-stock one at all). Off: they can order past it. The server
   * enforces the same rule on the order itself.
   */
  restrictQuantityByStock: boolean;
  /** Bulk ordering (Business Settings → order sheet): cart quantity is typed, not plus / minus. */
  typedQty: boolean;
  /** Draw the tiled identity watermark over the storefront. */
  secureScreenWebsite: boolean;

  // Real contact details (Settings → General on the admin panel) — used by
  // Header/Footer instead of the static site config placeholders.
  supportEmail: string;
  supportPhone: string;
  supportWhatsapp: string;
  appDownloadUrl: string;

  // Admin-editable website content (Settings → General on the admin panel).
  // All blank by default — nothing static/hardcoded.
  websiteAboutContent: string;
  websitePrivacyContent: string;
  websiteTermsContent: string;
  websiteTagline: string;

  /**
   * The business's own logo (Settings → General on the admin panel). Empty
   * string means none was uploaded, and every surface that shows it falls back
   * to the lettered avatar it drew before.
   */
  brandLogo: string;

  /** Primary brand colour (#rrggbb). Empty = the built-in green/teal. */
  themeBrandColor: string;

  /**
   * Shape of the image box on product cards — "1:1" | "3:4" | "4:3" | "16:9",
   * one per section because these grids are not the same size. Empty = the
   * fixed height those cards used before the setting existed.
   */
  /** Deal of the Day carousel tiles. */
  dealProductImageRatio: string;
  /** Featured Products + New Arrivals, and every other card on the site. */
  homeProductImageRatio: string;
  /** The Shop / All Products grid. */
  shopProductImageRatio: string;
  /** Shop page: load more on scroll (true) or show numbered pages (false). */
  /**
   * Business Settings -> "Auto-scroll the category row" (appCategoryAutoScroll).
   * On: the Shop by Category row runs as a slow, looping ticker. Same switch
   * as the app.
   */
  categoryAutoScroll: boolean;
  /** Business Settings -> "Auto-scroll the products": Deal of the Day row drifts by itself. */
  productAutoScroll: boolean;
  shopInfiniteScroll: boolean;

  socialFacebookUrl: string;
  socialInstagramUrl: string;
  socialTwitterUrl: string;
  socialLinkedinUrl: string;

  featuredProductItems: { productid: string; unitid: string | null }[];
  newArrivalItems: { productid: string; unitid: string | null }[];

  dealOfDayEnabled: boolean;
  dealOfDayTitle: string;
  dealOfDaySubtitle: string;
  dealOfDayItems: { productid: string; unitid: string | null }[];

  /**
   * Whether the two category tiles sit beside the Home page hero. False makes
   * the hero span the full width instead.
   */
  heroBannerShowCategoryTiles: boolean;

  heroBannerSlides: { image?: string; video?: string; title?: string; subtitle?: string; cta?: string; link?: string }[];
  promoBanners: { image?: string; title?: string; subtitle?: string; cta?: string; link?: string }[];

  // Home page "trust bar" stat tiles (Settings → General on the admin
  // panel). Empty = clientweb keeps its own built-in placeholder stats.
  businessStats: { label?: string; value?: string }[];
  /** Admin switches — default true so older settings keep showing them. */
  websiteShowTrustBar: boolean;
  websiteShowPromoBanners: boolean;
  websiteShowAppSection: boolean;
  /** Download button on the product detail image. Default true. */
  allowProductImageDownload: boolean;
  /** Floating WhatsApp chat button. Default true. */
  showWhatsappChat: boolean;
}

const TenantContext = createContext<TenantContextValue | null>(null);

// The real, dynamic replacement for the old hardcoded demo defaults —
// resolves the URL's storeslug (e.g. "rudra" from /rudra) to an actual
// admin via getStorefrontByStoreSlug, so every business's own link shows
// their own company name, home page layout and payment options.
//
// On a business's own domain (dkmarketing.com) `domain` is set instead and the
// store is looked up by it; `storeSlug` then just carries the domain as a key
// for the per-store cart / session storage.
export function TenantProvider({
  storeSlug,
  domain,
  children,
}: {
  storeSlug: string;
  domain?: string | null;
  children: ReactNode;
}) {
  const { data, loading, error } = useQuery(GET_STOREFRONT_BY_SLUG, {
    variables: domain ? { domain } : { storeslug: storeSlug },
  });

  const info = data?.getStorefrontByStoreSlug;
  const notFound = !loading && (!!error || !info);

  // The business code is still surfaced for callers that want it, but the brand
  // no longer depends on it: colours come from the storefront record itself now
  // (Settings → General → Theme Colour), so a new business picks its own
  // without a code change.
  const { data: adminData, loading: adminLoading } = useQuery(GET_ADMIN_BY_ID, {
    variables: { id: info?.adminid },
    skip: !info?.adminid,
  });
  const adminCode: string | null = adminData?.getAdminById?.admincode ?? null;

  // useLayoutEffect, not useEffect: this must land before the browser paints,
  // or a black-brand store flashes teal for a frame. `loading` below keeps the
  // loader up until the storefront record has arrived at all.
  const themeBrandColor: string = info?.themeBrandColor ?? "";
  useLayoutEffect(() => {
    applyBrandTheme(themeBrandColor);
  }, [themeBrandColor]);

  // Browser tab title, description and favicon follow the business, so a store
  // on its own domain (dkmarketing.co.in) never shows the platform's name.
  const tabName: string = info?.companyName ?? "";
  const tabTagline: string = info?.websiteTagline ?? "";
  const tabIcon: string = info?.brandLogo ?? "";
  useLayoutEffect(() => {
    if (!tabName) return;
    document.title = tabTagline ? `${tabName} — ${tabTagline}` : tabName;
    let desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!desc) {
      desc = document.createElement("meta");
      desc.name = "description";
      document.head.appendChild(desc);
    }
    desc.content = tabTagline || `Shop online at ${tabName}.`;
    if (tabIcon) {
      let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon) {
        icon = document.createElement("link");
        icon.rel = "icon";
        document.head.appendChild(icon);
      }
      icon.removeAttribute("type"); // logo may be png/jpg, not the default svg
      icon.href = tabIcon;
    }
  }, [tabName, tabTagline, tabIcon]);

  if (error) {
    // Surface the real cause in the console — "Store not found" on screen looks
    // the same whether the slug truly doesn't exist or the server/schema call
    // itself failed (server down, wrong URL, stale schema). Check this first.
    // eslint-disable-next-line no-console
    console.error("[getStorefrontByStoreSlug] GraphQL/network error:", error.message, error);
  }

  const value: TenantContextValue = {
    storeSlug,
    loading: loading || adminLoading,
    notFound,
    adminid: info?.adminid ?? null,
    adminCode,
    branchid: info?.branchid ?? null,
    companyName: info?.companyName ?? null,
    address: info?.address ?? "",
    codOnly: info?.codOnly ?? false,
    hideCod: info?.hideCod ?? false,
    hidePayment: info?.hidePayment ?? false,
    displayProductPrice: info?.displayProductPriceOnWebsite ?? true,
    displayStock: info?.displayStockOnWebsite ?? true,
    branchWise: info?.branchWiseMasters === true,
    doubleDisplayPrice: info?.doubleDisplayPrice ?? false,
    // Defaults to ON, same as the server, for a store that predates the flag.
    restrictQuantityByStock: info?.restrictQuantityByStock ?? true,
    typedQty: info?.appCatalogBrowseMode === true,
    secureScreenWebsite: info?.secureScreenWebsite ?? false,

    supportEmail: info?.supportEmail ?? "",
    supportPhone: info?.supportPhone ?? "",
    supportWhatsapp: info?.supportWhatsapp ?? "",
    appDownloadUrl: info?.appDownloadUrl ?? "",

    websiteAboutContent: info?.websiteAboutContent ?? "",
    websitePrivacyContent: info?.websitePrivacyContent ?? "",
    websiteTermsContent: info?.websiteTermsContent ?? "",
    websiteTagline: info?.websiteTagline ?? "",
    brandLogo: info?.brandLogo ?? "",
    themeBrandColor: info?.themeBrandColor ?? "",
    dealProductImageRatio: info?.websiteDealProductImageRatio ?? "",
    homeProductImageRatio: info?.websiteHomeProductImageRatio ?? "",
    shopProductImageRatio: info?.websiteShopProductImageRatio ?? "",
    shopInfiniteScroll: !!info?.websiteShopInfiniteScroll,
    categoryAutoScroll: !!info?.appCategoryAutoScroll,
    productAutoScroll: !!info?.appProductAutoScroll,

    socialFacebookUrl: info?.socialFacebookUrl ?? "",
    socialInstagramUrl: info?.socialInstagramUrl ?? "",
    socialTwitterUrl: info?.socialTwitterUrl ?? "",
    socialLinkedinUrl: info?.socialLinkedinUrl ?? "",

    featuredProductItems: info?.featuredProductItems ?? [],
    newArrivalItems: info?.newArrivalItems ?? [],

    dealOfDayEnabled: info?.dealOfDayEnabled ?? true,
    dealOfDayTitle: info?.dealOfDayTitle ?? "",
    dealOfDaySubtitle: info?.dealOfDaySubtitle ?? "",
    dealOfDayItems: info?.dealOfDayItems ?? [],

    // Defaults to on — the tiles are what every storefront showed before the
    // switch existed, so an unset value has to keep meaning "show them".
    heroBannerShowCategoryTiles: info?.heroBannerShowCategoryTiles !== false,
    heroBannerSlides: info?.heroBannerSlides ?? [],
    promoBanners: info?.promoBanners ?? [],

    businessStats: info?.businessStats ?? [],
    websiteShowTrustBar: info?.websiteShowTrustBar !== false,
    websiteShowPromoBanners: info?.websiteShowPromoBanners !== false,
    websiteShowAppSection: info?.websiteShowAppSection !== false,
    allowProductImageDownload: info?.allowProductImageDownload !== false,
    showWhatsappChat: info?.showWhatsappChat !== false,
  };

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used within TenantProvider");
  return ctx;
}
