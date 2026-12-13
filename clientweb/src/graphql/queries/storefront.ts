import { gql } from "@apollo/client";

// Resolves which admin a storefront link (yourdomain.com/<storeslug>)
// belongs to. Public/anonymous — no auth needed to browse a catalog.
export const GET_STOREFRONT_BY_SLUG = gql`
  query GetStorefrontByStoreSlug($storeslug: String, $domain: String) {
    getStorefrontByStoreSlug(storeslug: $storeslug, domain: $domain) {
      adminid
      branchid
      companyName
      address
      codOnly
      hideCod
      hidePayment
      displayProductPriceOnWebsite
      displayStockOnWebsite
      branchWiseMasters
      restrictQuantityByStock
      appCatalogBrowseMode
      doubleDisplayPrice
      secureScreenWebsite

      supportEmail
      supportPhone
      supportWhatsapp
      appDownloadUrl

      websiteAboutContent
      websitePrivacyContent
      websiteTermsContent
      websiteTagline
      brandLogo
      themeBrandColor
      websiteDealProductImageRatio
      websiteHomeProductImageRatio
      websiteShopProductImageRatio
      websiteShopInfiniteScroll
      appCategoryAutoScroll
      appProductAutoScroll

      socialFacebookUrl
      socialInstagramUrl
      socialTwitterUrl
      socialLinkedinUrl

      featuredProductItems {
        productid
        unitid
      }
      newArrivalItems {
        productid
        unitid
      }

      dealOfDayEnabled
      dealOfDayTitle
      dealOfDaySubtitle
      dealOfDayItems {
        productid
        unitid
      }

      heroBannerShowCategoryTiles
      heroBannerSlides {
        image
        video
        title
        subtitle
        cta
        link
      }
      promoBanners {
        image
        title
        subtitle
        cta
        link
      }
      businessStats {
        label
        value
      }
      websiteShowTrustBar
      websiteShowPromoBanners
      websiteShowAppSection
      allowProductImageDownload
      showWhatsappChat
    }
  }
`;
