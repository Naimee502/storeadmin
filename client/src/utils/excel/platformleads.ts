import type ExcelJS from "exceljs";
import { BUSINESS_TYPE_OPTIONS, businessTypeLabel } from "../../config/profiles";

// Excel / CSV template, export and reading for the platform owner's sales leads.

export const LEAD_STAGES = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "demo", label: "Demo" },
  { value: "trial", label: "Trial" },
  { value: "won", label: "Won" },
  { value: "lost", label: "Lost" },
];
export const LEAD_SOURCES = ["Google", "Facebook", "Instagram", "WhatsApp", "Referral", "Website", "IndiaMART", "AI Search", "Call", "Manual"];

/** The page to open for a lead; older AI leads keep it only in the notes. */
export const leadLink = (l: any): string => {
  const url = l.website || String(l.notes || "").match(/Found at: (\S+)/)?.[1] || "";
  return /^https?:\/\//i.test(url) ? url : "";
};

const COLUMNS = [
  { key: "company", header: "Company", width: 28 },
  { key: "name", header: "Name *", width: 22 },
  { key: "mobile", header: "Mobile", width: 15 },
  { key: "email", header: "Email", width: 26 },
  { key: "city", header: "City", width: 14 },
  { key: "state", header: "State", width: 14 },
  { key: "country", header: "Country", width: 16 },
  { key: "website", header: "Website", width: 30 },
  { key: "businesstype", header: "Business Type", width: 22 },
  { key: "source", header: "Source", width: 14 },
  { key: "stage", header: "Stage", width: 12 },
  { key: "nextfollowupAt", header: "Next Follow-up", width: 16 },
  { key: "notes", header: "Notes", width: 40 },
] as const;
type Key = (typeof COLUMNS)[number]["key"];
export type LeadRow = Partial<Record<Key, string>>;

const MAX_ROWS = 2000;
const stageLabel = (v: any) => LEAD_STAGES.find((s) => s.value === v)?.label || v || "";
const ymd = (v: any) => (v ? new Date(v).toISOString().slice(0, 10) : "");

/** A lead as the sheet shows it (labels, not stored codes). */
const toSheet = (l: any): string[] =>
  COLUMNS.map((c) =>
    c.key === "businesstype" ? (l.businesstype ? businessTypeLabel(l.businesstype) : "")
      : c.key === "stage" ? stageLabel(l.stage)
      : c.key === "nextfollowupAt" ? ymd(l.nextfollowupAt)
      : c.key === "website" ? leadLink(l)
      : String(l[c.key] ?? "")
  );

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const toCsv = (rows: string[][]) => [COLUMNS.map((c) => c.header), ...rows].map((r) => r.map(csvCell).join(",")).join("\n");

/** Template or export: .xlsx with dropdowns, or plain .csv. */
export const buildLeadFile = async (leads: any[], format: "xlsx" | "csv"): Promise<Blob> => {
  const rows = leads.map(toSheet);
  if (format === "csv") return new Blob(["\uFEFF" + toCsv(rows)], { type: "text/csv;charset=utf-8" });

  const ExcelJSModule = (await import("exceljs")).default;
  const wb: ExcelJS.Workbook = new ExcelJSModule.Workbook();
  const ws = wb.addWorksheet("Leads", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = COLUMNS.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F46E5" } };
  rows.forEach((r) => ws.addRow(r));

  // Short lists go in the cell rule itself (Apple Numbers reads only those); a list over Excel's
  // 255-character limit points at the Lists sheet, which Excel and Google Sheets show as a dropdown.
  const lists = wb.addWorksheet("Lists");
  const listCols: [Key, string[]][] = [
    ["businesstype", BUSINESS_TYPE_OPTIONS.map((o) => o.label)],
    ["source", LEAD_SOURCES],
    ["stage", LEAD_STAGES.map((s) => s.label)],
  ];
  listCols.forEach(([key, values], i) => {
    const col = String.fromCharCode(65 + i);
    values.forEach((v, r) => (lists.getCell(`${col}${r + 1}`).value = v));
    const at = COLUMNS.findIndex((c) => c.key === key) + 1;
    const inline = `"${values.join(",")}"`;
    for (let r = 2; r <= MAX_ROWS + 1; r++) {
      ws.getCell(r, at).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [inline.length <= 250 ? inline : `Lists!$${col}$1:$${col}$${values.length}`],
        // Source may be anything; the others must be on the list.
        showErrorMessage: key !== "source",
        errorTitle: "Pick from the list",
        error: "Choose one of the listed values.",
      };
    }
  });
  const dateAt = COLUMNS.findIndex((c) => c.key === "nextfollowupAt") + 1;
  for (let r = 2; r <= MAX_ROWS + 1; r++) ws.getCell(r, dateAt).numFmt = "yyyy-mm-dd";

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
};

