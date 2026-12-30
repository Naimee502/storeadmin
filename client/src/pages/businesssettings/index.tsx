import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { Search } from "lucide-react";
import HomeLayout from "../../layouts/home";
import loginBg from "../../assets/images/loginbg.jpg";
import FormField from "../../components/formfiled";
import Button from "../../components/button";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { showMessage } from "../../redux/slices/message";
import { setAllowedModules } from "../../redux/slices/auth";
import { setAdminSettings } from "../../redux/slices/adminsettings";
import {
  setPermissions as setReduxPermissions,
  findSectionPerms,
  resolveAction,
} from "../../redux/slices/permissions";
import {
  useAdminSettingsQuery,
  useAdminSettingsMutations,
  usePermissionsLazy,
  usePermissionsMutations,
} from "../../graphql/hooks/adminsettings";
import { useAddStarterMastersMutation, useAdminsQuery, useUpdateAdminMutation } from "../../graphql/hooks/admin";
import {
  MODULES,
  SECTION_LABELS,
  ADMIN_REGISTER_MODULES,
  isOptIn,
  DEFAULT_ON_MODULE_IDS,
  ACTION_LABELS,
  type ModuleAction,
} from "../../config/modules";
import FormPermissionsTab from "./formpermissionstab";
import { MODULE_SWITCHES, SETTINGS_TABS, SECTION_HOME, sectionId, searchSettings, type SettingsTab } from "../../config/settings";
import { useStaffListQuery } from "../../graphql/hooks/staffaccounts";
import { BUSINESS_PROFILES, BUSINESS_TYPE_OPTIONS, businessTypeValue, fieldChanges, kindOptions, profileModules, profileForType, starterMasters, withFieldChanges, withKind } from "../../config/profiles";
import { FORM_PERMISSIONS_CONFIG } from "../../config/formpermissions";
import { LeadSourcesPanel } from "../leadsources";
import { stateOptions } from "../../utils/constants";
import { DEFAULT_LOST_REASONS, DEFAULT_SOURCES, DEFAULT_STAGES, type CrmStage } from "../../graphql/hooks/lead";
import { pickSettingsInput } from "../../graphql/queries/adminsettings";

// Strip Apollo's __typename before sending query data back as mutation input.
const deepStripTypename = (value: any): any =>
  JSON.parse(JSON.stringify(value), (key, val) => (key === "__typename" ? undefined : val));

type TabKey = SettingsTab;

// Which tab GeneralTab is drawn for; null shows every section.
const ViewContext = createContext<SettingsTab | null>(null);

const FEATURE_TO_MODULES: Record<string, string[]> = {
  enableGst: ["reports.gst"],
};

