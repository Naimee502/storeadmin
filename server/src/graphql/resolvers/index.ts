import { accountGroupResolvers } from "./accountgroups";
import { withSalesmanItems } from "../../utils/salesmanitems";
import { accountLedgerResolvers } from "./accountledgers";
import { accountResolvers } from "./accounts";
import { adminResolvers } from "./admin";
import { branchResolvers } from "./branches";
import { brandResolvers } from "./brands";
import { categoryResolvers } from "./categories";
import { modelResolvers } from "./models";
import { paymentResolvers } from "./payments";
import { productGroupResolvers } from "./productgroups";
import { productServiceResolvers } from "./products";
import { productImportResolvers } from "./productimport";
import { purchaseInvoiceResolvers } from "./purchaseinvoice";
import { salesInvoiceResolvers } from "./salesinvoice";
import { staffAccountResolvers } from "./staffaccounts";
import { sizeResolvers } from "./size";
import { subCategoryResolvers } from "./subcategories";
import { transactionResolvers } from "./transactions";
import { transferStockResolvers } from "./transferstock";
import { unitResolvers } from "./units";
import { uploadResolvers } from "./uploads";
import { expenseNoteResolvers } from "./expensenote";
import { expenseClaimResolvers } from "./expenseclaim";
import { announcementResolvers } from "./announcement";
import { channelResolvers } from "./channel";
import { stockAdjustmentResolvers } from "./stockadjustments";
import { promotionResolvers } from "./promotion";
import { salesRouteResolvers } from "./salesroutes";
import { priceListResolvers } from "./pricelists";
import { salesOrderResolvers } from "./salesorder";
import { purchaseOrderResolvers } from "./purchaseorder";
import { attendanceResolvers } from "./attendance";
import { salesReturnResolvers } from "./salesreturn";
import { loyaltyResolvers } from "./loyalty";
import { withLoyalty } from "../../utils/loyalty";
import { geocodeResolvers } from "./geocode";
import { purchaseReturnResolvers } from "./purchasereturn";
import { adminSettingsResolvers } from "./adminsettings";
import { permissionsResolvers } from "./permissions";
import { chargeRuleResolvers } from "./chargerule";
import { visitResolvers } from "./visit";
import { salesmanReportResolvers } from "./salesmanreport";
import { locationPingResolvers } from "./locationping";
import { notificationResolvers } from "./notifications";
import { accountDeletionResolvers } from "./accountdeletionrequest";
import { commonResolvers } from "./common";
import { offlineDeviceResolvers } from "./offlinedevice";
import { syncResolvers } from "./sync";
import { deliveryChallanResolvers } from "./deliverychallan";
import { DeliveryChallan } from "../../models/deliverychallan";
import { leadResolvers } from "./lead";
import { Lead, Followup } from "../../models/lead";
import { quotationResolvers } from "./quotation";
import { Quotation } from "../../models/quotation";
import { manufacturingResolvers } from "./manufacturing";
import { serviceResolvers } from "./service";
import { servicesResolvers } from "./services";
import { aiResolvers } from "./ai";
import { insightResolvers } from "./insight";
import { Appointment, JobCard, Contract, MembershipPlan, Membership } from "../../models/service";
import { Bom, WorkOrder, ProductionEntry } from "../../models/manufacturing";
import { leadSourceResolvers } from "./leadsource";
import { accessRoleResolvers } from "./accessroles";
import { supportTicketResolvers } from "./supportticket";
import { bookingResolvers } from "./booking";
import { supplierPortalResolvers } from "./supplierportal";
import { customerPortalResolvers } from "./customerportal";
import { clinicResolvers } from "./clinic";
import { batchResolvers } from "./batches";
import { withBatches } from "../../utils/batches";
import { serialResolvers } from "./serials";
import { jewelleryResolvers, withJewellery } from "./jewellery";
import { withBranchMasters, withSplitOrders, withSplitPayments } from "../../utils/branchwise";
import { restaurantResolvers } from "./restaurant";
import { withSerials } from "../../utils/serials";
import { withRxNotify } from "../../utils/clinic";
import { panelLoginResolvers } from "./panellogin";
import { withCustomerNotify } from "../../utils/customerportal";

