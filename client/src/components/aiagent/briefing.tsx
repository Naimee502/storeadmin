import { useState } from "react";
import { useQuery } from "@apollo/client";
import { BarChart3, ChevronDown, ChevronRight, Play, Square, Sunrise } from "lucide-react";
import { GET_AI_USAGE, GET_BRIEFING } from "../../graphql/queries/crm";
import { AI_LANGS, canSpeak, getAiLang, hasVoice, setAiLang, speak, stopSpeaking, type AiLang } from "./voice";

const money = (n: any) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

/** Today's briefing: the most important things, read aloud on tap. Works with AI off (list only). compact: one bar that opens on click. */
export const BriefingCard = ({ focus, compact = false }: { focus?: "crm"; compact?: boolean }) => {
  const [lang, setLang] = useState<AiLang>(getAiLang());
  const [open, setOpen] = useState(!compact);
  const [playing, setPlaying] = useState(false);
  const [showUsage, setShowUsage] = useState(false);
  const { data, loading, error } = useQuery(GET_BRIEFING, { variables: { language: lang, focus }, fetchPolicy: "cache-and-network" });
  const b = data?.getBriefing;
  const items: any[] = b?.items || [];
  const spoken = b?.script || items.map((i) => `${i.title}. ${i.detail || ""}`).join(" ");
  // Without an AI script the list is English, so it is read in English.
  const voiceLang: AiLang = b?.script ? lang : "en";
  const play = () => {
    if (playing) { stopSpeaking(); setPlaying(false); return; }
    speak(spoken, voiceLang);
    setPlaying(true);
    const tick = setInterval(() => {
      if (!window.speechSynthesis.speaking) { setPlaying(false); clearInterval(tick); }
    }, 500);
  };
  if (error) return null;
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="rounded-lg border border-indigo-200 bg-white">
      <div
        onClick={compact ? () => setOpen((v) => !v) : undefined}
        className={`flex flex-wrap items-center gap-2 px-3 py-2 ${open ? "border-b border-slate-200" : ""} ${compact ? "cursor-pointer" : ""}`}
      >
        {compact && (open ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />)}
        <span className="flex h-6 w-6 items-center justify-center rounded bg-amber-50 text-amber-600"><Sunrise size={14} /></span>
        <h3 className={`text-[13px] font-semibold text-slate-900 ${compact && !open ? "shrink-0" : "flex-1"}`}>Today's Briefing</h3>
        {compact && !open && (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-slate-600">
            <span className="truncate">{loading && !b ? "Preparing…" : items[0]?.title || "Nothing urgent today."}</span>
            {items.length > 1 && <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-medium text-slate-600">+{items.length - 1} more</span>}
          </div>
        )}
        <select onClick={stop} value={lang} onChange={(e) => { const l = e.target.value as AiLang; setLang(l); setAiLang(l); }} aria-label="Briefing language"
          className="h-7 rounded border border-slate-200 bg-white px-1 text-[12px] text-slate-600">
          {AI_LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {canSpeak && items.length > 0 && (
          <button type="button" onClick={(e) => { stop(e); play(); }}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-indigo-600 px-2.5 text-[12px] font-semibold text-white hover:bg-indigo-700">
            {playing ? <Square size={12} /> : <Play size={12} />} {playing ? "Stop" : "Play"}
          </button>
        )}
        <button type="button" title="AI usage" onClick={(e) => { stop(e); setShowUsage((v) => !v); }}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 px-2 text-[12px] text-slate-600 hover:bg-slate-50">
          <BarChart3 size={12} /> Usage
        </button>
      </div>
      {open && <div className="space-y-1 px-3 py-2">
        {loading && !b && <p className="text-[12px] text-slate-400">Preparing today's briefing…</p>}
        {b && !items.length && <p className="text-[12px] text-slate-500">Nothing urgent today.</p>}
        {items.map((i, n) => (
          <div key={n} className="flex items-start gap-2 text-[12.5px]">
            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600">{n + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-slate-800">{i.title}</div>
              {i.detail && <div className="text-[11.5px] text-slate-500">{i.detail}</div>}
            </div>
            {i.value > 0 && i.kind !== "followups" && i.kind !== "latework" && <span className="shrink-0 text-[11.5px] font-medium text-slate-700">{money(i.value)}</span>}
          </div>
        ))}
        {b?.script && <p className="border-t border-slate-100 pt-1.5 text-[11.5px] italic text-slate-500">{b.script}</p>}
        {b && items.length > 0 && lang !== "en" && !b.script && (
          <p className="border-t border-slate-100 pt-1.5 text-[11.5px] text-amber-700">Read in English because AI could not write it in {AI_LANGS.find(([v]) => v === lang)?.[1]}: {b.aiReason || "AI is off."}</p>
        )}
        {b?.script && !hasVoice(lang) && (
          <p className="border-t border-slate-100 pt-1.5 text-[11.5px] text-amber-700">This device has no {AI_LANGS.find(([v]) => v === lang)?.[1]} voice, so it may be read in another voice. Add one in your computer's speech settings.</p>
        )}
      </div>}
      {showUsage && <AiUsagePanel />}
    </div>
  );
};

/** AI calls per day for the last 30 days. */
export const AiUsagePanel = () => {
  const { data, loading } = useQuery(GET_AI_USAGE, { variables: { days: 30 }, fetchPolicy: "network-only" });
  const u = data?.getAiUsage;
  const total = (u?.days || []).reduce((s: number, d: any) => s + d.calls, 0);
  return (
    <div className="border-t border-slate-200 px-3 py-2 text-[12px]">
      <div className="mb-1 font-semibold text-slate-700">AI usage — last 30 days: {loading ? "…" : `${total} calls`}</div>
      {!!u?.tasks?.length && <div className="mb-1 text-slate-500">{u.tasks.map((t: any) => `${t.task}: ${t.calls}`).join(" · ")}</div>}
      <div className="max-h-40 overflow-y-auto">
        <table className="w-full">
          <thead className="text-left text-[11px] uppercase text-slate-400"><tr><th>Date</th><th>Calls</th><th>Failed</th><th>Tokens</th></tr></thead>
          <tbody>
            {(u?.days || []).map((d: any) => (
              <tr key={d.date} className="border-t border-slate-100"><td>{d.date}</td><td>{d.calls}</td><td>{d.failed || ""}</td><td>{(d.intokens + d.outtokens).toLocaleString("en-IN")}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
