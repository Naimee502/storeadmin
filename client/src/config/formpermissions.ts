import { MODULES } from "./modules";

export type FormFieldConfig = {
  id: string;
  label: string;
  // Opt-in field: hidden until switched on here (missing = off instead of on).
  defaultOff?: boolean;
};

export type FormSectionConfig = {
  id: string;
  label: string;
  fields: FormFieldConfig[];
};

export type FormConfig = {
  moduleId: string;
  label: string;
  sections: FormSectionConfig[];
};

const FORMS: FormConfig[] = [
  {
    moduleId: "categories",
    label: "Category Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "categoryname", label: "Category Name" },
          { id: "image", label: "Image" },
          { id: "banner", label: "Banner (app / website)", defaultOff: true },
          { id: "video", label: "Short Video (app / website)", defaultOff: true },
          { id: "videourl", label: "Video Link - YouTube / MP4 (app / website)", defaultOff: true },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "subcategories",
    label: "Sub Category Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "category", label: "Category" },
          { id: "subcategoryname", label: "Sub Category Name" },
          { id: "image", label: "Image" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "units",
    label: "Unit Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "unitname", label: "Unit Name" },
          { id: "uqc", label: "GST Unit (UQC)" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "brands",
    label: "Brand Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "brandname", label: "Brand Name" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "models",
    label: "Model Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "modelname", label: "Model Name" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "sizes",
    label: "Size Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "sizename", label: "Size Name" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "productgroups",
    label: "Product Group Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "productgroupname", label: "Product Group Name" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "accountgroups",
    label: "Account Group Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "accountgroupname", label: "Account Group Name" },
          { id: "category", label: "Category" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "channels",
    label: "Channel Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "channelName", label: "Channel Name" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "departments",
    label: "Department Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "name", label: "Department Name" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "accessroles",
    label: "Access Role Form",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "name", label: "Access Role Name" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "accounts", // Party Accounts
    label: "Party Account Fields",
    sections: [
      {
        id: "account_info",
        label: "Account Info",
        fields: [
          { id: "name", label: "Name" },
          { id: "mobile", label: "Mobile Number" },
          { id: "email", label: "Email Address" },
          { id: "type", label: "Party Type" },
          { id: "accountgroupid", label: "Account Group" },
          { id: "channel", label: "Sales Channel" },
          { id: "region", label: "Region / Price Zone" },
          { id: "salesmanid", label: "Assigned Salesman" },
          { id: "assignaccountid", label: "Assign Parent Party" },
        ],
      },
      {
        id: "address_info",
        label: "Address Info",
        fields: [
          { id: "address", label: "Address" },
          { id: "city", label: "City" },
          { id: "state", label: "State" },
          { id: "country", label: "Country" },
          { id: "pincode", label: "Pincode" },
          { id: "latitude", label: "Latitude" },
          { id: "longitude", label: "Longitude" },
        ],
      },
      {
        id: "financial_info",
        label: "Financial Info",
        fields: [
          { id: "openingbalance", label: "Opening Balance" },
          { id: "openingbalancetype", label: "Balance Type" },
          { id: "creditlimit", label: "Credit Limit" },
          { id: "gstnumber", label: "GST Number" },
          { id: "pan", label: "PAN Card" },
        ],
      },
      {
        id: "bank_info",
        label: "Bank Info",
        fields: [
          { id: "bankname", label: "Bank Name" },
          { id: "bankaccountnumber", label: "Account No." },
          { id: "ifsc", label: "IFSC" },
          { id: "upiid", label: "UPI ID" },
        ],
      },
      {
        id: "preferences",
        label: "Preferences",
        fields: [
          { id: "billingcycle", label: "Billing Cycle" },
          { id: "duedays", label: "Due Days" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "staffaccounts", // Staff Accounts
    label: "Staff Account Fields",
    sections: [
      {
        id: "account_info",
        label: "Account Info",
        fields: [
          { id: "isdoctor", label: "Is Doctor" },
          { id: "doctoronline", label: "Show for Online Booking" },
          { id: "name", label: "Name" },
          { id: "mobile", label: "Mobile" },
          { id: "email", label: "Email" },
          { id: "password", label: "Password" },
          { id: "role", label: "Role" },
          { id: "accountgroupid", label: "Account Group" },
          { id: "salary", label: "Salary" },
          { id: "commission", label: "Commission" },
          { id: "target", label: "Target Amount" },
          { id: "address", label: "Address" },
          { id: "assignedChannels", label: "Assigned Channels" },
          { id: "branchids", label: "Also Works For Branches" },
          { id: "departmentid", label: "Department" },
          { id: "accessroleid", label: "Access Role" },
          { id: "sellcategoryids", label: "Sells Only Categories" },
          { id: "sellbrandids", label: "Sells Only Brands" },
          { id: "sellgroupids", label: "Sells Only Product Groups" },
          { id: "sellproductids", label: "Sells Only Products" },
          { id: "specialization", label: "Doctor: Specialization" },
          { id: "qualification", label: "Doctor: Qualification" },
          { id: "regno", label: "Doctor: Registration No." },
          { id: "experience", label: "Doctor: Experience" },
          { id: "fee", label: "Doctor: Consultation Fee" },
          { id: "about", label: "Doctor: About" },
          { id: "profilepicture", label: "Profile Picture" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "salesorder", // Sales Order
    label: "Sales Order Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "paymenttype", label: "Payment Type" },
          { id: "partyacc", label: "Party Account" },
          { id: "billdate", label: "Order Date" },
          { id: "billnumber", label: "Order Number" },
          { id: "invoiceDiscount", label: "Extra Discount on Order" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "unit", label: "Unit" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
        ]
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "purchaseorder", // Purchase Order
    label: "Purchase Order Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "paymenttype", label: "Payment Type" },
          { id: "partyacc", label: "Party Account" },
          { id: "billdate", label: "Order Date" },
          { id: "billnumber", label: "Order Number" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "unit", label: "Unit" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
        ]
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "salesinvoice", // Sales Invoice
    label: "Sales Invoice Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "ewayBillNo", label: "E-Way Bill No." },
          { id: "paymenttype", label: "Payment Type" },
          { id: "partyacc", label: "Party Account" },
          { id: "placeofsupply", label: "Tax/Supply Type" },
          { id: "billdate", label: "Bill Date" },
          { id: "billnumber", label: "Bill Number" },
          { id: "billtype", label: "Bill Type" },
          { id: "notes", label: "Notes" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "unit", label: "Unit" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
        ]
      },
      {
        id: "transport_delivery",
        label: "Transport & Delivery",
        fields: [
          { id: "deliverydate", label: "Delivery Date" },
          { id: "duedate", label: "Due Date" },
          { id: "transportname", label: "Transport Name" },
          { id: "vehiclenumber", label: "Vehicle Number" },
          { id: "ewaybill", label: "E-Way Bill No." },
          { id: "distance", label: "Distance (km)" },
        ],
      },
      {
        id: "other_charges",
        label: "Other Charges",
        fields: [
          { id: "ledgeraccount", label: "Ledger Account" },
          { id: "amount", label: "Amount" },
          { id: "other_gst", label: "GST %" },
          { id: "remarks", label: "Remarks" },
          { id: "add_charge_button", label: "Add Button" },
        ]
      },
      {
        id: "summary",
        label: "Summary",
        fields: [
          { id: "productstotal", label: "Products Total" },
          { id: "totaldiscount", label: "Total Discount" },
          { id: "taxamount", label: "Tax Amount" },
          { id: "taxsplit", label: "CGST / SGST / IGST" },
          { id: "summary_othercharges", label: "Other Charges" },
          { id: "invoicediscount", label: "Invoice Discount" },
          { id: "roundoff", label: "Round Off" },
          { id: "grandtotal", label: "Grand Total" },
          { id: "received", label: "Received / Balance" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "purchaseinvoice", // Purchase Invoice
    label: "Purchase Invoice Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "paymenttype", label: "Payment Type" },
          { id: "partyacc", label: "Vendor Account" },
          { id: "placeofsupply", label: "Tax/Supply Type" },
          { id: "billdate", label: "Bill Date" },
          { id: "billnumber", label: "Bill Number" },
          { id: "billtype", label: "Bill Type" },
          { id: "notes", label: "Notes" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
        ]
      },
      {
        id: "transport_delivery",
        label: "Transport & Delivery",
        fields: [
          { id: "deliverydate", label: "Delivery Date" },
          { id: "duedate", label: "Due Date" },
          { id: "transportname", label: "Transport Name" },
          { id: "vehiclenumber", label: "Vehicle Number" },
          { id: "ewaybill", label: "E-Way Bill No." },
          { id: "distance", label: "Distance (km)" },
        ],
      },
      {
        id: "other_charges",
        label: "Other Charges",
        fields: [
          { id: "ledgeraccount", label: "Ledger Account" },
          { id: "amount", label: "Amount" },
          { id: "other_gst", label: "GST %" },
          { id: "remarks", label: "Remarks" },
          { id: "add_charge_button", label: "Add Button" },
        ]
      },
      {
        id: "summary",
        label: "Summary",
        fields: [
          { id: "productstotal", label: "Products Total" },
          { id: "totaldiscount", label: "Total Discount" },
          { id: "taxamount", label: "Tax Amount" },
          { id: "taxsplit", label: "CGST / SGST / IGST" },
          { id: "summary_othercharges", label: "Other Charges" },
          { id: "invoicediscount", label: "Invoice Discount" },
          { id: "roundoff", label: "Round Off" },
          { id: "grandtotal", label: "Grand Total" },
          { id: "paid", label: "Paid / Balance" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "deliverychallan", // Delivery Challan
    label: "Delivery Challan Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "partyacc", label: "Party (Consignee)" },
          { id: "billdate", label: "Challan Date" },
          { id: "billnumber", label: "Challan Number" },
          { id: "reason", label: "Reason" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "unit", label: "Unit" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
        ],
      },
      {
        id: "transport_delivery",
        label: "Transport & Delivery",
        fields: [
          { id: "transportname", label: "Transport Name" },
          { id: "vehiclenumber", label: "Vehicle Number" },
          { id: "ewaybillno", label: "E-Way Bill No." },
          { id: "distance", label: "Distance (km)" },
          { id: "deliverydate", label: "Delivery Date" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "salesreturn", // Sales Return
    label: "Sales Return Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "sourceinvoice", label: "Source Invoice" },
          { id: "returndate", label: "Return Date" },
          { id: "billnumber", label: "Return Number" },
          { id: "paymenttype", label: "Payment Type" },
          { id: "refundmode", label: "Refund Mode" },
          { id: "placeofsupply", label: "Tax/Supply Type" },
          { id: "reason", label: "Reason" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "return_items",
        label: "Return Items",
        fields: [
          { id: "returnable_qty", label: "Returnable Qty" },
          { id: "item_rate", label: "Rate" },
          { id: "item_discount", label: "Discount" },
          { id: "item_gst", label: "GST %" },
          { id: "item_amount", label: "Amount" },
        ],
      },
      {
        id: "other_charges",
        label: "Other Charges",
        fields: [
          { id: "ledgeraccount", label: "Ledger Account" },
          { id: "amount", label: "Amount" },
          { id: "other_gst", label: "GST %" },
          { id: "remarks", label: "Remarks" },
          { id: "add_charge_button", label: "Add Button" },
        ]
      },
      {
        id: "transport_delivery",
        label: "Transport & Delivery",
        fields: [
          { id: "deliverydate", label: "Delivery Date" },
          { id: "duedate", label: "Due Date" },
          { id: "transportname", label: "Transport Name" },
          { id: "vehiclenumber", label: "Vehicle Number" },
          { id: "ewaybill", label: "E-Way Bill No." },
          { id: "distance", label: "Distance (km)" },
        ],
      },
      {
        id: "summary",
        label: "Summary",
        fields: [
          { id: "subtotal", label: "Subtotal" },
          { id: "totaldiscount", label: "Total Discount" },
          { id: "taxamount", label: "Tax Amount" },
          { id: "summary_othercharges", label: "Other Charges" },
          { id: "invoicediscount", label: "Invoice Discount" },
          { id: "roundoff", label: "Round Off" },
          { id: "totalamount", label: "Refund Amount" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "purchasereturn", // Purchase Return
    label: "Purchase Return Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "sourceinvoice", label: "Source Invoice" },
          { id: "returndate", label: "Return Date" },
          { id: "billnumber", label: "Return Number" },
          { id: "paymenttype", label: "Payment Type" },
          { id: "refundmode", label: "Refund Mode" },
          { id: "placeofsupply", label: "Tax/Supply Type" },
          { id: "reason", label: "Reason" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "return_items",
        label: "Return Items",
        fields: [
          { id: "returnable_qty", label: "Returnable Qty" },
          { id: "item_rate", label: "Rate" },
          { id: "item_discount", label: "Discount" },
          { id: "item_gst", label: "GST %" },
          { id: "item_amount", label: "Amount" },
        ],
      },
      {
        id: "other_charges",
        label: "Other Charges",
        fields: [
          { id: "ledgeraccount", label: "Ledger Account" },
          { id: "amount", label: "Amount" },
          { id: "other_gst", label: "GST %" },
          { id: "remarks", label: "Remarks" },
          { id: "add_charge_button", label: "Add Button" },
        ]
      },
      {
        id: "transport_delivery",
        label: "Transport & Delivery",
        fields: [
          { id: "deliverydate", label: "Delivery Date" },
          { id: "duedate", label: "Due Date" },
          { id: "transportname", label: "Transport Name" },
          { id: "vehiclenumber", label: "Vehicle Number" },
          { id: "ewaybill", label: "E-Way Bill No." },
          { id: "distance", label: "Distance (km)" },
        ],
      },
      {
        id: "summary",
        label: "Summary",
        fields: [
          { id: "subtotal", label: "Subtotal" },
          { id: "totaldiscount", label: "Total Discount" },
          { id: "taxamount", label: "Tax Amount" },
          { id: "summary_othercharges", label: "Other Charges" },
          { id: "invoicediscount", label: "Invoice Discount" },
          { id: "roundoff", label: "Round Off" },
          { id: "totalamount", label: "Refund Amount" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "products", // Products
    label: "Products Form",
    sections: [
      {
        id: "general_details",
        label: "General Details",
        fields: [
          { id: "name", label: "Name" },
          { id: "imageurl", label: "Images" },
          { id: "categoryid", label: "Category" },
          { id: "subcategoryid", label: "Sub Category" },
          { id: "brandid", label: "Brand" },
          { id: "groupid", label: "Product Group" },
          { id: "modelid", label: "Model" },
          { id: "sizeid", label: "Size" },
          { id: "itemtype", label: "Item Type (raw material, finished…)" },
          { id: "description", label: "Description" },
        ],
      },
      {
        id: "seo",
        label: "SEO",
        fields: [
          { id: "metatitle", label: "Meta Title" },
          { id: "metadescription", label: "Meta Description" },
          { id: "keywords", label: "Keywords" },
          { id: "slug", label: "Slug" },
        ],
      },
      {
        id: "options",
        label: "Options",
        fields: [
          { id: "status", label: "Status" },
          { id: "isserialised", label: "Is Product Serialised" },
          { id: "cansell", label: "Can Sell (with Item Type)" },
          { id: "canbuy", label: "Can Buy (with Item Type)" },
          { id: "canmake", label: "Can Make (with Item Type)" },
        ],
      },
      {
        id: "accounts",
        label: "Accounts",
        fields: [
          { id: "salesaccount", label: "Sales Account" },
          { id: "purchaseaccount", label: "Purchase Account" },
          { id: "serviceaccount", label: "Service Account" },
          { id: "alternateids", label: "Alternate Items" },
          { id: "fitsids", label: "Fits These Items" },
        ],
      },
      {
        id: "product_variant",
        label: "Product Variant",
        fields: [
          { id: "variant_name", label: "Name" },
          { id: "productcode", label: "Product Code" },
          { id: "sku", label: "SKU" },
          { id: "batchnumber", label: "Batch Number" },
          { id: "manufacturedate", label: "Manufacture Date" },
          { id: "expirydate", label: "Expiry Date" },
          { id: "gst", label: "GST" },
          { id: "hsncode", label: "HSN Code" },
          { id: "openingstock", label: "Opening Stock" },
          { id: "openingstockamount", label: "Opening Stock Amount" },
          { id: "currentstock", label: "Current Stock" },
          { id: "currentstockamount", label: "Current Stock Amount" },
          { id: "closingstock", label: "Closing Stock" },
          { id: "closingstockamount", label: "Closing Stock Amount" },
          { id: "minimumstock", label: "Minimum Stock" },
          { id: "reorderlevel", label: "Reorder Level" },
          { id: "racklocation", label: "Rack Location" },
          { id: "baseunitid", label: "Base Unit" },
          { id: "purchaseunitid", label: "Purchase Unit" },
          { id: "purchaserate", label: "Purchase Rate" },
        ],
      },
      {
        id: "unit_conversions",
        label: "Unit Conversions",
        fields: [
          { id: "unitconversions_unitid", label: "Unit" },
          { id: "factor", label: "Factor" },
        ],
      },
      {
        id: "unit_prices",
        label: "Unit Prices",
        fields: [
          { id: "quantity", label: "Quantity" },
          { id: "unitprices_unitid", label: "Unit" },
          { id: "mrp", label: "MRP" },
          { id: "salesrate", label: "Sales Rate" },
          { id: "discount", label: "Discount" },
          { id: "discounttype", label: "Discount Type" },
          { id: "offerprice", label: "Offer Price" },
        ],
      },
      {
        id: "buttons",
        label: "Action Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
          { id: "add_product_variant", label: "Add Product Variant" },
          { id: "add_unit_conversion", label: "Add Unit Conversion" },
          { id: "add_unit_price", label: "Add Unit Price" },
        ],
      }
    ]
  },
  {
    moduleId: "expensenote",
    label: "Expense Note Fields",
    sections: [
      {
        id: "expense_info",
        label: "Expense Info",
        fields: [
          { id: "staffid", label: "Staff" },
          { id: "salaryPeriod", label: "Salary Period" },
          { id: "date", label: "Date" },
          { id: "category", label: "Category" },
          { id: "paymenttype", label: "Payment Type" },
          { id: "paymentledger", label: "Payment Account Ledger" },
          { id: "narration", label: "Narration" },
          { id: "notes", label: "Notes" },
          { id: "expenseledgerid", label: "Claims: Expense Ledger" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "expenses",
        label: "Expenses",
        fields: [
          { id: "ledger", label: "Ledger" },
          { id: "amount", label: "Amount" },
          { id: "gst", label: "GST %" },
          { id: "remarks", label: "Remarks" },
          { id: "add_expense_button", label: "Add Expense Button" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },]
  },
  {
    moduleId: "transactions",
    label: "Transaction Fields",
    sections: [
      {
        id: "transaction_info",
        label: "Transaction Info",
        fields: [
          { id: "partyid", label: "Party" },
          { id: "date", label: "Date" },
          { id: "narration", label: "Narration" },
          { id: "entrytype", label: "Entry Type" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "record_journal",
        label: "Record Full Journal (Optional)",
        fields: [
          { id: "record_journal_section", label: "Show Record Full Journal Section" },
          { id: "record_from", label: "Record From" },
          { id: "record_party", label: "Customer / Vendor (Party)" },
        ],
      },
      {
        id: "entries",
        label: "Entries",
        fields: [
          { id: "ledger", label: "Ledger" },
          { id: "debit", label: "Debit" },
          { id: "credit", label: "Credit" },
          { id: "remarks", label: "Remarks" },
          { id: "add_entry_button", label: "Add Entry Button" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },]
  },
  {
    moduleId: "payments",
    label: "Payment Fields",
    sections: [
      {
        id: "payment_info",
        label: "Payment Info",
        fields: [
          { id: "counterledgerid", label: "Against Ledger" },
          { id: "partyid", label: "Party" },
          { id: "paymentdate", label: "Payment Date" },
          { id: "type", label: "Type" },
          { id: "mode", label: "Mode" },
          { id: "party", label: "Party" },
          { id: "cashbankledger", label: "Cash / Bank Ledger" },
          { id: "reference", label: "Reference" },
          { id: "remarks", label: "Remarks" },
        ],
      },
      {
        id: "amount",
        label: "Amount Section",
        fields: [
          { id: "amount", label: "Amount" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },]
  },
  {
    moduleId: "quotations",
    label: "Quotation Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
          { id: "party", label: "Party" },
          { id: "lead", label: "Lead" },
          { id: "customername", label: "Customer Name" },
          { id: "customermobile", label: "Mobile" },
          { id: "customercity", label: "City" },
          { id: "customerstate", label: "State" },
          { id: "customergstin", label: "GSTIN" },
          { id: "customeraddress", label: "Address" },
          { id: "billNumber", label: "Number" },
          { id: "billdate", label: "Quotation Date" },
          { id: "validtill", label: "Valid Till" },
          { id: "subject", label: "Subject" },
          { id: "contactperson", label: "Kind Attention" },
        ],
      },
      {
        id: "add_products",
        label: "Add Products",
        fields: [
          { id: "product", label: "Product" },
          { id: "unit", label: "Unit" },
          { id: "quantity", label: "Quantity" },
          { id: "rate", label: "Rate" },
          { id: "discount", label: "Discount" },
          { id: "gst", label: "GST %" },
          { id: "add_product_button", label: "Add Button" },
          { id: "description", label: "Line Description / Specs" },
          { id: "optional", label: "Optional Item" },
        ],
      },
      {
        id: "content",
        label: "Letter",
        fields: [
          { id: "intro", label: "Opening Text" },
          { id: "terms", label: "Terms & Conditions" },
          { id: "notes", label: "Internal Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "leads",
    label: "Lead Fields",
    sections: [
      {
        id: "contact",
        label: "Contact",
        fields: [
          { id: "name", label: "Name" },
          { id: "company", label: "Company" },
          { id: "mobile", label: "Mobile" },
          { id: "altmobile", label: "Alternate Mobile" },
          { id: "email", label: "Email" },
          { id: "gstin", label: "GSTIN" },
        ],
      },
      {
        id: "address",
        label: "Address",
        fields: [
          { id: "address", label: "Address" },
          { id: "city", label: "City" },
          { id: "state", label: "State" },
          { id: "pincode", label: "Pincode" },
        ],
      },
      {
        id: "enquiry",
        label: "Enquiry",
        fields: [
          { id: "source", label: "Source" },
          { id: "subsource", label: "Campaign / Ad" },
          { id: "requirement", label: "Requirement" },
          { id: "products", label: "Products" },
          { id: "expectedvalue", label: "Expected Value" },
          { id: "temperature", label: "Hot / Warm / Cold" },
          { id: "owner", label: "Owner" },
          { id: "stage", label: "Stage" },
          { id: "linkparty", label: "Link Any Party" },
          { id: "tags", label: "Tags" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "services",
    label: "Service Form",
    sections: [
      {
        id: "general",
        label: "General Details",
        fields: [
          { id: "name", label: "Name" },
          { id: "status", label: "Status" },
          { id: "categoryid", label: "Category" },
          { id: "description", label: "Description" },
          { id: "serviceaccount", label: "Service Account" },
        ],
      },
      {
        id: "pricing",
        label: "Price & Tax",
        fields: [
          { id: "pricingunit", label: "Price Basis" },
          { id: "gst", label: "GST %" },
          { id: "saccode", label: "SAC Code" },
          { id: "taxinclusive", label: "Rate Includes GST" },
          { id: "visitcharge", label: "Visit Charge" },
          { id: "uom", label: "Unit of Measure" },
        ],
      },
      {
        id: "booking",
        label: "Booking",
        fields: [
          { id: "duration", label: "Duration" },
          { id: "bufferminutes", label: "Buffer Minutes" },
          { id: "capacity", label: "Capacity Per Slot" },
          { id: "requiresappointment", label: "Requires Appointment" },
          { id: "locationType", label: "Where Done" },
          { id: "availabilityslots", label: "Availability Slots" },
          { id: "staffids", label: "Staff Who Can Do It" },
          { id: "commission", label: "Staff Commission %" },
        ],
      },
      {
        id: "after_service",
        label: "After Service",
        fields: [
          { id: "nextduedays", label: "Next Service Due (Days)" },
          { id: "warrantydays", label: "Warranty (Days)" },
          { id: "isRecurring", label: "Recurring" },
          { id: "materials", label: "Materials Used" },
          { id: "checklist", label: "Checklist" },
          { id: "remarks", label: "Remarks" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  // Optional fields only: these forms hide them through <FormRules>.
  {
    moduleId: "branches",
    label: "Branch Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "branchname", label: "Branch Name" },
          { id: "mobile", label: "Mobile" },
          { id: "email", label: "Email" },
          { id: "password", label: "Password" },
          { id: "status", label: "Status" },
          { id: "location", label: "Location" },
          { id: "phone", label: "Phone Number" },
          { id: "address", label: "Address" },
          { id: "city", label: "City" },
          { id: "pincode", label: "Pincode" },
          { id: "gstin", label: "GSTIN" },
          { id: "legalName", label: "Legal Name" },
          { id: "state", label: "State" },
          { id: "logo", label: "Branch Logo" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "pricelists",
    label: "Price List Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "name", label: "Name" },
          { id: "description", label: "Description" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "salesroutes",
    label: "Sales Route Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "routename", label: "Route Name" },
          { id: "salesmanid", label: "Salesman" },
          { id: "description", label: "Description / Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "stockadjustments",
    label: "Stock Adjustment Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "adjustmentdate", label: "Adjustment Date" },
          { id: "type", label: "Type" },
          { id: "reason", label: "Reason / Narration" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "transferstock",
    label: "Transfer Stock Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "tobranchid", label: "To Branch" },
          { id: "transferdate", label: "Transfer Date" },
          { id: "narration", label: "Narration / Remarks" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "appointments",
    label: "Appointment Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "partyacc", label: "Party" },
          { id: "customername", label: "Customer Name" },
          { id: "customermobile", label: "Mobile" },
          { id: "billdate", label: "Date" },
          { id: "staffid", label: "Staff" },
          { id: "duration", label: "Duration" },
          { id: "membershipid", label: "Use Membership" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "jobcards",
    label: "Job Card Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "billNumber", label: "Number" },
          { id: "billdate", label: "Date" },
          { id: "partyacc", label: "Party" },
          { id: "customername", label: "Customer Name" },
          { id: "customermobile", label: "Mobile" },
          { id: "productserviceid", label: "Item" },
          { id: "devicename", label: "Device / Model" },
          { id: "serial", label: "Serial / IMEI" },
          { id: "problem", label: "Problem Reported" },
          { id: "accessories", label: "Accessories Received" },
          { id: "approvedAt", label: "Approved On" },
          { id: "technicianid", label: "Technician" },
          { id: "promisedate", label: "Promised Date" },
          { id: "warrantydays", label: "Warranty on Repair" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "contracts",
    label: "AMC / Warranty Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "partyacc", label: "Party" },
          { id: "contractType", label: "Type" },
          { id: "contractStatus", label: "Status" },
          { id: "title", label: "Title" },
          { id: "startdate", label: "Start Date" },
          { id: "enddate", label: "End Date" },
          { id: "visitsallowed", label: "Visits Allowed" },
          { id: "visitsdone", label: "Visits Done" },
          { id: "amount", label: "Amount" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "memberships",
    label: "Membership Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "planid", label: "Plan" },
          { id: "partyacc", label: "Party" },
          { id: "customername", label: "Customer Name" },
          { id: "customermobile", label: "Mobile" },
          { id: "startdate", label: "Start Date" },
          { id: "enddate", label: "End Date" },
          { id: "sessions", label: "Sessions" },
          { id: "amount", label: "Amount" },
          { id: "memberStatus", label: "Status" },
          { id: "notes", label: "Notes" },
          { id: "validitydays", label: "Plan: Validity Days" },
          { id: "services", label: "Plan: Services Covered" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "bom",
    label: "BOM Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "item", label: "Item to Make" },
          { id: "unit", label: "Unit" },
          { id: "qty", label: "Quantity" },
          { id: "name", label: "Name" },
          { id: "overhead", label: "Overhead / Run" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "workorders",
    label: "Work Order Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "orderline", label: "From Sales Order" },
          { id: "billNumber", label: "Number" },
          { id: "billdate", label: "Date" },
          { id: "item", label: "Item to Make" },
          { id: "bomid", label: "BOM" },
          { id: "qty", label: "Quantity" },
          { id: "unit", label: "Unit" },
          { id: "duedate", label: "Due Date" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "production",
    label: "Production Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "billNumber", label: "Number" },
          { id: "billdate", label: "Date" },
          { id: "workorderid", label: "Work Order" },
          { id: "bomid", label: "BOM" },
          { id: "runs", label: "Runs of BOM" },
          { id: "qcstatus", label: "QC Status" },
          { id: "batchnumber", label: "Batch No." },
          { id: "serials", label: "Serial Nos." },
          { id: "labourcost", label: "Labour Cost" },
          { id: "overhead", label: "Overhead" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "promotions",
    label: "Promotion Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "promotiondate", label: "Date" },
          { id: "staffid", label: "Staff" },
          { id: "partyid", label: "Party (Store)" },
          { id: "storename", label: "Store Name" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "announcements",
    label: "Announcement Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "title", label: "Title" },
          { id: "message", label: "Message" },
          { id: "priority", label: "Priority" },
          { id: "branchid", label: "Branch" },
          { id: "link", label: "Link" },
          { id: "startAt", label: "Show From" },
          { id: "expireAt", label: "Show Until" },
        ],
      },
      {
        id: "audience",
        label: "Audience",
        fields: [
          { id: "staffIds", label: "Particular Staff" },
          { id: "partyChannels", label: "Channel-wise" },
          { id: "partyIds", label: "Particular Parties" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "supporttickets",
    label: "Support Ticket Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "subject", label: "Subject" },
          { id: "category", label: "Category" },
          { id: "priority", label: "Priority" },
          { id: "partyid", label: "Party" },
          { id: "assignedto", label: "Assigned To" },
          { id: "description", label: "Details" },
          { id: "reply", label: "Reply" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "followups",
    label: "Follow Up Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "leadid", label: "Lead" },
          { id: "type", label: "Type" },
          { id: "assignedto", label: "Assign To" },
          { id: "outcome", label: "Outcome" },
          { id: "nextType", label: "Next Follow Up Type" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "chargerules",
    label: "Charge Rule Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "name", label: "Name" },
          { id: "ledgerid", label: "Post to Ledger" },
          { id: "chargeType", label: "Charge Type" },
          { id: "value", label: "Amount / Percent" },
          { id: "onlyWhenDeliveryBoy", label: "Only When Delivery Boy" },
          { id: "active", label: "Active" },
          { id: "gstpercent", label: "GST %" },
          { id: "minOrderValue", label: "Apply if Order ≥" },
          { id: "freeAboveValue", label: "Free Above" },
          { id: "applyTo", label: "Apply To" },
          { id: "paymentType", label: "Payment Type" },
          { id: "priority", label: "Priority" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "accountledgers",
    label: "Account Ledger Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "ledgername", label: "Ledger Name" },
          { id: "accountgroupid", label: "Account Group" },
          { id: "ledgertype", label: "Ledger Type" },
          { id: "openingbalance", label: "Opening Balance" },
          { id: "openingbalancetype", label: "Balance Type" },
          { id: "status", label: "Status" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "loyalty",
    label: "Loyalty Points Fields",
    sections: [
      {
        id: "details",
        label: "Adjust Points",
        fields: [
          { id: "partyid", label: "Party" },
          { id: "points", label: "Points" },
          { id: "note", label: "Note" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "batches",
    label: "Batch Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "batchno", label: "Batch No." },
          { id: "expirydate", label: "Expiry Date" },
          { id: "qty", label: "Quantity" },
          { id: "mfgdate", label: "Mfg Date" },
          { id: "branchid", label: "Branch" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "restaurant",
    label: "Restaurant Table Fields",
    sections: [
      {
        id: "table",
        label: "Table",
        fields: [
          { id: "name", label: "Name" },
          { id: "moveto", label: "Move Table" },
          { id: "area", label: "Area" },
          { id: "seats", label: "Seats" },
          { id: "sortorder", label: "Sort Order" },
        ],
      },
      {
        id: "order",
        label: "Table Order",
        fields: [
          { id: "covers", label: "Guests" },
          { id: "waiter", label: "Waiter" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "prescriptions",
    label: "Prescription Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "partyacc", label: "Party" },
          { id: "customername", label: "Customer Name" },
          { id: "billdate", label: "Date" },
          { id: "customermobile", label: "Mobile" },
          { id: "staffid", label: "Doctor" },
          { id: "complaints", label: "Complaints" },
          { id: "diagnosis", label: "Diagnosis" },
          { id: "tests", label: "Tests" },
          { id: "advice", label: "Advice" },
          { id: "nextvisit", label: "Next Visit" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "tailoring",
    label: "Tailoring Order Fields",
    sections: [
      {
        id: "details",
        label: "Details",
        fields: [
          { id: "partyacc", label: "Party" },
          { id: "customername", label: "Customer Name" },
          { id: "billdate", label: "Date" },
          { id: "customermobile", label: "Mobile" },
          { id: "trialdate", label: "Trial Date" },
          { id: "deliverydate", label: "Delivery Date" },
          { id: "staffid", label: "Tailor" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "attendance",
    label: "Attendance & Leave Fields",
    sections: [
      {
        id: "manual",
        label: "Manual Punch",
        fields: [
          { id: "staffid", label: "Staff" },
          { id: "status", label: "Status" },
          { id: "type", label: "Type" },
          { id: "date", label: "Date" },
          { id: "name", label: "Name" },
          { id: "code", label: "Code" },
          { id: "totalDaysPerYear", label: "Days / Year" },
          { id: "accrualType", label: "Accrual" },
          { id: "leavetypeid", label: "Leave Type" },
          { id: "fromDate", label: "From" },
          { id: "toDate", label: "To" },
          { id: "totalDays", label: "Total Days" },
          { id: "reason", label: "Reason" },
          { id: "rejectionReason", label: "Rejection Reason" },
          { id: "year", label: "Year" },
          { id: "allocated", label: "Allocated Days" },
          { id: "scanType", label: "Punch Type" },
          { id: "timestamp", label: "Timestamp" },
          { id: "latitude", label: "Latitude" },
          { id: "longitude", label: "Longitude" },
          { id: "address", label: "Address" },
          { id: "source", label: "Source" },
          { id: "remarks", label: "Remarks" },
        ],
      },
      {
        id: "daily",
        label: "Daily Record",
        fields: [
          { id: "firstPunchIn", label: "First Punch In" },
          { id: "lastPunchOut", label: "Last Punch Out" },
          { id: "notes", label: "Notes" },
        ],
      },
      {
        id: "leavetype",
        label: "Leave Type",
        fields: [
          { id: "description", label: "Description" },
          { id: "carryForward", label: "Carry Forward" },
          { id: "maxCarryForward", label: "Max C/F Days" },
          { id: "isPaid", label: "Paid Leave" },
          { id: "allowHalfDay", label: "Allow Half Day" },
          { id: "requiresApproval", label: "Requires Approval" },
          { id: "requiresAttachment", label: "Requires Attachment" },
        ],
      },
      {
        id: "leaverequest",
        label: "Leave Request",
        fields: [
          { id: "halfDay", label: "Half Day" },
          { id: "halfDaySession", label: "Half Day Session" },
        ],
      },
      {
        id: "allocation",
        label: "Leave Allocation",
        fields: [
          { id: "carriedForward", label: "Carried Forward" },
        ],
      },
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "save_button", label: "Save Button" },
        ],
      },
    ],
  },
  {
    moduleId: "posdashboard",
    label: "POS Buttons",
    sections: [
      {
        id: "buttons",
        label: "Buttons",
        fields: [
          { id: "new_party", label: "+ New Party (Alt+N)" },
          { id: "hold", label: "Hold (F8)" },
          { id: "recall", label: "Recall (F9)" },
          { id: "clear", label: "Clear (F10)" },
        ],
      },
    ],
  },
];

// Same order as Business Modules (section, then module), with Branch first.
const sectionRank = new Map<string, number>();
MODULES.forEach((m) => { if (!sectionRank.has(m.section)) sectionRank.set(m.section, sectionRank.size); });
const rankOf = (id: string) => {
  if (id === "branches") return -1;
  const i = MODULES.findIndex((m) => m.id === id);
  return i < 0 ? 1e6 : (sectionRank.get(MODULES[i].section) ?? 0) * 1000 + i;
};

/** False for an opt-in field (defaultOff), which stays hidden until switched on. */
export const fieldDefaultOn = (moduleId: string, fieldId: string): boolean =>
  !FORMS.some((c) => c.moduleId === moduleId && c.sections.some((s) => s.fields.some((f) => f.id === fieldId && f.defaultOff)));

export const FORM_PERMISSIONS_CONFIG: FormConfig[] = [...FORMS].sort((a, b) => rankOf(a.moduleId) - rankOf(b.moduleId));
