import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useMutation, useQuery } from "@apollo/client";
import { saveAs } from "file-saver";
import { ExternalLink, Sparkles, Users } from "lucide-react";
import LoginLayout from "../../../layouts/login";
import DataTable from "../../../components/datatable";
import Modal from "../../../components/modal";
import FormField from "../../../components/formfiled";
import Button from "../../../components/button";
import ImportDialog, { type ImportStage, type ImportSummary } from "../../../components/importdialog";
import type { RowError } from "../../../utils/excel/importproducts";
import FindLeads from "./findleads";
import { useAppDispatch } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import { clearPlatformKey } from "../../../graphql/platformkey";
import { formatDateDMY } from "../../../utils/helper";
import { BUSINESS_TYPE_OPTIONS, businessTypeLabel } from "../../../config/profiles";
import { GET_PLATFORM_LEADS } from "../../../graphql/queries/platformlead";
import { ADD_PLATFORM_LEAD, DELETE_PLATFORM_LEAD, EDIT_PLATFORM_LEAD, IMPORT_PLATFORM_LEADS } from "../../../graphql/mutations/platformlead";
import { LEAD_SOURCES, LEAD_STAGES, buildLeadFile, errorCsv, leadLink, readLeadFile, type LeadRow } from "../../../utils/excel/platformleads";

type Form = Record<"company" | "name" | "mobile" | "email" | "city" | "state" | "country" | "website" | "businesstype" | "source" | "stage" | "nextfollowupAt" | "notes" | "lostreason", string>;
const BLANK: Form = { company: "", name: "", mobile: "", email: "", city: "", state: "", country: "", website: "", businesstype: "", source: "", stage: "new", nextfollowupAt: "", notes: "", lostreason: "" };
const SourceLink = ({ url, children }: { url: string; children: string }) => (
  <a href={url} target="_blank" rel="noreferrer" title={url} onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
    className="inline-flex items-center gap-1 text-indigo-600 hover:underline">{children} <ExternalLink size={12} /></a>
);
const stageLabel = (v: string) => LEAD_STAGES.find((s) => s.value === v)?.label || v;
// Date part (IST) for the date box.
const ymdOf = (v: any) => (v ? new Date(new Date(v).getTime() + 330 * 60000).toISOString().slice(0, 10) : "");
const today = () => ymdOf(new Date());

