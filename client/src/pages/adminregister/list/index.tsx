import { useEffect, useState } from "react";
import { PLAN_OPTIONS, planName } from "../../../config/plans";
import { formatDateDMY } from "../../../utils/helper";
import { useNavigate } from "react-router";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import LoginLayout from "../../../layouts/login";
import DataTable from "../../../components/datatable";
import Modal from "../../../components/modal";
import FormField from "../../../components/formfiled";
import FormSwitch from "../../../components/formswitch";
import Button from "../../../components/button";
import { useAdminsQuery, useDeleteAdminMutation, useUpdateAdminMutation } from "../../../graphql/hooks/admin";
import { showLoading, hideLoading } from "../../../redux/slices/loader";
import { showMessage } from "../../../redux/slices/message";
import { selectModuleActions } from "../../../redux/slices/permissions";
import { clearPlatformKey } from "../../../graphql/platformkey";
import { BUSINESS_TYPE_OPTIONS, businessTypeLabel, businessTypeValue, kindOptions } from "../../../config/profiles";

// Date part (IST) of a stored end date, for the date box.
const ymdOf = (v: any) => {
  const t = v ? new Date(isNaN(Number(v)) ? v : Number(v)) : null;
  return t && !isNaN(t.getTime()) ? new Date(t.getTime() + 330 * 60000).toISOString().slice(0, 10) : "";
};