const headerKey = (h: any): Key | undefined => {
  const n = String(h ?? "").replace(/\*/g, "").trim().toLowerCase();
  return COLUMNS.find((c) => c.header.replace(/\*/g, "").trim().toLowerCase() === n)?.key;
};

const cellText = (v: any): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("text" in v) return String(v.text ?? "");
    if ("result" in v) return cellText(v.result);
    if (Array.isArray(v.richText)) return v.richText.map((t: any) => t.text).join("");
  }
  return String(v).trim();
};

/** Labels back to stored codes; unknown values go through for the server to report. */
const fromSheet = (r: LeadRow): LeadRow => {
  const out: LeadRow = { ...r };
  if (r.businesstype) {
    const n = r.businesstype.toLowerCase();
    out.businesstype = BUSINESS_TYPE_OPTIONS.find((o) => o.label.toLowerCase() === n || String(o.value).toLowerCase() === n)?.value || r.businesstype;
  }
  if (r.stage) {
    const n = r.stage.toLowerCase();
    out.stage = LEAD_STAGES.find((s) => s.label.toLowerCase() === n || s.value === n)?.value || r.stage;
  }
  return out;
};

/** Rows of a filled-in template; empty rows are left out but keep their row numbers in `rowNumbers`. */
export const readLeadFile = async (file: File): Promise<{ rows: LeadRow[]; rowNumbers: number[]; unknownHeaders: string[] }> => {
  let table: any[][] = [];
  if (/\.csv$/i.test(file.name)) {
    const Papa = (await import("papaparse")).default;
    table = Papa.parse<string[]>((await file.text()).replace(/^\uFEFF/, ""), { skipEmptyLines: false }).data;
  } else {
    const ExcelJSModule = (await import("exceljs")).default;
    const wb: ExcelJS.Workbook = new ExcelJSModule.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const ws = wb.getWorksheet("Leads") || wb.worksheets[0];
    if (!ws) throw new Error("The file has no sheet.");
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const vals: any[] = [];
      for (let c = 1; c <= ws.columnCount; c++) vals.push(cellText(row.getCell(c).value));
      table[n - 1] = vals;
    });
  }
  const header = table[0] || [];
  const keys = header.map(headerKey);
  if (!keys.includes("name")) throw new Error("The first row must have the column headers from the template (Name is missing).");
  const unknownHeaders = header.filter((h: any, i: number) => String(h ?? "").trim() && !keys[i]).map(String);

  const rows: LeadRow[] = [];
  const rowNumbers: number[] = [];
  for (let i = 1; i < table.length; i++) {
    const line = table[i] || [];
    const r: LeadRow = {};
    keys.forEach((k, c) => { if (k) { const v = cellText(line[c]); if (v) r[k] = v; } });
    if (!Object.keys(r).length) continue;
    rows.push(fromSheet(r));
    rowNumbers.push(i + 1);
  }
  return { rows, rowNumbers, unknownHeaders };
};

/** The problems as a CSV the user can open next to the file. */
export const errorCsv = (errors: { row: number | null; column: string | null; value: string; message: string }[]): Blob =>
  new Blob(
    ["\uFEFF" + [["Row", "Column", "Value", "Problem"], ...errors.map((e) => [String(e.row ?? ""), e.column || "", e.value || "", e.message])]
      .map((r) => r.map(csvCell).join(",")).join("\n")],
    { type: "text/csv;charset=utf-8" }
  );
