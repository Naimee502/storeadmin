import React, { useState, useEffect, useRef } from 'react';
import { useApolloClient } from '@apollo/client';
import { Link } from 'react-router';
import Sidebar from '../../components/sidebar';
import Header from '../../components/header';
import { FormDensityContext } from '../../components/formpage/density';
import { useAuth } from '../../contexts/auth';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { persistor } from '../../redux/store';
import { useBranchesQuery } from '../../graphql/hooks/branches';
import { setBranchId, clearBranchId } from '../../redux/slices/branch';
import { useEffectivePermissionsLazy, useAdminSettingsQuery } from '../../graphql/hooks/adminsettings';
import { setPermissions } from '../../redux/slices/permissions';
import { setAdminSettings } from '../../redux/slices/adminsettings';
import OfflineStatusBar from '../../offline/OfflineStatusBar';
import { offlineOnLogout } from '../../offline/boot';

const BRANCH_LISTS = /^get(Deleted)?(Categories|SubCategories|Brands|Models|Sizes|ProductGroups|Units|ProductServices|Services)/;

const HomeLayout: React.FC<{ children: React.ReactNode; hideNav?: boolean }> = ({ children, hideNav }) => {
  const dispatch = useAppDispatch();
  const [isSidebarOpen, setSidebarOpen] = useState(true);
  // Hover widens the menu over the page without reflowing it.
  const [, setSidebarHovered] = useState(false);
  const { logout } = useAuth();
  const apollo = useApolloClient();

  const { type, admin, branch, staff } = useAppSelector((state: any) => state.auth);
  const [loadPermissions, { data: permData }] = useEffectivePermissionsLazy({
    fetchPolicy: "network-only",
  });

  // Permission Bootstrap
  useEffect(() => {
    const scopeid =
      type === "admin"
        ? admin?.id
        : type === "branch"
          ? branch?.id
          : type === "staff"
            ? staff?.id
            : undefined;
    if (scopeid && type) {
      loadPermissions({ variables: { scope: type, scopeid } });
    }
  }, [type, admin, branch, staff, loadPermissions]);

  useEffect(() => {
    if (permData?.getEffectivePermissions) {
      dispatch(setPermissions(permData.getEffectivePermissions.permissions || {}));
    }
  }, [permData, dispatch]);

  const { data: settingsData } = useAdminSettingsQuery();
  useEffect(() => {
    if (settingsData?.getAdminSettings) {
      dispatch(setAdminSettings(settingsData.getAdminSettings));
    }
  }, [settingsData, dispatch]);
  /** The dropdown shows the Redux branch value, the same one pages send. */
  const selectedBranchId = useAppSelector((state: any) => state.selectedBranch?.branchId || "");

  const { data } = useBranchesQuery();
  const branchesList = data?.getBranches || [];

  // Branch-wise: masters and item lists are asked by business only (branch goes in the header), so drop them on a branch change.
  const branchWise = useAppSelector((state: any) => state.adminsettings?.settings?.branchWiseMasters === true);
  const settingsLoaded = useAppSelector((state: any) => !!state.adminsettings?.settings);
  // Staff with extra branches (branch-wise on) switch among their own branches only.
  const homeBranch: string = staff?.branchid?.id || "";
  const staffBranchIds: string[] = type === "staff" && branchWise ? [homeBranch, ...(staff?.branchids || [])].filter(Boolean) : [];
  const myBranches = type === "staff" ? branchesList.filter((b: any) => staffBranchIds.includes(b.id)) : branchesList;
  const lastBranch = useRef(selectedBranchId);
  useEffect(() => {
    if (lastBranch.current === selectedBranchId) return;
    lastBranch.current = selectedBranchId;
    if (!branchWise) return;
    const root: any = (apollo.cache.extract() as any)?.ROOT_QUERY || {};
    const fields = new Set(Object.keys(root).map((k) => k.split("(")[0]).filter((f) => BRANCH_LISTS.test(f)));
    fields.forEach((fieldName) => apollo.cache.evict({ id: "ROOT_QUERY", fieldName }));
    apollo.cache.gc();
    void apollo.refetchQueries({ include: "active" }).catch(() => {});
  }, [selectedBranchId, branchWise, apollo]);

  /** Follow branch changes made in another tab. */
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "branchid") return;
      const next = e.newValue || "";
      if (next !== selectedBranchId) dispatch(setBranchId(next));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [selectedBranchId, dispatch]);

  /** Staff: back to the home branch when the chosen one is no longer theirs. */
  useEffect(() => {
    if (type !== "staff" || !settingsLoaded || !homeBranch) return;
    if (selectedBranchId !== homeBranch && !staffBranchIds.includes(selectedBranchId)) dispatch(setBranchId(homeBranch));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, settingsLoaded, homeBranch, selectedBranchId, staffBranchIds.join(",")]);

  /** Drop a saved branch no longer in this admin's list; only the automatic Main branch is auto-selected. */
  useEffect(() => {
    if (type !== "admin" || !data?.getBranches) return;
    const ids = branchesList.map((b: any) => b.id);
    if (selectedBranchId && !ids.includes(selectedBranchId)) {
      dispatch(setBranchId(""));
    } else if (!selectedBranchId && branchesList.length === 1 && branchesList[0].isMain) {
      dispatch(setBranchId(branchesList[0].id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, data, selectedBranchId]);

  const toggleSidebar = () => setSidebarOpen(prev => !prev);

  const handleLogout = () => {
    // No-op unless offline mode is on; must run before the session keys go.
    offlineOnLogout();
    // Clears the Redux value and the "branchid" key together.
    dispatch(clearBranchId());
    dispatch({ type: 'LOGOUT' });
    persistor.purge();
    logout();
    void apollo.clearStore().catch(() => {}); // the next login must not see this user's cached rows
  };

  return (
    <div className="flex flex-col min-h-screen bg-gray-100 overflow-hidden">
      {!hideNav && (
        <Header
          title={type === 'admin' ? admin?.name : type === 'branch' ? branch?.branchname : staff?.name}
          onMenuClick={toggleSidebar}
          onLogoutClick={handleLogout}
          isAdmin={type === 'branch' || (type === 'staff' && myBranches.length < 2) || (branchesList.length === 1 && !!branchesList[0].isMain)}
          branches={myBranches}
          allBranches={type !== 'staff'}
          selectedBranchId={selectedBranchId}
          onBranchChange={(id) => dispatch(setBranchId(id))}
        />
      )}
      <div className="flex flex-1">
        {!hideNav && (
          <Sidebar
            isOpen={isSidebarOpen}
            toggleSidebar={toggleSidebar}
            onHoverChange={setSidebarHovered}
          />
        )}

        {/* Scrollable content area */}
        <main
          className={`flex-1 overflow-y-auto transition-all duration-300 ease-in-out ${
            !hideNav ? (isSidebarOpen ? 'sm:ml-60 pt-12' : 'sm:ml-14 pt-12') : ''
          }`}
        >
          {/* Compact density for all forms in the panel. */}
          <FormDensityContext.Provider value="compact">
            {type === "admin" && data?.getBranches?.length === 0 && (
              <div className="m-4 mb-0 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                No branch yet. <Link to="/branches/addedit" className="font-semibold text-indigo-600 hover:underline">Add your first branch</Link> to start billing and stock.
              </div>
            )}
            <div>{children}</div>
          </FormDensityContext.Provider>
        </main>
      </div>
      <OfflineStatusBar />
    </div>
  );
};

export default HomeLayout;
