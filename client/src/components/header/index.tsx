import React, { useMemo } from 'react';
import { isOptIn } from "../../config/modules";
import {
  FaBars,
  FaBuilding,
  FaCashRegister,
  FaChartLine,
  FaChevronDown,
  FaSignOutAlt,
} from 'react-icons/fa';
import { Menu } from '@headlessui/react';
import { useNavigate } from 'react-router';
import { useAppSelector } from '../../redux/hooks';
import NotificationBell from '../notificationbell';
import OfflineHeaderStatus from '../../offline/OfflineHeaderStatus';

interface Branch {
  id: string;
  branchname: string;
}

interface HeaderProps {
  onMenuClick?: () => void;
  onLogoutClick?: () => void;
  title?: string;
  isAdmin?: boolean;
  branches?: Branch[];
  selectedBranchId?: string;
  onBranchChange?: (id: string) => void;
  /** Show the "All Branches" choice (not for staff). */
  allBranches?: boolean;
}

const Header: React.FC<HeaderProps> = ({
  onMenuClick,
  onLogoutClick,
  title = 'Dashboard',
  isAdmin = false,
  branches = [],
  selectedBranchId,
  onBranchChange,
  allBranches = true,
}) => {
  const navigate = useNavigate();
  const selectedBranch = branches.find((b) => b.id === selectedBranchId);

  const { type, admin, branch, staff } = useAppSelector((state: any) => state.auth);

  const businessAllowed = admin?.allowedmodules;
  const role = type?.toString().toLowerCase();

  const localAllowed =
    role === "admin"
      ? businessAllowed
      : role === "branch"
        ? branch?.allowedmodules
        : role === "staff"
          ? staff?.allowedmodules
          : undefined;

  // Both dashboards live in this bar, so they share one allowed-module check.
  const allows = (moduleId: string) => {
    const bizList = businessAllowed ?? branch?.admin?.allowedmodules ?? staff?.admin?.allowedmodules;
    if (isOptIn(moduleId) && !(Array.isArray(bizList) && bizList.map((m: any) => String(m).toLowerCase()).includes(moduleId.toLowerCase()))) return false;
    // 1. Business Level (SaaS)
    if (businessAllowed && Array.isArray(businessAllowed)) {
      if (!businessAllowed.map((m: any) => m.toString().toLowerCase()).includes(moduleId.toLowerCase())) return false;
    }

    // 2. Local Level
    if (localAllowed && Array.isArray(localAllowed)) {
      if (!localAllowed.map((m: any) => m.toString().toLowerCase()).includes(moduleId.toLowerCase())) return false;
    }

    return true;
  };
  const isPosAllowed = useMemo(() => allows("posdashboard"), [businessAllowed, localAllowed]);
  const isCrmAllowed = useMemo(() => allows("crmdashboard"), [businessAllowed, localAllowed]);

  return (
    <header className="fixed top-0 left-0 right-0 z-[1000] flex h-12 items-center border-b border-slate-800 bg-slate-950 px-2 text-white">
      {/* Menu Button */}
      {onMenuClick && (
        <button
          className="mr-2 grid h-8 w-10 place-items-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          onClick={onMenuClick}
          aria-label="Toggle sidebar"
        >
          <FaBars className="text-base text-cyan-400" />
        </button>
      )}

      {/* Title */}
      <h3 className="max-w-[150px] truncate text-sm font-semibold text-white sm:max-w-[300px] md:max-w-none">
        {title}
      </h3>

      {/* Right-side controls */}
      <div className="ml-auto flex items-center gap-2">
        {/* Offline mode only: online/offline dot and pending count */}
        <OfflineHeaderStatus />

        {/* System notifications */}
        <NotificationBell />

        {isCrmAllowed && (
          <button
            onClick={() => navigate('/crmdashboard')}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 transition-colors hover:bg-slate-800"
            title="CRM Dashboard"
          >
            <FaChartLine className="text-sm text-sky-400" />
            <span className="hidden whitespace-nowrap text-xs font-bold leading-none text-sky-400 sm:inline">CRM</span>
          </button>
        )}

        {isPosAllowed && (
          <button
            onClick={() => navigate('/posdashboard')}
            className="flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 transition-colors hover:bg-slate-800"
            title="POS Dashboard"
          >
            <FaCashRegister className="text-sm text-emerald-400" />
            <span className="hidden whitespace-nowrap text-xs font-bold leading-none text-emerald-400 sm:inline">POS</span>
          </button>
        )}

        {/* Branch Dropdown */}
        {!isAdmin && (
          <select
            className="h-8 max-w-[200px] rounded-md border border-slate-700 bg-slate-900 px-2 text-[13px] font-medium text-white focus:border-cyan-400 focus:outline-none"
            value={selectedBranchId}
            onChange={(e) => onBranchChange?.(e.target.value)}
          >
            {allBranches && <option value="">All Branches</option>}
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.branchname}
              </option>
            ))}
          </select>
        )}

        {/* Profile Dropdown */}
        <Menu as="div" className="relative inline-block text-left">
          <Menu.Button className="flex h-8 items-center gap-1.5 rounded-md px-1.5 transition-colors hover:bg-slate-800" title="Account">
            <span className="grid h-6 w-6 place-items-center rounded-full bg-cyan-600 text-[11px] font-bold uppercase text-white">
              {(title || "U").trim().charAt(0)}
            </span>
            <FaChevronDown className="text-[10px] text-slate-400" />
          </Menu.Button>

          <Menu.Items className="absolute right-2 sm:right-0 mt-2 w-48 origin-top-right bg-white divide-y divide-gray-100 rounded-md shadow-lg ring-1 ring-black/5 focus:outline-none z-50 text-sm">
            {/* Branch/Admin Name */}
            <div className="px-3 py-2 flex items-center gap-2 text-gray-700 text-xs sm:text-sm font-semibold bg-gray-50 rounded-t-md border-b">
              <FaBuilding className="text-cyan-600 text-sm flex-shrink-0" />
              <span className="truncate">{selectedBranch?.branchname || (isAdmin ? "Business" : "Admin")}</span>
            </div>

            {/* Logout */}
            <Menu.Item>
              {({ active }) => (
                <button
                  onClick={onLogoutClick}
                  className={`${active ? 'bg-rose-50' : ''} w-full text-left px-3 py-2.5 text-xs sm:text-sm font-bold text-rose-600 flex items-center gap-2 rounded-b-md transition-colors`}
                >
                  <FaSignOutAlt className="text-rose-600 text-sm flex-shrink-0" />
                  Logout
                </button>
              )}
            </Menu.Item>
          </Menu.Items>
        </Menu>
      </div>
    </header>
  );
};

export default Header;
