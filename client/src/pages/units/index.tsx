import { useRef, useState } from "react";
import { UQC_OPTIONS } from "../../utils/constants";
import { useNavigate } from "react-router";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import DataTable from "../../components/datatable";
import HomeLayout from "../../layouts/home";
import { useUnitsPageQuery, useUnitsExportList, useUnitMutations } from "../../graphql/hooks/units";
import { showLoading, hideLoading } from "../../redux/slices/loader";
import { showMessage } from "../../redux/slices/message";
import { useServerTable, useServerPaging } from "../../hooks/useservertable";
import { selectModuleActions } from "../../redux/slices/permissions";
import { useBranchWise } from "../../hooks/usebranchwise";

// Columns the server can filter (Seq Number is not one).
const SERVER_FILTER_KEYS = ["unitcode", "unitname", "status"];

const Units = () => {
  const actions = useAppSelector(state => selectModuleActions(state, "units"));
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const fileInputRef = useRef(null);
  const { type, admin, branch } = useAppSelector((state) => state.auth);
  const adminId = admin?.id;
  // Server-paged list: one page of rows at a time.
  const table = useServerTable("units", SERVER_FILTER_KEYS);
  const { items: unitList, total, loading, refetch } = useUnitsPageQuery(table.variables);
  const serverPaging = useServerPaging(table, total, loading);
  const fetchExportList = useUnitsExportList();
  const { addUnitMutation, editUnitMutation, deleteUnitMutation } = useUnitMutations();
  const isLoading = useAppSelector((state) => state.loader.isLoading);

  const bw = useBranchWise();
  const [formValues, setFormValues] = useState({ unitname: "", uqc: "", status: true, branchid: bw.defaultBranch });
  const [formErrors, setFormErrors] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const handleFormChange = (name, value) => {
    setFormValues((prev) => ({ ...prev, [name]: value }));
  };

  const validateForm = () => {
    const errors = {};
    if (!formValues.unitname.trim()) {
      errors.unitname = "Unit name is required";
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleEdit = (row) => {
    setFormValues({ unitname: row.unitname, uqc: row.uqc || "", status: row.status === "Active", branchid: row.branchid || "" });
    setIsEditing(true);
    setEditingId(row.id);
  };

  const handleFormSubmit = async () => {
    if (!validateForm()) return;
    dispatch(showLoading());
    try {
      if (isEditing && editingId) {
        await editUnitMutation({
          variables: {
            id: editingId,
            input: { unitname: formValues.unitname, uqc: formValues.uqc || null, status: formValues.status, admin: adminId, ...(bw.pickBranch ? { branchid: formValues.branchid || null } : {}) },
          },
        });
        dispatch(showMessage({ message: "Unit updated successfully.", type: "success" }));
      } else {
        await addUnitMutation({
          variables: {
            input: { unitname: formValues.unitname, uqc: formValues.uqc || null, status: formValues.status, admin: adminId, ...(bw.pickBranch ? { branchid: formValues.branchid || null } : {}) },
          },
        });
        dispatch(showMessage({ message: "Unit added successfully.", type: "success" }));
      }
      await refetch();
      setFormValues({ unitname: "", uqc: "", status: true, branchid: bw.defaultBranch });
      setIsEditing(false);
      setEditingId(null);
    } catch (error) {
      if (error?.message?.includes("E11000")) {
        const duplicateField = error?.message?.includes("unitname") ? "Unit name" : "Field";
        dispatch(showMessage({ message: `${duplicateField} already exists.`, type: "error" }));
      } else {
        dispatch(showMessage({ message: "Failed to save unit. Please try again.", type: "error" }));
      }
    } finally {
        dispatch(hideLoading());
    }
  };

  const columns = [
    { label: "Seq Number", key: "seqNo" },
    { label: "Unit Code", key: "unitcode" },
    { label: "Unit Name", key: "unitname" },
    { label: "GST Unit", key: "uqc" },
    ...(bw.showColumn ? [{ label: "Branch", key: "branchname" }] : []),
    { label: "Status", key: "status" },
  ];

  const tableData = unitList.map((unit, index) => ({
    ...unit,
    seqNo: table.offset + index + 1,
    status: unit.status ? "Active" : "Inactive",
    branchname: bw.nameOf(unit.branchid),
  }));

  const handleExport = async () => {
    // Export still covers every row, not just the page on screen.
    let fullList: any[] = [];
    try {
      fullList = await fetchExportList();
    } catch (error) {
      console.error(error);
      dispatch(showMessage({ message: "Failed to export. Please try again.", type: "error" }));
      return;
    }
    const exportData = [...fullList].reverse().map((unit, index) => ({
      ID: index + 1,
      UnitName: unit.unitname || "-",
      Status: unit.status ? "true" : "false",
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Units");

    const excelBuffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
    const dataBlob = new Blob([excelBuffer], { type: "application/octet-stream" });
    saveAs(dataBlob, "units.xlsx");
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const data = new Uint8Array(event.target?.result);
      const workbook = XLSX.read(data, { type: "array" });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { defval: "" });

      const importedUnits = jsonData.map((row) => ({
        unitname: row.UnitName || "",
        status: row.Status === "true" || row.Status === "1" || row.Status === true,
      }));

      console.log("Imported Units:", importedUnits);
    };

    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <HomeLayout>
      <div className="w-full px-2 sm:px-6 pt-4 pb-6">
        <input
          type="file"
          accept=".xlsx"
          ref={fileInputRef}
          onChange={handleFileChange}
          style={{ display: "none" }}
        />

        <DataTable
          title="Manage Units"
          columns={columns}
          data={tableData}
          serverPaging={serverPaging}
          {...actions}
          // Inline form replaces the Add button on this page.
          showAdd={false}
          showView={false}
          onView={(row) => console.log("View", row)}
          onEdit={(row) => handleEdit(row)}
          onDelete={async (row) => {
            if (window.confirm(`Are you sure you want to delete \"${row.unitname}\"?`)) {
              try {
                await deleteUnitMutation({ variables: { id: row.id } });
                await refetch();
                dispatch(showMessage({ message: "Unit deleted.", type: "success" }));
              } catch (error) {
                console.error(error);
                dispatch(showMessage({ message: "Failed to delete unit.", type: "error" }));
              }
            }
          }}
          onImport={handleImportClick}
          onExport={handleExport}
          onAdd={() => navigate("/units")}
          onShowDeleted={() =>navigate("/units/deletedentries")}
          entriesOptions={[5, 10, 25]}
          defaultEntriesPerPage={10}
          isLoading={loading || isLoading}
          formFields={[
            ...(bw.pickBranch ? [{ name: "branchid", label: "Branch", type: "select", options: bw.branchOptions, searchable: true }] : []),
            { name: "unitname", label: "Unit Name", type: "text", placeholder: "Enter unit name" },
            // GST unit code for e-Invoice / e-Way Bill.
            { name: "uqc", label: "GST Unit (UQC)", type: "select", options: UQC_OPTIONS, searchable: true },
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

export default Units;
