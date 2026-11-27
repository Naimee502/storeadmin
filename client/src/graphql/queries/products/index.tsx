import { gql } from '@apollo/client';

export const GET_PRODUCT_SERVICES = gql`
  query GetProductServices($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      adminid
      vendorid
      branchid
      isservice
      isserialised
      itemtype
      cansell
      canbuy
      canmake
      alternateids
      fitsids
      documents { name url }
      customfields { key value }
      name
      description
      imageurl
      imagename
      imageurls
      categoryid { id categoryname image }
      subcategoryid { id subcategoryname image }
      groupid { id productgroupname }
      modelid { id modelname }
      brandid { id brandname }
      sizeid { id sizename }
      salesaccountid { id ledgername }
      purchaseaccountid { id ledgername }
      serviceaccountid { id ledgername }
      seo {
        metatitle
        metadescription
        keywords
        slug
      }
      servicevariants {
        id
        name
        servicecode
        servicebarcode
        servicerate
        uom
        duration { amount unit }
        requiresappointment
        availabilityslots { day from to }
        gst saccode pricingunit taxinclusive visitcharge nextduedays warrantydays staffids commission capacity bufferminutes checklist
        materials { productserviceid variantid salesunitid qty }
        locationType
        isRecurring
        recurrence { interval count }
        servicelikecount
        remarks
      }
      productvariants {
        id
        name
        sku
        productcode
        batchnumber
        manufacturedate
        expirydate
        baseunitid { id unitname }
        purchaseunitid { id unitname }
        purchaserate
        unitconversions {
          unitid { id unitname }
          factor
        }
        gst
        hsncode
        openingstock
        openingstockamount
        currentstock
        currentstockamount
        closingstock
        closingstockamount
        minimumstock
        reorderlevel
        racklocation
        moq
        salemultiple
        warrantymonths
        jewel { metal purity grossweight stoneweight netweight makingtype making stonecharge othercharge }
        liveprice
        listings { channel sku listingid extra { key value } }
        package { weight length width height }
        customfields { key value }
        serials {
          id
          imei
          serialnumber
          lotnumber
          status
          addedon
          soldon
          returnedon
          remarks
        }
        unitprices {
          quantity
          unitid { id unitname }
          mrp
          salesrate
          discount
          discounttype
          offerprice
          productbarcode
        }
        productlikecount
      }
      status
      createdAt
      updatedAt
    }
  }
`;

// Lite list for the Products page; Export and forms use the full query.
export const GET_PRODUCT_SERVICES_LIST = gql`
  query GetProductServicesList($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      isservice
      name
      status
      servicevariants {
        id
        name
        servicecode
        servicebarcode
        servicerate
        uom
        locationType
      }
      productvariants {
        id
        productcode
        currentstock
        minimumstock
        unitprices {
          quantity
          unitid { id unitname }
          salesrate
          discount
          discounttype
          productbarcode
        }
      }
    }
  }
`;

// Bill forms' item picker: only what pricing, units, stock and GST need.
export const GET_PRODUCT_SERVICES_PICKER = gql`
  query GetProductServicesPicker($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      isservice
      isserialised
      itemtype
      cansell
      canbuy
      canmake
      name
      status
      salesaccountid { id ledgername }
      purchaseaccountid { id ledgername }
      serviceaccountid { id ledgername }
      servicevariants {
        id
        name
        servicerate
        gst
        saccode
        taxinclusive
      }
      productvariants {
        id
        name
        baseunitid { id unitname }
        purchaseunitid { id unitname }
        purchaserate
        unitconversions {
          unitid { id unitname }
          factor
        }
        gst
        hsncode
        currentstock
        moq
        salemultiple
        unitprices {
          quantity
          unitid { id unitname }
          mrp
          salesrate
          discount
          discounttype
          offerprice
        }
      }
    }
  }
`;

// One page of the Products list page: same fields as GET_PRODUCT_SERVICES_LIST.
export const GET_PRODUCT_SERVICES_PAGE = gql`
  query GetProductServicesPage(
    $filter: ProductServiceFilterInput
    $page: Int
    $pageSize: Int
    $search: String
    $columnFilters: [ColumnFilter!]
    $lowStock: Boolean
  ) {
    getProductServicesPage(filter: $filter, page: $page, pageSize: $pageSize, search: $search, columnFilters: $columnFilters, lowStock: $lowStock) {
      total
      items {
        id
        isservice
        name
        status
        branchid
        servicevariants {
          id
          name
          servicecode
          servicebarcode
          servicerate
          uom
          locationType
        }
        productvariants {
          id
          productcode
          currentstock
          minimumstock
          unitprices {
            quantity
            unitid { id unitname }
            salesrate
            discount
            discounttype
            productbarcode
          }
        }
      }
    }
  }
`;

