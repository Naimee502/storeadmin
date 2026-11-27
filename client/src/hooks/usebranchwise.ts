import { useCallback, useMemo } from "react";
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
  return {
    on,
    pickBranch: on && owner && multi,
    showColumn: on && owner && multi && !selected,
    defaultBranch: on && owner ? selected : "",
    branchOptions,
    nameOf,
  };
}
