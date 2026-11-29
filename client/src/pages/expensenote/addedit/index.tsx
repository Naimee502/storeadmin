// Expense Note voucher with presets: general, tada (TA/DA) and salary.

import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import HomeLayout from "../../../layouts/home";
import FormPage from "../../../components/formpage";
import { FaCalendarAlt, FaFileAlt, FaTrash } from "react-icons/fa";
import FormField from "../../../components/formfiled";
import FormSwitch from "../../../components/formswitch";
import Button from "../../../components/button";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";

import {
  useExpenseNoteMutations,
  useExpenseNoteByIDQuery,
  useExpenseCategoryLedgerLazy,
} from "../../../graphql/hooks/expensenote";

import { useAccountLedgersQuery } from "../../../graphql/hooks/accountledgers";
import { useStaffQuery } from "../../../graphql/hooks/staffaccounts";
import { todayYMD, normalizeToYMD } from "../../../utils/helper";
import { fieldOn, useFormMode, FormRules } from "../../../hooks/useformmode";

const CATEGORY_OPTIONS = [
  { label: "General Expense", value: "general" },
  { label: "TA / DA (Salesman/Staff travel)", value: "tada" },
  { label: "Salary", value: "salary" },
  { label: "Other", value: "other" },
];

const monthYear = (d: Date = new Date()) => {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
};

