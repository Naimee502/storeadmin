import { useCallback, useMemo, useRef } from "react";
import { useAppSelector } from "../redux/hooks";
import { useBranchesQuery } from "../graphql/hooks/branches";

/** Branch-wise masters switch: who picks a branch, and when lists show a Branch column. */
export function useBranchWise() {
  const on = useAppSelector((s: any) => s.adminsettings?.settings?.branchWiseMasters === true);
  const type = useAppSelector((s: any) => s.auth?.type);
  const selected = useAppSelector((s: any) => s.selectedBranch?.branchId || "");
  const { data } = useBranchesQuery();
  const branches: any[] = useMemo(() => (data?.getBranches || []).filter((b: any) => b.status !== false), [data]);
  const owner = type === "admin";
  // A shop with only its hidden Main branch never sees branch choices.
  const multi = branches.filter((b: any) => !b.isMain).length > 0;
  const names = useMemo(() => new Map(branches.map((b: any) => [b.id, b.branchname || "Main"])), [branches]);
  const nameOf = useCallback((id?: string | null) => (id ? names.get(id) || "-" : "All Branches"), [names]);
  const branchOptions = useMemo(
    () => [{ value: "", label: "All Branches (shared)" }, ...branches.map((b: any) => ({ value: b.id, label: b.branchname || "Main" }))],
    [branches],
  );
  // Branch of the row being edited; the owner moves it by picking another branch on top before Save.
  const editBranch = useRef<string | null>(null);
  const startEdit = useCallback((row: any) => {
    editBranch.current = row?.branchid?.id ?? row?.branchid ?? null;
  }, []);
  /**
   * Edit input: {} keeps the branch, { branchid } moves it after a yes, null when the move was declined.
   * allowShared: with All Branches on top, a branch's row may become shared (Cancel saves it unchanged).
   */
  const moveInput = useCallback((allowShared = false): { branchid?: string | null } | null => {
    const from = editBranch.current;
    if (!(on && owner && multi && from)) return {};
    if (!selected) {
      if (!allowShared) return {};
      return window.confirm(`Make this entry shared by all branches? (Now only in ${nameOf(from)}.)\nOK = shared, Cancel = keep in ${nameOf(from)}.`) ? { branchid: null } : {};
    }
    if (String(from) === String(selected)) return {};
    return window.confirm(`Move this entry from ${nameOf(from)} to ${nameOf(selected)} branch?`) ? { branchid: selected } : null;
  }, [on, owner, multi, selected, nameOf]);
  return {
    on,
    startEdit,
    moveInput,
    pickBranch: on && owner && multi,
    showColumn: on && owner && multi && !selected,
    defaultBranch: on && owner ? selected : "",
    branchOptions,
    nameOf,
  };
}

/** Print header for a document's branch with the switch on: its address, phone and own GSTIN; else the business. */
export function useBranchHeader() {
  const on = useAppSelector((s: any) => s.adminsettings?.settings?.branchWiseMasters === true);
  const own = useAppSelector((s: any) => s.auth?.branch);
  const { data } = useBranchesQuery();
  const byId = useMemo(() => {
    const m = new Map<string, any>((data?.getBranches || []).map((b: any) => [String(b.id), b]));
    if (own?.id && !m.has(String(own.id))) m.set(String(own.id), own);
    return m;
  }, [data, own]);
  return useCallback(
    (company: any, settings: any, branchid?: any) => {
      const b = on && branchid ? byId.get(String(branchid?.id || branchid)) : null;
      if (!b || b.isMain) return { company, settings };
      return {
        company: {
          ...company,
          companyName: b.legalName || company?.companyName,
          address: [b.branchname, b.address].filter(Boolean).join(", ") || company?.address,
          city: b.city || company?.city,
          mobile: b.phone || b.mobile || company?.mobile,
        },
        settings: b.gstin ? { ...settings, gstin: b.gstin, companyState: b.state || settings?.companyState } : settings,
      };
    },
    [on, byId],
  );
}
