import React, { useMemo, useState } from "react";
import HomeLayout from "../../layouts/home";
import { useNetworkOnline } from "../../offline/billing";
import { useQuery } from "@apollo/client";
import { useAppSelector } from "../../redux/hooks";
import { GET_DASHBOARD_SUMMARY } from "../../graphql/queries/insight";
import { getFinancialYear, normalizeToYMD, formatDateDMY } from "../../utils/helper";
import FormField from "../../components/formfiled";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";
import { useAdminSettingsQuery } from "../../graphql/hooks/adminsettings";
import AiAgent from "../../components/aiagent";
import { BriefingCard } from "../../components/aiagent/briefing";

// Components
import StatsCards from "../../components/statuscards";
import DashboardCharts from "../../components/dashboardcharts";
import RecentOrders from "../../components/recentorders";
import BusinessPulse from "../../components/businesspulse";
import SalesmanScorecard from "../../components/salesmanscorecard";

// Current FY and the two before it.
const fyOptions = () => {
  const now = new Date();
  return [0, 1, 2].map((back) => {
    const fy = getFinancialYear(new Date(now.getFullYear() - back, now.getMonth(), 1));
    return { label: fy.label, value: normalizeToYMD(fy.start)!, to: normalizeToYMD(fy.end)! };
  });
};

const Home: React.FC = () => {
  const online = useNetworkOnline();
  const { type } = useAppSelector((state: any) => state.auth);
  const branchId = useAppSelector((state: any) => state.selectedBranch.branchId);
  // Dashboard extras: Business Settings > AI & Agent, off until switched on.
  const settings = useAdminSettingsQuery().data?.getAdminSettings;
  const pulseOn = settings?.dashboardPulseOn === true;
  const salesmenOn = useAppSelector((state: any) => settings?.dashboardSalesmenOn === true && selectIsModuleAllowed(state, "reports.salesmen"));
  const agentOn = settings?.aiEnabled === true && settings?.dashboardAgentOn === true;
  const extras = [pulseOn, salesmenOn, agentOn].filter(Boolean).length;

  const years = useMemo(fyOptions, []);
  const [from, setFrom] = useState(years[0].value);
  const to = years.find((y) => y.value === from)?.to || years[0].to;

  // Branch and staff logins are pinned to their branch on the server.
  const branchid = type === "admin" && branchId ? branchId : undefined;

  const { data, loading, error } = useQuery(GET_DASHBOARD_SUMMARY, {
    variables: { branchid, from, to },
    fetchPolicy: "cache-and-network",
  });
  const summary = data?.getDashboardSummary;

  return (
    <HomeLayout>
      <div className="p-4 space-y-3 bg-gray-100 min-h-screen font-sans">
        {/* Executive Summary Header Bar */}
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Cloud ERP Pulse</span>
            </div>
            <h1 className="text-[13px] font-semibold text-slate-900 leading-tight">
              Business Performance & Operations
            </h1>
            <p className="text-[11px] text-slate-500">
              Real-time multi-branch ledger summary, inventory status, active orders, and workforce attendance.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2 self-start md:self-auto">
            <div className="w-44">
              <FormField
                label="Period"
                name="period"
                type="select"
                searchable
                value={from}
                options={years.map(({ label, value }) => ({ label, value }))}
                onChange={(e: any) => setFrom(e.target.value || years[0].value)}
              />
            </div>
            <span className="pb-1.5 text-[11px] text-slate-500">{formatDateDMY(from)} → {formatDateDMY(to)}</span>
            <div className="flex items-center gap-3 bg-slate-50 px-2.5 py-1 rounded-md border border-slate-200 text-[12px]">
              <div className="text-right">
                <span className="text-gray-400 uppercase text-[10px] block font-semibold">Role</span>
                <span className="font-bold text-[#2c3e50] capitalize">{type || "Admin"}</span>
              </div>
              <div className="h-5 w-px bg-slate-200"></div>
              <div>
                <span className="text-gray-400 uppercase text-[10px] block font-semibold">Status</span>
                {online ? (
                  <span className="font-bold text-emerald-600 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span> Online
                  </span>
                ) : (
                  <span className="font-bold text-rose-600 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Offline
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        {error && <p className="text-[12px] text-rose-600">Dashboard could not load: {error.message}</p>}

        {/* Section 1: KPI Stats Overview */}
        <StatsCards summary={summary} loading={loading} />

        {/* Section 2: Comprehensive Analytics */}
        <DashboardCharts summary={summary} loading={loading} />

        {pulseOn && <BriefingCard compact />}

        {/* What needs attention, how salesmen did and the assistant, in one row */}
        {extras > 0 && (
          <div className={`grid grid-cols-1 gap-3 ${extras === 3 ? "lg:grid-cols-2 xl:grid-cols-3" : extras === 2 ? "lg:grid-cols-2" : ""}`}>
            {pulseOn && <BusinessPulse />}
            {salesmenOn && <SalesmanScorecard />}
            {agentOn && <div className="h-80"><AiAgent scope="business" /></div>}
          </div>
        )}

        {/* Section 5: Multi-Module Recent Activity Tables */}
        <RecentOrders />
      </div>
    </HomeLayout>
  );
};

export default Home;