const AddEditExpenseNote = () => {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { type, admin, branch, staff } = useAppSelector((state: any) => state.auth);

  const adminId = admin?.id;

  const creatorName =
    type === "admin" ? admin?.name :
    type === "branch" ? branch?.branchname || branch?.name :
    type === "staff" ? staff?.name : undefined;

  const branchId = useAppSelector(
    (state) => state.selectedBranch.branchId
  );

  const expenseFormPermissions = useAppSelector(state => state.permissions.permissions?.formPermissions?.expensenote || {});
  const formMode = useFormMode();
  const isFieldEnabled = (fieldId: string) => fieldOn(expenseFormPermissions, fieldId, formMode);

  const { data: existingData } = useExpenseNoteByIDQuery(id || "");
  const { data: ledgerData } = useAccountLedgersQuery();
  const { data: staffData } = useStaffQuery();
  const [fetchCategoryLedger] = useExpenseCategoryLedgerLazy();

  const ledgerList: any[] = useMemo(() => ledgerData?.getAccountLedgers || [], [ledgerData]);
  const staffList: any[] = useMemo(() => staffData?.getStaffAccounts || [], [staffData]);

  // TA/DA: only travelling roles; salary: all staff. UI only, not enforced by the server.
  const filteredStaffOptions = useMemo(
    () => (category: string) => {
      const filtered =
        category === "tada"
          ? staffList.filter((s: any) =>
              ["salesman", "deliveryboy", "staff"].includes(s.role)
            )
          : staffList;
      return filtered.map((s: any) => ({
        label: `${s.name} (${s.staffcode}) · ${s.role}`,
        value: s.id,
      }));
    },
    [staffList]
  );

  const [formValues, setFormValues] = useState({
    expensedate: todayYMD(),
    paymenttype: "cash",
    ledgerid: "",            // party ledger (credit side, for "credit" paymenttype)
    category: "general",     // general | tada | salary | other
    staffid: "",             // selected staff member id (for tada/salary)
    salaryPeriod: monthYear(), // YYYY-MM (only used when category=salary)
    narration: "",
    notes: "",
    expenses: [
      { expenseledgerid: "", amount: "", gstpercent: "", remarks: "" },
    ],
    totalamount: 0,
    totalgst: 0,
    status: true,
    adminid: adminId || "",
    branchid: branchId || "",
  });

  const [formErrors, setFormErrors] = useState<{ [key: string]: string }>({});

  const {
    addExpenseNoteMutation,
    editExpenseNoteMutation,
  } = useExpenseNoteMutations();

  // Keep a new voucher's branch in sync with the header dropdown.
  useEffect(() => {
    if (!isEdit) {
      setFormValues((prev) => ({ ...prev, branchid: branchId || "" }));
    }
  }, [branchId, isEdit]);

  // Load edit data

  // Fill once per note: a cache refresh must not wipe what is being typed.
  const filledId = useRef<string | null>(null);
  useEffect(() => {
    if (isEdit && existingData?.getExpenseNoteById && filledId.current !== existingData.getExpenseNoteById.id) {
      const e = existingData.getExpenseNoteById;
      filledId.current = e.id;

      setFormValues({
        expensedate: formatDate(e.expensedate),
        paymenttype: e.paymenttype,
        ledgerid: e.ledgerid?.id || "",
        category: e.category || "general",
        staffid: e.staffid?.id || "",
        salaryPeriod: e.salaryPeriod || monthYear(),
        narration: e.narration || "",
        notes: e.notes || "",
        expenses:
          e.expenses?.map((x: any) => ({
            expenseledgerid: x.expenseledgerid.id,
            amount: x.amount,
            gstpercent: x.gstpercent || "",
            remarks: x.remarks || "",
          })) || [],
        totalamount: e.totalamount,
        totalgst: e.totalgst || 0,
        status: e.status ?? true,
        adminid: e.adminid,
        branchid: e.branchid,
      });
    }
  }, [isEdit, existingData]);

  const formatDate = (date: any) => {
    if (!date) return "";
    return normalizeToYMD(date) || "";
  };

  // Handlers

  const handleChange = (name: string, value: any) => {
    setFormValues((prev) => ({ ...prev, [name]: value }));
    setFormErrors((prev) => ({ ...prev, [name]: "" }));
  };

  // TA/DA or Salary: fetch/create the expense ledger and pin it to line 1.
  const handleCategoryChange = async (category: string) => {
    setFormValues((prev) => ({
      ...prev,
      category,
      staffid: "",          // reset selection when category flips
    }));

    if (category === "tada" || category === "salary") {
      try {
        const { data } = await fetchCategoryLedger({
          variables: { adminid: adminId, category },
        });
        const ledger = data?.getExpenseCategoryLedger;
        if (ledger?.id) {
          setFormValues((prev) => {
            const next = { ...prev };
            next.expenses = [...next.expenses];
            // Replace line-1 ledger; create line-1 if list empty
            if (!next.expenses.length) {
              next.expenses.push({
                expenseledgerid: ledger.id,
                amount: "",
                gstpercent: "",
                remarks: "",
              });
            } else {
              next.expenses[0] = {
                ...next.expenses[0],
                expenseledgerid: ledger.id,
              };
            }
            return next;
          });
        }
      } catch (err) {
        console.error("Failed to fetch category ledger", err);
      }
    }
  };

  // Selecting a staff member for TA/DA or Salary triggers smart fills.
  const handleStaffChange = (staffid: string) => {
    const staff = staffList.find((s: any) => s.id === staffid);
    setFormValues((prev) => {
      const next = { ...prev, staffid };

      // Credit payment: the staff's ledger is the credit side.
      if (next.paymenttype === "credit" && staff?.ledgerid?.id) {
        next.ledgerid = staff.ledgerid.id;
      }

      // For salary, prefill amount on line 1 from staff's configured salary.
      if (next.category === "salary" && staff?.salary && next.expenses.length) {
        next.expenses = [...next.expenses];
        next.expenses[0] = {
          ...next.expenses[0],
          amount: staff.salary,
          remarks:
            next.expenses[0].remarks ||
            `Salary for ${staff.name} - ${next.salaryPeriod}`,
        };
        // Recompute totals after the prefill
        recomputeTotals(next);
      } else if (next.category === "tada" && staff && next.expenses.length) {
        next.expenses = [...next.expenses];
        next.expenses[0] = {
          ...next.expenses[0],
          remarks:
            next.expenses[0].remarks || `TA/DA for ${staff.name}`,
        };
      }

      return next;
    });
  };

  const handleExpenseChange = (
    index: number,
    field: string,
    value: any
  ) => {
    const updated = [...formValues.expenses];
    updated[index][field] = value;
    setFormValues((prev) => ({ ...prev, expenses: updated }));
    calculateTotals(updated);
  };

  const addExpenseRow = () => {
    setFormValues((prev) => ({
      ...prev,
      expenses: [
        ...prev.expenses,
        { expenseledgerid: "", amount: "", gstpercent: "", remarks: "" },
      ],
    }));
  };

  const removeExpenseRow = (index: number) => {
    const updated = formValues.expenses.filter((_, i) => i !== index);
    setFormValues((prev) => ({ ...prev, expenses: updated }));
    calculateTotals(updated);
  };

  // Total calculation

  const calculateTotals = (rows: any[]) => {
    let total = 0;
    let gst = 0;

    rows.forEach((r) => {
      const amt = Number(r.amount || 0);
      const gstp = Number(r.gstpercent || 0);
      total += amt;
      gst += (amt * gstp) / 100;
    });

    setFormValues((prev) => ({
      ...prev,
      totalamount: total + gst,
      totalgst: gst,
    }));
  };

  // Mutates obj totals in place; used inside setFormValues callbacks.
  const recomputeTotals = (obj: any) => {
    let total = 0;
    let gst = 0;
    obj.expenses.forEach((r: any) => {
      const amt = Number(r.amount || 0);
      const gstp = Number(r.gstpercent || 0);
      total += amt;
      gst += (amt * gstp) / 100;
    });
    obj.totalamount = total + gst;
    obj.totalgst = gst;
  };

  // Validation

  const validate = () => {
    const errors: { [key: string]: string } = {};

    // An Expense Note needs a real branch, not "All Branches".
    if (!formValues.branchid) {
      errors.branchid =
        "Select a specific branch from the dropdown in the top-right (not \"All Branches\") before adding an expense.";
    }

    if (!formValues.paymenttype) errors.paymenttype = "Payment type required";

    if (!formValues.ledgerid) {
      errors.ledgerid =
        formValues.paymenttype === "credit"
          ? "Party ledger required for credit expense"
          : "Payment account ledger is required";
    }

    if (
      (formValues.category === "tada" || formValues.category === "salary") &&
      !formValues.staffid
    ) {
      errors.staffid = "Select a staff member";
    }

    if (formValues.category === "salary" && !formValues.salaryPeriod) {
      errors.salaryPeriod = "Salary period (YYYY-MM) required";
    }

    if (
      formValues.expenses.some((e) => !e.expenseledgerid || !e.amount)
    ) {
      errors.expenses = "All expense rows must have a ledger and amount";
    }

    return errors;
  };

  // Submit

  const handleSubmit = async () => {
    const errors = validate();
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      dispatch(
        showMessage({
          // branchid has no field here, so show its message directly.
          message: errors.branchid || "Please fix highlighted fields",
          type: "error",
        })
      );
      return;
    }

    const input = {
      adminid: formValues.adminid,
      branchid: formValues.branchid,
      createdby_id: admin?.id || branch?.id || staff?.id,
      createdby_name: creatorName,
      createdby_type: type || 'admin',
      expensedate: formValues.expensedate,
      paymenttype: formValues.paymenttype,
      ledgerid: formValues.ledgerid || undefined,
      category: formValues.category,
      staffid: formValues.staffid || undefined,
      salaryPeriod:
        formValues.category === "salary" ? formValues.salaryPeriod : undefined,
      narration: formValues.narration,
      notes: formValues.notes,
      totalamount: formValues.totalamount,
      totalgst: formValues.totalgst,
      status: formValues.status,
      expenses: formValues.expenses.map((e) => ({
        expenseledgerid: e.expenseledgerid,
        amount: Number(e.amount),
        gstpercent: Number(e.gstpercent || 0),
        remarks: e.remarks,
      })),
    };

    try {
      if (isEdit) {
        await editExpenseNoteMutation({ variables: { id, input } });
        dispatch(
          showMessage({
            message: "Expense note updated successfully",
            type: "success",
          })
        );
      } else {
        await addExpenseNoteMutation({ variables: { input } });
        dispatch(
          showMessage({
            message: "Expense note added successfully",
            type: "success",
          })
        );
      }
      navigate("/expensenote");
    } catch (err: any) {
      dispatch(
        showMessage({
          message: err?.message || "Error saving expense note",
          type: "error",
        })
      );
    }
  };

  // UI

  const showStaff =
    formValues.category === "tada" || formValues.category === "salary";
  const showSalaryPeriod = formValues.category === "salary";

  return (
    <HomeLayout>
      <FormRules module="expensenote">
      <FormPage
        breadcrumb="Expense Notes"
        title={isEdit ? "Edit Expense Note" : "Add Expense Note"}
        onSave={handleSubmit}
        onCancel={() => navigate("/expensenote")}
        saveLabel={isEdit ? "Update Expense" : "Add Expense"}
      >

        {/* BASIC INFO */}
        <fieldset className="border rounded-xl p-4 mb-6">
          <legend className="font-medium px-2">Expense Info</legend>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {isFieldEnabled("date") && (<FormField
              label="Date"
              type="date"
              name="expensedate"
              value={formValues.expensedate}
              onChange={(e) => handleChange("expensedate", e.target.value)}
              icon={<FaCalendarAlt />}
            />)}

            {isFieldEnabled("category") && (<FormField
              label="Category"
              type="select"
              name="category"
              value={formValues.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              options={CATEGORY_OPTIONS}
            />)}

            {isFieldEnabled("paymenttype") && (<FormField
              label="Payment Type"
              type="select"
              name="paymenttype"
              value={formValues.paymenttype}
              onChange={(e) => handleChange("paymenttype", e.target.value)}
              options={[
                { label: "Cash", value: "cash" },
                { label: "Bank", value: "bank" },
                { label: "Credit", value: "credit" },
                { label: "UPI", value: "upi" },
                { label: "Card", value: "card" },
                { label: "Cheque", value: "cheque" },
                { label: "Other", value: "other" },
              ]}
            />)}

            {showStaff && (
              <FormField
                label={
                  formValues.category === "salary"
                    ? "Staff (whose salary)"
                    : "Staff / Salesman"
                }
                type="select"
                name="staffid"
                value={formValues.staffid}
                onChange={(e) => handleStaffChange(e.target.value)}
                options={filteredStaffOptions(formValues.category)}
                searchable
                required
                error={formErrors.staffid}
              />
            )}

            {showSalaryPeriod && (
              <FormField
                label="Salary Period (YYYY-MM)"
                name="salaryPeriod"
                value={formValues.salaryPeriod}
                onChange={(e) => handleChange("salaryPeriod", e.target.value)}
                placeholder="2026-05"
                required
                error={formErrors.salaryPeriod}
              />
            )}

            {isFieldEnabled("paymentledger") && <FormField
              label={
                formValues.paymenttype === "credit"
                  ? "Party Ledger (Payable)"
                  : "Payment Account Ledger"
              }
              type="select"
              name="ledgerid"
              value={formValues.ledgerid}
              onChange={(e) => handleChange("ledgerid", e.target.value)}
              options={ledgerList.map((l) => ({
                label: l.ledgername,
                value: l.id,
              }))}
              searchable
              required
              error={formErrors.ledgerid}
            />}

            {isFieldEnabled("narration") && (<FormField
              label="Narration"
              name="narration"
              value={formValues.narration}
              onChange={(e) => handleChange("narration", e.target.value)}
              icon={<FaFileAlt />}
              placeholder="Enter narration"
            />)}

            {isFieldEnabled("notes") && (<FormField
              label="Notes"
              name="notes"
              value={formValues.notes}
              onChange={(e) => handleChange("notes", e.target.value)}
              icon={<FaFileAlt />}
              placeholder="Enter notes"
            />)}

            {isFieldEnabled("status") && (<FormSwitch
              label="Status"
              name="status"
              checked={formValues.status}
              onChange={(val) => handleChange("status", val)}
            />)}
          </div>

          {showStaff && formValues.staffid && (
            <div className="mt-3 text-xs text-gray-600 bg-blue-50 border border-blue-100 rounded p-2">
              {formValues.category === "salary"
                ? "Salary amount auto-filled from staff record. The salary period prevents the same staff from being paid twice for the same month."
                : "TA/DA expense: amount is per-trip. For credit payment, the staff's personal ledger is the credit side and gets cleared via a Payment voucher later."}
            </div>
          )}
        </fieldset>

        {/* EXPENSES */}
        <fieldset className="border rounded-xl p-4 mb-6">
          <legend className="font-medium px-2">Expenses</legend>

          {formValues.expenses.map((e, i) => (
            <div
              key={i}
              className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end mb-3"
            >
              {isFieldEnabled("ledger") && (<FormField
                label="Ledger"
                type="select"
                name={`expenseledgerid-${i}`}
                value={e.expenseledgerid}
                onChange={(ev) =>
                  handleExpenseChange(i, "expenseledgerid", ev.target.value)
                }
                options={ledgerList.map((l) => ({
                  label: l.ledgername,
                  value: l.id,
                }))}
                searchable
              />)}

              {isFieldEnabled("amount") && (<FormField
                label="Amount"
                type="number"
                name={`amount-${i}`}
                value={e.amount}
                onChange={(ev) =>
                  handleExpenseChange(i, "amount", ev.target.value)
                }
              />)}

              {isFieldEnabled("gst") && (<FormField
                label="GST %"
                type="number"
                name={`gstpercent-${i}`}
                value={e.gstpercent}
                onChange={(ev) =>
                  handleExpenseChange(i, "gstpercent", ev.target.value)
                }
              />)}

              {isFieldEnabled("remarks") && (<FormField
                label="Remarks"
                value={e.remarks}
                name={`remarks-${i}`}
                onChange={(ev) =>
                  handleExpenseChange(i, "remarks", ev.target.value)
                }
              />)}

              <div
                onClick={() => removeExpenseRow(i)}
                className="grid h-8 w-8 shrink-0 place-items-center self-end rounded-md border border-rose-200 bg-white text-xs text-rose-500 hover:bg-rose-50"
              >
                <FaTrash />
              </div>
            </div>
          ))}

          {isFieldEnabled("add_expense_button") && (<Button variant="outline" onClick={addExpenseRow}>
            + Add Expense
          </Button>)}

          {formErrors.expenses && (
            <p className="text-red-500 mt-2">{formErrors.expenses}</p>
          )}
        </fieldset>

        {/* TOTALS */}
        <div className="flex justify-end gap-6 mb-6">
          {isFieldEnabled("gst") && (<div>GST: ₹ {formValues.totalgst.toFixed(2)}</div>)}
          <div className="font-bold">
            Total: ₹ {formValues.totalamount.toFixed(2)}
          </div>
        </div>
      </FormPage>
      </FormRules>
    </HomeLayout>
  );
};

export default AddEditExpenseNote;
