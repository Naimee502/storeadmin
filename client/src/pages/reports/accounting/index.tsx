import React, { useEffect, useState, useMemo } from "react";
import HomeLayout from "../../../layouts/home";
import ReportTable, { type ReportFilterField } from "../../../components/reporttable";
import { FaBookOpen, FaChartPie, FaBalanceScale, FaWater, FaListUl, FaHandHoldingUsd, FaReceipt } from "react-icons/fa";

import { useAccountsQuery } from "../../../graphql/hooks/accounts";
import { useAccountGroupsQuery } from "../../../graphql/hooks/accountgroups";
import { useAccountLedgersQuery } from "../../../graphql/hooks/accountledgers";
import { useQuery } from "@apollo/client";
import { useAppSelector } from "../../../redux/hooks";
import { GET_TRANSACTIONS } from "../../../graphql/queries/transactions";
import { GET_PAYMENTS } from "../../../graphql/queries/payments";
import { GET_EXPENSE_NOTES } from "../../../graphql/queries/expensenote";
import { GET_STAFF } from "../../../graphql/queries/staffaccounts";
import { useAdminSettingsQuery } from "../../../graphql/hooks/adminsettings";
import { normalizeToYMD, formatDateDMY, todayYMD, shiftDaysYMD, timestampOf, compareStatementRows, reportLink } from "../../../utils/helper";

const reportTabsObj = [
    // Ledger Statement first.
    { id: "Ledger Statement", label: "Ledger Statement", icon: <FaBookOpen className="text-[12px] text-blue-600" /> },
    { id: "Profit & Loss", label: "Profit & Loss", icon: <FaChartPie className="text-[12px] text-emerald-600" /> },
    { id: "Balance Sheet", label: "Balance Sheet", icon: <FaBalanceScale className="text-[12px] text-purple-600" /> },
    { id: "Profit & Loss (Corrected)", label: "Profit & Loss (Corrected)", icon: <FaChartPie className="text-[12px] text-emerald-600" /> },
    { id: "Balance Sheet (Corrected)", label: "Balance Sheet (Corrected)", icon: <FaBalanceScale className="text-[12px] text-purple-600" /> },
    { id: "Cash Flow Statement", label: "Cash Flow Statement", icon: <FaWater className="text-[12px] text-cyan-600" /> },
    { id: "Transactions Summary", label: "Transactions Summary", icon: <FaListUl className="text-[12px] text-amber-600" /> },
    { id: "Payments / Receipts", label: "Payments / Receipts", icon: <FaHandHoldingUsd className="text-[12px] text-rose-600" /> },
    { id: "Expense Notes", label: "Expense Notes", icon: <FaReceipt className="text-[12px] text-rose-600" /> },
];

