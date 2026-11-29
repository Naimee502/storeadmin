import { useState } from "react";
import { useNavigate } from "react-router";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import DataTable from "../../components/datatable";
import HomeLayout from "../../layouts/home";
import {
  useAccountLedgersPageQuery,
  useAccountLedgerMutations,
} from "../../graphql/hooks/accountledgers";
import { useAccountGroupsListQuery } from "../../graphql/hooks/accountgroups";
import { showLoading, hideLoading } from "../../redux/slices/loader";
import { showMessage } from "../../redux/slices/message";
import { useServerTable, useServerPaging } from "../../hooks/useservertable";
import { selectModuleActions } from "../../redux/slices/permissions";

// Columns the server can filter (Seq Number is not one).
const SERVER_FILTER_KEYS = ["ledgercode", "ledgername", "groupName", "ledgertype", "openingbalance", "openingbalancetype", "status"];

const AccountLedgers = () => {
  const actions = useAppSelector(state => selectModuleActions(state, "accountledgers"));
  const formPerms = useAppSelector((s: any) => s.permissions.permissions?.formPermissions?.accountledgers);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { type, admin, branch } = useAppSelector((state) => state.auth);
  const adminId = admin?.id;

  // Server-paged list; account groups stay a full list for the form's picker.
  const table = useServerTable("accountledgers", SERVER_FILTER_KEYS);
  const { items: ledgerList, total, loading, refetch } = useAccountLedgersPageQuery(table.variables);
  const serverPaging = useServerPaging(table, total, loading);
  const { data: accountGroupsData } = useAccountGroupsListQuery();

  const {
    addAccountLedgerMutation,
    editAccountLedgerMutation,
    deleteAccountLedgerMutation,
  } = useAccountLedgerMutations();

  const accountGroupList = accountGroupsData?.getAccountGroups || [];

  const isLoading = useAppSelector((state) => state.loader.isLoading);

  const [formValues, setFormValues] = useState({
    ledgername: "",
    accountgroupid: "",
    ledgertype: "",
    openingbalance: 0,
    openingbalancetype: "debit",
    status: true, // ✅ boolean only always
  });

  const [formErrors, setFormErrors] = useState<any>({});
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleFormChange = (name: string, value: any) => {
    if (name === "openingbalance") value = Number(value);

    if (name === "status") {
      value = value === "true" || value === true; // convert select value to boolean
    }

    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    const errors: any = {};
    if (!formValues.ledgername.trim()) errors.ledgername = "Ledger name is required";
    if (!formValues.accountgroupid) errors.accountgroupid = "Account group is required";
    if (!formValues.ledgertype) errors.ledgertype = "Ledger type is required";
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // While editing convert API string ("Active") → boolean
  const handleEdit = (row: any) => {
    setFormValues({
      ledgername: row.ledgername,
      accountgroupid: row.accountgroupid?._id || row.accountgroupid?.id || "",
      ledgertype: row.ledgertype,
      openingbalance: Number(row.openingbalance) || 0,
      openingbalancetype: row.openingbalancetype || "debit",
      status:
        row.status === true ||
        row.status === "Active" ||
        row.status === "true"
    });

    setIsEditing(true);
    setEditingId(row._id || row.id);
  };

  const handleFormSubmit = async () => {
    if (!validateForm()) return;
    dispatch(showLoading());

    try {
      const input = {
        ...formValues,
        admin: adminId,
        openingbalance: Number(formValues.openingbalance),
        status: formValues.status === true,
      };

      if (isEditing && editingId) {
        await editAccountLedgerMutation({
          variables: { id: editingId, input },
        });
        dispatch(showMessage({ message: "Ledger updated successfully.", type: "success" }));
      } else {
        await addAccountLedgerMutation({ variables: { input } });
        dispatch(showMessage({ message: "Ledger added successfully.", type: "success" }));
      }

      await refetch();
      resetForm();
    } catch (error: any) {
      dispatch(showMessage({ message: error.message || "Failed to save ledger.", type: "error" }));
    } finally {
      dispatch(hideLoading());
    }
  };

  const resetForm = () => {
    setFormValues({
      ledgername: "",
      accountgroupid: "",
      ledgertype: "",
      openingbalance: 0,
      openingbalancetype: "debit",
      status: true,
    });
    setIsEditing(false);
    setEditingId(null);
  };

  const columns = [
    { label: "Seq", key: "seqNo" },
    { label: "Ledger Code", key: "ledgercode" },
    { label: "Ledger Name", key: "ledgername" },
    { label: "Group", key: "groupName" },
    { label: "Type", key: "ledgertype" },
    { label: "Opening", key: "openingbalance" },
    { label: "Balance Type", key: "openingbalancetype" },
    { label: "Status", key: "status" },
  ];

  const tableData = ledgerList.map((l: any, index: number) => ({
    ...l,
    seqNo: table.offset + index + 1,
    groupName: l.accountgroupid?.accountgroupname || "-",
    status: l.status ? "Active" : "Inactive",
  }));

  return (
    <HomeLayout>
      <div className="w-full px-2 sm:px-6 pt-4 pb-6">
        <DataTable
          title="Manage Account Ledgers"
          columns={columns}
          data={tableData}
          serverPaging={serverPaging}
          {...actions}
          // Inline form replaces the Add button here.
          showAdd={false}
          showView={false}
          onEdit={handleEdit}
          onDelete={async (row) => {
            if (window.confirm(`Delete ledger "${row.ledgername}"?`)) {
              await deleteAccountLedgerMutation({ variables: { id: row.id } });
              await refetch();
              dispatch(showMessage({ message: "Ledger deleted.", type: "success" }));
            }
          }}
          onShowDeleted={() => navigate("/accountledgers/deletedentries")}
          entriesOptions={[5, 10, 25]}
          defaultEntriesPerPage={10}
          isLoading={loading || isLoading}
          formRules={{ perms: formPerms, mode: isEditing ? "edit" : "add" }}
          formFields={[
            { name: "ledgername", label: "Ledger Name", type: "text" },
            {
              name: "accountgroupid",
              label: "Account Group",
              type: "select",
              options: accountGroupList.map((g: any) => ({
                label: g.accountgroupname,
                value: g.id,
              })),
            },
            {
              name: "ledgertype",
              label: "Ledger Type",
              type: "select",
              options: [
                { label: "Customer", value: "customer" },
                { label: "Supplier", value: "vendor" },
                { label: "Bank", value: "bank" },
                { label: "Cash", value: "cash" },
                { label: "Expense", value: "expense" },
                { label: "Income", value: "income" },
                { label: "Other", value: "other" },
              ],
            },
            { name: "openingbalance", label: "Opening Balance", type: "number" },
            {
              name: "openingbalancetype",
              label: "Balance Type",
              type: "select",
              options: [
                { label: "Debit", value: "debit" },
                { label: "Credit", value: "credit" },
              ],
            },
            {
              name: "status",
              label: "Status",
              type: "select",
              options: [
                { label: "Active", value: "true" },
                { label: "Inactive", value: "false" },
              ],
            },
          ]}
          formValues={formValues}
          formErrors={formErrors}
          onFormChange={handleFormChange}
          onFormSubmit={handleFormSubmit}
        />
      </div>
    </HomeLayout>
  );
};

export default AccountLedgers;
