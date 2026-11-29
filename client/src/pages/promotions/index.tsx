import { useNavigate } from "react-router";
import { useMutation, useQuery } from "@apollo/client";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { selectModuleActions } from "../../redux/slices/permissions";
import DataTable from "../../components/datatable";
import HomeLayout from "../../layouts/home";
import { showLoading, hideLoading } from "../../redux/slices/loader";
import { showMessage } from "../../redux/slices/message";
import { GET_PROMOTIONS_PAGE, DELETE_PROMOTION, RESET_PROMOTION } from "../../graphql/queries/promotion";
import { formatDateDMY } from "../../utils/helper";
import { partyLabel } from "../../utils/partylabel";
import { useServerTable, useServerPaging } from "../../hooks/useservertable";

/** Products a staff member gave a store to try; `deleted` shows the deleted list. */
const Promotions = ({ deleted = false }: { deleted?: boolean }) => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const actions = useAppSelector((state) => selectModuleActions(state, "promotions"));
  const table = useServerTable(deleted ? "promotions-deleted" : "promotions", []);
  const { data, loading, refetch } = useQuery(GET_PROMOTIONS_PAGE, {
    variables: { ...table.variables, deleted },
    fetchPolicy: "cache-and-network",
  });
  const rows: any[] = data?.getPromotionsPage?.items || [];
  const serverPaging = useServerPaging(table, data?.getPromotionsPage?.total || 0, loading);
  const [deletePromotion] = useMutation(DELETE_PROMOTION);
  const [resetPromotion] = useMutation(RESET_PROMOTION);

  const columns = [
    { label: "Seq No.", key: "seqNo" },
    { label: "Date", key: "date" },
    { label: "Promotion No.", key: "billnumber" },
    { label: "Staff", key: "staff" },
    { label: "Party", key: "party" },
    { label: "Products", key: "products" },
    { label: "Value (₹)", key: "value" },
    { label: "Stock", key: "stock" },
    { label: "Target", key: "target" },
  ];

  const tableData = rows.map((p: any, i: number) => ({
    ...p,
    seqNo: table.offset + i + 1,
    date: formatDateDMY(p.promotiondate),
    staff: p.staffid?.name || "-",
    party: p.partyid ? partyLabel(p.partyid) : p.storename || "-",
    products: (p.items || []).map((l: any) => `${l.productid?.name || ""}${l.variantname ? ` (${l.variantname})` : ""} × ${l.quantity}`).join(", "),
    value: Number(p.totalamount || 0).toFixed(2),
    stock: p.deductstock ? "Deducted" : "Not deducted",
    target: p.reducetarget ? "Reduces target" : "No effect",
  }));

  const run = async (fn: () => Promise<any>, done: string) => {
    dispatch(showLoading());
    try {
      await fn();
      await refetch();
      dispatch(showMessage({ message: done, type: "success" }));
    } catch (e: any) {
      dispatch(showMessage({ message: e?.message || "Something went wrong.", type: "error" }));
    } finally {
      dispatch(hideLoading());
    }
  };

  return (
    <HomeLayout>
      <div className="w-full px-2 sm:px-6 pt-4 pb-6">
        <DataTable
          requireBranchForAdd
          {...actions}
          title={deleted ? "Deleted Promotions" : "Promotions"}
          columns={columns}
          data={tableData}
          serverPaging={serverPaging}
          showAdd={!deleted && actions.showAdd}
          showEdit={!deleted && actions.showEdit}
          showDelete={!deleted && actions.showDelete}
          showReset={deleted && actions.canReset}
          showDeleted={!deleted && actions.showDeleted}
          onAdd={() => navigate("/promotions/add")}
          onEdit={(row) => navigate(`/promotions/addedit/${row.id}`)}
          onDelete={(row) => {
            if (window.confirm(`Delete promotion ${row.billnumber}?${row.deductstock ? " Its stock goes back." : ""}`)) {
              run(() => deletePromotion({ variables: { id: row.id } }), "Promotion deleted.");
            }
          }}
          onReset={(row) => run(() => resetPromotion({ variables: { id: row.id } }), "Promotion restored.")}
          onShowDeleted={() => navigate("/promotions/deletedentries")}
          entriesOptions={[10, 25, 50]}
          defaultEntriesPerPage={10}
          isLoading={loading}
        />
      </div>
    </HomeLayout>
  );
};

export default Promotions;