const BusinessSettings = () => {
  const dispatch = useAppDispatch();
  const { type, admin } = useAppSelector((s: any) => s.auth);
  const [selectedAdminId, setSelectedAdminId] = useState<string>("");
  const [params] = useSearchParams();
  const [tab, setTab] = useState<TabKey>((params.get("tab") as TabKey) || "general");
  const [find, setFind] = useState("");
  const [target, setTarget] = useState<string | null>(params.get("section"));
  const found = useMemo(() => searchSettings(find), [find]);

  // Open the searched (or linked) section once its tab has drawn it.
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => {
      const el = document.getElementById(sectionId(target));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("ring-2", "ring-indigo-400");
        setTimeout(() => el.classList.remove("ring-2", "ring-indigo-400"), 1600);
      }
      setTarget(null);
    }, 400);
    return () => clearTimeout(t);
  }, [target, tab]);

  const { data: adminsData } = useAdminsQuery();
  const adminOptions = useMemo(() => 
    (adminsData?.getAdmins ?? []).map((a: any) => ({ value: a.id, label: a.companyName || a.name })), 
  [adminsData]);

  // If no manual selection, but we are logged in as admin, default to self
  useEffect(() => {
    if (!selectedAdminId && type === "admin" && admin?.id) {
      setSelectedAdminId(admin.id);
    }
  }, [type, admin, selectedAdminId]);

  const visibleTabs = SETTINGS_TABS;

  // Auto-fix current tab if it becomes hidden
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.find(t => t[0] === tab)) {
      setTab(visibleTabs[0][0]);
    }
  }, [visibleTabs, tab]);

  return (
    <HomeLayout hideNav>
      <div 
        className="min-h-screen bg-cover bg-center p-4"
        style={{ backgroundImage: `url(${loginBg})` }}
      >
        <div className="max-w-[95%] mx-auto bg-white/95 backdrop-blur-sm p-4 lg:p-5 rounded-xl shadow-lg border border-white/20 space-y-3">
          <h1 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">Business Settings</h1>

        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <FormField
            label="Select Admin / Business"
            type="select"
            name="selectedAdminId"
            value={selectedAdminId}
            onChange={(e: any) => setSelectedAdminId(e.target.value)}
            options={adminOptions}
            searchable
          />
        </div>

        {selectedAdminId ? (
          <>
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-2.5 top-2 text-slate-400" />
              <input
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="Search settings (e.g. spec, negative stock, print)"
                className="h-8 w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] outline-none focus:border-indigo-500"
              />
              {find && (
                <div className="absolute z-20 mt-1 w-full rounded-md border border-slate-200 bg-white shadow-lg">
                  {found.length ? found.map((e) => (
                    <button
                      key={e.label}
                      type="button"
                      onClick={() => { setTab(e.tab); setTarget(e.section); setFind(""); }}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[13px] hover:bg-slate-50"
                    >
                      <span className="text-slate-800">{e.label}</span>
                      <span className="text-[11px] text-slate-500">{SETTINGS_TABS.find((t) => t[0] === e.tab)?.[1]} › {e.section}</span>
                    </button>
                  )) : <div className="px-3 py-2 text-[12px] text-slate-500">No setting matches.</div>}
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {visibleTabs.map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key as TabKey)}
                  className={`h-9 px-3 text-[13px] font-medium whitespace-nowrap outline-none focus-visible:bg-slate-100 rounded-t ${
                    tab === key
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "border-b-2 border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {(tab === "general" || tab === "print" || tab === "ai") && (
              <GeneralTab
                key={tab}
                view={tab}
                adminId={selectedAdminId}
                dispatch={dispatch}
                allowedModules={adminsData?.getAdmins?.find((a: any) => a.id === selectedAdminId)?.allowedmodules ?? admin?.allowedmodules}
              />
            )}
            {tab === "modules" && (
              <ModulesTab adminId={selectedAdminId} dispatch={dispatch} />
            )}
            {tab === "permissions" && (
              <PermissionsTab
                scope="admin"
                scopeid={selectedAdminId}
                title="Admin defaults — apply to all branches/staff unless overridden"
                dispatch={dispatch}
                parentAllowed={
                  // Use the target admin's allowedmodules.
                  adminsData?.getAdmins?.find((a: any) => a.id === selectedAdminId)?.allowedmodules
                  ?? admin?.allowedmodules
                }
              />
            )}
            {tab === "formpermissions" && (
              <GeneralTab
                view="formpermissions"
                adminId={selectedAdminId}
                dispatch={dispatch}
                allowedModules={adminsData?.getAdmins?.find((a: any) => a.id === selectedAdminId)?.allowedmodules ?? admin?.allowedmodules}
              />
            )}
            {tab === "formpermissions" && (
              <FormPermissionsTab
                scope="admin"
                scopeid={selectedAdminId}
                dispatch={dispatch}
              />
            )}
            {tab === "leadsources" && (
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="mb-3 text-[12px] text-slate-500">
                  Set the portals up for this business. Give them the Lead Sources module if they want to manage it themselves.
                </p>
                <LeadSourcesPanel key={selectedAdminId} adminid={selectedAdminId} />
              </div>
            )}
          </>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-white py-6 text-center text-[13px] text-slate-500">
            Please select an Admin to manage business settings.
          </div>
        )}
        </div>
      </div>
    </HomeLayout>
  );
};

export default BusinessSettings;

// ── Exported for reuse in /settings page when flags are enabled ──
export { GeneralTab as BusinessGeneralTab };
export { ModulesTab as BusinessModulesTab };
export { PermissionsTab as BusinessPermissionsTab };

// General tab


// Usual SSL/TLS port per provider; 465 (implicit SSL) is the safe default.
const defaultSmtpPort = (host: string): number => {
  const h = (host || "").toLowerCase();
  if (/office365|outlook|hotmail|live\.com|sendgrid|mailgun|amazonaws|brevo|sendinblue/.test(h)) return 587;
  return 465;
};

const GeneralTab: React.FC<{ adminId?: string; dispatch: any; allowedModules?: string[] | null; view?: SettingsTab | null }> = ({
  adminId,
  dispatch,
  allowedModules,
  view = null,
}) => {
  const { admin: loggedInAdmin } = useAppSelector((s: any) => s.auth);
  const { data, refetch } = useAdminSettingsQuery(adminId);
  const { updateAdminSettings, testBusinessSmtp, testingSmtp } = useAdminSettingsMutations();
  const settings = data?.getAdminSettings;
  const [draft, setDraft] = useState<any>(null);
  const [smtpTestTo, setSmtpTestTo] = useState("");

  // Switching business: drop the previous draft so its values aren't shown or saved.
  useEffect(() => { setDraft(null); setSmtpTestTo(""); }, [adminId]);
  useEffect(() => {
    if (settings && (!adminId || settings.adminid === adminId || !settings.adminid)) {
      setDraft({ ...settings, smtpPass: "" });
    }
  }, [settings, adminId]);

  if (!draft) return <div className="text-gray-500 text-sm">Loading…</div>;

  const set = (k: string, v: any) => setDraft((d: any) => ({ ...d, [k]: v }));

  const handleSave = async () => {
    if (!adminId) return;
    // aiApiKeySet is read-only: the key itself goes back as aiApiKey.
    const { id, adminid, __typename, smtpPassSet, smtpPass, smtpPortTouched, aiApiKeySet, ...rest } = draft;
    const input: any = deepStripTypename(pickSettingsInput(rest));
    // SMTP sanity: a mailbox needs its host; blank port = the provider default.
    if (input.smtpUser && !input.smtpHost) {
      dispatch(showMessage({ message: "Enter the SMTP Host for the mailbox, or clear the email to use the default Rudra mailbox.", type: "error" }));
      return;
    }
    if (input.smtpUser && !smtpPassSet && !smtpPass) {
      dispatch(showMessage({ message: "Enter the mailbox password.", type: "error" }));
      return;
    }
    if (input.smtpPort === "" || input.smtpPort == null) input.smtpPort = defaultSmtpPort(input.smtpHost || "");
    // Never set: leave it unset on the server.
    if (input.offlineBilling == null) delete input.offlineBilling;
    if (Array.isArray(input.customFieldDefs)) {
      input.customFieldDefs = input.customFieldDefs
        .filter((d: any) => String(d.label || "").trim())
        .map((d: any) => ({ ...d, label: d.label.trim(), options: (d.options || []).map((o: string) => o.trim()).filter(Boolean) }));
    }
    for (const k of ["crmSources", "crmLostReasons"]) {
      if (Array.isArray(input[k])) input[k] = input[k].map((x: string) => x.trim()).filter(Boolean);
    }
    // Password: only sent when typed — blank keeps the saved one.
    if (smtpPass) input.smtpPass = smtpPass;
    try {
      await updateAdminSettings({ variables: { adminid: adminId, input } });
      const { data: updated } = await refetch();
      if (updated?.getAdminSettings && adminId === loggedInAdmin?.id) {
        dispatch(setAdminSettings(updated.getAdminSettings));
      }
      dispatch(showMessage({ message: "Settings saved.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Save failed.", type: "error" }));
    }
  };

  // Invoicing off (no allowed list means every module is on): stock toggles that would surprise an order-only business.
  const hasModule = (m: string) => !Array.isArray(allowedModules) || allowedModules.some((x) => String(x).toLowerCase() === m);
  const invoiceOff = !hasModule("salesinvoice");
  const stockWarnings = invoiceOff
    ? [
        draft.autoCreateStockOnSalesInvoice && "Auto-deduct stock on Sales Invoice is on: stock goes down when an order is confirmed.",
        draft.restrictQuantityByStock !== false && "Restrict customer order qty by stock is on: parties cannot order items with no stock.",
        draft.displayStockOnWebsite && "Show stock on App / Website is on: parties see stock and \"Out of stock\".",
      ].filter(Boolean) as string[]
    : [];

  return (
    <ViewContext.Provider value={view}>
    <div className="space-y-3">
      {(!view || view === "general") && stockWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <div className="font-semibold">
            Sales Invoice is off ({hasModule("payments") ? "Orders + Payments" : "Orders only"}), but stock settings are still on
          </div>
          <ul className="mt-1 list-disc pl-5 space-y-0.5">
            {stockWarnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDraft((d: any) => ({ ...d, autoCreateStockOnSalesInvoice: false, restrictQuantityByStock: false, displayStockOnWebsite: false }))}
              className="inline-flex h-8 items-center rounded-md bg-amber-600 px-3 text-[13px] font-semibold text-white hover:bg-amber-700"
            >
              Turn these off
            </button>
            <span className="text-[12px] text-amber-800">Then click Save Business Settings. Keep them on only if this business tracks stock.</span>
          </div>
        </div>
      )}
      {/* Grouped by area, 4 per row; details on hover. */}
      <Section title="Stock & Inventory">
        <Grid>
          <Toggle label="Auto-deduct stock on Sales Invoice" checked={draft.autoCreateStockOnSalesInvoice} onChange={(v) => set("autoCreateStockOnSalesInvoice", v)} />
          <Toggle label="Auto-add stock on Purchase Invoice" checked={draft.autoCreateStockOnPurchaseInvoice} onChange={(v) => set("autoCreateStockOnPurchaseInvoice", v)} />
          <Toggle label="Auto-add stock on Sales Return" checked={draft.autoCreateStockOnSalesReturn !== false} onChange={(v) => set("autoCreateStockOnSalesReturn", v)} />
          <Toggle label="Auto-deduct stock on Purchase Return" checked={draft.autoCreateStockOnPurchaseReturn !== false} onChange={(v) => set("autoCreateStockOnPurchaseReturn", v)} />
          <Toggle label="Allow negative stock" hint="On: a bill can be saved even when the quantity is more than the stock on hand. Off (recommended): such a Sales Invoice is refused." checked={!!draft.allowNegativeStock} onChange={(v) => set("allowNegativeStock", v)} />
          <Toggle label="Restrict customer order qty by stock" hint="A customer (app / website) cannot put more in the cart than the branch has on hand." checked={draft.restrictQuantityByStock !== false} onChange={(v) => set("restrictQuantityByStock", v)} />
          <Toggle label="Show stock on App / Website" checked={draft.displayStockOnWebsite} onChange={(v) => set("displayStockOnWebsite", v)} />
          <Toggle label="Hide out-of-stock on App / Website" hint="On: items with no stock are left out of the app and website catalogue. Admin and POS still list them; services always show." checked={!!draft.hideOutOfStockOnWebsite} onChange={(v) => set("hideOutOfStockOnWebsite", v)} />
        </Grid>
      </Section>

      <Section title="Orders & Pricing">
        <Grid>
          <Toggle label="GST tracking" checked={draft.enableGst} onChange={(v) => set("enableGst", v)} />
          <Toggle label="Show prices on App / Website" checked={draft.displayProductPriceOnWebsite} onChange={(v) => set("displayProductPriceOnWebsite", v)} />
          <Toggle label="Show double price (display only)" hint="Catalogue prices on the app and website show at twice the rate. Cart, checkout and the order use the real rate." checked={!!draft.doubleDisplayPrice} onChange={(v: boolean) => set("doubleDisplayPrice", v)} />
          <Toggle label="Encrypt invoice prices" checked={draft.encryptInvoicePrices} onChange={(v) => set("encryptInvoicePrices", v)} />
        </Grid>
      </Section>

      <Section title="Payments & Accounts">
        <Grid>
          <Toggle label="Delete invoice only from inside it" hint="Hides the delete icon on the Sales / Purchase Invoice lists; Delete is inside the invoice instead." checked={!!draft.deleteInvoiceFromInsideOnly} onChange={(v: boolean) => set("deleteInvoiceFromInsideOnly", v)} />
        </Grid>
      </Section>

      <Section title="App & Website Display">
        <Grid>
          <Toggle label="App Home as catalogue (order sheet)" hint="Category → Sub-category → order sheet with quantity boxes, instead of the storefront. Party logins only." checked={!!draft.appCatalogBrowseMode} onChange={(v: boolean) => set("appCatalogBrowseMode", v)} />
          <Toggle label="Auto-scroll category row" hint="Category chips slide by themselves (App Home & Shop, Website)." checked={!!draft.appCategoryAutoScroll} onChange={(v: boolean) => set("appCategoryAutoScroll", v)} />
          <Toggle label="Auto-scroll products" hint="The product list moves slowly by itself (App Home & Shop, Website Deal of the Day)." checked={!!draft.appProductAutoScroll} onChange={(v: boolean) => set("appProductAutoScroll", v)} />
          <Toggle label="Sub-category chips in order screen" hint="Salesman / staff Take Order screen shows a second row of sub-category chips under the category." checked={!!draft.appSubCategoryChips} onChange={(v: boolean) => set("appSubCategoryChips", v)} />
          <Toggle label="Live location on Party Profile" hint="Party's Profile (App & Website) shows their current phone / browser location below the address." checked={!!draft.showPartyLiveLocation} onChange={(v: boolean) => set("showPartyLiveLocation", v)} />
        </Grid>
      </Section>

      <Section title="Login & Signup">
        <Grid>
          <Toggle label="Panel login email OTP" hint="Admin, Branch & Staff panel login asks for a 6-digit OTP sent to the login's email." checked={!!draft.loginEmailOtp} onChange={(v: boolean) => set("loginEmailOtp", v)} />
          <Toggle label="Party login email OTP" hint="Customer login on the App & Website asks for a 4-digit OTP sent to the party's email." checked={!!draft.partyLoginEmailOtp} onChange={(v: boolean) => set("partyLoginEmailOtp", v)} />
          <Toggle label="New signups need approval" hint="Self-registered customers stay Pending and cannot log in until approved from Party Accounts." checked={!!draft.requirePartyApproval} onChange={(v: boolean) => set("requirePartyApproval", v)} />
        </Grid>
      </Section>

      <Section title="GST Profile (e-Invoice / e-Way Bill)">
        <div className="grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-4">
          <FormField label="GSTIN" type="text" name="biz-gstin" placeholder="e.g. 24ABCDE1234F1Z5" value={draft.gstin ?? ""}
            onChange={(e: any) => set("gstin", e.target.value.toUpperCase().replace(/\s/g, ""))} />
          <FormField label="Legal Name" type="text" name="biz-legalname" value={draft.legalName ?? ""} onChange={(e: any) => set("legalName", e.target.value)} />
          <FormField label="Trade Name" type="text" name="biz-tradename" value={draft.tradeName ?? ""} onChange={(e: any) => set("tradeName", e.target.value)} />
          <FormField label="State" type="select" name="biz-state" value={draft.companyState ?? ""} options={stateOptions} searchable
            onChange={(e: any) => set("companyState", e.target.value)} />
          <div className="md:col-span-2">
            <FormField label="Address" type="text" name="biz-gstaddress" value={draft.gstAddress ?? ""} onChange={(e: any) => set("gstAddress", e.target.value)} />
          </div>
          <FormField label="City" type="text" name="biz-gstcity" value={draft.gstCity ?? ""} onChange={(e: any) => set("gstCity", e.target.value)} />
          <FormField label="Pincode" type="text" name="biz-gstpin" value={draft.gstPincode ?? ""}
            onChange={(e: any) => set("gstPincode", e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </div>
        {draft.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(draft.gstin) && (
          <div className="text-[12px] text-rose-600">This GSTIN does not look valid (15 characters, e.g. 24ABCDE1234F1Z5).</div>
        )}
        <Grid>
          <Toggle label="GST by state (IGST for other-state party)" hint="On: purchases from another state post Input IGST, and bill forms show CGST / SGST or IGST. Applies to bills saved from now on." checked={draft.gstStateSplit === true} onChange={(v: boolean) => set("gstStateSplit", v)} />
        </Grid>
      </Section>

      <Section title="AI Assistant">
        <Grid>
          <Toggle label="AI Assistant" hint="Master switch for every AI feature. The assistant reads this business's own data; it never sends anything by itself and never changes a record." checked={!!draft.aiEnabled} onChange={(v) => set("aiEnabled", v)} />
          {hasModule("crmdashboard") && (
            <Toggle label="CRM Assistant" hint="The chat box on the CRM Dashboard." checked={draft.aiAgentOn !== false} onChange={(v) => set("aiAgentOn", v)} />
          )}
          <Toggle label="Business Pulse" hint="Main dashboard: what needs attention (stock not selling, payments late, customers buying less) and Today's Briefing. Off until switched on." checked={draft.dashboardPulseOn === true} onChange={(v) => set("dashboardPulseOn", v)} />
          <Toggle label="Salesman Performance" hint="Main dashboard: billed, collected and change per salesman. Staff also need the Salesmen Reports permission. Off until switched on." checked={draft.dashboardSalesmenOn === true} onChange={(v) => set("dashboardSalesmenOn", v)} />
          <Toggle label="Business Assistant" hint="Main dashboard chat for orders, collection, stock and sales. Needs AI Assistant on. Off until switched on." checked={draft.dashboardAgentOn === true} onChange={(v) => set("dashboardAgentOn", v)} />
        </Grid>
        <div className="grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-4">
          <FormField label="Gemini API Key" type="password" name="ai-key" value={draft.aiApiKey ?? ""} noAutofill
            placeholder={draft.aiApiKeySet ? "Saved — blank keeps it, clear removes it" : "Blank uses the platform key"}
            onChange={(e: any) => set("aiApiKey", e.target.value)} />
          <FormField label="Model" type="text" name="ai-model" value={draft.aiModel ?? ""} placeholder="gemini-3.5-flash-lite"
            onChange={(e: any) => set("aiModel", e.target.value)} />
          <FormField label="AI Actions Per Month" type="number" name="ai-cap" value={draft.aiMonthlyCap ?? ""} placeholder="500"
            onChange={(e: any) => set("aiMonthlyCap", e.target.value === "" ? null : Number(e.target.value))} />
        </div>
      </Section>

      {hasModule("leads") && (
        <Section title="CRM (Leads)">
          <CrmSettings draft={draft} set={set} />
        </Section>
      )}

      {hasModule("quotations") && (
        <Section title="Quotation Format">
          <div className="grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-4">
            <FormField label="Heading" type="text" name="q-title" value={draft.quoteTitle ?? ""} placeholder="QUOTATION" onChange={(e: any) => set("quoteTitle", e.target.value)} />
            <FormField label="Valid for (days)" type="number" name="q-valid" value={draft.quoteValidityDays ?? ""} placeholder="15"
              onChange={(e: any) => set("quoteValidityDays", e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))))} />
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-slate-600">Colour</label>
              <div className="flex items-center gap-2">
                <input type="color" aria-label="Quotation colour" value={draft.quoteAccent || "#4F46E5"}
                  onChange={(e) => set("quoteAccent", e.target.value.toUpperCase())}
                  className="h-8 w-8 shrink-0 cursor-pointer rounded-md border border-slate-300 bg-white p-0.5" />
                <input type="text" value={draft.quoteAccent ?? ""} placeholder="#4F46E5 (default)"
                  onChange={(e) => set("quoteAccent", e.target.value.toUpperCase())}
                  className="h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-[13px] outline-none focus:border-indigo-500" />
                {draft.quoteAccent ? (
                  <button type="button" title="Back to the default colour" onClick={() => set("quoteAccent", "")}
                    className="inline-flex h-8 shrink-0 items-center rounded-md border border-slate-300 bg-white px-2 text-[12px] font-medium text-slate-700 hover:bg-slate-50">
                    Reset
                  </button>
                ) : null}
              </div>
            </div>
          </div>
          <Grid>
            <Toggle label="Product image" checked={draft.quoteShowImages === true} onChange={(v: boolean) => set("quoteShowImages", v)} />
            <Toggle label="HSN / SAC" checked={draft.quoteShowHsn !== false} onChange={(v: boolean) => set("quoteShowHsn", v)} />
            <Toggle label="Discount column" checked={draft.quoteShowDiscount !== false} onChange={(v: boolean) => set("quoteShowDiscount", v)} />
            <Toggle label="GST column" checked={draft.quoteShowGst !== false} onChange={(v: boolean) => set("quoteShowGst", v)} />
            <Toggle label="CGST / SGST / IGST" checked={draft.quoteShowTaxSplit !== false} onChange={(v: boolean) => set("quoteShowTaxSplit", v)} />
            <Toggle label="Signature block" checked={draft.quoteShowSignature !== false} onChange={(v: boolean) => set("quoteShowSignature", v)} />
          </Grid>
          <FormField label="Opening text" type="text" name="q-intro" multiline value={draft.quoteIntro ?? ""} placeholder="Thank you for your enquiry. We are pleased to quote as below:"
            onChange={(e: any) => set("quoteIntro", e.target.value)} />
          <FormField label="Default terms & conditions" type="text" name="q-terms" multiline value={draft.quoteTerms ?? ""}
            placeholder={"1. Prices are ex-works.\n2. GST extra as applicable.\n3. Delivery: 2-3 weeks from order."} onChange={(e: any) => set("quoteTerms", e.target.value)} />
          <FormField label="Footer" type="text" name="q-footer" value={draft.quoteFooter ?? ""} placeholder="Bank details, website, thank-you line" onChange={(e: any) => set("quoteFooter", e.target.value)} />
        </Section>
      )}

      <Section title="Form Extras">
        <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Extra Fields (Product / Lead)</h4>
        <CustomFieldEditor draft={draft} set={set} />
        <Grid>
          <Toggle label="Spec fields per category" checked={draft.productSpecsOn}
            hint="Each category defines its own specs (size, grade, rating); products fill them in per variant."
            onChange={(v) => set("productSpecsOn", v)} />
          <Toggle label="Extra product fields" checked={draft.productExtrasOn}
            hint="Minimum order qty, sale multiples, warranty months, alternate items, what a spare fits, and documents."
            onChange={(v) => set("productExtrasOn", v)} />
        </Grid>
      </Section>

      <Section title="Invoice Print">
        <Grid>
          <Toggle label="Company header" checked={draft.printShowCompanyHeader !== false} onChange={(v: boolean) => set("printShowCompanyHeader", v)} />
          <Toggle label={'Company name in signature'} checked={draft.printShowCompanyNameInSignature !== false} onChange={(v: boolean) => set("printShowCompanyNameInSignature", v)} />
          <Toggle label="Terms & Conditions" checked={draft.printShowTermsAndConditions !== false} onChange={(v: boolean) => set("printShowTermsAndConditions", v)} />
          <Toggle label="Party Previous / Current balance" checked={!!draft.printShowPartyBalance} onChange={(v: boolean) => set("printShowPartyBalance", v)} />
          <Toggle label="E-Way Bill / Distance" checked={draft.printShowEwayBillDistance !== false} onChange={(v: boolean) => set("printShowEwayBillDistance", v)} />
          <Toggle label="Delivery / Due Date" checked={draft.printShowDeliveryDueDate !== false} onChange={(v: boolean) => set("printShowDeliveryDueDate", v)} />
          <Toggle label="GSTIN No." checked={draft.printShowGstin !== false} onChange={(v: boolean) => set("printShowGstin", v)} />
          <Toggle label="HSN column" checked={draft.printShowHsnColumn !== false} onChange={(v: boolean) => set("printShowHsnColumn", v)} />
          <Toggle label="GST% column" checked={draft.printShowGstColumn !== false} onChange={(v: boolean) => set("printShowGstColumn", v)} />
          <Toggle label="Total GST" checked={draft.printShowTotalGst !== false} onChange={(v: boolean) => set("printShowTotalGst", v)} />
          <Toggle label="CGST / SGST / IGST" checked={draft.printShowTaxSplit === true} onChange={(v: boolean) => set("printShowTaxSplit", v)} />
          <Toggle label="Notes (Sales Invoice)" checked={draft.printShowNotes === true} onChange={(v: boolean) => set("printShowNotes", v)} />
        </Grid>
        <div className="pt-1">
          <FormField
            label="Terms & Conditions text (one line per point)"
            name="printTermsAndConditions"
            value={draft.printTermsAndConditions ?? ""}
            onChange={(e: any) => set("printTermsAndConditions", e.target.value)}
            multiline
            disabled={draft.printShowTermsAndConditions === false}
          />
        </div>
      </Section>

      <Section title="Website Storefront">
        <div className="text-[11px] leading-snug text-slate-400">
          Controls your customer-facing website (clientweb) link, and which payment methods appear at checkout.
        </div>
        {/* Store handle and custom domain side by side (stacked on small screens). */}
        <div className="grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-2">
          <div>
            <FormField
              label="Website Link (store handle)"
              name="storeslug"
              placeholder="e.g. rudra"
              value={draft.storeslug ?? ""}
              onChange={(e: any) =>
                set("storeslug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))
              }
            />
            {draft.storeslug && (
              <p className="mt-1 text-[11px] leading-snug text-slate-400">
                Your website link:{" "}
                <span className="font-medium text-gray-600">yourdomain.com/{draft.storeslug}</span>{" "}
                — share this with your customers.
              </p>
            )}
          </div>
          <div>
            <FormField
              label="Custom Domain (optional)"
              name="customDomain"
              placeholder="e.g. rudradigisys.com"
              value={draft.customDomain ?? ""}
              onChange={(e: any) => set("customDomain", e.target.value.toLowerCase().replace(/\s/g, ""))}
            />
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              {draft.customDomain ? (
                <>
                  Store also opens at{" "}
                  <span className="font-medium text-gray-600">https://{String(draft.customDomain).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "")}</span>{" "}
                  — set the domain's DNS A record (@ and www) to{" "}
                  <span className="font-medium text-gray-600">72.61.226.71</span>; it goes live with https
                  automatically within ~5 minutes of the DNS update.
                </>
              ) : (
                <>Your own domain (like rudradigisys.com) to open the store directly on it.</>
              )}
            </p>
          </div>
        </div>
        <div className="pt-1">
          <label className="block text-[12px] font-medium text-slate-600 mb-1">Website checkout payment options</label>
          <FormField label="" name="websitePaymentMode" type="select"
            value={draft.websitePaymentMode || (draft.websiteCodOnly ? "cod_only" : "all")}
            options={[
              { value: "all", label: "Show all options (UPI / Card / Net Banking / COD / Party billing)" },
              { value: "cod_only", label: "Cash on Delivery only" },
              { value: "hide_cod", label: "Hide Cash on Delivery (show UPI / Card / Net Banking / Party billing)" },
              { value: "none", label: "Hide all payment options (order saved as Cash)" },
            ]}
            onChange={(e: any) => {
              const mode = e.target.value || "all";
              set("websitePaymentMode", mode);
              // Kept in sync for code reading the old switch.
              set("websiteCodOnly", mode === "cod_only");
            }} />
        </div>
      </Section>

      {/* Business mailbox for OTP mails; blank uses the platform mailbox. */}
      <Section title="Email (SMTP) — OTP mails from your own email">
        <div className="text-[11px] leading-snug text-slate-400">
          Registration and login OTP mails for this business are sent from this mailbox (e.g.
          veer@dkmarketing.co.in). Leave the email blank to use the default Rudra mailbox. For a
          Hostinger email use host <span className="font-medium text-gray-600">smtp.hostinger.com</span>,
          port <span className="font-medium text-gray-600">465</span>.
        </div>
        <div className="grid grid-cols-1 gap-x-3 gap-y-2 md:grid-cols-2">
          <FormField
            label="Email (mailbox)"
            type="email"
            name="biz-smtp-mailbox"
            noAutofill
            placeholder="e.g. veer@dkmarketing.co.in"
            value={draft.smtpUser ?? ""}
            onChange={(e: any) => set("smtpUser", e.target.value.trim().toLowerCase())}
          />
          <FormField
            label="Password"
            type="password"
            name="biz-smtp-secret"
            noAutofill
            placeholder={draft.smtpPassSet ? "Saved — leave blank to keep it" : "Mailbox password"}
            value={draft.smtpPass ?? ""}
            onChange={(e: any) => set("smtpPass", e.target.value)}
          />
          <FormField
            label="SMTP Host"
            name="smtpHost"
            placeholder="smtp.hostinger.com"
            value={draft.smtpHost ?? ""}
            onChange={(e: any) => {
              const host = e.target.value.trim().toLowerCase();
              setDraft((d: any) => {
                const next = { ...d, smtpHost: host };
                // Port follows the provider unless the admin typed one himself.
                if (!d.smtpPortTouched) next.smtpPort = defaultSmtpPort(host);
                return next;
              });
            }}
          />
          <FormField
            label="SMTP Port"
            type="number"
            name="smtpPort"
            placeholder="465 (SSL) or 587 (TLS)"
            value={draft.smtpHost ? (draft.smtpPort ?? "") : ""}
            disabled={!draft.smtpHost}
            onChange={(e: any) => setDraft((d: any) => ({
              ...d, smtpPortTouched: true,
              smtpPort: e.target.value === "" ? "" : Number(e.target.value),
            }))}
          />
        </div>
        <p className="mt-1 text-[11px] leading-snug">
          {draft.smtpUser && draft.smtpHost && (draft.smtpPassSet || draft.smtpPass) ? (
            <span className="text-green-700">OTP mails will be sent from {draft.smtpUser} (after you save).</span>
          ) : (
            <span className="text-gray-400">Not set — OTP mails go from the default Rudra mailbox.</span>
          )}
        </p>
        <div className="mt-2 flex flex-col gap-2 md:flex-row md:items-end">
          <div className="md:w-1/2">
            <FormField
              label="Send a test mail to"
              type="email"
              name="smtpTestTo"
              placeholder="your@email.com"
              value={smtpTestTo}
              onChange={(e: any) => setSmtpTestTo(e.target.value.trim())}
            />
          </div>
          <Button
            variant="outline"
            disabled={!adminId || !smtpTestTo || testingSmtp}
            onClick={async () => {
              try {
                const { data: res } = await testBusinessSmtp({ variables: { adminid: adminId, to: smtpTestTo } });
                dispatch(showMessage({ message: res?.testBusinessSmtp || "Test mail sent.", type: "success" }));
              } catch (e: any) {
                dispatch(showMessage({ message: e?.message || "Test mail failed.", type: "error" }));
              }
            }}
          >
            {testingSmtp ? "Sending…" : "Send Test Mail"}
          </Button>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-slate-400">Save the settings first — the test uses the saved mailbox.</p>
      </Section>

      {/* Each row states what it can really enforce on that platform. */}
      <Section title="Screen Capture Protection">
        <div className="text-[11px] leading-snug text-slate-400">
          Stops someone screen-sharing or recording your product to give an unauthorised demo.
          Turn a switch off when <span className="font-medium text-gray-500">you</span> need to demo that surface.
        </div>

        <Toggle
          label="Mobile app — black screen on screen share / recording"
          checked={!!draft.secureScreenApp}
          onChange={(v: boolean) => set("secureScreenApp", v)}
        />
        <p className="-mt-1 mb-1 text-[11px] leading-snug text-slate-400">
          <span className="font-medium text-emerald-600">Android: fully enforced.</span> The OS itself
          blacks out screen share, screen recording and screenshots — nothing can bypass it.{" "}
          <span className="font-medium text-amber-600">iOS: best effort.</span> Apple has no equivalent,
          so the app covers itself in black while a recording or mirroring session is running.
          A single screenshot can't be blocked there, only detected afterwards.
        </p>

        <Toggle
          label="Admin panel — watermark, and capture-block in the desktop app"
          checked={!!draft.secureScreenAdmin}
          onChange={(v: boolean) => set("secureScreenAdmin", v)}
        />
        <p className="-mt-1 mb-1 text-[11px] leading-snug text-slate-400">
          <span className="font-medium text-emerald-600">Desktop app: fully enforced</span> on
          Windows 10 (2004) and newer — the window is removed from any capture entirely.{" "}
          <span className="font-medium text-amber-600">In a browser tab: watermark only.</span> No
          browser tells a page that it's being screen-shared, so a recording can't be prevented
          there — instead every frame carries the logged-in user's name, mobile and the time,
          which makes a leak traceable back to whoever made it.
        </p>

        <Toggle
          label="Customer website — watermark on the storefront"
          checked={!!draft.secureScreenWebsite}
          onChange={(v: boolean) => set("secureScreenWebsite", v)}
        />
        <p className="-mt-1 text-[11px] leading-snug text-slate-400">
          <span className="font-medium text-amber-600">Watermark only</span> — same browser limit as
          above. Doesn't appear on printed invoices or PDFs.
        </p>
      </Section>

      <div className="flex justify-end">
        <Button variant="outline" onClick={handleSave}>{view === "formpermissions" ? "Save Form Extras" : "Save Business Settings"}</Button>
      </div>
    </div>
    </ViewContext.Provider>
  );
};

const ModulesTab: React.FC<{ adminId?: string; dispatch: any }> = ({
  adminId,
  dispatch,
}) => {
  const { admin: loggedInAdmin } = useAppSelector((s: any) => s.auth);
  const { data: adminsData } = useAdminsQuery();
  const targetAdmin = useMemo(() => adminsData?.getAdmins?.find((a: any) => a.id === adminId), [adminsData, adminId]);

  const { data: settingsData, refetch: refetchSettings } = useAdminSettingsQuery(adminId);
  const settings = settingsData?.getAdminSettings;
  const [updateAdmin] = useUpdateAdminMutation();
  const [addStarterMasters, { loading: addingStarter }] = useAddStarterMastersMutation();
  const { updateAdminSettings } = useAdminSettingsMutations();
  const { data: staffData } = useStaffListQuery(adminId);
  // Form permissions: a business type also shows / hides product and service form fields.
  const [loadPerms, { data: permData }] = usePermissionsLazy({ fetchPolicy: "network-only" });
  const { setPermissions } = usePermissionsMutations();
  useEffect(() => { if (adminId) loadPerms({ variables: { scope: "admin", scopeid: adminId } }); }, [adminId, loadPerms]);
  const [fieldPatch, setFieldPatch] = useState<{ module: string; field: string; on: boolean }[]>([]);
  useEffect(() => { setFieldPatch([]); }, [adminId]);

  // Switches of ticked modules, saved with the modules; only changed ones are sent.
  const [sw, setSw] = useState<Record<string, any>>({});
  useEffect(() => { setSw({}); }, [adminId]);
  const cur = useMemo(() => ({ ...(settings || {}), ...sw }), [settings, sw]);
  const setSwitch = (patch: Record<string, any>) => { setSw((x) => ({ ...x, ...patch })); setDirty(true); };

  const myAllowed = loggedInAdmin?.allowedmodules;

  const eligibleModules = useMemo(() => {
    // If myAllowed is null/undefined, show all. If empty [], show nothing.
    if (myAllowed === undefined || myAllowed === null) return ADMIN_REGISTER_MODULES;
    return ADMIN_REGISTER_MODULES.filter(m =>
      DEFAULT_ON_MODULE_IDS.includes(m.id.toLowerCase()) ||
      myAllowed.map(id => id.toLowerCase()).includes(m.id.toLowerCase())
    );
  }, [myAllowed]);

  const allCatalogIds = useMemo(() => eligibleModules.map((m: any) => m.id), [eligibleModules]);
  const [draft, setDraft] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (Array.isArray(targetAdmin?.allowedmodules) && targetAdmin.allowedmodules.length > 0) {
      setDraft(targetAdmin.allowedmodules);
    } else {
      setDraft(allCatalogIds.filter((id: string) => !isOptIn(id)));
    }
  }, [targetAdmin?.allowedmodules, allCatalogIds]);

  const featureDisabledIds = useMemo(() => {
    if (!settings) return new Set<string>();
    const out = new Set<string>();
    Object.entries(FEATURE_TO_MODULES).forEach(([flag, ids]) => {
      if (settings[flag] === false) ids.forEach((id) => out.add(id));
    });
    return out;
  }, [settings]);

  // Business profile: preview what turns on, then add it to the draft (nothing is turned off).
  const [profileId, setProfileId] = useState<string>("");
  const [kindId, setKindId] = useState<string>("");
  useEffect(() => { setProfileId(profileForType(targetAdmin?.businesstype)?.id || ""); }, [targetAdmin?.businesstype]);
  useEffect(() => { setKindId(targetAdmin?.businesskind || ""); }, [targetAdmin?.businesskind]);
  const profile = withKind(BUSINESS_PROFILES.find((p) => p.id === profileId), kindId);
  const starter = starterMasters(profile);
  const starterText = starter.units.map((u) => u.name).join(", ");
  const addStarter = async () => {
    try {
      const { data } = await addStarterMasters({ variables: { adminid: adminId, starter } });
      const n = data?.addStarterMasters || 0;
      dispatch(showMessage({ message: n ? `${n} starter masters added.` : "Every starter master is already there.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Could not add starter masters.", type: "error" }));
    }
  };
  const willTurnOn = useMemo(() => {
    if (!profile) return [] as string[];
    const eligible = new Set(allCatalogIds);
    return profileModules(profile).filter((id) => eligible.has(id) && !draft.includes(id) && !featureDisabledIds.has(id));
  }, [profile, draft, allCatalogIds, featureDisabledIds]);
  const switchesToTurnOn = Object.entries(profile?.switches || {}).filter(([k, v]) => cur[k] !== v);
  const currentForms = withFieldChanges(permData?.getPermissions?.permissions?.formPermissions || {}, fieldPatch);
  const fieldsToChange = permData ? fieldChanges(profile, currentForms) : [];
  const fieldLabel = (module: string, field: string) =>
    FORM_PERMISSIONS_CONFIG.find((c) => c.moduleId === module)?.sections.flatMap((x) => x.fields).find((f) => f.id === field)?.label || field;
  const formName: Record<string, string> = { products: "Product form", services: "Service form" };
  const fieldSummary = Object.entries(fieldsToChange.reduce((m: Record<string, { on: string[]; off: string[] }>, c) => {
    const g = (m[c.module] ||= { on: [], off: [] });
    (c.on ? g.on : g.off).push(fieldLabel(c.module, c.field));
    return m;
  }, {})).map(([module, g]) => `${formName[module] || module}: ${[g.on.length && `shows ${g.on.join(", ")}`, g.off.length && `hides ${g.off.join(", ")}`].filter(Boolean).join("; ")}`);
  const applyProfile = () => {
    setDraft((prev) => Array.from(new Set([...prev, ...willTurnOn])));
    if (switchesToTurnOn.length) setSwitch(Object.fromEntries(switchesToTurnOn));
    if (fieldsToChange.length) setFieldPatch((x) => [...x, ...fieldsToChange]);
    setDirty(true);
  };
  const switchLabel = (k: string) => MODULE_SWITCHES.find((x) => x.key === k)?.label || k;

  // Setup checklist: things a ticked module needs that are still missing.
  const on = (id: string) => draft.includes(id) && !featureDisabledIds.has(id);
  const staff: any[] = (staffData?.getStaffAccounts || []).filter((x: any) => x.status !== false);
  const checklist = settings ? [
    on("appointments") && !cur.onlineBookingAllowed && "Appointments is on but Online Booking is off: customers cannot book from the App & Website.",
    (on("einvoice") || on("ewaybill")) && !cur.gstin && "e-Invoice / e-Way Bill is on but the GST Profile (GSTIN, address) is empty: fill it in General.",
    on("salesorder") && cur.deliveryMode === "deliveryboy" && !staff.some((x) => x.role === "deliveryboy") && "Deliver via Delivery Boy is on but there is no delivery boy in Staff Accounts.",
    on("salesroutes") && !staff.some((x) => x.role === "salesman") && "Sales Routes is on but there is no salesman in Staff Accounts.",
    on("prescriptions") && !staff.some((x) => x.doctor) && !cur.ownerDoctor?.name && "Prescriptions is on but no doctor is set: mark a staff member as Doctor, or fill My Doctor Profile in Settings.",
    on("prescriptions") && !on("appointments") && "Prescriptions is on but Appointments is off: patients cannot book a doctor.",
  ].filter(Boolean) as string[] : [];
  const labelOf = (id: string) => MODULES.find((m) => m.id === id)?.label || id;

  const toggleOne = (id: string) => {
    setDirty(true);
    setDraft((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  const handleSave = async () => {
    if (!adminId) return;
    try {
      const cleaned = draft.filter((id) => !featureDisabledIds.has(id));
      // A changed Business Type is saved with the modules, so every screen shows the same type.
      const typeChanged = profileId && profileId !== businessTypeValue(targetAdmin?.businesstype);
      const kindChanged = profileId && kindId !== (targetAdmin?.businesskind || "");
      await updateAdmin({ variables: { id: adminId, input: { allowedmodules: cleaned,
        ...(typeChanged ? { businesstype: profileId } : {}), ...(kindChanged ? { businesskind: kindId } : {}) } } });
      if (adminId === loggedInAdmin?.id) {
        dispatch(setAllowedModules(cleaned));
      }
      if (fieldPatch.length && permData?.getPermissions) {
        const { data: fresh } = await loadPerms({ variables: { scope: "admin", scopeid: adminId } });
        const perms = fresh?.getPermissions?.permissions || {};
        const next = { ...perms, formPermissions: withFieldChanges(perms.formPermissions || {}, fieldPatch) };
        const res = await setPermissions({ variables: { scope: "admin", scopeid: adminId, permissions: next } });
        if (adminId === loggedInAdmin?.id) dispatch(setReduxPermissions(res.data?.setPermissions?.permissions || next));
        setFieldPatch([]);
      }
      if (Object.keys(sw).length) {
        await updateAdminSettings({ variables: { adminid: adminId, input: sw } });
        const { data: updated } = await refetchSettings();
        if (updated?.getAdminSettings && adminId === loggedInAdmin?.id) dispatch(setAdminSettings(updated.getAdminSettings));
        setSw({});
      }
      setDirty(false);
      dispatch(showMessage({ message: "Business modules updated.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Save failed.", type: "error" }));
    }
  };

  const grouped = useMemo(() => {
    const map: Record<string, typeof ADMIN_REGISTER_MODULES> = {};
    eligibleModules.forEach((m) => { (map[m.section] ||= [] as any).push(m); });
    return map;
  }, [eligibleModules]);

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3 md:items-end">
          <FormField label="Business Type" type="select" name="profile" value={profileId} searchable
            options={BUSINESS_TYPE_OPTIONS}
            onChange={(e: any) => { setProfileId(e.target.value || ""); setKindId(""); setDirty(true); }} />
          {kindOptions(profileId).length > 0 ? (
            <FormField label="Business Kind" type="select" name="kind" value={kindId} searchable
              options={kindOptions(profileId)} placeholder="Pick what the business sells or does"
              onChange={(e: any) => { setKindId(e.target.value || ""); setDirty(true); }} />
          ) : <div className="hidden md:block" />}
          <div className="text-[12px] text-slate-600">{profile?.note || "Pick a type to see which modules it turns on."}</div>
        </div>
        {profile && (
          willTurnOn.length || fieldsToChange.length ? (
            <div className="space-y-2">
              {willTurnOn.length > 0 && <div className="text-[12px] text-slate-700">Will turn on ({willTurnOn.length}): {willTurnOn.map(labelOf).join(", ")}</div>}
              {fieldSummary.map((t) => <div key={t} className="text-[12px] text-slate-700">{t}</div>)}
              <div className="flex items-center gap-2">
                <Button onClick={applyProfile}>Apply Profile</Button>
                <span className="text-[11px] text-slate-500">No module is turned off; form fields can be changed again in Business Form Permissions. Review, then Save Business Modules.</span>
              </div>
              {switchesToTurnOn.length > 0 && <div className="text-[12px] text-slate-700">Also turns on: {switchesToTurnOn.map(([k]) => switchLabel(k)).join(", ")}</div>}
            </div>
          ) : switchesToTurnOn.length ? (
            <div className="flex items-center gap-2 text-[12px] text-slate-700">
              <span>Modules are on. Still off: {switchesToTurnOn.map(([k]) => switchLabel(k)).join(", ")}</span>
              <Button onClick={() => setSwitch(Object.fromEntries(switchesToTurnOn))}>Turn On</Button>
            </div>
          ) : <div className="text-[12px] text-emerald-700">Every module of this profile is already on.</div>
        )}
        {starterText && (
          <div className="flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-2 text-[12px] text-slate-700">
            <span>Starter units: {starterText}.</span>
            <Button variant="outline" onClick={addStarter} disabled={addingStarter}>Add Starter Masters</Button>
            <span className="text-[11px] text-slate-500">Only names the business does not have yet are added.</span>
          </div>
        )}
      </div>
      {checklist.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          <div className="font-semibold">Setup checklist</div>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{checklist.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      )}
      {Object.entries(grouped).map(([section, items]) => (
        <div key={section} id={sectionId(SECTION_LABELS[section as keyof typeof SECTION_LABELS] || section)} className="scroll-mt-4 rounded-lg border border-slate-200 bg-white p-3 transition-shadow">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {SECTION_LABELS[section as keyof typeof SECTION_LABELS]}
            </div>
            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 uppercase cursor-pointer">
              <input
                type="checkbox"
                className="h-3.5 w-3.5"
                checked={items.every((m: any) => draft.includes(m.id))}
                onChange={() => {
                  setDirty(true);
                  const sectionIds = items.map((m: any) => m.id);
                  const allSelected = sectionIds.every((id) => draft.includes(id));
                  if (allSelected) {
                    setDraft((prev) => prev.filter((id) => !sectionIds.includes(id)));
                  } else {
                    setDraft((prev) => Array.from(new Set([...prev, ...sectionIds])));
                  }
                }}
              />
              Select All {SECTION_LABELS[section as keyof typeof SECTION_LABELS]}
            </label>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-1.5 text-[13px]">
            {items.map((m: any) => {
              const featureOff = featureDisabledIds.has(m.id);
              const enabled = !featureOff && draft.includes(m.id);
              return (
                <label key={m.id} className={`flex h-8 items-center gap-2 px-2.5 rounded-md border ${featureOff ? "bg-slate-100 border-slate-200 text-slate-400" : enabled ? "bg-indigo-50 border-indigo-200" : "bg-white border-slate-200"}`}>
                  <input type="checkbox" className="h-3.5 w-3.5" disabled={featureOff} checked={enabled} onChange={() => toggleOne(m.id)} />
                  <span className="font-medium truncate">{m.label}</span>
                </label>
              );
            })}
          </div>
          {/* Switches of the ticked modules in this section. */}
          {settings && items.filter((m: any) => on(m.id) && MODULE_SWITCHES.some((x) => x.module === m.id)).map((m: any) => (
            <div key={m.id} className="mt-2 border-t border-slate-100 pt-2">
              <div className="mb-1 text-[11px] font-semibold text-slate-500">{m.label} settings</div>
              <Grid>
                {MODULE_SWITCHES.filter((x) => x.module === m.id && (!x.when || x.when(cur))).map((x) => (
                  <Toggle key={x.key} label={x.label} hint={x.hint} checked={x.value(cur)} onChange={(v) => setSwitch(x.patch(v))} />
                ))}
              </Grid>
              {m.id === "salesroutes" && cur.geoFenceEnabled && (
                <div className="mt-1.5 w-56">
                  <FormField label="Geo-fence distance (metres)" type="number" name="geoFenceRadiusM" placeholder="200" value={cur.geoFenceRadiusM ?? 200}
                    onChange={(e: any) => setSwitch({ geoFenceRadiusM: e.target.value === "" ? 200 : Number(e.target.value) })} />
                </div>
              )}
              {m.id === "attendance" && cur.autoPunchOutEnabled !== false && (
                <label className="mt-1.5 flex w-56 flex-col gap-1 text-[12px] font-medium text-slate-600">
                  <span>Auto punch-out time</span>
                  <input type="time" className="h-8 rounded-md border border-slate-300 bg-white px-2 text-[13px] font-normal text-slate-900"
                    value={cur.autoPunchOutTime || "22:00"} onChange={(e) => setSwitch({ autoPunchOutTime: e.target.value || "22:00" })} />
                </label>
              )}
            </div>
          ))}
        </div>
      ))}
      <div className="flex justify-end">
        <Button variant="outline" onClick={handleSave} disabled={!dirty}>Save Business Modules</Button>
      </div>
    </div>
  );
};

const PermissionsTab: React.FC<{
  scope: "admin";
  scopeid?: string;
  title: string;
  dispatch: any;
  parentAllowed?: string[];
}> = ({ scope, scopeid, title, dispatch, parentAllowed }) => {
  // Read fresh: Access and Form Permissions save the same document.
  const [load, { data, loading }] = usePermissionsLazy({ fetchPolicy: "network-only" });
  const { setPermissions } = usePermissionsMutations();
  const [draft, setDraft] = useState<any>(null);

  useEffect(() => {
    if (scopeid) load({ variables: { scope, scopeid } });
  }, [scope, scopeid, load]);

  // Build the matrix with resolveAction: no record means allowed, missing actions unticked.
  const seedDraft = (saved: Record<string, any>) => {
    const next: Record<string, any> = { ...(saved || {}) };
    MODULES.forEach((m) => {
      const rec = findSectionPerms(saved || {}, m.id);
      next[m.id] = {};
      m.actions.forEach((a) => {
        next[m.id][a] = resolveAction(rec, a);
      });
    });
    return next;
  };

  useEffect(() => {
    if (!data?.getPermissions) return;
    const saved = data.getPermissions.permissions || {};
    setDraft(seedDraft(saved));
  }, [data]);

  const visibleModules = useMemo(() => {
    let list = MODULES.filter((m) => m.section !== "system");
    if (parentAllowed) {
      list = list.filter(m =>
        DEFAULT_ON_MODULE_IDS.includes(m.id.toLowerCase()) ||
        parentAllowed.map(id => id.toLowerCase()).includes(m.id.toLowerCase())
      );
    }
    return list;
  }, [parentAllowed]);

  if (!scopeid || loading || !draft) return <div className="text-sm text-gray-500">Loading…</div>;

  const ALL_ACTIONS: ModuleAction[] = ["view", "add", "edit", "delete", "print", "return", "cancel", "convert", "whatsapp", "import", "export", "exportexcel", "exportcsv", "exportpdf", "rearrange", "duplicate", "reset", "clear", "claims"];

  const handleSave = async () => {
    try {
      // Write explicit true/false for every action, keeping other stored fields.
      const stored = data?.getPermissions?.permissions || {};
      const completePerms: Record<string, any> = { ...stored };
      visibleModules.forEach((m) => {
        completePerms[m.id] = {};
        m.actions.forEach((a) => {
          completePerms[m.id][a] = !!draft?.[m.id]?.[a]; // undefined/missing → false
        });
      });
      const response = await setPermissions({ variables: { scope, scopeid, permissions: completePerms } });
      
      // Update Redux state immediately so changes reflect without reloading
      if (response.data?.setPermissions?.permissions) {
        dispatch(setReduxPermissions(response.data.setPermissions.permissions));
      } else {
        dispatch(setReduxPermissions(completePerms));
      }

      dispatch(showMessage({ message: "Permissions saved.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Save failed.", type: "error" }));
    }
  };

  return (
    <div className="space-y-3">
      {Object.entries(visibleModules.reduce<Record<string, typeof MODULES>>((acc, m) => { (acc[m.section] ||= [] as any).push(m); return acc; }, {})).map(([section, items]) => {
        // Find all actions supported by at least one module in this section
        const sectionActions = ALL_ACTIONS.filter(a => items.some(m => m.actions.includes(a)));

        return (
          <div key={section} className="rounded-lg border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-b border-slate-200">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {SECTION_LABELS[section as keyof typeof SECTION_LABELS]}
              </div>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 uppercase cursor-pointer">
                <input
                  type="checkbox"
                  className="h-3.5 w-3.5"
                  checked={items.every(m => 
                    m.actions.every(a => !!draft?.[m.id]?.[a])
                  )}
                  onChange={(e) => {
                    const val = e.target.checked;
                    setDraft((prev: any) => {
                      const next = { ...prev };
                      items.forEach(m => {
                        next[m.id] = { ...(next[m.id] || {}) };
                        m.actions.forEach(a => {
                          next[m.id][a] = val;
                        });
                      });
                      return next;
                    });
                  }}
                />
                Select All {SECTION_LABELS[section as keyof typeof SECTION_LABELS]}
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead>
                  <tr className="text-left bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                    <th className="px-2 py-1.5 sticky left-0 bg-slate-50 border-r border-slate-200 min-w-[150px]">Module</th>
                    {sectionActions.map((a) => (
                      <th key={a} className="px-2 py-1.5 text-center border-r border-slate-200 last:border-r-0">
                        <div className="flex items-center justify-center gap-1.5 min-w-[60px]">
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5"
                            checked={items.every((m) => !m.actions.includes(a) || !!draft?.[m.id]?.[a])}
                            onChange={(e) => {
                              const val = e.target.checked;
                              setDraft((prev: any) => {
                                const next = { ...prev };
                                items.forEach((m) => {
                                  if (m.actions.includes(a)) {
                                    next[m.id] = { ...(next[m.id] || {}), [a]: val };
                                  }
                                });
                                return next;
                              });
                            }}
                          />
                          <span className="whitespace-nowrap">{ACTION_LABELS[a] || a}</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr key={m.id} className="border-t border-slate-200 hover:bg-slate-50">
                      <td className="px-2 py-1 sticky left-0 bg-white border-r border-slate-200 text-[13px] font-medium text-slate-800">
                        {m.label}
                      </td>
                      {sectionActions.map((a) => (
                        <td key={a} className="px-2 py-1 text-center border-r border-slate-200 last:border-r-0">
                          {m.actions.includes(a) ? (
                            <input
                              type="checkbox"
                              className="h-3.5 w-3.5"
                              checked={!!draft?.[m.id]?.[a]}
                              onChange={(e) => setDraft((d: any) => ({
                                ...d,
                                [m.id]: { ...(d?.[m.id] || {}), [a]: e.target.checked }
                              }))}
                            />
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
      <div className="flex justify-end">
        <Button variant="outline" onClick={handleSave}>Save Business Permissions</Button>
      </div>
    </div>
  );
};

// Specs a business keeps on products (kVA, voltage, colour) or leads (budget, site). Keys stay fixed once saved.
const CustomFieldEditor: React.FC<{ draft: any; set: (k: string, v: any) => void }> = ({ draft, set }) => {
  type Def = { key: string; label: string; entity: string; type: string; options?: string[]; print?: boolean; required?: boolean };
  const defs: Def[] = draft.customFieldDefs || [];
  const put = (next: Def[]) => set("customFieldDefs", next);
  const edit = (i: number, patch: Partial<Def>) => put(defs.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const keyOf = (label: string) => {
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "") || "field";
    let k = base, n = 2;
    while (defs.some((d) => d.key === k)) k = `${base}${n++}`;
    return k;
  };
  const cell = "h-8 rounded-md border border-slate-300 bg-white px-2 text-[13px]";
  return (
    <div className="space-y-1.5">
      <div className="text-[11px] leading-snug text-slate-400">
        Your own fields on the Product and Lead forms. "Print" shows a product field under the item on quotations.
      </div>
      {defs.map((d, i) => (
        <div key={d.key} className="flex flex-wrap items-center gap-1.5">
          <input className={`${cell} w-44`} value={d.label} placeholder="Label" onChange={(e) => edit(i, { label: e.target.value })} />
          <div className="w-32">
            <FormField label="" name={`cf${i}entity`} type="select" value={d.entity} options={[{ value: "product", label: "Product" }, { value: "lead", label: "Lead" }, { value: "appointment", label: "Appointment" }, { value: "jobcard", label: "Job Card" }, { value: "contract", label: "AMC / Warranty" }]}
              onChange={(e: any) => e.target.value && edit(i, { entity: e.target.value })} />
          </div>
          <div className="w-32">
            <FormField label="" name={`cf${i}type`} type="select" value={d.type}
              options={[{ value: "text", label: "Text" }, { value: "number", label: "Number" }, { value: "select", label: "Dropdown" }, { value: "date", label: "Date" }]}
              onChange={(e: any) => e.target.value && edit(i, { type: e.target.value })} />
          </div>
          {d.type === "select" && (
            <input className={`${cell} w-64`} placeholder="Choices, comma separated" value={(d.options || []).join(", ")}
              onChange={(e) => edit(i, { options: e.target.value.split(",").map((x) => x.trim()) })} />
          )}
          <label className="flex items-center gap-1 text-[12px] text-slate-600"><input type="checkbox" checked={!!d.required} onChange={(e) => edit(i, { required: e.target.checked })} /> Required</label>
          {d.entity === "product" && (
            <label className="flex items-center gap-1 text-[12px] text-slate-600"><input type="checkbox" checked={!!d.print} onChange={(e) => edit(i, { print: e.target.checked })} /> Print</label>
          )}
          <button type="button" className={`${cell} text-rose-600`} title="Remove" onClick={() => put(defs.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button type="button" className={`${cell} text-indigo-600`}
        onClick={() => put([...defs, { key: keyOf(`field${defs.length + 1}`), label: "", entity: "product", type: "text", options: [], print: false, required: false }])}>
        + Add field
      </button>
    </div>
  );
};

// Stage keys stay fixed once leads use them; a new stage gets a key from its name.
const CrmSettings: React.FC<{ draft: any; set: (k: string, v: any) => void }> = ({ draft, set }) => {
  const stages: CrmStage[] = draft.crmStages?.length ? draft.crmStages : DEFAULT_STAGES;
  const setStages = (next: CrmStage[]) => set("crmStages", next);
  // Blank lines are dropped on save, so Enter can start a new one.
  const lines = (v: string) => v.split("\n");
  const keyOf = (label: string) => {
    const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "") || "stage";
    let k = base, i = 2;
    while (stages.some((x) => x.key === k)) k = `${base}${i++}`;
    return k;
  };
  const cell = "h-8 rounded-md border border-slate-300 bg-white px-2 text-[13px]";
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      <div className="space-y-1.5">
        <div className="text-[12px] font-medium text-slate-600">Pipeline stages (in order)</div>
        {stages.map((st, i) => (
          <div key={st.key} className="flex gap-1.5">
            <input className={`${cell} flex-1`} value={st.label} onChange={(e) => setStages(stages.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <div className="w-28">
              <FormField label="" name={`stage${i}kind`} type="select" value={st.kind}
                options={[{ value: "open", label: "Open" }, { value: "won", label: "Won" }, { value: "lost", label: "Lost" }]}
                onChange={(e: any) => e.target.value && setStages(stages.map((x, j) => (j === i ? { ...x, kind: e.target.value as CrmStage["kind"] } : x)))} />
            </div>
            <button type="button" title="Move up" className={cell} disabled={i === 0}
              onClick={() => { const n = [...stages]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setStages(n); }}>↑</button>
            <button type="button" title="Remove" className={`${cell} text-rose-600`} disabled={stages.length <= 2}
              onClick={() => setStages(stages.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className={`${cell} text-indigo-600`}
          onClick={() => setStages([...stages.filter((x) => x.kind === "open"), { key: keyOf("New stage"), label: "New stage", kind: "open" }, ...stages.filter((x) => x.kind !== "open")])}>
          + Add stage
        </button>
      </div>
      <label className="space-y-1.5">
        <div className="text-[12px] font-medium text-slate-600">Lead sources (one per line)</div>
        <textarea className="h-48 w-full rounded-md border border-slate-300 p-2 text-[13px]"
          value={(draft.crmSources?.length ? draft.crmSources : DEFAULT_SOURCES).join("\n")}
          onChange={(e) => set("crmSources", lines(e.target.value))} />
      </label>
      <label className="space-y-1.5">
        <div className="text-[12px] font-medium text-slate-600">Lost reasons (one per line)</div>
        <textarea className="h-48 w-full rounded-md border border-slate-300 p-2 text-[13px]"
          value={(draft.crmLostReasons?.length ? draft.crmLostReasons : DEFAULT_LOST_REASONS).join("\n")}
          onChange={(e) => set("crmLostReasons", lines(e.target.value))} />
      </label>
    </div>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => {
  const view = useContext(ViewContext);
  if (view && (SECTION_HOME[title] || "general") !== view) return null;
  return (
    <div id={sectionId(title)} className="scroll-mt-4 rounded-lg border border-slate-200 bg-white p-3 transition-shadow">
      <div className="text-[13px] font-semibold mb-2 text-slate-900">{title}</div>
      <div className="space-y-2">{children}</div>
    </div>
  );
};

/** 4 switches per row on wide screens, 2 on tablets, 1 on phones. */
const Grid: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-1.5">{children}</div>
);

/** One switch as a compact tile; details on hover. */
const Toggle: React.FC<{ label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, hint, checked, onChange }) => (
  <label
    className={`flex h-8 cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 text-[12.5px] ${checked ? "border-green-200 bg-green-50/50" : "border-slate-200"}`}
    title={hint || label}
  >
    <span className="flex min-w-0 items-center gap-1 leading-tight text-slate-700">
      <span className="truncate">{label}</span>
      {hint && <span className="shrink-0 cursor-help text-[10px] text-gray-400">ⓘ</span>}
    </span>
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      onClick={(e) => { e.preventDefault(); onChange(!checked); }}
      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-green-600" : "bg-gray-300"}`}
    >
      <span className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-3.5" : "translate-x-0.5"}`} />
    </button>
  </label>
);
