import React, { useMemo, useState } from "react";
import { useQuery } from "@apollo/client";
import { ArrowDown, ArrowUp, Trophy } from "lucide-react";
import { useAppSelector } from "../../redux/hooks";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";
import { GET_SALESMAN_SCORECARD } from "../../graphql/queries/insight";
import { useAdminSettingsQuery } from "../../graphql/hooks/adminsettings";

const RANGES: [number, string][] = [[30, "30D"], [90, "90D"], [365, "1Y"]];
const money = (n: any) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const bar = (v: number, top: number) => `${top > 0 ? Math.max(Math.round((v / top) * 100), 2) : 0}%`;

const SalesmanScorecard: React.FC = () => {
  const fullState = useAppSelector((state: any) => state);
  // Business Settings > AI & Agent switch, plus the Salesmen Reports permission.
  const switchedOn = useAdminSettingsQuery().data?.getAdminSettings?.dashboardSalesmenOn === true;
  const allowed = switchedOn && selectIsModuleAllowed(fullState, "reports.salesmen");
  const [days, setDays] = useState(30);

  const { data, loading } = useQuery(GET_SALESMAN_SCORECARD, { variables: { days }, skip: !allowed, fetchPolicy: "cache-and-network" });
  const rows = data?.getSalesmanScorecard || [];
  const top = useMemo(() => Math.max(...rows.map((r: any) => Number(r.billed) || 0), 0), [rows]);

  if (!allowed) return null;

  return (
    <div className="flex max-h-80 flex-col rounded-md border border-slate-200 bg-white p-3 font-sans">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-semibold text-slate-900">Salesman Performance</h3>
          <p className="truncate text-[10.5px] text-slate-500">Billed vs same period before</p>
        </div>
        <div className="flex shrink-0 gap-1">
          {RANGES.map(([d, label]) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`inline-flex h-7 items-center rounded-md border px-2 text-[11px] font-medium transition-colors ${
                days === d ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-2 min-h-[120px] flex-auto overflow-auto">
        {loading && !rows.length ? (
          <p className="absolute inset-0 flex items-center justify-center text-[12px] text-slate-400">Loading…</p>
        ) : !rows.length ? (
          <p className="absolute inset-0 flex items-center justify-center text-[12px] text-slate-400">No bills carry a salesman in this period.</p>
        ) : (
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-white text-left text-[10px] uppercase tracking-wide text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="px-1.5 py-1 font-semibold">Salesman</th>
                <th className="px-1.5 py-1 font-semibold">Billed</th>
                <th className="px-1.5 py-1 text-right font-semibold">Collected</th>
                <th className="px-1.5 py-1 text-right font-semibold">Change</th>
                <th className="px-1.5 py-1 text-right font-semibold">New</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any, n: number) => (
                <tr
                  key={r.id}
                  className="border-b border-slate-100 last:border-0"
                  title={`${r.bills} bills · ${r.customers} customers · discount ${money(r.discount)} (${r.discountPercent}%)`}
                >
                  <td className="max-w-[120px] px-1.5 py-1">
                    <div className="flex items-center gap-1">
                      {n === 0 && <Trophy size={12} className="shrink-0 text-amber-500" />}
                      <span className="truncate font-medium text-slate-900">{r.name}</span>
                    </div>
                  </td>
                  <td className="px-1.5 py-1">
                    <div className="font-semibold text-slate-900">{money(r.billed)}</div>
                    <div className="mt-0.5 h-1 w-full max-w-[96px] rounded-full bg-slate-100">
                      <div className="h-1 rounded-full bg-indigo-600" style={{ width: bar(Number(r.billed), top) }} />
                    </div>
                  </td>
                  <td className="px-1.5 py-1 text-right">
                    <span className={`font-medium ${r.collectionPercent >= 80 ? "text-emerald-600" : r.collectionPercent >= 50 ? "text-amber-600" : "text-rose-600"}`}>
                      {r.collectionPercent}%
                    </span>
                  </td>
                  <td className="px-1.5 py-1 text-right">
                    {r.changePercent == null ? (
                      <span className="text-slate-400">-</span>
                    ) : (
                      <span className={`inline-flex items-center gap-0.5 font-medium ${r.changePercent >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                        {r.changePercent >= 0 ? <ArrowUp size={11} /> : <ArrowDown size={11} />}
                        {Math.abs(r.changePercent)}%
                      </span>
                    )}
                  </td>
                  <td className="px-1.5 py-1 text-right text-slate-700">{r.newCustomers || 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default SalesmanScorecard;
