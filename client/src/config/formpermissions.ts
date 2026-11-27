export type FormFieldConfig = {
  id: string;
  label: string;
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

const masterForm = (moduleId: string, label: string, extra: FormFieldConfig[] = []): FormConfig => ({
  moduleId, label, sections: [{ id: "details", label: "Details", fields: extra }],
});

export const FORM_PERMISSIONS_CONFIG: FormConfig[] = [
  masterForm("categories", "Category Form", [{ id: "image", label: "Image" }]),
  masterForm("subcategories", "Sub Category Form", [{ id: "image", label: "Image" }]),
  masterForm("units", "Unit Form", [{ id: "uqc", label: "GST Unit (UQC)" }]),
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
      }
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
          { id: "profilepicture", label: "Profile Picture" },
          { id: "status", label: "Status" },
        ],
      }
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
      }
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
      }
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
      }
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
      }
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
      }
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
      }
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
          { id: "date", label: "Date" },
          { id: "category", label: "Category" },
          { id: "paymenttype", label: "Payment Type" },
          { id: "paymentledger", label: "Payment Account Ledger" },
          { id: "narration", label: "Narration" },
          { id: "notes", label: "Notes" },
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
      }
    ]
  },
  {
    moduleId: "transactions",
    label: "Transaction Fields",
    sections: [
      {
        id: "transaction_info",
        label: "Transaction Info",
        fields: [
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
      }
    ]
  },
  {
    moduleId: "payments",
    label: "Payment Fields",
    sections: [
      {
        id: "payment_info",
        label: "Payment Info",
        fields: [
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
      }
    ]
  },
  {
    moduleId: "quotations",
    label: "Quotation Fields",
    sections: [
      {
        id: "main_details",
        label: "Main Details",
        fields: [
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
          { id: "tags", label: "Tags" },
          { id: "notes", label: "Notes" },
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
          { id: "location", label: "Location" },
          { id: "phone", label: "Phone Number" },
          { id: "address", label: "Address" },
          { id: "city", label: "City" },
          { id: "pincode", label: "Pincode" },
          { id: "logo", label: "Branch Logo" },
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
          { id: "description", label: "Description" },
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
          { id: "description", label: "Description / Notes" },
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
          { id: "reason", label: "Reason / Narration" },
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
          { id: "narration", label: "Narration / Remarks" },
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
          { id: "staffid", label: "Staff" },
          { id: "duration", label: "Duration" },
          { id: "membershipid", label: "Use Membership" },
          { id: "notes", label: "Notes" },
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
          { id: "visitsallowed", label: "Visits Allowed" },
          { id: "visitsdone", label: "Visits Done" },
          { id: "amount", label: "Amount" },
          { id: "notes", label: "Notes" },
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
          { id: "sessions", label: "Sessions" },
          { id: "amount", label: "Amount" },
          { id: "memberStatus", label: "Status" },
          { id: "notes", label: "Notes" },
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
          { id: "overhead", label: "Overhead / Run" },
          { id: "notes", label: "Notes" },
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
          { id: "duedate", label: "Due Date" },
          { id: "notes", label: "Notes" },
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
          { id: "qcstatus", label: "QC Status" },
          { id: "batchnumber", label: "Batch No." },
          { id: "serials", label: "Serial Nos." },
          { id: "labourcost", label: "Labour Cost" },
          { id: "overhead", label: "Overhead" },
          { id: "notes", label: "Notes" },
        ],
      },
    ],
  },
];