const AccountingFinanceReports: React.FC = () => {
    const [link] = useState(() => reportLink(reportTabsObj.map((t) => t.id)));
    const [activeTab, setActiveTab] = useState(link.tab || reportTabsObj[0].id);
    const [filters, setFilters] = useState<{ [key: string]: any }>({});
    const [appliedFilters, setAppliedFilters] = useState<{ [key: string]: any }>({});

    // Fetch all data

    const { data: accountsData } = useAccountsQuery();
    const { data: accountsGroupData } = useAccountGroupsQuery();
    const { data: accountLedgerData } = useAccountLedgersQuery();
    // Heavy collections load only for tabs that use them; same queries as the app hooks, so cache is shared.
    const { type, admin, branch, staff: authStaff } = useAppSelector((state) => state.auth);
    const selectedBranchId = useAppSelector((state) => state.selectedBranch.branchId);
    const adminid = type === "admin" ? admin?.id : type === "branch" ? branch?.admin?.id : type === "staff" ? authStaff?.admin?.id : undefined;
    const branchid = type === "admin" ? selectedBranchId : type === "branch" ? branch?.id : type === "staff" ? authStaff?.branchid?.id : undefined;

    // Which tabs read transactions, payments and expense notes.
    const needTransactions = ["Ledger", "Profit & Loss", "Balance Sheet", "Profit & Loss (Corrected)", "Balance Sheet (Corrected)", "Transactions Summary"].includes(activeTab);
    const needPayments = ["Ledger", "Ledger Statement", "Cash Flow Statement", "Payments / Receipts"].includes(activeTab);
    const needExpenses = ["Ledger", "Expense Notes"].includes(activeTab);
    const needStaff = activeTab === "Expense Notes";

    const { data: transactionsData } = useQuery(GET_TRANSACTIONS, {
        variables: { filter: { adminid, branchid } },
        fetchPolicy: "cache-and-network",
        skip: !needTransactions,
    });
    const { data: paymentsData } = useQuery(GET_PAYMENTS, {
        variables: { filter: { adminid, branchid } },
        fetchPolicy: "cache-and-network",
        skip: !needPayments,
    });
    const { data: expenseData } = useQuery(GET_EXPENSE_NOTES, {
        variables: { filter: { adminid, branchid } },
        skip: !needExpenses,
    });
    const { data: staffData } = useQuery(GET_STAFF, {
        variables: { filter: { adminId: adminid } },
        skip: !adminid || !needStaff,
    });
    const { data: adminSettingsData } = useAdminSettingsQuery();

    const accounts: any[] = useMemo(() => accountsData?.getAccounts || [], [accountsData]);
    const accountsGroup: any[] = useMemo(() => accountsGroupData?.getAccountGroups || [], [accountsGroupData]);
    const ledgers: any[] = useMemo(() => accountLedgerData?.getAccountLedgers || [], [accountLedgerData]);
    const transactions: any[] = useMemo(() => [...(transactionsData?.getTransactions || [])].reverse(), [transactionsData]);
    const payments: any[] = useMemo(() => [...(paymentsData?.getPayments || [])].reverse(), [paymentsData]);
    const expenseNotes: any[] = useMemo(() => expenseData?.getExpenseNotes || [], [expenseData]);
    const staff: any[] = staffData?.getStaffAccounts || [];

    // Flag "Discount & Commission on Payment settlement"; off shows a single Amount column.
    const dcEnabled = !!adminSettingsData?.getAdminSettings?.enablePaymentDiscountCommission;

    // Linked range, else last 30 days
    useEffect(() => {
        const range = link.range || { fromDate: shiftDaysYMD(-30), toDate: todayYMD() };
        setFilters(range);
        setAppliedFilters(range);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const getFilterTimestamps = () => {
        const fromTimestamp = appliedFilters.fromDate
            ? new Date(appliedFilters.fromDate + "T00:00:00").getTime()
            : null;
        const toTimestamp = appliedFilters.toDate
            ? new Date(appliedFilters.toDate + "T23:59:59").getTime()
            : null;

        return { fromTimestamp, toTimestamp };
    };

    // Ledger data

    const ledgerData = useMemo(() => {
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();

        const ledgerMap: Record<string, any> = {};
        accounts.forEach(acc => {
            if (acc.ledgerid?.id) ledgerMap[acc.ledgerid.id] = acc;
        });

        // Show the source document's own remark; fall back to the auto-generated journal text.
        const sourceRemarkMap: Record<string, string> = {};
        payments.forEach((p: any) => {
            const r = (p.remarks || "").trim();
            if (p.id && r) sourceRemarkMap[p.id] = r;
        });
        expenseNotes.forEach((e: any) => {
            const r = (e.notes || e.narration || "").trim();
            if (e.id && r) sourceRemarkMap[e.id] = r;
        });

        return transactions
            .filter(t => {
                const date = Number(t.transactiondate);
                if (fromTimestamp && date < fromTimestamp) return false;
                if (toTimestamp && date > toTimestamp) return false;

                if (appliedFilters.ledger && !t.entries?.some(e => e.ledgerid?.id === appliedFilters.ledger))
                    return false;

                return true;
            })
            .flatMap(t => {
                const docId = (t as any).source?.docid;
                const sourceRemark = docId ? sourceRemarkMap[docId] : "";

                return t.entries?.map(e => {
                    const ledgerId = e.ledgerid?.id;
                    const acc = ledgerMap[ledgerId];

                    return {
                        transactionCode: t.transactioncode,
                        transactionDate: formatDateDMY(t.transactiondate),
                        accountName: e.ledgerid?.ledgername || "-",
                        debit: e.debit?.toFixed(2) || "0.00",
                        credit: e.credit?.toFixed(2) || "0.00",
                        remarks: sourceRemark || e.remarks || t.narration || "-",
                    };
                }) || [];
            });
    }, [transactions, accounts, payments, expenseNotes, appliedFilters]);

    // Ledger Statement (built from PAYMENTS, not Transactions)

    // Ledger statement built from payments; party leg = cash + discount - commission, not the cash.

    /** Every ledger that can have a statement, for the picker. */
    const statementLedgerOptions = useMemo(
        () => ledgers.map((l: any) => ({ label: l.ledgername, value: l.id })),
        [ledgers]
    );

    // Pick the first ledger by default so the tab is never a blank screen.
    useEffect(() => {
        if (activeTab !== "Ledger Statement" || !statementLedgerOptions.length) return;
        if (appliedFilters.statementledger) return;
        const first = statementLedgerOptions[0].value;
        setFilters((f) => ({ ...f, statementledger: first }));
        setAppliedFilters((f) => ({ ...f, statementledger: first }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab, statementLedgerOptions]);

    const statementLedger = useMemo(
        () => ledgers.find((l: any) => l.id === appliedFilters.statementledger) || null,
        [ledgers, appliedFilters.statementledger]
    );

    const ledgerStatementData = useMemo(() => {
        const target = statementLedger;
        if (!target) return [];

        const { fromTimestamp, toTimestamp } = getFilterTimestamps();
        const r2 = (n: any) => parseFloat((Number(n) || 0).toFixed(2));

        // Party account to ledger, since the statement is keyed by ledger.
        const partyLedgerOf: Record<string, { id?: string; name: string }> = {};
        accounts.forEach((a: any) => {
            if (a.id) partyLedgerOf[a.id] = { id: a.ledgerid?.id, name: a.ledgerid?.ledgername || a.name || "-" };
        });

        // Discount/Commission ledgers are created server-side, so resolve them by name.
        const timeOf = timestampOf;

        // One row per leg: party leg shows the settled amount, cash/bank leg the cash.
        type Row = { t: number; seq: number; type: string; ref: string; debit: number; credit: number; remarks: string; discount: number; commission: number; conc?: number };
        const rows: Row[] = [];

        payments
            .filter((p: any) => p.status !== false)
            .forEach((p: any) => {
                const invs = Array.isArray(p.invoices) ? p.invoices : [];

                // Concessions may be on bill lines or the payment; take the larger, like the server.
                const lineDiscount = r2(invs.reduce((sum: number, i: any) => sum + (Number(i.discount) || 0), 0));
                const lineCommission = r2(invs.reduce((sum: number, i: any) => sum + (Number(i.commission) || 0), 0));
                const discount = Math.max(lineDiscount, r2(p.discount));
                const commission = Math.max(lineCommission, r2(p.commission));

                const cash = r2(p.amount);
                // Party leg shows the settled amount (cash + discount - commission).
                const settled = r2(cash + discount - commission);

                const isReceipt = String(p.type || "").toLowerCase() === "receipt";
                const viaParty = !!p.partyid?.id;

                const cashLeg = { id: p.ledgerid?.id, name: p.ledgerid?.ledgername || "-" };
                const counterLeg = viaParty
                    ? partyLedgerOf[p.partyid.id] || { id: undefined, name: p.partyid?.name || "-" }
                    : { id: p.counterledgerid?.id, name: p.counterledgerid?.ledgername || "-" };

                // Cash/Bank leg moves by the cash; party leg by the settled amount; plain ledgers have no concessions.
                const concession = viaParty ? r2(commission + discount) : 0;
                const legs: any[] = isReceipt
                    ? [
                        { ...cashLeg, debit: cash, credit: 0 },
                        { ...counterLeg, debit: 0, credit: viaParty ? settled : cash, conc: concession },
                    ]
                    : [
                        { ...counterLeg, debit: viaParty ? settled : cash, credit: 0, conc: concession },
                        { ...cashLeg, debit: 0, credit: cash },
                    ];

                // Keep every leg that hits this ledger; a payment can touch it more than once.
                legs
                    .filter((l: any) => l.id === target.id)
                    .filter((l: any) => (l.debit || 0) > 0.005 || (l.credit || 0) > 0.005 || Math.abs(l.conc || 0) > 0.005)
                    .forEach((l: any) => {
                        rows.push({
                            t: timeOf(p.paymentdate),
                            // Keeps same-day vouchers in entry order.
                            seq: timeOf(p.createdAt),
                            type: isReceipt ? "Payment-In" : "Payment-Out",
                            ref: String(p.paymentcode ?? "-"),
                            debit: r2(l.debit),
                            credit: r2(l.credit),
                            remarks: (p.remarks || "").trim() || "-",
                            discount: r2(discount),
                            commission: r2(commission),
                            ...(l.conc ? { conc: r2(l.conc) } : {}),
                        });
                    });
            });

        const valid = rows.filter((r) => !isNaN(r.t)).sort(compareStatementRows);
        // Commission and discount move the balance further in the payment's direction (In: Cr, Out: Dr).
        const stepOf = (bal: number, r: Row) => {
          const b = bal + r.debit - r.credit;
          const c = r.conc || 0;
          return b + (r.type === "Payment-In" ? -c : c);
        };

        // Fold everything before the period into the opening balance.
        let balance =
            target.openingbalancetype === "credit"
                ? -(Number(target.openingbalance) || 0)
                : Number(target.openingbalance) || 0;
        valid
            .filter((r) => fromTimestamp && r.t < fromTimestamp)
            .forEach((r) => { balance = stepOf(balance, r); });

        const label = (n: number) => `₹${Math.abs(n).toFixed(2)}(${n < 0 ? "Cr" : "Dr"})`;

        const out: any[] = [
            {
                date: appliedFilters.fromDate ? formatDateDMY(appliedFilters.fromDate) : "-",
                txnType: "Opening Beginning Balance",
                ref: "",
                debit: balance > 0 ? balance.toFixed(2) : "0.00",
                credit: balance < 0 ? Math.abs(balance).toFixed(2) : "0.00",
                runningBalance: label(balance),
                remarks: "-",
                discount: "-",
                commission: "-",
            },
        ];

        valid
            .filter(
                (r) =>
                    (!fromTimestamp || r.t >= fromTimestamp) &&
                    (!toTimestamp || r.t <= toTimestamp)
            )
            .forEach((r) => {
                const prev = balance;
                balance = stepOf(balance, r);
                out.push({
                    date: formatDateDMY(r.t),
                    txnType: r.type,
                    ref: r.ref,
                    debit: r.debit ? r.debit.toFixed(2) : "",
                    credit: r.credit ? r.credit.toFixed(2) : "",
                    runningBalance: label(balance),
                    remarks: r.remarks,
                    discount: r.discount ? r.discount.toFixed(2) : "-",
                    commission: r.commission ? r.commission.toFixed(2) : "-",
                    // Hidden: balance movement beyond Debit - Credit (- discount + commission), added in Totals.
                    balanceAdjust: r2(balance - prev - (r.debit - r.credit)).toFixed(2),
                });
            });

        return out;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [statementLedger, payments, accounts, ledgers, appliedFilters]);

    // Profit & Loss

    const profitLossData = useMemo(() => {
        if (!transactions || !ledgers) return [];

        const ledgerMap = ledgers.reduce((acc: any, l: any) => {
            acc[l.id] = l;
            return acc;
        }, {});

        let income = 0;
        let expense = 0;

        const incomeKeys = ["income", "sales", "output", "revenue"];
        const expenseKeys = ["expense", "purchase", "input", "cost"];
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();

        transactions.forEach(tx => {
            // Only the chosen period, like Transactions Summary.
            const date = Number(tx.transactiondate);
            if ((fromTimestamp && date < fromTimestamp) || (toTimestamp && date > toTimestamp)) return;
            tx.entries?.forEach(e => {
                const l = ledgerMap[e.ledgerid.id];
                if (!l) return;

                const gName = (l.accountgroupid?.accountgroupname || "").toLowerCase();
                const lName = (l.ledgername || "").toLowerCase();

                if (incomeKeys.some(k => gName.includes(k) || lName.includes(k))) {
                    income += (e.credit || 0) - (e.debit || 0);
                } else if (expenseKeys.some(k => gName.includes(k) || lName.includes(k))) {
                    expense += (e.debit || 0) - (e.credit || 0);
                }
            });
        });

        const net = income - expense;

        return [
            { account: "Total Income", amount: income.toFixed(2) },
            { account: "Total Expense", amount: expense.toFixed(2) },
            { account: "Net Profit / Loss", amount: net.toFixed(2) },
        ];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [transactions, ledgers, appliedFilters]);

    // Balance Sheet

    const balanceSheetData = useMemo(() => {
        // A balance sheet is as on the To date: every entry up to it counts.
        const { toTimestamp } = getFilterTimestamps();

        const balances: Record<string, number> = {};

        ledgers.forEach(l => {
            const opening = Number(l.openingbalance || 0);
            balances[l.id] = l.openingbalancetype === "credit" ? -opening : opening;
        });

        transactions.forEach(tx => {
            const date = Number(tx.transactiondate);
            if (toTimestamp && date > toTimestamp) return;

            tx.entries?.forEach(e => {
                const id = e.ledgerid?.id;
                balances[id] = (balances[id] || 0) + (e.debit || 0) - (e.credit || 0);
            });
        });

        const groupCat: Record<string, string> = {};
        accountsGroup.forEach(g => {
            if (g.id && g.category) groupCat[g.id] = g.category.toLowerCase();
        });

        const catTotals: any = { assets: 0, liabilities: 0, income: 0, expenses: 0 };

        ledgers.forEach(l => {
            const bal = balances[l.id] || 0;
            const g = l.accountgroupid?.id;
            let cat = groupCat[g];

            if (!cat) {
                const n = l.ledgername?.toLowerCase() || "";
                if (n.includes("bank") || n.includes("cash")) cat = "assets";
                else if (n.includes("sales")) cat = "income";
                else if (n.includes("expense")) cat = "expenses";
                else cat = "liabilities";
            }

            catTotals[cat] += bal;
        });

        const netProfit = catTotals.income - catTotals.expenses;
        const totalLE = catTotals.liabilities + netProfit;

        return [
            { account: "--- ASSETS ---", amount: "" },
            { account: "Total Assets", amount: catTotals.assets.toFixed(2) },
            { account: "--- LIABILITIES & EQUITY ---", amount: "" },
            { account: "Net Profit (Capital Adj.)", amount: netProfit.toFixed(2) },
            { account: "Total Liabilities & Equity", amount: totalLE.toFixed(2) },
        ];
    }, [transactions, ledgers, accountsGroup, appliedFilters]);

    // Corrected P&L and Balance Sheet: by each ledger's group category, so GST input/output
    // (asset/liability groups) stay out of profit and credit balances keep their sign.
    const groupedBalances = (fromTs?: number, toTs?: number, withOpening = false) => {
        const cat: Record<string, string> = {};
        accountsGroup.forEach((g: any) => { if (g.id) cat[g.id] = String(g.category || "").toLowerCase(); });
        const rows: Record<string, { cat: string; group: string; bal: number }> = {};
        const rowOf = (l: any) => {
            const g = l.accountgroupid;
            const key = g?.id || "none";
            if (!rows[key]) rows[key] = { cat: cat[g?.id] || "", group: g?.accountgroupname || "Ungrouped", bal: 0 };
            return rows[key];
        };
        const ledgerMap: Record<string, any> = {};
        ledgers.forEach((l: any) => {
            ledgerMap[l.id] = l;
            if (withOpening) {
                const o = Number(l.openingbalance || 0);
                rowOf(l).bal += l.openingbalancetype === "credit" ? -o : o;
            }
        });
        transactions.forEach((tx: any) => {
            const date = Number(tx.transactiondate);
            if ((fromTs && date < fromTs) || (toTs && date > toTs)) return;
            tx.entries?.forEach((e: any) => {
                const l = ledgerMap[e.ledgerid?.id];
                if (l) rowOf(l).bal += (e.debit || 0) - (e.credit || 0); // debit positive
            });
        });
        return Object.values(rows);
    };
    const money = (n: number) => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2);

    const profitLossCorrectedData = useMemo(() => {
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();
        const rows = groupedBalances(fromTimestamp, toTimestamp);
        const income = rows.filter((r) => r.cat === "income").map((r) => ({ ...r, amt: -r.bal }));
        const expense = rows.filter((r) => r.cat === "expenses").map((r) => ({ ...r, amt: r.bal }));
        const ti = income.reduce((a, r) => a + r.amt, 0);
        const te = expense.reduce((a, r) => a + r.amt, 0);
        return [
            { account: "--- INCOME ---", amount: "" },
            ...income.map((r) => ({ account: r.group, amount: money(r.amt) })),
            { account: "Total Income", amount: money(ti) },
            { account: "--- EXPENSES ---", amount: "" },
            ...expense.map((r) => ({ account: r.group, amount: money(r.amt) })),
            { account: "Total Expenses", amount: money(te) },
            { account: ti - te >= 0 ? "Net Profit" : "Net Loss", amount: money(Math.abs(ti - te)) },
            { account: "Note: closing stock is not added; GST ledgers are not counted", amount: "" },
        ];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [transactions, ledgers, accountsGroup, appliedFilters]);

    const balanceSheetCorrectedData = useMemo(() => {
        const { toTimestamp } = getFilterTimestamps();
        const rows = groupedBalances(undefined, toTimestamp, true);
        const assets = rows.filter((r) => r.cat === "assets").map((r) => ({ ...r, amt: r.bal }));
        const liabilities = rows.filter((r) => r.cat === "liabilities").map((r) => ({ ...r, amt: -r.bal }));
        const ta = assets.reduce((a, r) => a + r.amt, 0);
        const tl = liabilities.reduce((a, r) => a + r.amt, 0);
        const profit = rows.reduce((a, r) => a + (r.cat === "income" ? -r.bal : r.cat === "expenses" ? -r.bal : 0), 0);
        const other = rows.filter((r) => !["assets", "liabilities", "income", "expenses"].includes(r.cat)).reduce((a, r) => a + r.bal, 0);
        const totalLE = tl + profit;
        return [
            { account: "--- ASSETS ---", amount: "" },
            ...assets.map((r) => ({ account: r.group, amount: money(r.amt) })),
            { account: "Total Assets", amount: money(ta) },
            { account: "--- LIABILITIES & CAPITAL ---", amount: "" },
            ...liabilities.map((r) => ({ account: r.group, amount: money(r.amt) })),
            { account: profit >= 0 ? "Profit to date" : "Loss to date", amount: money(profit) },
            { account: "Total Liabilities & Capital", amount: money(totalLE) },
            ...(Math.abs(other) >= 0.005 ? [{ account: "Ledgers without a group", amount: money(other) }] : []),
            { account: "Difference (should be 0)", amount: money(ta - totalLE + other) },
        ];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [transactions, ledgers, accountsGroup, appliedFilters]);

    // Cash Flow

    const cashFlowData = useMemo(() => {
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();
        const inRange = payments.filter(p => {
            const d = Number(p.paymentdate);
            return (!fromTimestamp || d >= fromTimestamp) && (!toTimestamp || d <= toTimestamp);
        });
        const total = (keep: (p: any) => boolean) => inRange.filter(keep).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
        const refundOf = (p: any, model: string) => p.type === "refund" && (p.invoices || []).some((i: any) => i?.invoicemodel === model);

        // Old gold taken against a bill is booked as a receipt but is not cash.
        const receipts = total(p => p.type === "receipt" && !(p.mode === "other" && p.reference === "Old Gold"));
        const supplierRefunds = total(p => refundOf(p, "PurchaseReturn"));
        const paid = total(p => p.type === "payment");
        const customerRefunds = total(p => refundOf(p, "SalesReturn"));
        const cashIn = receipts + supplierRefunds;
        const cashOut = paid + customerRefunds;

        return [
            { account: "Receipts", amount: receipts.toFixed(2) },
            { account: "Refunds from suppliers", amount: supplierRefunds.toFixed(2) },
            { account: "Cash In", amount: cashIn.toFixed(2) },
            { account: "Payments", amount: paid.toFixed(2) },
            { account: "Refunds to customers", amount: customerRefunds.toFixed(2) },
            { account: "Cash Out", amount: cashOut.toFixed(2) },
            { account: "Net Cash Flow", amount: (cashIn - cashOut).toFixed(2) },
        ];
    }, [payments, appliedFilters]);

    // Transactions Summary

    const transactionsSummaryData = useMemo(() => {
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();

        const filtered = transactions.filter(t => {
            const d = Number(t.transactiondate);
            return (!fromTimestamp || d >= fromTimestamp) && (!toTimestamp || d <= toTimestamp);
        });

        let debit = 0,
            credit = 0;

        filtered.forEach(t =>
            t.entries.forEach(e => {
                debit += e.debit || 0;
                credit += e.credit || 0;
            })
        );

        return [
            { account: "Total Transactions", amount: filtered.length },
            { account: "Total Debit", amount: debit.toFixed(2) },
            { account: "Total Credit", amount: credit.toFixed(2) },
        ];
    }, [transactions, appliedFilters]);

    // Payments Report

    const paymentsLedger = useMemo(
        () => ledgers.find((l: any) => l.id === appliedFilters.paymentledger) || null,
        [ledgers, appliedFilters.paymentledger]
    );

    // Filter by ledger, not party, so ledger-mode receipts are included; concessions shown too.
    const paymentsDataReport = useMemo(() => {
        const { fromTimestamp, toTimestamp } = getFilterTimestamps();
        const r2 = (n: any) => parseFloat((Number(n) || 0).toFixed(2));

        // Helper: Capitalize only first letter
        const capitalize = (str: string = "") =>
            str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();

        // paymentdate may be epoch or ISO; Number() alone gives NaN for ISO.
        const timeOf = timestampOf;

        // Party account to ledger, so party-mode receipts match the ledger filter.
        const partyLedgerOf: Record<string, { id?: string; name: string }> = {};
        accounts.forEach((a: any) => {
            if (a.id)
                partyLedgerOf[a.id] = {
                    id: a.ledgerid?.id,
                    name: a.ledgerid?.ledgername || a.name || "-",
                };
        });

        return payments
            .filter((p: any) => p.status !== false)
            .map((p: any) => {
                const invs = Array.isArray(p.invoices) ? p.invoices : [];

                // Concessions may be on bill lines or the payment; take the larger.
                const lineDiscount = r2(invs.reduce((s: number, i: any) => s + (Number(i.discount) || 0), 0));
                const lineCommission = r2(invs.reduce((s: number, i: any) => s + (Number(i.commission) || 0), 0));
                const discount = Math.max(lineDiscount, r2(p.discount));
                const commission = Math.max(lineCommission, r2(p.commission));

                // Cash is what moved; settled is what came off the balance.
                const cash = r2(p.amount);
                const settled = r2(cash + discount - commission);

                const counter = p.partyid?.id
                    ? partyLedgerOf[p.partyid.id] || { id: undefined, name: p.partyid?.name || "-" }
                    : { id: p.counterledgerid?.id, name: p.counterledgerid?.ledgername || "-" };

                return {
                    t: timeOf(p.paymentdate),
                    // Include both legs: party and cash ledger.
                    ledgerIds: [counter.id, p.ledgerid?.id].filter(Boolean),

                    paymentCode: p.paymentcode,
                    paymentDate: formatDateDMY(p.paymentdate),
                    ledgerName: counter.name,

                    // Only First Letter Uppercase
                    type: capitalize(p.type),
                    mode: capitalize(p.mode),

                    settled: settled.toFixed(2),
                    discount: discount.toFixed(2),
                    commission: commission.toFixed(2),
                    amount: cash.toFixed(2),
                    remarks: p.remarks || "-",
                };
            })
            .filter((row: any) => {
                if (!isNaN(row.t)) {
                    if (fromTimestamp && row.t < fromTimestamp) return false;
                    if (toTimestamp && row.t > toTimestamp) return false;
                }
                if (
                    appliedFilters.paymentledger &&
                    !row.ledgerIds.includes(appliedFilters.paymentledger)
                )
                    return false;
                return true;
            })
            // t / ledgerIds are only join keys for the filter.
            .map((row: any) => ({
                paymentCode: row.paymentCode,
                paymentDate: row.paymentDate,
                ledgerName: row.ledgerName,
                type: row.type,
                mode: row.mode,
                settled: row.settled,
                discount: row.discount,
                commission: row.commission,
                amount: row.amount,
                remarks: row.remarks,
            }));
    }, [payments, accounts, appliedFilters]);

    // Filters and table setup

    const ledgerOptions = ledgers.map(l => ({
        label: l.ledgername,
        value: l.id,
    }));

    const staffOptions = staff.map((s: any) => ({
        label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.username || s.name,
        value: s.id,
    }));

    const expenseTableData = useMemo(() => {
        return expenseNotes
            .filter((e: any) => {
                const date = normalizeToYMD(e.date || e.expensedate);
                if (appliedFilters.fromDate && date < appliedFilters.fromDate) return false;
                if (appliedFilters.toDate && date > appliedFilters.toDate) return false;
                if (appliedFilters.staffId && (e.staffaccountid?.id || e.staffid?.id) !== appliedFilters.staffId) return false;
                if (appliedFilters.category && e.category !== appliedFilters.category) return false;
                if (appliedFilters.paymenttype && (e.paymentmode || e.paymenttype) !== appliedFilters.paymenttype) return false;
                return true;
            })
            .map((e: any, idx: number) => ({
                seqNo: idx + 1,
                expenseNo: e.expensenumber || "-",
                expenseDate: formatDateDMY(e.date || e.expensedate),
                category: e.category === "tada" ? "TA/DA" : e.category ? e.category.charAt(0).toUpperCase() + e.category.slice(1) : "-",
                staffName: `${e.staffaccountid?.firstname || ""} ${e.staffaccountid?.lastname || ""}`.trim() || e.staffaccountid?.username || e.staffid?.name || "-",
                ledger: e.ledgerid?.ledgername || "-",
                paymentType: (e.paymentmode || e.paymenttype) ? (e.paymentmode || e.paymenttype).charAt(0).toUpperCase() + (e.paymentmode || e.paymenttype).slice(1) : "-",
                narration: e.notes || e.narration || "-",
                totalGst: Number(e.totalgst || 0).toFixed(2),
                totalAmount: Number(e.amount || e.totalamount || 0).toFixed(2),
                status:
                  typeof e.status === "boolean"
                    ? (e.status ? "Active" : "Inactive")
                    : (e.status
                        ? String(e.status).charAt(0).toUpperCase() + String(e.status).slice(1)
                        : "-"),
            }));
    }, [expenseNotes, appliedFilters]);

    let tableData: any[] = [];
    let columns: any[] = [];
    let filterFields: ReportFilterField[] = [
        { name: "fromDate", label: "From Date", type: "date" },
        { name: "toDate", label: "To Date", type: "date" },
    ];
    let title = "Accounting & Finance Reports";
    let exportFileName = "AccountingReport";
    let netTotal:
        | { debitKey: string; creditKey: string; minusKeys?: string[]; plusKeys?: string[]; showInKey?: string }
        | undefined;
    let pdfSubtitle: string[] | undefined;

    switch (activeTab) {
        case "Ledger":
            tableData = ledgerData;
            title = "Account Ledger Report";
            exportFileName = "LedgerReport";
            columns = [
                { label: "Transaction Code", key: "transactionCode" },
                { label: "Date", key: "transactionDate" },
                { label: "Account Ledger", key: "accountName" },
                { label: "Debit (₹)", key: "debit", numeric: true },
                { label: "Credit (₹)", key: "credit", numeric: true },
                { label: "Remarks", key: "remarks" },
            ];
            // Totals row ma Remarks column ni niche net (Debit - Credit) batavo
            netTotal = { debitKey: "debit", creditKey: "credit", showInKey: "remarks" };
            filterFields.push({
                name: "ledger",
                label: "Select Ledger",
                type: "select",
                options: ledgerOptions,
                searchable: true,
            });
            break;

        case "Payments / Receipts":
            tableData = paymentsDataReport;
            title = "Payments & Receipts Report";
            exportFileName = "PaymentsReceiptsReport";
            // Header: ledger name and period, like the Ledger Statement PDF.
            pdfSubtitle = [
                `Ledger name: ${paymentsLedger?.ledgername || "All Ledgers"}`,
                `Duration: From ${appliedFilters.fromDate ? formatDateDMY(appliedFilters.fromDate) : "-"} to ${appliedFilters.toDate ? formatDateDMY(appliedFilters.toDate) : "-"}`,
            ];
            columns = [
                { label: "Payment Code", key: "paymentCode" },
                { label: "Date", key: "paymentDate" },
                { label: "Ledger", key: "ledgerName" },
                { label: "Type", key: "type" },
                { label: "Mode", key: "mode" },
                // With concessions on, Settled and Cash differ by discount/commission; otherwise one Amount column.
                ...(dcEnabled
                    ? [
                        { label: "Settled (₹)", key: "settled", numeric: true },
                        { label: "Discount (₹)", key: "discount", numeric: true },
                        { label: "Commission (₹)", key: "commission", numeric: true },
                        { label: "Cash (₹)", key: "amount", numeric: true },
                    ]
                    : [{ label: "Amount (₹)", key: "amount", numeric: true }]),
                { label: "Remarks", key: "remarks" },
            ];
            filterFields.push({
                name: "paymentledger",
                label: "Ledger",
                type: "select",
                options: ledgerOptions,
                searchable: true,
            });
            break;

        case "Profit & Loss":
            tableData = profitLossData;
            title = "Profit & Loss Report";
            exportFileName = "ProfitLossReport";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount (₹)", key: "amount", numeric: true },
            ];
            break;

        case "Balance Sheet":
            tableData = balanceSheetData;
            title = "Balance Sheet";
            exportFileName = "BalanceSheet";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount (₹)", key: "amount", numeric: true },
            ];
            break;

        case "Profit & Loss (Corrected)":
            tableData = profitLossCorrectedData;
            title = "Profit & Loss (Corrected)";
            exportFileName = "ProfitLossCorrected";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount (₹)", key: "amount", numeric: true },
            ];
            break;

        case "Balance Sheet (Corrected)":
            tableData = balanceSheetCorrectedData;
            title = "Balance Sheet (Corrected)";
            exportFileName = "BalanceSheetCorrected";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount (₹)", key: "amount", numeric: true },
            ];
            break;

        case "Cash Flow Statement":
            tableData = cashFlowData;
            title = "Cash Flow Statement";
            exportFileName = "CashFlowStatement";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount (₹)", key: "amount", numeric: true },
            ];
            break;

        case "Transactions Summary":
            tableData = transactionsSummaryData;
            title = "Transactions Summary";
            exportFileName = "TransactionsSummary";
            columns = [
                { label: "Account", key: "account" },
                { label: "Amount / Count", key: "amount" },
            ];
            break;

        case "Expense Notes":
            tableData = expenseTableData;
            title = "Expense Notes Report";
            exportFileName = "ExpenseNotesReport";
            columns = [
                { label: "Seq No", key: "seqNo" },
                { label: "Expense No", key: "expenseNo" },
                { label: "Date", key: "expenseDate" },
                { label: "Category", key: "category" },
                { label: "Staff", key: "staffName" },
                { label: "Ledger", key: "ledger" },
                { label: "Payment Type", key: "paymentType" },
                { label: "Narration", key: "narration" },
                { label: "GST (₹)", key: "totalGst", numeric: true },
                { label: "Amount (₹)", key: "totalAmount", numeric: true },
                { label: "Status", key: "status" },
            ];
            filterFields = [
                ...filterFields,
                { name: "staffId", label: "Staff", type: "select", options: staffOptions, searchable: true },
                { name: "category", label: "Category", type: "select", options: [
                    { label: "TA/DA", value: "tada" },
                    { label: "Salary", value: "salary" },
                    { label: "Others", value: "others" },
                ]},
                { name: "paymenttype", label: "Payment Type", type: "select", options: [
                    { label: "Cash", value: "cash" },
                    { label: "Bank", value: "bank" },
                    { label: "Online", value: "online" },
                ]},
            ];
            break;

        case "Ledger Statement":
            tableData = ledgerStatementData;
            title = "Ledger Statement";
            exportFileName = "LedgerStatement";
            if (statementLedger) {
                pdfSubtitle = [
                    `Ledger name: ${statementLedger.ledgername || ""}`,
                    `Duration: From ${appliedFilters.fromDate ? formatDateDMY(appliedFilters.fromDate) : "-"} to ${appliedFilters.toDate ? formatDateDMY(appliedFilters.toDate) : "-"}`,
                ];
            }
            columns = [
                { label: "Date", key: "date" },
                { label: "Txn Type", key: "txnType" },
                { label: "Ref No.", key: "ref" },
                { label: "Debit (₹)", key: "debit", numeric: true },
                { label: "Credit (₹)", key: "credit", numeric: true },
                ...(dcEnabled ? [
                    { label: "Discount (₹)", key: "discount", numeric: true },
                    { label: "Commission (₹)", key: "commission", numeric: true },
                ] : []),
                {
                    // Not `numeric`: summing a running balance is meaningless.
                    label: "Running Balance",
                    key: "runningBalance",
                    render: (row: any) => (
                        <span className="block text-right whitespace-nowrap">{row.runningBalance}</span>
                    ),
                },
                { label: "Remarks", key: "remarks" },
            ];
            // Totals net (Debit - Credit + balanceAdjust) equals the closing running balance.
            netTotal = {
                debitKey: "debit",
                creditKey: "credit",
                plusKeys: ["balanceAdjust"],
                showInKey: "remarks",
            };
            // A statement is one ledger, so that filter comes first.
            filterFields = [
                {
                    name: "statementledger",
                    label: "Ledger",
                    type: "select",
                    options: statementLedgerOptions,
                    searchable: true,
                },
                ...filterFields,
            ];
            break;

        default:
            break;
    }

    return (
        <HomeLayout>
            <div className="w-full p-4 font-sans">
                <div className="flex flex-wrap gap-2 mb-3">
                    {reportTabsObj.map((tab) => {
                        const isActive = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium cursor-pointer ${
                                    isActive
                                        ? "border-slate-900 bg-slate-900 text-white"
                                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                            >
                                <span>{tab.icon}</span>
                                <span>{tab.label}</span>
                            </button>
                        );
                    })}
                </div>
                <ReportTable moduleId="reports.accounting"
                    title={title}
                    columns={columns}
                    data={tableData}
                    filterFields={filterFields}
                    filters={filters}
                    setFilters={setFilters}
                    appliedFilters={appliedFilters}
                    setAppliedFilters={setAppliedFilters}
                    showExport
                    showCsv
                    showPdf
                    exportFileName={exportFileName}
                    /* Cash flow rows are already subtotals; a column sum would count them twice. */
                    showTotals={activeTab !== "Cash Flow Statement"}
                    netTotal={netTotal}
                    pdfSubtitle={pdfSubtitle}
                />
            </div>
        </HomeLayout>
    );
};

export default AccountingFinanceReports;