import { withOfflineActions, withOfflineWrites } from "../../utils/offlinesync";
import { guardResolvers, hidePasswords, hideFromAnonymous } from "../../utils/authguard";
import { withSupplierNotify } from "../../utils/supplierdocs";
import { typeDefs } from "../schema";
import { stockMoveResolvers } from "./stockmove";
import { SalesOrder } from "../../models/salesorder";
import { SalesInvoice } from "../../models/salesinvoice";
import { PurchaseOrder } from "../../models/purchaseorder";
import { Unit } from "../../models/units";
import { Category } from "../../models/categories";
import { SubCategory } from "../../models/subcategories";
import { Brand } from "../../models/brands";
import { Model } from "../../models/models";
import { Size } from "../../models/size";
import { ProductGroup } from "../../models/productgroups";
import { ProductService } from "../../models/products";
import { Account } from "../../models/accounts";
import { AccountLedger } from "../../models/accountledgers";
import { ExpenseNote } from "../../models/expensenote";
import { Transaction } from "../../models/transactions";
import { ExpenseClaim } from "../../models/expenseclaim";
import { Visit } from "../../models/visit";
import { AccountGroup } from "../../models/accountgroups";
import { Channel } from "../../models/channel";
import { ChargeRule } from "../../models/chargerule";
import { PriceList } from "../../models/pricelists";
import { PriceAssignment } from "../../models/priceassignments";
import { SalesRoute } from "../../models/salesroutes";
import { Holiday, LeaveType } from "../../models/attendance";

