import { accountGroupTypeDefs } from "./accountgroups";
import { stockMoveTypeDefs } from "./stockmove";
import { accountLedgerTypeDefs } from "./accountledgers";
import { accountTypeDefs } from "./accounts";
import { adminTypeDefs } from "./admin";
import { branchTypeDefs } from "./branches";
import { brandTypeDefs } from "./brands";
import { categoryTypeDefs } from "./categories";
import { modelTypeDefs } from "./models";
import { paymentTypeDefs } from "./payments";
import { productGroupTypeDefs } from "./productgroups";
import { productServiceTypeDefs } from "./products";
import { purchaseInvoiceTypeDefs } from "./purchaseinvoice";
import { salesInvoiceTypeDefs } from "./salesinvoice";
import { staffAccountTypeDefs } from "./staffaccounts";
import { sizeTypeDefs } from "./size";
import { subCategoryTypeDefs } from "./subcategories";
import { transactionTypeDefs } from "./transactions";
import { transferStockTypeDefs } from "./transferstock";
import { unitTypeDefs } from "./units";
import { uploadTypeDefs } from "./uploads";
import { expenseNoteTypeDefs } from "./expensenote";
import { expenseClaimTypeDefs } from "./expenseclaim";
import { announcementTypeDefs } from "./announcement";
import { channelTypeDefs } from "./channel";
import { stockAdjustmentTypeDefs } from "./stockadjustments";
import { promotionTypeDefs } from "./promotion";
import { salesRouteSchema } from "./salesroutes";
import { priceListTypeDefs } from "./pricelists";
import { salesOrderTypeDefs } from "./salesorder";
import { purchaseOrderTypeDefs } from "./purchaseorder";
import { attendanceTypeDefs } from "./attendance";
import { salesReturnTypeDefs } from "./salesreturn";
import { geocodeTypeDefs } from "./geocode";
import { purchaseReturnTypeDefs } from "./purchasereturn";
import { adminSettingsTypeDefs } from "./adminsettings";
import { permissionsTypeDefs } from "./permissions";
import { chargeRuleTypeDefs } from "./chargerule";
import { visitTypeDefs } from "./visit";
import { salesmanReportTypeDefs } from "./salesmanreport";
import { locationPingTypeDefs } from "./locationping";
import { notificationTypeDefs } from "./notifications";
import { accountDeletionTypeDefs } from "./accountdeletionrequest";
import { commonTypeDefs } from "./common";
import { offlineDeviceTypeDefs } from "./offlinedevice";
import { syncTypeDefs } from "./sync";
import { deliveryChallanTypeDefs } from "./deliverychallan";
import { leadTypeDefs } from "./lead";
import { quotationTypeDefs } from "./quotation";
import { manufacturingTypeDefs } from "./manufacturing";
import { serviceTypeDefs } from "./service";
import { servicesTypeDefs } from "./services";
import { aiTypeDefs } from "./ai";
import { insightTypeDefs } from "./insight";
import { leadSourceTypeDefs } from "./leadsource";
import { platformLeadTypeDefs } from "./platformlead";
import { accessRoleTypeDefs } from "./accessroles";
import { supportTicketTypeDefs } from "./supportticket";
import { bookingTypeDefs } from "./booking";
import { supplierPortalTypeDefs } from "./supplierportal";
import { customerPortalTypeDefs } from "./customerportal";
import { panelLoginTypeDefs } from "./panellogin";
import { loyaltyTypeDefs } from "./loyalty";
import { clinicTypeDefs } from "./clinic";
import { batchTypeDefs } from "./batches";
import { serialTypeDefs } from "./serials";
import { tailoringTypeDefs } from "./tailoring";
import { jewelleryTypeDefs } from "./jewellery";
import { restaurantTypeDefs } from "./restaurant";

export const typeDefs = [
  branchTypeDefs,
  categoryTypeDefs,
  subCategoryTypeDefs,
  sizeTypeDefs,
  brandTypeDefs,
  modelTypeDefs,
  productGroupTypeDefs,
  accountGroupTypeDefs,
  accountLedgerTypeDefs,
  accountTypeDefs,
  unitTypeDefs,
  staffAccountTypeDefs,
  uploadTypeDefs,
  productServiceTypeDefs,
  salesInvoiceTypeDefs,
  purchaseInvoiceTypeDefs,
  transferStockTypeDefs,
  adminTypeDefs,
  transactionTypeDefs,
  paymentTypeDefs,
  expenseNoteTypeDefs,
  expenseClaimTypeDefs,
  announcementTypeDefs,
  channelTypeDefs,
  stockAdjustmentTypeDefs,
  promotionTypeDefs,
  salesRouteSchema,
  priceListTypeDefs,
  salesOrderTypeDefs,
  purchaseOrderTypeDefs,
  attendanceTypeDefs,
  salesReturnTypeDefs,
  geocodeTypeDefs,
  purchaseReturnTypeDefs,
  adminSettingsTypeDefs,
  permissionsTypeDefs,
  chargeRuleTypeDefs,
  visitTypeDefs,
  salesmanReportTypeDefs,
  locationPingTypeDefs,
  notificationTypeDefs,
  accountDeletionTypeDefs,
  commonTypeDefs,
  offlineDeviceTypeDefs,
  syncTypeDefs,
  deliveryChallanTypeDefs,
  leadTypeDefs,
  quotationTypeDefs,
  manufacturingTypeDefs,
  serviceTypeDefs,
  servicesTypeDefs,
  aiTypeDefs,
  insightTypeDefs,
  leadSourceTypeDefs,
  platformLeadTypeDefs,
  stockMoveTypeDefs,
  accessRoleTypeDefs,
  supportTicketTypeDefs,
  bookingTypeDefs,
  supplierPortalTypeDefs,
  customerPortalTypeDefs,
  panelLoginTypeDefs,
  loyaltyTypeDefs,
  clinicTypeDefs,
  batchTypeDefs,
  serialTypeDefs,
  tailoringTypeDefs,
  jewelleryTypeDefs,
  restaurantTypeDefs,
];