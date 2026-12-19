import { Navigate, Route, Routes } from "react-router";
import PublicRoutes from "./publicroute";
import ProtectedRoutes from "./protectedroutes";
import Login from "../pages/login";
import Home from "../pages/home";
import Profile from "../pages/profile";
import Settings from "../pages/settings";
import BusinessSettings from "../pages/businesssettings";
import ForgotPassword from "../pages/forgotpassword";
import Branches from "../pages/branches";
import AddEditBranch from "../pages/branches/addedit";
import Categories from "../pages/categories";
import Sizes from "../pages/sizes";
import Brands from "../pages/brands";
import Models from "../pages/models";
import ProductGroups from "../pages/productgroups";
import AccountGroups from "../pages/accountgroups";
import Accounts from "../pages/accounts";
import Units from "../pages/units";
import Products from "../pages/products";
import AddEditProduct from "../pages/products/addedit";
import Services from "../pages/services";
import AddEditService from "../pages/services/addedit";
import SalesInvoices from "../pages/salesinvoice";
import AddEditSalesInvoice from "../pages/salesinvoice/addedit";
import PurchaseInvoices from "../pages/purchaseinvoice";
import AddEditPurchaseInvoice from "../pages/purchaseinvoice/addedit";
import TransferStock from "../pages/transferstock";
import AddEditTransferStock from "../pages/transferstock/addedit";
import DeletedAccountGroups from "../pages/accountgroups/deletedentries";
import DeletedAccounts from "../pages/accounts/deletedentries";
import DeletedBranches from "../pages/branches/deletedentries";
import DeletedBrands from "../pages/brands/deletedentries";
import DeletedCategories from "../pages/categories/deletedentries";
import DeletedModels from "../pages/models/deletedentries";
import DeletedProductGroups from "../pages/productgroups/deletedentries";
import DeletedSizes from "../pages/sizes/deletedentries";
import DeletedUnits from "../pages/units/deletedentries";
import DeletedProducts from "../pages/products/deletedentries";
import DeletedTransferStocks from "../pages/transferstock/deletedentries";
import DeletedSalesInvoices from "../pages/salesinvoice/deletedentries";
import DeletedPurchaseInvoices from "../pages/purchaseinvoice/deletedentries";
import SalesOrders from "../pages/salesorder";
import AddEditSalesOrder from "../pages/salesorder/addedit";
import DeletedSalesOrders from "../pages/salesorder/deletedentries";
import ChargeRules from "../pages/chargerules";
import ChargeRuleDeletedEntries from "../pages/chargerules/deletedentries";
import PurchaseOrders from "../pages/purchaseorder";
import AddEditPurchaseOrder from "../pages/purchaseorder/addedit";
import DeletedPurchaseOrders from "../pages/purchaseorder/deletedentries";
import AdminRegister from "../pages/adminregister";
import Subscription from "../pages/subscription";
import SubscriptionReview from "../pages/subscriptionreview";
import PlatformKeyGate from "../components/platformkeygate";
import AddEditAccount from "../pages/accounts/addedit";
import PartyView from "../pages/accounts/view";
import StaffView from "../pages/staffaccounts/view";
import AdminList from "../pages/adminregister/list";
import DeletedAdmins from "../pages/adminregister/deletedentries";
import PlatformLeads from "../pages/adminregister/leads";
import SubCategories from "../pages/subcategories";
import DeletedSubCategories from "../pages/subcategories/deletedentries";
import Transaction from "../pages/transactions";
import AddEditTransaction from "../pages/transactions/addedit";
import DeletedTransactions from "../pages/transactions/deletedentries";
import Payment from "../pages/payments";
import AddEditPayment from "../pages/payments/addedit";
import DeletedPayments from "../pages/payments/deletedentries";
import SalesReports from "../pages/reports/sales";
import PurchaseReports from "../pages/reports/purchase";
import StockReports from "../pages/reports/stock";
import GSTReports from "../pages/reports/gst";
import ProductStatementReport from "../pages/reports/product";
import AccountingFinanceReports from "../pages/reports/accounting";
import PartyReports from "../pages/reports/party/inde";
import SalesmanReports from "../pages/reports/salesman";
import SalesmanFieldReport from "../pages/reports/salesmanfield";
import DeliveryBoyReport from "../pages/reports/deliveryboy";
import AttendanceReports from "../pages/reports/attendance";
import DeliveryChallanReports from "../pages/reports/deliverychallan";
import GstPortalReports from "../pages/reports/gstportal";
import CrmReports from "../pages/reports/crm";
import AccountLedgers from "../pages/accountledgers";
import DeletedAccountLedgers from "../pages/accountledgers/deletedentries";
import AnalyticalReports from "../pages/reports/analytics";
import StaffAccounts from "../pages/staffaccounts";
import DeletedStaffAccounts from "../pages/staffaccounts/deletedentries";
import Departments from "../pages/departments";
import AccessRoles from "../pages/accessroles";
import POSDashboard from "../pages/posdashboard";
import AddEditExpenseNote from "../pages/expensenote/addedit";
import DeletedExpenseNotes from "../pages/expensenote/deletedentries";
import ExpenseNote from "../pages/expensenote";
import Announcements from "../pages/announcements";
import DeletedAnnouncements from "../pages/announcements/deletedentries";
import Channels from "../pages/channels";
import DeletedChannels from "../pages/channels/deletedentries";
import StockAdjustments from "../pages/stockadjustments";
import AddEditStockAdjustment from "../pages/stockadjustments/addedit";
import DeletedStockAdjustments from "../pages/stockadjustments/deletedentries";
import Promotions from "../pages/promotions";
import AddEditPromotion from "../pages/promotions/addedit";
import SalesRoutes from "../pages/salesroutes";
import AddEditSalesRoute from "../pages/salesroutes/addedit";
import DeletedSalesRoutes from "../pages/salesroutes/deletedentries";
import PriceLists from "../pages/pricelists";
import Attendance from "../pages/attendance";
import DeletedAttendanceEntries from "../pages/attendance/deletedentries";
import SalesReturns from "../pages/salesreturn";
import AddEditSalesReturn from "../pages/salesreturn/addedit";
import DeletedSalesReturns from "../pages/salesreturn/deletedentries";
import DeliveryChallans from "../pages/deliverychallan";
import AddEditDeliveryChallan from "../pages/deliverychallan/addedit";
import DeletedDeliveryChallans from "../pages/deliverychallan/deletedentries";
import Leads from "../pages/leads";
import AddEditLead from "../pages/leads/addedit";
import DeletedLeads from "../pages/leads/deletedentries";
import Followups from "../pages/followups";
import Quotations from "../pages/quotations";
import LeadSources from "../pages/leadsources";
import MarketplaceOrders from "../pages/marketplaceorders";
import AddEditQuotation from "../pages/quotations/addedit";
import DeletedQuotations from "../pages/quotations/deletedentries";
import Boms from "../pages/bom";
import AddEditBom from "../pages/bom/addedit";
import MfgDeletedEntries from "../pages/bom/deletedentries";
import WorkOrders from "../pages/workorders";
import AddEditWorkOrder from "../pages/workorders/addedit";
import Production from "../pages/production";
import AddEditProduction from "../pages/production/addedit";
import MaterialPlanning from "../pages/production/planning";
import ProductionReports from "../pages/reports/production";
import Appointments from "../pages/appointments";
import AddEditAppointment from "../pages/appointments/addedit";
import ServiceDeletedEntries from "../pages/appointments/deletedentries";
import JobCards from "../pages/jobcards";
import AddEditJobCard from "../pages/jobcards/addedit";
import SupportTickets from "../pages/supporttickets";
import DeliveryBoard from "../pages/deliveryboard";
import AddEditSupportTicket from "../pages/supporttickets/addedit";
import Contracts from "../pages/contracts";
import AddEditContract from "../pages/contracts/addedit";
import Memberships from "../pages/memberships";
import Loyalty from "../pages/loyalty";
import Batches from "../pages/batches";
import MetalRates from "../pages/metalrates";
import Restaurant from "../pages/restaurant";
import Serials from "../pages/serials";
import Tailoring from "../pages/tailoring";
import AddEditTailorOrder from "../pages/tailoring/addedit";
import Prescriptions from "../pages/prescriptions";
import AddEditPrescription from "../pages/prescriptions/addedit";
import AddEditMembership from "../pages/memberships/addedit";
import ServiceReports from "../pages/reports/service";
import CrmDashboard from "../pages/crmdashboard";
import PurchaseReturns from "../pages/purchasereturn";
import AddEditPurchaseReturn from "../pages/purchasereturn/addedit";
import DeletedPurchaseReturns from "../pages/purchasereturn/deletedentries";
import AddEditPriceList from "../pages/pricelists/addedit";
import PriceAssignments from "../pages/priceassignments";
import DeletedPriceLists from "../pages/pricelists/deletedentries";
import DeletedPriceAssignments from "../pages/priceassignments/deletedentries";

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route
        path="/adminregister"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <AdminRegister />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/adminregister/list"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <AdminList />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/adminregister/leads"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <PlatformLeads />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/adminregister/deletedentries"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <DeletedAdmins />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/subscription"
        element={
          <PublicRoutes>
            <Subscription />
          </PublicRoutes>
        }
      />
      <Route
        path="/subscriptionreview"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <SubscriptionReview />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/login"
        element={
          <PublicRoutes>
            <Login />
          </PublicRoutes>
        }
      />
      <Route
        path="/forgotpassword"
        element={
          <PublicRoutes>
            <ForgotPassword />
          </PublicRoutes>
        }
      />
      <Route
        path="/home"
        element={
          <ProtectedRoutes>
            <Home />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoutes>
            <Profile />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoutes>
            <Settings />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/businesssettings"
        element={
          <PublicRoutes>
            <PlatformKeyGate>
              <BusinessSettings />
            </PlatformKeyGate>
          </PublicRoutes>
        }
      />
      <Route
        path="/branches"
        element={
          <ProtectedRoutes>
            <Branches />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/branches/addedit"
        element={
          <ProtectedRoutes>
            <AddEditBranch />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/branches/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditBranch />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/branches/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedBranches />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/categories"
        element={
          <ProtectedRoutes>
            <Categories />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/categories/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedCategories />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/subcategories"
        element={
          <ProtectedRoutes>
            <SubCategories />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/subcategories/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSubCategories />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/sizes"
        element={
          <ProtectedRoutes>
            <Sizes />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/sizes/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSizes />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/brands"
        element={
          <ProtectedRoutes>
            <Brands />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/brands/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedBrands />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/models"
        element={
          <ProtectedRoutes>
            <Models />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/models/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedModels />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/productgroups"
        element={
          <ProtectedRoutes>
            <ProductGroups />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/productgroups/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedProductGroups />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/units"
        element={
          <ProtectedRoutes>
            <Units />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/units/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedUnits />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accountgroups"
        element={
          <ProtectedRoutes>
            <AccountGroups />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accountgroups/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedAccountGroups />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accountledgers"
        element={
          <ProtectedRoutes>
            <AccountLedgers />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accountledgers/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedAccountLedgers />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accounts"
        element={
          <ProtectedRoutes>
            <Accounts />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accounts/addedit"
        element={
          <ProtectedRoutes>
            <AddEditAccount />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accounts/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditAccount />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accounts/view/:id"
        element={
          <ProtectedRoutes>
            <PartyView />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/staffaccounts/view/:id"
        element={
          <ProtectedRoutes>
            <StaffView />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/accounts/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedAccounts />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/staffaccounts"
        element={
          <ProtectedRoutes>
            <StaffAccounts />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/staffaccounts/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedStaffAccounts />
          </ProtectedRoutes>
        }
      />
      <Route path="/departments" element={<ProtectedRoutes><Departments /></ProtectedRoutes>} />
      <Route path="/departments/deletedentries" element={<ProtectedRoutes><Departments deleted /></ProtectedRoutes>} />
      <Route path="/accessroles" element={<ProtectedRoutes><AccessRoles /></ProtectedRoutes>} />
      <Route path="/accessroles/deletedentries" element={<ProtectedRoutes><AccessRoles deleted /></ProtectedRoutes>} />
      <Route
        path="/products"
        element={
          <ProtectedRoutes>
            <Products />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/products/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedProducts />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/products/addedit"
        element={
          <ProtectedRoutes>
            <AddEditProduct />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/products/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditProduct />
          </ProtectedRoutes>
        }
      />
      <Route path="/services" element={<ProtectedRoutes><Services /></ProtectedRoutes>} />
      <Route path="/services/addedit" element={<ProtectedRoutes><AddEditService /></ProtectedRoutes>} />
      <Route path="/services/addedit/:id" element={<ProtectedRoutes><AddEditService /></ProtectedRoutes>} />
      <Route path="/services/deletedentries" element={<ProtectedRoutes><Services deleted /></ProtectedRoutes>} />
      <Route
        path="/salesinvoice"
        element={
          <ProtectedRoutes>
            <SalesInvoices />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesinvoice/addedit"
        element={
          <ProtectedRoutes>
            <AddEditSalesInvoice />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesinvoice/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSalesInvoices />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesinvoice/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditSalesInvoice />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseinvoice"
        element={
          <ProtectedRoutes>
            <PurchaseInvoices />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseinvoice/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPurchaseInvoices />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseinvoice/addedit"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseInvoice />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseinvoice/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseInvoice />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesorder"
        element={
          <ProtectedRoutes>
            <SalesOrders />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesorder/addedit"
        element={
          <ProtectedRoutes>
            <AddEditSalesOrder />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesorder/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditSalesOrder />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesorder/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSalesOrders />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/chargerules"
        element={
          <ProtectedRoutes>
            <ChargeRules />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/chargerules/deletedentries"
        element={
          <ProtectedRoutes>
            <ChargeRuleDeletedEntries />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseorder"
        element={
          <ProtectedRoutes>
            <PurchaseOrders />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseorder/addedit"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseOrder />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseorder/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseOrder />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchaseorder/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPurchaseOrders />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transferstock"
        element={
          <ProtectedRoutes>
            <TransferStock />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transferstock/add"
        element={
          <ProtectedRoutes>
            <AddEditTransferStock />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transferstock/edit/:id"
        element={
          <ProtectedRoutes>
            <AddEditTransferStock />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transferstock/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedTransferStocks />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/announcements"
        element={
          <ProtectedRoutes>
            <Announcements />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/announcements/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedAnnouncements />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/expensenote"
        element={
          <ProtectedRoutes>
            <ExpenseNote />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/expensenote/addedit"
        element={
          <ProtectedRoutes>
            <AddEditExpenseNote />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/expensenote/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditExpenseNote />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/expensenote/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedExpenseNotes />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transactions"
        element={
          <ProtectedRoutes>
            <Transaction />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transactions/addedit"
        element={
          <ProtectedRoutes>
            <AddEditTransaction />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transactions/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditTransaction />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/transactions/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedTransactions />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/payments"
        element={
          <ProtectedRoutes>
            <Payment />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/payments/addedit"
        element={
          <ProtectedRoutes>
            <AddEditPayment />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/payments/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditPayment />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/payments/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPayments />
          </ProtectedRoutes>
        }
      />
      {/* Reports */}
      <Route
        path="/reports/sales"
        element={
          <ProtectedRoutes>
            <SalesReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/purchase"
        element={
          <ProtectedRoutes>
            <PurchaseReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/stock"
        element={
          <ProtectedRoutes>
            <StockReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/gst"
        element={
          <ProtectedRoutes>
            <GSTReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/product"
        element={
          <ProtectedRoutes>
            <ProductStatementReport />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/accounting"
        element={
          <ProtectedRoutes>
            <AccountingFinanceReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/party"
        element={
          <ProtectedRoutes>
            <PartyReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/salesmen"
        element={
          <ProtectedRoutes>
            <SalesmanReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/salesmanfield"
        element={
          <ProtectedRoutes>
            <SalesmanFieldReport />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/deliveryboy"
        element={
          <ProtectedRoutes>
            <DeliveryBoyReport />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/reports/analytical"
        element={
          <ProtectedRoutes>
            <AnalyticalReports />
          </ProtectedRoutes>
        }
      />
      <Route path="/reports/deliverychallan" element={<ProtectedRoutes><DeliveryChallanReports /></ProtectedRoutes>} />
      <Route path="/reports/einvoice" element={<ProtectedRoutes><GstPortalReports key="einvoice" kind="einvoice" /></ProtectedRoutes>} />
      <Route path="/reports/ewaybill" element={<ProtectedRoutes><GstPortalReports key="ewaybill" kind="ewaybill" /></ProtectedRoutes>} />
      <Route path="/reports/crm" element={<ProtectedRoutes><CrmReports key="crm" kind="crm" /></ProtectedRoutes>} />
      <Route path="/reports/quotation" element={<ProtectedRoutes><CrmReports key="quotation" kind="quotation" /></ProtectedRoutes>} />
      <Route
        path="/reports/attendance"
        element={
          <ProtectedRoutes>
            <AttendanceReports />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/posdashboard"
        element={
          <ProtectedRoutes>
            <POSDashboard />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/channels"
        element={
          <ProtectedRoutes>
            <Channels />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/channels/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedChannels />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/stockadjustments"
        element={
          <ProtectedRoutes>
            <StockAdjustments />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/stockadjustments/add"
        element={
          <ProtectedRoutes>
            <AddEditStockAdjustment />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/stockadjustments/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditStockAdjustment />
          </ProtectedRoutes>
        }
      />
      <Route path="/promotions" element={<ProtectedRoutes><Promotions /></ProtectedRoutes>} />
      <Route path="/promotions/add" element={<ProtectedRoutes><AddEditPromotion /></ProtectedRoutes>} />
      <Route path="/promotions/addedit/:id" element={<ProtectedRoutes><AddEditPromotion /></ProtectedRoutes>} />
      <Route path="/promotions/deletedentries" element={<ProtectedRoutes><Promotions deleted /></ProtectedRoutes>} />
      <Route
        path="/stockadjustments/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedStockAdjustments />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesroutes"
        element={
          <ProtectedRoutes>
            <SalesRoutes />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesroutes/add"
        element={
          <ProtectedRoutes>
            <AddEditSalesRoute />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesroutes/edit/:id"
        element={
          <ProtectedRoutes>
            <AddEditSalesRoute />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesroutes/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSalesRoutes />
          </ProtectedRoutes>
        }
      />
      {/* Price Lists */}
      <Route
        path="/pricelists"
        element={
          <ProtectedRoutes>
            <PriceLists />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/pricelists/addedit"
        element={
          <ProtectedRoutes>
            <AddEditPriceList />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/pricelists/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditPriceList />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/pricelists/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPriceLists />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/priceassignments"
        element={
          <ProtectedRoutes>
            <PriceAssignments />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/priceassignments/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPriceAssignments />
          </ProtectedRoutes>
        }
      />
      {/* Attendance & Leave */}
      <Route
        path="/attendance"
        element={
          <ProtectedRoutes>
            <Attendance />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/attendance/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedAttendanceEntries />
          </ProtectedRoutes>
        }
      />
      {/* Delivery Challan */}
      <Route path="/deliverychallan" element={<ProtectedRoutes><DeliveryChallans /></ProtectedRoutes>} />
      <Route path="/deliverychallan/addedit" element={<ProtectedRoutes><AddEditDeliveryChallan /></ProtectedRoutes>} />
      <Route path="/deliverychallan/addedit/:id" element={<ProtectedRoutes><AddEditDeliveryChallan /></ProtectedRoutes>} />
      <Route path="/deliverychallan/deletedentries" element={<ProtectedRoutes><DeletedDeliveryChallans /></ProtectedRoutes>} />
      <Route path="/leads" element={<ProtectedRoutes><Leads /></ProtectedRoutes>} />
      <Route path="/leads/addedit" element={<ProtectedRoutes><AddEditLead /></ProtectedRoutes>} />
      <Route path="/leads/addedit/:id" element={<ProtectedRoutes><AddEditLead /></ProtectedRoutes>} />
      <Route path="/leads/deletedentries" element={<ProtectedRoutes><DeletedLeads /></ProtectedRoutes>} />
      <Route path="/followups" element={<ProtectedRoutes><Followups /></ProtectedRoutes>} />
      <Route path="/quotations" element={<ProtectedRoutes><Quotations /></ProtectedRoutes>} />
      <Route path="/leadsources" element={<ProtectedRoutes><LeadSources /></ProtectedRoutes>} />
      <Route path="/marketplaceorders" element={<ProtectedRoutes><MarketplaceOrders /></ProtectedRoutes>} />
      <Route path="/quotations/addedit" element={<ProtectedRoutes><AddEditQuotation /></ProtectedRoutes>} />
      <Route path="/quotations/addedit/:id" element={<ProtectedRoutes><AddEditQuotation /></ProtectedRoutes>} />
      <Route path="/quotations/deletedentries" element={<ProtectedRoutes><DeletedQuotations /></ProtectedRoutes>} />
      <Route path="/bom" element={<ProtectedRoutes><Boms /></ProtectedRoutes>} />
      <Route path="/bom/addedit" element={<ProtectedRoutes><AddEditBom /></ProtectedRoutes>} />
      <Route path="/bom/addedit/:id" element={<ProtectedRoutes><AddEditBom /></ProtectedRoutes>} />
      <Route path="/bom/deletedentries" element={<ProtectedRoutes><MfgDeletedEntries key="bom" kind="bom" /></ProtectedRoutes>} />
      <Route path="/workorders" element={<ProtectedRoutes><WorkOrders /></ProtectedRoutes>} />
      <Route path="/workorders/addedit" element={<ProtectedRoutes><AddEditWorkOrder /></ProtectedRoutes>} />
      <Route path="/workorders/addedit/:id" element={<ProtectedRoutes><AddEditWorkOrder /></ProtectedRoutes>} />
      <Route path="/workorders/deletedentries" element={<ProtectedRoutes><MfgDeletedEntries key="workorder" kind="workorder" /></ProtectedRoutes>} />
      <Route path="/production" element={<ProtectedRoutes><Production /></ProtectedRoutes>} />
      <Route path="/production/addedit" element={<ProtectedRoutes><AddEditProduction /></ProtectedRoutes>} />
      <Route path="/production/addedit/:id" element={<ProtectedRoutes><AddEditProduction /></ProtectedRoutes>} />
      <Route path="/production/deletedentries" element={<ProtectedRoutes><MfgDeletedEntries key="production" kind="production" /></ProtectedRoutes>} />
      <Route path="/materialplanning" element={<ProtectedRoutes><MaterialPlanning /></ProtectedRoutes>} />
      <Route path="/reports/production" element={<ProtectedRoutes><ProductionReports /></ProtectedRoutes>} />
      <Route path="/appointments" element={<ProtectedRoutes><Appointments /></ProtectedRoutes>} />
      <Route path="/appointments/addedit" element={<ProtectedRoutes><AddEditAppointment /></ProtectedRoutes>} />
      <Route path="/appointments/addedit/:id" element={<ProtectedRoutes><AddEditAppointment /></ProtectedRoutes>} />
      <Route path="/appointments/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="appointments" kind="appointments" /></ProtectedRoutes>} />
      <Route path="/jobcards" element={<ProtectedRoutes><JobCards /></ProtectedRoutes>} />
      <Route path="/jobcards/addedit" element={<ProtectedRoutes><AddEditJobCard /></ProtectedRoutes>} />
      <Route path="/supporttickets" element={<ProtectedRoutes><SupportTickets /></ProtectedRoutes>} />
      <Route path="/deliveryboard" element={<ProtectedRoutes><DeliveryBoard /></ProtectedRoutes>} />
      <Route path="/supporttickets/deletedentries" element={<ProtectedRoutes><SupportTickets deleted /></ProtectedRoutes>} />
      <Route path="/supporttickets/addedit" element={<ProtectedRoutes><AddEditSupportTicket /></ProtectedRoutes>} />
      <Route path="/supporttickets/addedit/:id" element={<ProtectedRoutes><AddEditSupportTicket /></ProtectedRoutes>} />
      <Route path="/jobcards/addedit/:id" element={<ProtectedRoutes><AddEditJobCard /></ProtectedRoutes>} />
      <Route path="/jobcards/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="jobcards" kind="jobcards" /></ProtectedRoutes>} />
      <Route path="/contracts" element={<ProtectedRoutes><Contracts /></ProtectedRoutes>} />
      <Route path="/contracts/addedit" element={<ProtectedRoutes><AddEditContract /></ProtectedRoutes>} />
      <Route path="/contracts/addedit/:id" element={<ProtectedRoutes><AddEditContract /></ProtectedRoutes>} />
      <Route path="/contracts/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="contracts" kind="contracts" /></ProtectedRoutes>} />
      <Route path="/loyalty" element={<ProtectedRoutes><Loyalty /></ProtectedRoutes>} />
      <Route path="/batches" element={<ProtectedRoutes><Batches /></ProtectedRoutes>} />
      <Route path="/metalrates" element={<ProtectedRoutes><MetalRates /></ProtectedRoutes>} />
      <Route path="/restaurant" element={<ProtectedRoutes><Restaurant /></ProtectedRoutes>} />
      <Route path="/serials" element={<ProtectedRoutes><Serials /></ProtectedRoutes>} />
      <Route path="/tailoring" element={<ProtectedRoutes><Tailoring /></ProtectedRoutes>} />
      <Route path="/tailoring/addedit" element={<ProtectedRoutes><AddEditTailorOrder /></ProtectedRoutes>} />
      <Route path="/tailoring/addedit/:id" element={<ProtectedRoutes><AddEditTailorOrder /></ProtectedRoutes>} />
      <Route path="/tailoring/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="tailoring" kind="tailoring" /></ProtectedRoutes>} />
      <Route path="/prescriptions" element={<ProtectedRoutes><Prescriptions /></ProtectedRoutes>} />
      <Route path="/prescriptions/addedit" element={<ProtectedRoutes><AddEditPrescription /></ProtectedRoutes>} />
      <Route path="/prescriptions/addedit/:id" element={<ProtectedRoutes><AddEditPrescription /></ProtectedRoutes>} />
      <Route path="/prescriptions/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="prescriptions" kind="prescriptions" /></ProtectedRoutes>} />
      <Route path="/memberships" element={<ProtectedRoutes><Memberships /></ProtectedRoutes>} />
      <Route path="/memberships/addedit" element={<ProtectedRoutes><AddEditMembership /></ProtectedRoutes>} />
      <Route path="/memberships/addedit/:id" element={<ProtectedRoutes><AddEditMembership /></ProtectedRoutes>} />
      <Route path="/memberships/deletedentries" element={<ProtectedRoutes><ServiceDeletedEntries key="memberships" kind="memberships" /></ProtectedRoutes>} />
      <Route path="/reports/service" element={<ProtectedRoutes><ServiceReports /></ProtectedRoutes>} />
      <Route path="/crmdashboard" element={<ProtectedRoutes><CrmDashboard /></ProtectedRoutes>} />
      {/* Sales Return (Credit Note) */}
      <Route
        path="/salesreturn"
        element={
          <ProtectedRoutes>
            <SalesReturns />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesreturn/addedit"
        element={
          <ProtectedRoutes>
            <AddEditSalesReturn />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesreturn/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditSalesReturn />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/salesreturn/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedSalesReturns />
          </ProtectedRoutes>
        }
      />
      {/* Purchase Return (Debit Note) */}
      <Route
        path="/purchasereturn"
        element={
          <ProtectedRoutes>
            <PurchaseReturns />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchasereturn/addedit"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseReturn />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchasereturn/addedit/:id"
        element={
          <ProtectedRoutes>
            <AddEditPurchaseReturn />
          </ProtectedRoutes>
        }
      />
      <Route
        path="/purchasereturn/deletedentries"
        element={
          <ProtectedRoutes>
            <DeletedPurchaseReturns />
          </ProtectedRoutes>
        }
      />
    </Routes>
  );
};

export default AppRoutes;