const AdminList = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const actions = useAppSelector(state => selectModuleActions(state, "adminregister"));
  const { data, error, refetch } = useAdminsQuery();
  const [updateAdminMutation] = useUpdateAdminMutation();
  const [deleteAdminMutation] = useDeleteAdminMutation();
  const isLoading = useAppSelector((state) => state.loader.isLoading);

  let adminList = data?.getAdmins || [];

  // Mirrors the Admin Register form; Allowed Modules is managed in Business Settings.
  const [formValues, setFormValues] = useState<{
    name: string;
    email: string;
    companyName: string;
    mobile: string;
    address: string;
    gstin: string;
    noOfBranches: number;
    subscriptionType: string;
    plan: string;
    subscriptionEnd: string;
    businesstype: string;
    businesskind: string;
    status: boolean;
  }>({
    name: "",
    email: "",
    companyName: "",
    mobile: "",
    address: "",
    gstin: "",
    noOfBranches: 1,
    subscriptionType: "monthly",
    plan: "",
    subscriptionEnd: "",
    businesstype: "retail",
    businesskind: "",
    status: true,
  });
  // Plan and Ends On are sent only when changed, so a plain edit never moves the end date.
  const [savedSub, setSavedSub] = useState({ plan: "", subscriptionEnd: "" });

  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);

  useEffect(() => {
      const fetchAndDispatch = async () => {
        dispatch(showLoading());
        try {
          const { data } = await refetch();
          if (data?.getAdmins) {
            adminList=data?.getAdmins;
          }
        } catch (error) {
          console.error("Error fetching brands:", error);
        } finally {
          dispatch(hideLoading());
        }
      };

      fetchAndDispatch();
    }, [dispatch, refetch]);

  const handleEdit = (row: any) => {
    // Use the raw record so display-cased values aren't saved back.
    const raw =
      adminList.find((a: any) => a.id === row.id) || row;

    setFormValues({
      name: raw.name || "",
      email: raw.email || "",
      companyName: raw.companyName || "",
      mobile: raw.mobile || "",
      address: raw.address || "",
      gstin: raw.gstin || "",
      noOfBranches: Number(raw.noOfBranches) || 1,
      subscriptionType: raw.subscriptionType || "monthly",
      plan: raw.plan || "",
      subscriptionEnd: ymdOf(raw.subscriptionEnd),
      businesstype: businessTypeValue(raw.businesstype || "retail"),
      businesskind: raw.businesskind || "",
      status: typeof raw.status === "boolean" ? raw.status : true,
    });
    setSavedSub({ plan: raw.plan || "", subscriptionEnd: ymdOf(raw.subscriptionEnd) });
    setEditingId(raw.id);
    setIsEditing(true);
    setEditModalOpen(true);
  };

  const closeEdit = () => {
    setEditModalOpen(false);
    setIsEditing(false);
    setEditingId(null);
  };

  const handleFormChange = (name: string, value: string | boolean | string[]) => {
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleFormSubmit = async () => {
    if (!formValues.name || !formValues.email) {
      dispatch(showMessage({ message: "Name and Email are required", type: "error" }));
      return;
    }
    dispatch(showLoading());
    try {
      await updateAdminMutation({
        variables: {
          id: editingId,
          input: (() => {
            const { plan, subscriptionEnd, ...rest } = formValues;
            return {
              ...rest,
              ...(plan !== savedSub.plan ? { plan } : {}),
              ...(subscriptionEnd !== savedSub.subscriptionEnd ? { subscriptionEnd } : {}),
            };
          })(),
        },
      });
      dispatch(showMessage({ message: "Admin updated successfully", type: "success" }));
      setIsEditing(false);
      setEditingId(null);
      setEditModalOpen(false);
      setFormValues({
        name: "",
        email: "",
        companyName: "",
        mobile: "",
        address: "",
        gstin: "",
        noOfBranches: 1,
        subscriptionType: "monthly",
        plan: "",
        subscriptionEnd: "",
        businesstype: "retail",
        businesskind: "",
        status: true,
      });
      await refetch();
    } catch (err) {
      dispatch(showMessage({ message: "Failed to update admin", type: "error" }));
    } finally {
      dispatch(hideLoading());
    }
  };

  // Columns mirror the Admin Register form.
  const columns = [
    { label: "Seq No", key: "seqNo" },
    { label: "Admin Code", key: "admincode" },
    { label: "Company", key: "companyName" },
    { label: "Name", key: "name" },
    { label: "Email", key: "email" },
    { label: "Mobile", key: "mobile" },
    { label: "Branches", key: "noOfBranches" },
    { label: "Plan", key: "planName" },
    { label: "Subscription", key: "subscriptionType" },
    { label: "Ends On", key: "endsOn" },
    { label: "Business Type", key: "businesstype" },
  ];

  // Capitalize the first letter for display; email is left as-is.
  const cap = (v: any) => {
    if (v == null) return "";
    const s = String(v);
    return s.charAt(0).toUpperCase() + s.slice(1);
  };

  const tableData = [...adminList].reverse().map((admin: any, index: number) => ({
    ...admin,
    seqNo: index + 1,
    admincode: admin.admincode || "-",
    companyName: cap(admin.companyName),
    name: cap(admin.name),
    subscriptionType: cap(admin.subscriptionType),
    planName: planName(admin.plan),
    endsOn: admin.subscriptionType === "lifetime" || admin.plan === "lifetime" ? "Never" : admin.subscriptionEnd ? formatDateDMY(ymdOf(admin.subscriptionEnd)) : "-",
    businesstype: businessTypeLabel(admin.businesstype),
  }));

  return (
    <LoginLayout>
      <div className="w-[95vw] max-w-7xl px-2 sm:px-4 py-2">
        {error && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800">
            <span>Could not load admins: {error.message}</span>
            <button type="button" onClick={clearPlatformKey} className="h-8 shrink-0 rounded-md border border-rose-300 bg-white px-3 text-[13px] font-medium hover:bg-rose-100">Re-enter Key</button>
          </div>
        )}
        <DataTable
          title="Manage Admins"
          columns={columns}
          data={tableData}
          {...actions}
          /* Super-admin page: edit & delete always available. */
          showEdit={true}
          showDelete={true}
          showDeleted={true}
          showView={false}
          showImport={false}
          showExport={false}
          showAdd={false}
          onEdit={handleEdit}
          onAdd={() => navigate("/adminregister")}
          onShowDeleted={() =>navigate("/adminregister/deletedentries")}
          toolbarActions={
            <Button type="button" variant="outline" onClick={() => navigate("/adminregister/leads")}>
              Leads
            </Button>
          }
          onDelete={async (row) => {
            if (window.confirm(`Are you sure you want to delete admin "${row.name}"?`)) {
              try {
                await deleteAdminMutation({ variables: { id: row.id } });
                await refetch();
                dispatch(showMessage({ message: "Admin deleted.", type: "success" }));
              } catch (error) {
                console.error(error);
                dispatch(showMessage({ message: "Failed to delete admin.", type: "error" }));
              }
            }
          }}
          isLoading={isLoading}
        />

        {/* Edit modal, mirrors the Admin Register form. */}
        <Modal
          isOpen={editModalOpen}
          onClose={closeEdit}
          type="custom"
          title={`Edit Admin${formValues.name ? ` — ${formValues.name}` : ""}`}
          size="lg"
        >
          <div className="space-y-4">
            {/* Row 1: Company Name + Name (matches register form Row 1) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="Company Name"
                name="companyName"
                value={formValues.companyName}
                onChange={(e: any) =>
                  handleFormChange("companyName", e.target.value)
                }
                required
              />
              <FormField
                label="Name"
                name="name"
                value={formValues.name}
                onChange={(e: any) => handleFormChange("name", e.target.value)}
                required
              />
            </div>

            {/* Row 2: Mobile + Email (matches register form Row 2) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                label="Mobile Number"
                name="mobile"
                value={formValues.mobile}
                onChange={(e: any) => handleFormChange("mobile", e.target.value)}
                required
              />
              <FormField
                label="Email"
                type="email"
                name="email"
                value={formValues.email}
                onChange={(e: any) => handleFormChange("email", e.target.value)}
                required
              />
            </div>

            <FormField
              label="GSTIN (optional)"
              name="gstin"
              value={formValues.gstin}
              onChange={(e: any) => handleFormChange("gstin", e.target.value.toUpperCase().replace(/\s/g, "").slice(0, 15))}
            />

            {/* Address — shown on the Sales Invoice print header */}
            <FormField
              label="Address"
              name="address"
              value={formValues.address}
              onChange={(e: any) => handleFormChange("address", e.target.value)}
              multiline
            />

            {/* Row 3: No of Branches + Subscription + Business Type */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <FormField
                label="No. of Branches"
                type="number"
                name="noOfBranches"
                value={formValues.noOfBranches}
                onChange={(e: any) =>
                  handleFormChange("noOfBranches", Number(e.target.value) || 1)
                }
              />
              <FormField
                label="Plan"
                name="plan"
                type="select"
                searchable
                value={formValues.plan}
                onChange={(e: any) => {
                  handleFormChange("plan", e.target.value || "");
                  if (e.target.value === "lifetime") handleFormChange("subscriptionType", "lifetime");
                }}
                options={PLAN_OPTIONS}
                placeholder="No plan (old prices)"
              />
              <FormField
                label="Ends On"
                name="subscriptionEnd"
                type="date"
                value={formValues.subscriptionEnd}
                disabled={formValues.subscriptionType === "lifetime"}
                onChange={(e: any) => handleFormChange("subscriptionEnd", e.target.value)}
              />
              <FormField
                label="Subscription"
                name="subscriptionType"
                type="select"
                searchable
                value={formValues.subscriptionType}
                onChange={(e: any) => {
                  const type = e.target.value;
                  handleFormChange("subscriptionType", type);
                  // Monthly / yearly picked: the period starts today, so no 100-year Lifetime date is left behind.
                  if ((type === "monthly" || type === "yearly") && type !== formValues.subscriptionType) {
                    const d = new Date();
                    if (type === "monthly") d.setMonth(d.getMonth() + 1); else d.setFullYear(d.getFullYear() + 1);
                    handleFormChange("subscriptionEnd", ymdOf(d));
                  }
                }}
                options={[
                  { label: "Monthly", value: "monthly" },
                  { label: "Yearly", value: "yearly" },
                  { label: "Lifetime", value: "lifetime" },
                ]}
              />
              <FormField
                label="Business Type"
                name="businesstype"
                type="select"
                value={formValues.businesstype}
                onChange={(e: any) => {
                  handleFormChange("businesstype", e.target.value);
                  handleFormChange("businesskind", "");
                }}
                options={BUSINESS_TYPE_OPTIONS}
              />
              {kindOptions(formValues.businesstype).length > 0 && (
                <FormField label="Business Kind" name="businesskind" type="select" value={formValues.businesskind} searchable
                  options={kindOptions(formValues.businesstype)}
                  onChange={(e: any) => handleFormChange("businesskind", e.target.value || "")} />
              )}
            </div>

            {/* Active toggle */}
            <div className="flex flex-wrap gap-6">
              <FormSwitch
                label="Active"
                name="status"
                checked={formValues.status}
                onChange={(v) => handleFormChange("status", v)}
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={closeEdit}>
                Cancel
              </Button>
              <Button variant="outline" onClick={handleFormSubmit}>
                Save Changes
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </LoginLayout>
  );
};

export default AdminList;