const guarded = guardResolvers([
  hidePasswords,
  stockMoveResolvers,
  branchResolvers,
  withBranchMasters(withOfflineWrites(categoryResolvers, { model: Category, typename: "Category", tenant: "admin", add: "addCategory", edit: "editCategory", del: "deleteCategory", isoUpdatedAt: true }), { model: Category, add: "addCategory", edit: "editCategory", del: "deleteCategory", reset: "resetCategory", usedBy: ["categoryid"], subOf: true }),
  withBranchMasters(withOfflineWrites(subCategoryResolvers, { model: SubCategory, typename: "SubCategory", tenant: "admin", add: "addSubCategory", edit: "editSubCategory", del: "deleteSubCategory", isoUpdatedAt: true }), { model: SubCategory, add: "addSubCategory", edit: "editSubCategory", del: "deleteSubCategory", reset: "resetSubCategory", usedBy: ["subcategoryid"] }),
  withBranchMasters(withOfflineWrites(sizeResolvers, { model: Size, typename: "Size", tenant: "admin", add: "addSize", edit: "editSize", del: "deleteSize", isoUpdatedAt: true }), { model: Size, add: "addSize", edit: "editSize", del: "deleteSize", reset: "resetSize", usedBy: ["sizeid"] }),
  withBranchMasters(withOfflineWrites(brandResolvers, { model: Brand, typename: "Brand", tenant: "admin", add: "addBrand", edit: "editBrand", del: "deleteBrand", isoUpdatedAt: true }), { model: Brand, add: "addBrand", edit: "editBrand", del: "deleteBrand", reset: "resetBrand", usedBy: ["brandid"] }),
  withBranchMasters(withOfflineWrites(modelResolvers, { model: Model, typename: "Model", tenant: "admin", add: "addModel", edit: "editModel", del: "deleteModel", isoUpdatedAt: true }), { model: Model, add: "addModel", edit: "editModel", del: "deleteModel", reset: "resetModel", usedBy: ["modelid"] }),
  withBranchMasters(withOfflineWrites(productGroupResolvers, { model: ProductGroup, typename: "ProductGroup", tenant: "admin", add: "addProductGroup", edit: "editProductGroup", del: "deleteProductGroup", isoUpdatedAt: true }), { model: ProductGroup, add: "addProductGroup", edit: "editProductGroup", del: "deleteProductGroup", reset: "resetProductGroup", usedBy: ["groupid"] }),
  withOfflineWrites(accountGroupResolvers, { model: AccountGroup, typename: "AccountGroup", tenant: "admin", add: "addAccountGroup", edit: "editAccountGroup", del: "deleteAccountGroup", isoUpdatedAt: true }),
  withOfflineWrites(accountLedgerResolvers, { model: AccountLedger, typename: "AccountLedger", tenant: "admin", add: "addAccountLedger", edit: "editAccountLedger", del: "deleteAccountLedger" }),
  withOfflineWrites(accountResolvers, { model: Account, typename: "Account", tenant: "admin", add: "addAccount", edit: "editAccount", del: "deleteAccount" }),
  withBranchMasters(withOfflineWrites(unitResolvers, { model: Unit, typename: "Unit", tenant: "admin", add: "addUnit", edit: "editUnit", del: "deleteUnit", isoUpdatedAt: true }), { model: Unit, add: "addUnit", edit: "editUnit", del: "deleteUnit", reset: "resetUnit", usedBy: ["productvariants.baseunitid", "productvariants.purchaseunitid", "productvariants.unitprices.unitid"] }),
  staffAccountResolvers,
  uploadResolvers,
  withOfflineWrites(productServiceResolvers, { model: ProductService, typename: "ProductService", tenant: "adminid", add: "addProductService", edit: "updateProductService", del: "deleteProductService" }),
  withOfflineWrites(servicesResolvers, { model: ProductService, typename: "ProductService", tenant: "adminid", add: "addService", edit: "updateService", del: "deleteService" }),
  productImportResolvers,
  withOfflineActions(withBatches(withSerials(withLoyalty(withJewellery(salesInvoiceResolvers), "SalesInvoice"), "SalesInvoice", ["addSalesInvoice", "editSalesInvoice", "deleteSalesInvoice", "resetSalesInvoice", "cancelSalesInvoice", "reopenSalesInvoice", "convertSalesOrderToInvoice"]), "SalesInvoice", ["addSalesInvoice", "editSalesInvoice", "deleteSalesInvoice", "resetSalesInvoice", "cancelSalesInvoice", "reopenSalesInvoice", "convertSalesOrderToInvoice"], true), SalesInvoice, ["markSalesInvoiceDispatched", "markSalesInvoiceDelivered", "assignInvoiceDeliveryBoy", "saveInvoiceGstDetails"]),
  withBatches(withSerials(withSupplierNotify(purchaseInvoiceResolvers), "PurchaseInvoice", ["addPurchaseInvoice", "editPurchaseInvoice", "deletePurchaseInvoice", "resetPurchaseInvoice", "cancelPurchaseInvoice", "reopenPurchaseInvoice", "convertPurchaseOrderToInvoice"]), "PurchaseInvoice", ["addPurchaseInvoice", "editPurchaseInvoice", "deletePurchaseInvoice", "resetPurchaseInvoice", "cancelPurchaseInvoice", "reopenPurchaseInvoice", "convertPurchaseOrderToInvoice"]),
  withBatches(transferStockResolvers, "TransferStock", ["addTransferStock", "editTransferStock", "deleteTransferStock", "resetTransferStock"]),
  adminResolvers,
  withOfflineWrites(transactionResolvers, { model: Transaction, typename: "Transaction", tenant: "adminid", add: "addTransaction", edit: "editTransaction", del: "deleteTransaction" }),
  withSplitPayments(withSupplierNotify(paymentResolvers)),
  withOfflineWrites(expenseNoteResolvers, { model: ExpenseNote, typename: "ExpenseNote", tenant: "adminid", add: "addExpenseNote", edit: "editExpenseNote", del: "deleteExpenseNote" }),
  withOfflineWrites(expenseClaimResolvers, { model: ExpenseClaim, typename: "ExpenseClaim", tenant: "adminid", add: "addExpenseClaim", edit: "editExpenseClaim", del: "deleteExpenseClaim" }),
  announcementResolvers,
  withOfflineWrites(channelResolvers, { model: Channel, typename: "Channel", tenant: "admin", add: "createChannel", edit: "updateChannel", del: "deleteChannel" }),
  promotionResolvers,
  withBatches(stockAdjustmentResolvers, "StockAdjustment", ["createStockAdjustment", "updateStockAdjustment", "deleteStockAdjustment", "cancelStockAdjustment", "resetStockAdjustment"]),
  withOfflineWrites(salesRouteResolvers, { model: SalesRoute, typename: "SalesRoute", tenant: "adminid", add: "createSalesRoute", edit: "updateSalesRoute", del: "deleteSalesRoute" }),
  withOfflineWrites(
    withOfflineWrites(priceListResolvers, { model: PriceList, typename: "PriceList", tenant: "adminid", add: "createPriceList", edit: "updatePriceList", del: "deletePriceList" }),
    { model: PriceAssignment, typename: "PriceAssignment", tenant: "adminid", add: "createPriceAssignment", edit: "updatePriceAssignment", del: "deletePriceAssignment" }
  ),
  withSalesmanItems(withSplitOrders(withOfflineActions(withBatches(withLoyalty(salesOrderResolvers, "SalesOrder"), "SalesOrder", ["confirmSalesOrder", "markSalesOrderDispatched", "markSalesOrderDelivered"]), SalesOrder, ["confirmSalesOrder", "markSalesOrderDispatched", "markSalesOrderDelivered", "assignOrderDeliveryBoy"]))),
  withSupplierNotify(withOfflineActions(purchaseOrderResolvers, PurchaseOrder, ["confirmPurchaseOrder", "markPurchaseOrderReceived"])),
  withOfflineWrites(
    withOfflineWrites(attendanceResolvers, { model: Holiday, typename: "Holiday", tenant: "adminid", add: "addHoliday", edit: "editHoliday", del: "deleteHoliday" }),
    { model: LeaveType, typename: "LeaveType", tenant: "adminid", add: "addLeaveType", edit: "editLeaveType", del: "deleteLeaveType" }
  ),
  withBatches(withSerials(withLoyalty(salesReturnResolvers, "SalesReturn"), "SalesReturn", ["addSalesReturn", "editSalesReturn", "deleteSalesReturn", "resetSalesReturn"]), "SalesReturn", ["addSalesReturn", "editSalesReturn", "deleteSalesReturn", "resetSalesReturn"]),
  loyaltyResolvers,
  geocodeResolvers,
  withBatches(withSerials(purchaseReturnResolvers, "PurchaseReturn", ["addPurchaseReturn", "editPurchaseReturn", "deletePurchaseReturn", "resetPurchaseReturn"]), "PurchaseReturn", ["addPurchaseReturn", "editPurchaseReturn", "deletePurchaseReturn", "resetPurchaseReturn"], true),
  adminSettingsResolvers,
  permissionsResolvers,
  withOfflineWrites(chargeRuleResolvers, { model: ChargeRule, typename: "ChargeRule", tenant: "adminid", add: "addChargeRule", edit: "editChargeRule", del: "deleteChargeRule" }),
  withOfflineWrites(visitResolvers, { model: Visit, typename: "Visit", tenant: "adminid", add: "addVisit", edit: "editVisit", del: "deleteVisit" }),
  salesmanReportResolvers,
  locationPingResolvers,
  notificationResolvers,
  accountDeletionResolvers,
  commonResolvers,
  offlineDeviceResolvers,
  syncResolvers,
  withOfflineActions(withBatches(deliveryChallanResolvers, "DeliveryChallan", ["addDeliveryChallan", "editDeliveryChallan", "deleteDeliveryChallan", "resetDeliveryChallan", "markDeliveryChallanReturned"]), DeliveryChallan, ["editDeliveryChallan", "deleteDeliveryChallan", "markDeliveryChallanDelivered", "markDeliveryChallanReturned", "saveChallanEWayBill"]),
  withOfflineActions(
    withOfflineActions(leadResolvers, Lead, ["editLead", "deleteLead", "setLeadStage", "convertLeadToParty"]),
    Followup,
    ["editFollowup", "deleteFollowup", "completeFollowup"]
  ),
  withOfflineActions(quotationResolvers, Quotation, ["editQuotation", "deleteQuotation", "setQuotationStatus"]),
  leadSourceResolvers,
  accessRoleResolvers,
  supportTicketResolvers,
  bookingResolvers,
  supplierPortalResolvers,
  customerPortalResolvers,
  clinicResolvers,
  batchResolvers,
  serialResolvers,
  jewelleryResolvers,
  restaurantResolvers,
  panelLoginResolvers,
  aiResolvers,
  insightResolvers,
  withOfflineActions(
    withOfflineActions(
      withOfflineActions(manufacturingResolvers, Bom, ["editBom", "deleteBom"]),
      WorkOrder,
      ["editWorkOrder", "setWorkOrderStatus", "deleteWorkOrder"]
    ),
    ProductionEntry,
    ["editProductionEntry", "deleteProductionEntry"]
  ),
  [
    [Appointment, ["editAppointment", "setAppointmentStatus", "deleteAppointment"]],
    [JobCard, ["editJobCard", "setJobCardStatus", "deleteJobCard"]],
    [Contract, ["editContract", "deleteContract"]],
    [MembershipPlan, ["editMembershipPlan", "deleteMembershipPlan"]],
    [Membership, ["editMembership", "deleteMembership"]],
  ].reduce((r: any, [model, names]: any) => withOfflineActions(r, model, names), withRxNotify(withCustomerNotify(serviceResolvers))),
]);

export const resolvers = [...guarded, hideFromAnonymous(typeDefs, guarded)];