const PlatformLeads = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { data, error, loading, refetch } = useQuery(GET_PLATFORM_LEADS, { fetchPolicy: "cache-and-network" });
  const [addLead] = useMutation(ADD_PLATFORM_LEAD);
  const [editLead] = useMutation(EDIT_PLATFORM_LEAD);
  const [deleteLead] = useMutation(DELETE_PLATFORM_LEAD);
  const [importLeads] = useMutation(IMPORT_PLATFORM_LEADS);
  const leads: any[] = data?.getPlatformLeads || [];

  const [stageFilter, setStageFilter] = useState("");
  const [form, setForm] = useState<Form>(BLANK);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const set = (k: keyof Form, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const toast = (message: string, type: "success" | "error" = "success") => dispatch(showMessage({ message, type }));

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    leads.forEach((l) => (c[l.stage] = (c[l.stage] || 0) + 1));
    return c;
  }, [leads]);
  const dueToday = leads.filter((l) => l.nextfollowupAt && ymdOf(l.nextfollowupAt) <= today() && !["won", "lost"].includes(l.stage)).length;

  const tableData = useMemo(
    () =>
      leads
        .filter((l) => !stageFilter || (stageFilter === "due" ? l.nextfollowupAt && ymdOf(l.nextfollowupAt) <= today() && !["won", "lost"].includes(l.stage) : l.stage === stageFilter))
        .map((l, i) => ({
          ...l,
          seqNo: i + 1,
          companyText: l.company || "-",
          businessText: l.businesstype ? businessTypeLabel(l.businesstype) : "-",
          sourceText: l.source || "-",
          cityText: [l.city, l.country && l.country !== "India" ? l.country : ""].filter(Boolean).join(", ") || "-",
          stageText: stageLabel(l.stage),
          followup: l.nextfollowupAt ? formatDateDMY(ymdOf(l.nextfollowupAt)) : "-",
          added: l.createdAt ? formatDateDMY(ymdOf(l.createdAt)) : "-",
        })),
    [leads, stageFilter]
  );

  const columns = [
    { label: "Seq No", key: "seqNo" },
    { label: "Company", key: "companyText" },
    { label: "Name", key: "name" },
    { label: "Mobile", key: "mobile" },
    { label: "City", key: "cityText" },
    { label: "Business Type", key: "businessText" },
    { label: "Source", key: "sourceText", cell: (l: any) => (leadLink(l) ? <SourceLink url={leadLink(l)}>{l.source || "Open"}</SourceLink> : undefined) },
    { label: "Stage", key: "stageText" },
    { label: "Next Follow-up", key: "followup" },
    { label: "Notes", key: "notes" },
    { label: "Added On", key: "added" },
  ];

  const openAdd = () => { setForm(BLANK); setEditingId(null); setOpen(true); };
  const openEdit = (row: any) => {
    const l = leads.find((x) => x.id === row.id) || row;
    setForm({
      company: l.company || "", name: l.name || "", mobile: l.mobile || "", email: l.email || "", city: l.city || "",
      state: l.state || "", country: l.country || "", website: leadLink(l), businesstype: l.businesstype || "", source: l.source || "", stage: l.stage || "new",
      nextfollowupAt: ymdOf(l.nextfollowupAt), notes: l.notes || "", lostreason: l.lostreason || "",
    });
    setEditingId(l.id);
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) return toast("Name is required.", "error");
    if (!form.mobile.trim() && !form.email.trim() && !form.website.trim()) return toast("Add a mobile number, an email or a website.", "error");
    setSaving(true);
    try {
      if (editingId) await editLead({ variables: { id: editingId, input: form } });
      else await addLead({ variables: { input: form } });
      toast(editingId ? "Lead updated." : "Lead added.");
      setOpen(false);
      await refetch();
    } catch (e: any) {
      toast(e?.message || "Could not save the lead.", "error");
    } finally {
      setSaving(false);
    }
  };

  // Won: open Admin Register with the lead's details; the lead is marked won once the business is created.
  const convert = (row: any) => navigate("/adminregister", { state: { lead: leads.find((x) => x.id === row.id) || row } });

  /* ---- import / export ---- */
  const [importOpen, setImportOpen] = useState(false);
  const [stage, setStage] = useState<ImportStage>("idle");
  const [errors, setErrors] = useState<RowError[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [abortOnError, setAbortOnError] = useState(false);
  const [pending, setPending] = useState<LeadRow[]>([]);
  const [rowNumbers, setRowNumbers] = useState<number[]>([]);
  const resetImport = () => { setStage("idle"); setErrors([]); setWarnings([]); setSummary(null); setPending([]); setRowNumbers([]); };

  const download = async (list: any[], format: "xlsx" | "csv", name: string) => {
    try { saveAs(await buildLeadFile(list, format), `${name}.${format}`); }
    catch (e: any) { toast(e?.message || "Could not make the file.", "error"); }
  };

  // The server numbers rows in the list it got; map back to the file's rows.
  const toErrors = (list: any[], rows: number[]): RowError[] =>
    list.map((e) => ({ sheet: "Leads" as any, row: rows[e.row - 2] ?? e.row, column: e.column || null, value: e.value || "", message: e.message }));

  const handleFile = async (file: File) => {
    setStage("reading");
    try {
      const read = await readLeadFile(file);
      if (!read.rows.length) throw new Error("No leads found in the file.");
      const { data: res } = await importLeads({ variables: { rows: read.rows, dryRun: true } });
      const r = res.importPlatformLeads;
      setPending(read.rows);
      setRowNumbers(read.rowNumbers);
      setErrors(toErrors(r.errors, read.rowNumbers));
      setWarnings(read.unknownHeaders.length ? [`These columns are not in the template and were left out: ${read.unknownHeaders.join(", ")}`] : []);
      setSummary({ total: r.total, created: r.created, updated: r.updated, skipped: r.skipped });
      setStage("review");
    } catch (e: any) {
      toast(e?.message || "Could not read the file.", "error");
      setStage("idle");
    }
  };

  const confirmImport = async () => {
    setStage("importing");
    try {
      // Rows with problems are left out; the rest go in.
      const bad = new Set(errors.map((e) => e.row));
      const keep = pending.filter((_, i) => !bad.has(rowNumbers[i]));
      const keepRows = rowNumbers.filter((n) => !bad.has(n));
      const { data: res } = await importLeads({ variables: { rows: keep, dryRun: false } });
      const r = res.importPlatformLeads;
      setErrors([...errors, ...toErrors(r.errors, keepRows)]);
      setSummary({ total: pending.length, created: r.created, updated: r.updated, skipped: errors.length + r.skipped });
      setStage("done");
      await refetch();
    } catch (e: any) {
      toast(e?.message || "Import failed.", "error");
      setStage("review");
    }
  };

  const chip = (key: string, label: string, n: number) => (
    <button
      key={key}
      type="button"
      onClick={() => setStageFilter(stageFilter === key ? "" : key)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium cursor-pointer ${
        stageFilter === key ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
      <span className={`rounded px-1.5 text-[11px] ${stageFilter === key ? "bg-white/20" : "bg-slate-100 text-slate-600"}`}>{n}</span>
    </button>
  );

  return (
    <LoginLayout>
      <div className="w-[95vw] max-w-7xl px-2 sm:px-4 py-2">
        {error && (
          <div className="mb-3 flex items-center justify-between gap-3 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800">
            <span>Could not load leads: {error.message}</span>
            <button type="button" onClick={clearPlatformKey} className="h-8 shrink-0 rounded-md border border-rose-300 bg-white px-3 text-[13px] font-medium hover:bg-rose-100">Re-enter Key</button>
          </div>
        )}

        <div className="mb-2 flex flex-wrap gap-2">
          {chip("", "All", leads.length)}
          {LEAD_STAGES.map((s) => chip(s.value, s.label, counts[s.value] || 0))}
          {chip("due", "Follow-up due", dueToday)}
        </div>

        <DataTable
          title="Leads"
          columns={columns}
          data={tableData}
          showView={false}
          showEdit
          showDelete
          showAdd
          showImport
          showExport
          showDeleted={false}
          showConvert={(row: any) => row.stage !== "won"}
          convertTitle="Convert to Client"
          onAdd={openAdd}
          onEdit={openEdit}
          onConvert={convert}
          onImport={() => { resetImport(); setImportOpen(true); }}
          onExport={() => download(leads, "xlsx", "leads")}
          onDelete={async (row) => {
            if (!window.confirm(`Delete lead "${row.name}"?`)) return;
            try {
              await deleteLead({ variables: { id: row.id } });
              await refetch();
              toast("Lead deleted.");
            } catch (e: any) {
              toast(e?.message || "Could not delete the lead.", "error");
            }
          }}
          toolbarActions={
            <>
              <Button type="button" variant="outline" icon={<Sparkles size={14} />} onClick={() => setFindOpen(true)}>
                Find with AI
              </Button>
              <Button type="button" variant="outline" icon={<Users size={14} />} onClick={() => navigate("/adminregister/list")}>
                Manage Admins
              </Button>
            </>
          }
          isLoading={loading && !leads.length}
        />

        <Modal isOpen={open} onClose={() => setOpen(false)} type="custom" title={editingId ? `Edit Lead — ${form.name}` : "Add Lead"} size="lg">
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Company" name="company" value={form.company} onChange={(e: any) => set("company", e.target.value)} />
              <FormField label="Name" name="name" value={form.name} onChange={(e: any) => set("name", e.target.value)} required />
              <FormField label="Mobile" name="mobile" value={form.mobile} onChange={(e: any) => set("mobile", e.target.value)} />
              <FormField label="Email" name="email" type="email" value={form.email} onChange={(e: any) => set("email", e.target.value)} />
              <FormField label="City" name="city" value={form.city} onChange={(e: any) => set("city", e.target.value)} />
              <FormField label="State" name="state" value={form.state} onChange={(e: any) => set("state", e.target.value)} />
              <FormField label="Country" name="country" value={form.country} onChange={(e: any) => set("country", e.target.value)} />
              <div>
                <FormField label="Website" name="website" value={form.website} onChange={(e: any) => set("website", e.target.value)} />
                {leadLink(form) && <div className="mt-1 text-[12px]"><SourceLink url={leadLink(form)}>Open website</SourceLink></div>}
              </div>
              <FormField label="Business Type" name="businesstype" type="select" searchable value={form.businesstype}
                options={BUSINESS_TYPE_OPTIONS} onChange={(e: any) => set("businesstype", e.target.value || "")} />
              <FormField label="Source" name="source" type="select" searchable value={form.source}
                options={LEAD_SOURCES.map((s) => ({ label: s, value: s }))} onChange={(e: any) => set("source", e.target.value || "")} />
              <FormField label="Stage" name="stage" type="select" value={form.stage}
                options={LEAD_STAGES} onChange={(e: any) => set("stage", e.target.value || "new")} />
              <FormField label="Next Follow-up" name="nextfollowupAt" type="date" value={form.nextfollowupAt} onChange={(e: any) => set("nextfollowupAt", e.target.value)} />
            </div>
            {form.stage === "lost" && (
              <FormField label="Lost Reason" name="lostreason" value={form.lostreason} onChange={(e: any) => set("lostreason", e.target.value)} />
            )}
            <FormField label="Notes" name="notes" value={form.notes} multiline onChange={(e: any) => set("notes", e.target.value)} />
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving ? "Saving..." : editingId ? "Save Changes" : "Add Lead"}</Button>
            </div>
          </div>
        </Modal>

        <FindLeads isOpen={findOpen} onClose={() => setFindOpen(false)} onAdded={refetch} />

        <ImportDialog
          isOpen={importOpen}
          onClose={() => setImportOpen(false)}
          title="Import Leads"
          noun="leads"
          templateHelp="The Excel template has dropdowns for Business Type, Source and Stage. Only Name is required; add a Mobile or Email so the lead can be matched next time."
          uploadHelp="New leads are added. A lead with the same Mobile (or Email) is updated; blank cells keep what it already has."
          csvNotes={["CSV has no dropdown lists, so type Business Type, Source and Stage exactly as the template shows them."]}
          stage={stage}
          errors={errors}
          warnings={warnings}
          summary={summary}
          abortOnError={abortOnError}
          onAbortOnErrorChange={setAbortOnError}
          onDownloadTemplate={(format) => download([], format, "lead_import_template")}
          onDownloadCurrent={(format) => download(leads, format, "leads")}
          onFileSelected={handleFile}
          onDownloadErrorFile={() => saveAs(errorCsv(errors), "lead_import_errors.csv")}
          onConfirm={confirmImport}
          onReset={resetImport}
        />
      </div>
    </LoginLayout>
  );
};

export default PlatformLeads;
