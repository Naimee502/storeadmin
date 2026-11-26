import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery } from "@apollo/client";
import { Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, ArcElement, Legend, Tooltip } from "chart.js";
import { AlertTriangle, Check, ClipboardList, MessageCircle, Package, Phone, RefreshCw, ShoppingCart, TrendingDown, Wallet, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { showMessage } from "../../redux/slices/message";
import { selectIsModuleAllowed } from "../../redux/slices/permissions";
import { waLink } from "../../graphql/hooks/crm";
import { GET_BUSINESS_PULSE, SCAN_BUSINESS_PULSE, SET_INSIGHT_STATE } from "../../graphql/queries/insight";
import { useAdminSettingsQuery } from "../../graphql/hooks/adminsettings";

ChartJS.register(ArcElement, Legend, Tooltip);

// needs: the module whose records the card is read from, so a login that cannot
// see payments does not get payment cards.
const KINDS: Record<string, { label: string; icon: React.ReactNode; color: string; bg: string; hex: string; needs: string }> = {
  slipping: { label: "Buying Less", icon: <TrendingDown size={11} />, color: "text-amber-600", bg: "bg-amber-50", hex: "#f59e0b", needs: "salesinvoice" },
  paymentrisk: { label: "Payment Risk", icon: <Wallet size={11} />, color: "text-rose-600", bg: "bg-rose-50", hex: "#f43f5e", needs: "payments" },
  stoppeditem: { label: "Stopped Item", icon: <Package size={11} />, color: "text-violet-600", bg: "bg-violet-50", hex: "#8b5cf6", needs: "salesinvoice" },
  stockout: { label: "Running Out", icon: <AlertTriangle size={11} />, color: "text-sky-600", bg: "bg-sky-50", hex: "#0ea5e9", needs: "products" },
  deadstock: { label: "Not Selling", icon: <Package size={11} />, color: "text-indigo-600", bg: "bg-indigo-50", hex: "#6366f1", needs: "products" },
  latework: { label: "Late Work Order", icon: <AlertTriangle size={11} />, color: "text-orange-600", bg: "bg-orange-50", hex: "#f97316", needs: "workorders" },
};
const money = (n: any) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const iconBtn = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800";
// Evidence rows that carry a quantity, not rupees.
const QTY_LABELS = ["In stock", "Made", "Pending"];

const BusinessPulse: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const fullState = useAppSelector((state: any) => state);
  // Business Settings > AI & Agent; off until switched on.
  const allowed = useAdminSettingsQuery().data?.getAdminSettings?.dashboardPulseOn === true;
  const canSee = (kind: string) => selectIsModuleAllowed(fullState, KINDS[kind]?.needs || "");
  const [kind, setKind] = useState("all");

  // A kind tab loads that kind's own cards, not just the first ones of all kinds.
  const { data, loading } = useQuery(GET_BUSINESS_PULSE, {
    variables: { limit: 30, kind: kind === "all" ? undefined : kind },
    skip: !allowed,
    fetchPolicy: "cache-and-network",
  });
  const [scan, { loading: scanning }] = useMutation(SCAN_BUSINESS_PULSE, { refetchQueries: ["GetBusinessPulse"] });
  const [setState] = useMutation(SET_INSIGHT_STATE, { refetchQueries: ["GetBusinessPulse"] });

  const pulse = data?.getBusinessPulse;
  const visible = useMemo(
    () => (pulse?.insights || []).filter((i: any) => canSee(i.kind)),
    [pulse, fullState]
  );
  const insights = useMemo(
    () => visible.filter((i: any) => kind === "all" || i.kind === kind),
    [visible, kind]
  );
  // Counts and rupees over every open card, from the server, so tabs, chart and header agree.
  const shown = useMemo(
    () => Object.keys(KINDS).filter((k) => canSee(k) && Number(pulse?.counts?.[k]) > 0),
    [pulse, fullState]
  );
  const counts: Record<string, number> = useMemo(
    () => Object.fromEntries(shown.map((k) => [k, Number(pulse?.counts?.[k]) || 0])),
    [shown, pulse]
  );
  const values: Record<string, number> = useMemo(
    () => Object.fromEntries(shown.map((k) => [k, Number(pulse?.values?.[k]) || 0])),
    [shown, pulse]
  );
  const total = shown.reduce((t, k) => t + counts[k], 0);
  const atStake = shown.reduce((t, k) => t + values[k], 0);
  const tabs = ["all", ...shown];

  const chartData = {
    labels: shown.map((k) => `${KINDS[k].label} (${counts[k]})`),
    datasets: [{ data: shown.map((k) => values[k]), backgroundColor: shown.map((k) => KINDS[k].hex), borderColor: "#fff", borderWidth: 2 }],
  };
  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: "65%",
    onClick: (_: any, els: any[]) => { if (els?.length) setKind(shown[els[0].index]); },
    onHover: (e: any, els: any[]) => { if (e?.native?.target) e.native.target.style.cursor = els?.length ? "pointer" : "default"; },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c: any) => ` ${money(c.parsed)}` } },
    },
  };

  if (!allowed) return null;

  const act = async (id: string, state: string) => {
    try {
      await setState({ variables: { id, state } });
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Could not update.", type: "error" }));
    }
  };
  const runScan = async () => {
    try {
      const r = await scan();
      const n = r?.data?.scanBusinessPulse?.insights?.length ?? 0;
      dispatch(showMessage({ message: n ? `${n} thing(s) need a look.` : "Nothing needs attention right now.", type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Scan failed.", type: "error" }));
    }
  };

  return (
    <div className="flex max-h-80 flex-col rounded-lg border border-slate-200 bg-white p-2.5 font-sans">
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <div className="min-w-0 shrink-0">
          <h2 className="text-[13px] font-semibold text-slate-900 leading-tight">Business Pulse</h2>
          <p className="text-[11px] text-slate-500 leading-tight" title="Found daily from your own bills, payments and stock (no AI).">
            {atStake > 0 ? `${money(atStake)} at stake` : "From your own bills and stock"}
          </p>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-none">
          {tabs.map((t) => {
            const k = KINDS[t];
            const isActive = kind === t;
            return (
              <button
                key={t}
                onClick={() => setKind(t)}
                className={`inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-[11px] font-medium transition-colors ${
                  isActive ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {k ? k.icon : null}
                {k ? k.label : "All"}
                <span className={isActive ? "text-slate-300" : "text-slate-400"}>{t === "all" ? total : counts[t]}</span>
              </button>
            );
          })}
        </div>
        <button onClick={runScan} disabled={scanning} title="Scan" className={`${iconBtn} h-7 w-7 disabled:opacity-50`}>
          <RefreshCw size={13} className={scanning ? "animate-spin" : ""} />
        </button>
      </div>

      {loading && !pulse ? (
        <p className="m-auto text-[11px] text-slate-400">Loading…</p>
      ) : !total ? (
        <div className="m-auto flex flex-col items-center gap-2">
          <p className="text-[12px] text-slate-400">Nothing needs attention right now.</p>
          <button onClick={runScan} disabled={scanning} className="inline-flex h-8 items-center gap-1 rounded-md bg-indigo-600 px-3 text-[12px] font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
            <RefreshCw size={12} className={scanning ? "animate-spin" : ""} /> Scan
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-auto flex-col gap-2 overflow-y-auto pt-2 pr-0.5">
          <div className="flex shrink-0 items-center gap-3">
            <div className="relative h-[104px] w-[104px] shrink-0">
              <Doughnut data={chartData} options={chartOptions} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[12px] font-semibold text-slate-900">{money(atStake)}</span>
                <span className="text-[9.5px] text-slate-500">at stake</span>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              {shown.map((k) => (
                <button key={k} type="button" onClick={() => setKind(k)} className="flex w-full items-center gap-1 rounded px-1 text-left text-[10.5px] hover:bg-slate-50">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: KINDS[k].hex }} />
                  <span className="min-w-0 flex-1 truncate text-slate-600">{KINDS[k].label}</span>
                  <span className="shrink-0 font-medium text-slate-800">{money(values[k])}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0 border-t border-slate-100">
            {!insights.length ? (
              <p className="py-4 text-center text-[11px] text-slate-400">Nothing in this group.</p>
            ) : (
              insights.map((i: any) => {
                const k = KINDS[i.kind];
                return (
                  <div key={i.id} className="border-b border-slate-100 last:border-0">
                    <div className="flex items-center gap-1.5 pt-1.5">
                      <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded ${k?.bg} ${k?.color}`}>{k?.icon}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-slate-900">{i.name}</p>
                        <p className="truncate text-[10.5px] text-slate-500">{i.title}</p>
                      </div>
                      <span className="shrink-0 text-[11.5px] font-semibold text-slate-700">{money(i.value)}</span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {i.mobile && <a href={`tel:${i.mobile}`} title="Call" className={iconBtn}><Phone size={11} /></a>}
                        {i.mobile && (
                          <a href={waLink(i.mobile, i.draftmessage)} target="_blank" rel="noreferrer" title="WhatsApp" className={iconBtn}>
                            <MessageCircle size={11} />
                          </a>
                        )}
                        {i.kind === "latework" && (
                          <button type="button" title="Work Orders" className={iconBtn} onClick={() => navigate("/workorders")}><ClipboardList size={11} /></button>
                        )}
                        {i.kind === "stockout" && (
                          <button type="button" title="Purchase Order" className={iconBtn} onClick={() => navigate("/purchaseorder/addedit")}><ShoppingCart size={11} /></button>
                        )}
                        <button type="button" title="Done" className={iconBtn} onClick={() => act(i.id, "done")}><Check size={11} /></button>
                        <button type="button" title="Not relevant" className={iconBtn} onClick={() => act(i.id, "dismissed")}><X size={11} /></button>
                      </div>
                    </div>
                    {(i.reason || i.evidence?.length > 0) && (
                      <div className="mb-2 ml-[30px] mt-1 space-y-1">
                        {(i.mobile || i.city) && <p className="text-[10px] text-slate-400">{[i.mobile, i.city].filter(Boolean).join(" · ")}</p>}
                        {i.reason && <p className="text-[11px] leading-snug text-slate-600">{i.reason}</p>}
                        {i.evidence?.length > 0 && (
                          <div className="grid grid-cols-3 gap-1">
                            {i.evidence.map((e: any, n: number) => (
                              <div key={n} className="min-w-0 rounded border border-slate-100 bg-slate-50 px-1.5 py-1">
                                <p className="truncate text-[10px] text-slate-500">{e.label}</p>
                                <p className="truncate text-[11.5px] font-semibold text-slate-800">
                                  {e.amount != null ? (QTY_LABELS.includes(e.label) ? Number(e.amount).toLocaleString("en-IN") : money(e.amount)) : e.detail || "-"}
                                </p>
                                {e.amount != null && e.detail && <p className="truncate text-[9.5px] text-slate-400">{e.detail}</p>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BusinessPulse;