export const GET_PRODUCT_SERVICE_BY_ID = gql`
  query GetProductServiceById($id: ID!, $adminId: ID, $branchId: ID) {
    getProductServiceById(id: $id, adminId: $adminId, branchId: $branchId) {
      id
      adminid
      vendorid
      branchid
      isservice
      isserialised
      itemtype
      cansell
      canbuy
      canmake
      alternateids
      fitsids
      documents { name url }
      customfields { key value }
      name
      description
      imageurl
      imagename
      imageurls

      categoryid { id categoryname image }
      subcategoryid { id subcategoryname image }
      groupid { id productgroupname }
      modelid { id modelname }
      brandid { id brandname }
      sizeid { id sizename }

      salesaccountid { id ledgername }
      purchaseaccountid { id ledgername }
      serviceaccountid { id ledgername }

      seo {
        metatitle
        metadescription
        keywords
        slug
      }

      servicevariants {
        id
        name
        servicecode
        servicebarcode
        servicerate
        uom
        duration { amount unit }
        requiresappointment
        availabilityslots { day from to }
        locationType
        isRecurring
        recurrence { interval count }
        servicelikecount
        remarks
      }

      productvariants {
        id
        name
        sku
        productcode
        batchnumber
        manufacturedate
        expirydate
        
        baseunitid { id unitname }
        purchaseunitid { id unitname }

        purchaserate

        unitconversions {
          unitid { id unitname }
          factor
        }

        gst
        hsncode
        openingstock
        openingstockamount
        currentstock
        currentstockamount
        closingstock
        closingstockamount
        minimumstock
        reorderlevel
        racklocation
        moq
        salemultiple
        warrantymonths
        jewel { metal purity grossweight stoneweight netweight makingtype making stonecharge othercharge }
        liveprice
        listings { channel sku listingid extra { key value } }
        package { weight length width height }
        customfields { key value }
        
        serials {
          id
          imei
          serialnumber
          lotnumber
          status
          addedon
          soldon
          returnedon
          remarks
        }

        unitprices {
          quantity
          unitid { id unitname }
          mrp
          salesrate
          discount
          discounttype
          offerprice
          productbarcode
        }
        productlikecount
      }

      status
      createdAt
      updatedAt
    }
  }
`;

// All import/export template dropdown lists in one round trip.
export const GET_PRODUCT_IMPORT_MASTERS = gql`
  query GetProductImportMasters {
    getProductImportMasters {
      adminid
      branchid
      categories { id name parentid }
      subcategories { id name parentid }
      brands { id name parentid }
      models { id name parentid }
      sizes { id name parentid }
      groups { id name parentid }
      units { id name parentid }
      ledgers { id name parentid }
    }
  }
`;

// POS item list: the picker fields plus image, masters for the filters and SKU for the scanner.
export const GET_PRODUCT_SERVICES_POS = gql`
  query GetProductServicesPOS($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      isservice
      itemtype
      cansell
      name
      status
      imageurl
      categoryid { id categoryname }
      subcategoryid { id subcategoryname }
      brandid { id brandname }
      sizeid { id sizename }
      modelid { id modelname }
      groupid { id productgroupname }
      salesaccountid { id ledgername }
      purchaseaccountid { id ledgername }
      serviceaccountid { id ledgername }
      productvariants {
        id
        name
        sku
        baseunitid { id unitname }
        purchaseunitid { id unitname }
        purchaserate
        unitconversions {
          unitid { id unitname }
          factor
        }
        gst
        currentstock
        unitprices {
          quantity
          unitid { id unitname }
          mrp
          salesrate
          discount
          discounttype
          offerprice
        }
      }
    }
  }
`;

// Header bell: only what the stock alerts count.
export const GET_PRODUCT_STOCK_ALERTS = gql`
  query GetProductStockAlerts($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      isservice
      productvariants {
        id
        currentstock
        minimumstock
        reorderlevel
      }
    }
  }
`;

// Alternate / fitment pickers on the product form.
export const GET_PRODUCT_SERVICES_NAMES = gql`
  query GetProductServicesNames($filter: ProductServiceFilterInput, $limit: Int, $offset: Int) {
    getProductServices(filter: $filter, limit: $limit, offset: $offset) {
      id
      isservice
      name
    }
  }
`;
