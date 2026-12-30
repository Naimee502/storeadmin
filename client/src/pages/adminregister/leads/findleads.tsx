import { useState } from "react";
import { useMutation } from "@apollo/client";
import { ExternalLink, Sparkles } from "lucide-react";
import Modal from "../../../components/modal";
import FormField from "../../../components/formfiled";
import Button from "../../../components/button";
import { useAppDispatch } from "../../../redux/hooks";
import { showMessage } from "../../../redux/slices/message";
import { FIND_PLATFORM_LEADS, IMPORT_PLATFORM_LEADS } from "../../../graphql/mutations/platformlead";

type Found = { company: string; name: string; mobile: string; email: string; city: string; state: string; country: string; grade: string; about: string; url: string; website: string; exists: boolean };

const COUNTRIES = [
  "India", "United States", "Canada", "United Kingdom", "United Arab Emirates", "Saudi Arabia", "Qatar", "Kuwait", "Oman", "Bahrain", "Australia", "New Zealand",
  "Singapore", "Malaysia", "Nepal", "Bangladesh", "Sri Lanka", "Kenya", "Tanzania", "Uganda", "Nigeria", "Ghana", "South Africa", "Mauritius", "Fiji",
  "Germany", "France", "Netherlands", "Indonesia", "Philippines", "Thailand", "Vietnam",
].map((c) => ({ label: c, value: c }));

const FindLeads = ({ isOpen, onClose, onAdded }: { isOpen: boolean; onClose: () => void; onAdded: () => Promise<any> }) => {
  const dispatch = useAppDispatch();
  const [find, { loading: finding }] = useMutation(FIND_PLATFORM_LEADS);
  const [importLeads, { loading: adding }] = useMutation(IMPORT_PLATFORM_LEADS);
  const [product, setProduct] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("India");
  const [rows, setRows] = useState<Found[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const toast = (message: string, type: "success" | "error" = "success") => dispatch(showMessage({ message, type }));

  const search = async () => {
    if (!product.trim()) return toast("Enter a product.", "error");
    if (country === "India" && !city.trim()) return toast("Enter a city.", "error");
    setRows(null);
    try {
      const { data } = await find({ variables: { product, city, country } });
      const list: Found[] = data.findPlatformLeads;
      setRows(list);
      setPicked(new Set(list.flatMap((r, i) => (r.exists || r.grade.startsWith("C") ? [] : [i]))));
    } catch (e: any) {
      toast(e?.message || "Could not search.", "error");
    }
  };

  const toggle = (i: number) =>
    setPicked((s) => {
      const n = new Set(s);
      if (!n.delete(i)) n.add(i);
      return n;
    });

  const add = async () => {
    const input = (rows || []).filter((_, i) => picked.has(i)).map((r) => ({
      company: r.company, name: r.name, mobile: r.mobile, email: r.email, city: r.city, state: r.state, country: r.country, website: r.website || r.url,
      source: "AI Search", notes: `${r.grade}. ${r.about ? `${r.about.replace(/\.+$/, "")}. ` : ""}Found at: ${r.url}`,
    }));
    try {
      const { data } = await importLeads({ variables: { rows: input, dryRun: false, skipExisting: true } });
      const r = data.importPlatformLeads;
      toast(`${r.created} lead${r.created === 1 ? "" : "s"} added${r.skipped ? `, ${r.skipped} skipped (${r.errors[0].message.replace(/\.$/, "")})` : ""}.`, r.created ? "success" : "error");
      await onAdded();
      setRows(null);
      onClose();
    } catch (e: any) {
      toast(e?.message || "Could not add the leads.", "error");
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} type="custom" title="Find Leads with AI" size="2xl">
      <div className="space-y-3">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <FormField label="Product" name="product" placeholder="Namkeen, masala, fertilizer" value={product} onChange={(e: any) => setProduct(e.target.value)} />
          <FormField label="Country" name="country" type="select" value={country} options={COUNTRIES} onChange={(e: any) => setCountry(e.target.value || "India")} />
          <FormField label="City" name="city" placeholder={country === "India" ? "Rajkot" : "Optional"} value={city} onChange={(e: any) => setCity(e.target.value)} />
          <Button icon={<Sparkles size={14} />} onClick={search} disabled={finding || adding}>{finding ? "Searching..." : "Search"}</Button>
        </div>
        {finding && <p className="text-[13px] text-slate-500">Reading websites. This can take up to a minute.</p>}
        {rows && !rows.length && <p className="text-[13px] text-slate-500">No companies found. Try another product or city, and check the country.</p>}
        {!!rows?.length && (
          <>
            <div className="max-h-[50vh] overflow-auto rounded-md border border-slate-200">
              <table className="w-full text-left text-[13px]">
                <thead className="sticky top-0 bg-slate-50 text-slate-600">
                  <tr>{["", "Grade", "Company", "Name", "Mobile", "Email", "City", "Source"].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={`border-t border-slate-100 ${r.exists ? "text-slate-400" : "text-slate-800"}`}>
                      <td className="px-2 py-2"><input type="checkbox" aria-label={`Add ${r.company}`} checked={picked.has(i)} disabled={r.exists} onChange={() => toggle(i)} /></td>
                      <td className="px-2 py-2 font-medium">{r.grade}</td>
                      <td className="px-2 py-2">{r.company}<div className="text-[12px] text-slate-500">{r.exists ? "Already in Leads" : r.about}</div></td>
                      <td className="px-2 py-2">{r.name}</td>
                      <td className="px-2 py-2">{r.mobile || "-"}</td>
                      <td className="px-2 py-2 break-all">{r.email || "-"}</td>
                      <td className="px-2 py-2">{[r.city, r.country === "India" ? "" : r.country].filter(Boolean).join(", ") || "-"}</td>
                      <td className="px-2 py-2">
                        {[["Website", r.website], ["Found at", r.url]].map(([label, url]) => /^https?:\/\//i.test(url) && (label === "Website" || url !== r.website) && (
                          <a key={label} href={url} target="_blank" rel="noreferrer" title={url} className="flex items-center gap-1 whitespace-nowrap text-indigo-600 hover:underline">{label} <ExternalLink size={12} /></a>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[12px] text-slate-500">Open the source and check the number or email before you contact anyone.</p>
              <Button onClick={add} disabled={!picked.size || adding || finding}>{adding ? "Adding..." : `Add ${picked.size} to Leads`}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

export default FindLeads;
