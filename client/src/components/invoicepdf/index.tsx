import { useCallback } from "react";
import { useAppSelector } from "../../redux/hooks";
import { buildInvoicePdfModel } from "./model";
import { useBranchHeader } from "../../hooks/usebranchwise";
import type { PdfInvoice, PdfOptions } from "./model";

export type { PdfInvoice, PdfOptions } from "./model";

/** Returns a function that builds an invoice PDF blob; @react-pdf is lazy-loaded. */
export const useInvoicePdf = () => {
  const auth = useAppSelector((state) => state.auth);
  const { settings } = useAppSelector((state: any) => state.adminsettings);
  const branchHeader = useBranchHeader();

  return useCallback(
    async (invoice: PdfInvoice, opts?: PdfOptions): Promise<Blob> => {
      const [{ pdf }, { default: InvoiceDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./document"),
      ]);

      // Header uses the owning Admin, whoever is signed in.
      const branch: any = auth.branch;
      const adminInfo: any =
        auth.type === "admin"
          ? auth.admin
          : auth.type === "branch"
            ? auth.branch?.admin
            : auth.type === "staff"
              ? (auth as any).staff?.admin
              : null;

      const h = branchHeader(null, settings, (invoice as any).branchid);
      const model = buildInvoicePdfModel(
        invoice,
        h.settings,
        {
          name: h.company?.companyName || adminInfo?.companyName,
          address: h.company?.address || adminInfo?.address || branch?.address,
          city: h.company ? h.company.city : branch?.city,
          mobile: h.company?.mobile || adminInfo?.mobile || branch?.phone || branch?.mobile,
        },
        opts
      );

      return pdf(<InvoiceDocument model={model} />).toBlob();
    },
    [auth, settings, branchHeader]
  );
};
