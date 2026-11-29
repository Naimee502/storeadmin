import { useEffect } from "react";
import { partyLabel } from "../../../utils/partylabel";
import { useNavigate } from "react-router";
import { useAppDispatch, useAppSelector } from "../../../redux/hooks";
import { selectModuleActions, selectIsModuleBusinessEnabled } from "../../../redux/slices/permissions";
import { formatINR, toTitleCase } from "../../../utils/helper";
import DataTable from "../../../components/datatable";
import HomeLayout from "../../../layouts/home";
import { showMessage } from "../../../redux/slices/message";
import {
  useAccountsQuery,
  useAccountMutations,
  usePartyOutstandingSummaryQuery,
} from "../../../graphql/hooks/accounts";
import { useAccountLedgersQuery } from "../../../graphql/hooks/accountledgers";
import { useClearDeleted } from "../../../graphql/hooks/common";

const DeletedAccounts = () => {
  const navigate = useNavigate();
  const actions = useAppSelector(state => selectModuleActions(state, "accounts"));
  const dispatch = useAppDispatch();
  // Same columns as the live list; deleted parties may still carry a balance.
  const channelsEnabled = useAppSelector(state => selectIsModuleBusinessEnabled(state, "channels"));

  // Use unified query with status = false
  const { data, refetch } = useAccountsQuery(false);
  const clear = useClearDeleted("accounts", refetch, "party account");
  const { data: ledgerData } = useAccountLedgersQuery();
  const { outstandingById } = usePartyOutstandingSummaryQuery(false);
  const { resetAccountMutation } = useAccountMutations();

  const deletedAccounts = data?.getAccounts || [];
  const ledgerList = ledgerData?.getAccountLedgers || [];

  useEffect(() => {
    if (!data || !data.getAccounts || data.getAccounts.length === 0) {
      refetch();
    }
  }, [data, refetch]);

  const columns = [
    { label: "Seq Number", key: "seqNo" },
    { label: "Account Code", key: "accountcode" },
    { label: "Party", key: "partyDisplay" },
    { label: "Account Ledger", key: "ledgername" },
    { label: "Type", key: "type" },
    ...(channelsEnabled ? [{ label: "Channel", key: "channelname" }] : []),
    { label: "Outstanding", key: "outstandingLabel" },
    { label: "Status", key: "status" },
  ];

  const tableData = [...deletedAccounts].reverse().map((account: any, index: number) => {
    const ledgerName =
    typeof account.ledgerid === "string"
      ? "-" // string — not populated
      : account.ledgerid?.ledgername || "-";

    return {
      ...account,
      seqNo: index + 1,
      ledgername: ledgerName,
      partyDisplay: partyLabel(account),
      type: account.type
        ? account.type.charAt(0).toUpperCase() + account.type.slice(1)
        : "-",
      channelname:
        typeof account.channel === "object" && account.channel
          ? account.channel.channelName || "-"
          : "-",
      city: account.city ? toTitleCase(account.city) : "-",
      // Blank until the figures land, so the column never flashes a wrong ₹0.00.
      outstandingLabel:
        outstandingById[account.id] != null ? formatINR(outstandingById[account.id]) : "-",
      status: account.status ? "Active" : "Inactive",
    };
  });

  return (
    <HomeLayout>
      <div className="w-full px-2 sm:px-6 pt-4 pb-6">
        <DataTable
          {...actions}
          title="Manage Deleted Accounts"
          columns={columns}
          data={tableData}
          showView={false}
          showEdit={false}
          showDelete={false}
          showDeleted={false}
          showImport={false}
          showExport={false}
          showAdd={false}
          showReset={actions.canReset}
          {...clear}
          onReset={async (row: any) => {
            if (window.confirm(`Are you sure you want to reset deleted account "${row.name}"?`)) {
              try {
                await resetAccountMutation({ variables: { id: row.id } });
                await refetch();
                dispatch(showMessage({ message: "Account reset successfully.", type: "success" }));
                navigate("/accounts");
              } catch (error) {
                console.error(error);
                dispatch(showMessage({ message: "Failed to reset account.", type: "error" }));
              }
            }
          }}
          entriesOptions={[5, 10, 25]}
          defaultEntriesPerPage={10}
        />
      </div>
    </HomeLayout>
  );
};

export default DeletedAccounts;
