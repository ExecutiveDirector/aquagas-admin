import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, ArrowDownToLine, BarChart3, BookOpen, CheckCircle2, Clock3, FileSpreadsheet, FileText, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { createFinanceAccount, exportFinanceData, getFinanceAccounts, getFinanceJournals, getFinancialSummary, getPesapalReconciliation, getLoyaltyTransactions, fetchPesapalReferences } from '../../services/financeService';

type ExportType = 'transactions' | 'refunds' | 'payouts' | 'accounts' | 'wallet_transactions';
type Row = Record<string, any>;

const money = (value: unknown) => `KES ${Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const number = (value: unknown) => Number(value || 0);
const dateLabel = (value: string) => new Date(value).toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
const csvCell = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n');
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const Metric = ({ label, value, hint, icon: Icon, tone = 'blue' }: { label: string; value: string; hint: string; icon: React.ElementType; tone?: string }) => {
  const tones: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700 ring-blue-100',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    amber: 'bg-amber-50 text-amber-700 ring-amber-100',
    violet: 'bg-violet-50 text-violet-700 ring-violet-100',
  };
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</p>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{hint}</p>
        </div>
        <div className={`rounded-xl p-3 ring-1 ${tones[tone] || tones.blue}`}><Icon className="h-5 w-5" /></div>
      </div>
    </div>
  );
};

const merchantRef = (row: any): string => {
  if (row.order_id) return String(row.order_id);
  try { return JSON.parse(row.metadata || '{}').merchant_reference || ''; } catch { return ''; }
};

const FinanceReports: React.FC = () => {
  const [period, setPeriod] = useState(30);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [summary, setSummary] = useState<Row | null>(null);
  const [accounts, setAccounts] = useState<Row[]>([]);
  const [walletRows, setWalletRows] = useState<Row[]>([]);
  const [payoutRows, setPayoutRows] = useState<Row[]>([]);
  const [transactionRows, setTransactionRows] = useState<Row[]>([]);
  const [refundRows, setRefundRows] = useState<Row[]>([]);
  const [pesapalRows, setPesapalRows] = useState<Row[]>([]);
  const [pesapalSummary, setPesapalSummary] = useState<Row | null>(null);
  const [pesapalSearch, setPesapalSearch] = useState('');
  const [referenceBefore, setReferenceBefore] = useState<number | undefined>();
  const [referenceNote, setReferenceNote] = useState('');
  const [fetchingReferences, setFetchingReferences] = useState(false);
  const [loyaltyRows, setLoyaltyRows] = useState<Row[]>([]);
  const [loyaltySummary, setLoyaltySummary] = useState<Row | null>(null);
  const [loyaltySearch, setLoyaltySearch] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [chartAccounts, setChartAccounts] = useState<Row[]>([]);
  const [journalEntries, setJournalEntries] = useState<Row[]>([]);
  const [accountingError, setAccountingError] = useState('');
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountDraft, setAccountDraft] = useState({ code: '', name: '', account_type: 'asset', currency: 'KES', description: '' });

  const endDate = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const startDate = useMemo(() => {
    const date = new Date();
    date.setDate(date.getDate() - period);
    return date.toISOString().slice(0, 10);
  }, [period]);

  const loadReportData = useCallback(async () => {
    setLoading(true);
    try {
      const filters = { start_date: startDate, end_date: endDate };
      const [summaryRes, accountsRes, walletRes, payoutsRes, transactionsRes, refundsRes, pesapalRes, loyaltyRes] = await Promise.all([
        getFinancialSummary(filters),
        exportFinanceData('accounts', filters),
        exportFinanceData('wallet_transactions', filters),
        exportFinanceData('payouts', filters),
        exportFinanceData('transactions', filters),
        exportFinanceData('refunds', filters),
        getPesapalReconciliation({ ...filters, page: 1, limit: 100 }),
        getLoyaltyTransactions({ ...filters, page: 1, limit: 100 }),
      ]);
      setSummary(summaryRes.data || {});
      setAccounts(accountsRes.data || []);
      setWalletRows(walletRes.data || []);
      setPayoutRows(payoutsRes.data || []);
      setTransactionRows(transactionsRes.data || []);
      setRefundRows(refundsRes.data || []);
      setPesapalRows(pesapalRes.data || []);
      setPesapalSummary(pesapalRes.summary || null);
      setLoyaltyRows(loyaltyRes.data || []);
      setLoyaltySummary(loyaltyRes.summary || null);
      setLastUpdated(new Date());
      const [chartResult, journalResult] = await Promise.allSettled([
        getFinanceAccounts(),
        getFinanceJournals({ page: 1, limit: 8 }),
      ]);
      if (chartResult.status === 'fulfilled') {
        setChartAccounts(chartResult.value.data || []);
        setAccountingError('');
      } else {
        setAccountingError('Accounting foundation is not reachable yet. Apply the backend finance-journal migration and deploy its API before using this section.');
      }
      if (journalResult.status === 'fulfilled') setJournalEntries(journalResult.value.data || []);
    } catch (error: any) {
      toast.error(error?.message || 'Unable to load finance report data');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  useEffect(() => { loadReportData(); }, [loadReportData]);

  const customerAccounts = accounts.filter((row) => row.account_type === 'customer');
  const vendorAccounts = accounts.filter((row) => row.account_type === 'vendor');
  const riderAccounts = accounts.filter((row) => row.account_type === 'rider');
  const diagnosticAccounts = [...vendorAccounts, ...riderAccounts];
  const liveWalletAccounts = customerAccounts.filter((row) => row.balance_basis === 'live_wallet_balance');
  const missingWalletAccounts = customerAccounts.filter((row) => row.balance_basis === 'no_wallet_record');
  const completedPayouts = payoutRows.filter((row) => row.status === 'completed');
  const pendingPayouts = payoutRows.filter((row) => ['pending', 'approved', 'processing'].includes(String(row.status)));
  const payoutTotal = completedPayouts.reduce((sum, row) => sum + number(row.amount), 0);
  const walletCredits = walletRows.filter((row) => ['credit', 'topup', 'cashback', 'refund'].includes(String(row.transaction_type || row.type).toLowerCase())).reduce((sum, row) => sum + number(row.amount), 0);
  const walletDebits = walletRows.filter((row) => ['debit', 'payment', 'purchase', 'withdrawal'].includes(String(row.transaction_type || row.type).toLowerCase())).reduce((sum, row) => sum + number(row.amount), 0);
  const totalCustomerBalance = customerAccounts.reduce((sum, row) => sum + number(row.wallet_balance), 0);
  const fetchCodes = async () => {
    setFetchingReferences(true);
    try {
      const r = await fetchPesapalReferences(referenceBefore);
      setReferenceBefore(r.next_before ?? undefined);
      setReferenceNote(`Checked ${r.checked}: ${r.updated} codes saved, ${r.without_code} with no code, ${r.failed} could not be checked.${r.next_before ? ' Press again for older records.' : ''}`);
      if (r.updated) await loadReportData();
    } catch (err: any) {
      setReferenceNote(err.message);
    } finally {
      setFetchingReferences(false);
    }
  };
  const filteredPesapalRows = pesapalRows.filter((row) => [row.transaction_ref, row.gateway_transaction_id, row.order?.order_number, row.order_id, merchantRef(row)].some((value) => String(value ?? '').toLowerCase().includes(pesapalSearch.toLowerCase())));
  const filteredLoyaltyRows = loyaltyRows.filter((row) => [row.description, row.user_id, row.reference_id, row.reference_type, row.user?.first_name, row.user?.last_name].some((value) => String(value ?? '').toLowerCase().includes(loyaltySearch.toLowerCase())));

  const chainReview = useMemo(() => {
    const groups = new Map<string, Row[]>();
    walletRows.forEach((row) => {
      const key = String(row.wallet_id || row.user_id || 'unknown');
      groups.set(key, [...(groups.get(key) || []), row]);
    });
    let breaks = 0;
    let nonZeroOpening = 0;
    groups.forEach((items) => {
      const sorted = [...items].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      if (sorted.length && number(sorted[0].previous_balance) !== 0) nonZeroOpening += 1;
      for (let i = 1; i < sorted.length; i += 1) {
        if (Math.abs(number(sorted[i].previous_balance) - number(sorted[i - 1].new_balance)) > 0.009) breaks += 1;
      }
    });
    return { walletCount: groups.size, breaks, nonZeroOpening };
  }, [walletRows]);

  const downloadDataset = async (type: ExportType) => {
    setExporting(type);
    try {
      const result = await exportFinanceData(type, { start_date: startDate, end_date: endDate });
      const rows: Row[] = result.data || [];
      if (!rows.length) { toast('No records found for this reporting period', { icon: 'ℹ️' }); return; }
      if (type === 'accounts') {
        downloadCsv(`aquagas-finance-accounts-${endDate}.csv`, ['Account Type','Account ID','Account Name','Phone','Email','Account Status','Balance (KES)','Pending Balance (KES)','Total Earned (KES)','Total Spent / Paid & Committed (KES)','Balance Basis','Currency'], rows.map((r) => [r.account_type,r.account_id,r.account_name,r.phone_number,r.email,r.account_status,r.wallet_balance,r.pending_balance,r.total_earned,r.total_spent,r.balance_basis,r.currency]));
      } else if (type === 'wallet_transactions') {
        downloadCsv(`aquagas-wallet-history-${startDate}-to-${endDate}.csv`, ['Wallet Transaction ID','Wallet ID','Customer ID','Customer Name','Phone','Type','Amount (KES)','Previous Balance (KES)','New Balance (KES)','Reference Type','Reference ID','Description','Metadata','Created At','Currency'], rows.map((r) => [r.wallet_transaction_id,r.wallet_id,r.user_id,r.customer_name,r.phone_number,r.transaction_type,r.amount,r.previous_balance,r.new_balance,r.reference_type,r.reference_id,r.description,r.metadata,r.created_at,r.currency]));
      } else if (type === 'payouts') {
        downloadCsv(`aquagas-payout-register-${startDate}-to-${endDate}.csv`, ['Payout Ref','Entity Type','Entity ID','Amount','Currency','Method','Status','Gateway Reference','Created At','Processed At'], rows.map((r) => [r.payout_ref,r.entity_type,r.entity_id,r.amount,'KES',r.method,r.status,r.gateway_reference,r.created_at,r.processed_at]));
      } else if (type === 'refunds') {
        downloadCsv(`aquagas-refund-register-${startDate}-to-${endDate}.csv`, ['Refund ID','Transaction Ref','Amount','Reason','Status','Requested At','Processed At','Destination','Gateway Reference'], rows.map((r) => [r.refund_id,r.transaction?.transaction_ref,r.amount,r.reason,r.status,r.requested_at,r.processed_at,r.destination,r.gateway_reference]));
      } else {
        downloadCsv(`aquagas-transactions-${startDate}-to-${endDate}.csv`, ['Transaction Ref','Type','Amount','Currency','Status','Gateway','Gateway Transaction ID','Customer','Customer Phone','Order ID','Initiated At','Completed At','Failure Reason'], rows.map((r) => [r.transaction_ref,r.transaction_type,r.amount,r.currency,r.status,r.payment_gateway,r.gateway_transaction_id,r.user ? `${r.user.first_name || ''} ${r.user.last_name || ''}`.trim() : '',r.user?.phone_number,r.order_id,r.initiated_at,r.completed_at,r.failure_reason]));
      }
      toast.success('Report downloaded');
    } catch (error: any) {
      toast.error(error?.message || 'Report export failed');
    } finally {
      setExporting(null);
    }
  };

  const handleCreateAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalBalance = ['asset', 'expense'].includes(accountDraft.account_type) ? 'debit' : 'credit';
    setAccountSaving(true);
    try {
      await createFinanceAccount({
        ...accountDraft,
        account_type: accountDraft.account_type as 'asset' | 'liability' | 'equity' | 'revenue' | 'expense',
        normal_balance: normalBalance,
      });
      const refreshed = await getFinanceAccounts();
      setChartAccounts(refreshed.data || []);
      setAccountDraft({ code: '', name: '', account_type: 'asset', currency: 'KES', description: '' });
      toast.success('Account added to the chart of accounts');
    } catch (error: any) {
      toast.error(error?.message || 'Unable to create account');
    } finally {
      setAccountSaving(false);
    }
  };

  const downloadExecutivePdf = async () => {
    setExporting('pdf');
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFillColor(15, 31, 52);
      doc.rect(0, 0, 297, 43, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.text('AquaGas | Finance & Reconciliation Report', 15, 18);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Reporting period: ${dateLabel(startDate)} – ${dateLabel(endDate)}    Generated: ${new Date().toLocaleString('en-KE')}`, 15, 28);
      doc.text('CONFIDENTIAL • MANAGEMENT REPORT', 15, 36);
      autoTable(doc, {
        startY: 51,
        head: [['Performance indicator', 'Value']],
        body: [
          ['Total revenue', money(summary?.totalRevenue)],
          ['Revenue after refunds (excludes payout settlements)', money(summary?.netRevenue)],
          ['Cash movement after completed payouts (not profit)', money(summary?.cashAfterPayouts)],
          ['Refunds', money(summary?.totalRefunds)],
          ['Payouts', money(summary?.totalPayouts)],
          ['Commission', money(summary?.totalCommission)],
          ['Pending refunds', String(summary?.pendingRefunds ?? '—')],
          ['Pending payouts', String(summary?.pendingPayouts ?? '—')],
          ['Customer balances in account export', money(totalCustomerBalance)],
          ['Wallet credits in exported history', money(walletCredits)],
          ['Wallet debits in exported history', money(walletDebits)],
          ['Completed payout rows in export', money(payoutTotal)],
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 31, 52], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 3 },
        margin: { left: 15, right: 15 },
      });
      const y1 = (doc as any).lastAutoTable.finalY + 9;
      autoTable(doc, {
        startY: y1,
        head: [['Account category', 'Records', 'Balance basis / notes']],
        body: [
          ['Customers', String(customerAccounts.length), `${liveWalletAccounts.length} live wallet records; ${missingWalletAccounts.length} without wallet record`],
          ['Vendors', String(vendorAccounts.length), 'Diagnostic only; not withdrawable'],
          ['Riders', String(riderAccounts.length), 'Diagnostic only; not withdrawable'],
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 31, 52], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 3 },
        margin: { left: 15, right: 15 },
      });
      const y2 = (doc as any).lastAutoTable.finalY + 9;
      autoTable(doc, {
        startY: y2,
        head: [['Reconciliation control', 'Result', 'Interpretation']],
        body: [
          ['Wallet transaction rows', String(walletRows.length), 'Rows returned by the selected-period export'],
          ['Wallet balance-chain breaks', String(chainReview.breaks), chainReview.breaks ? 'Investigate sequence mismatches' : 'No breaks detected within returned sequences'],
          ['Wallets with non-zero first previous balance', String(chainReview.nonZeroOpening), 'Opening balance evidence is not established by this export alone'],
          ['Payout records', String(payoutRows.length), `${completedPayouts.length} completed; ${pendingPayouts.length} pending / approved / processing`],
          ['Finance authority', 'Diagnostic only', 'Do not use vendor/rider diagnostic balances as withdrawal authority'],
        ],
        theme: 'grid',
        headStyles: { fillColor: [15, 31, 52], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 3 },
        margin: { left: 15, right: 15 },
      });
      const finalY = (doc as any).lastAutoTable.finalY + 10;
      doc.setFontSize(8);
      doc.setTextColor(90, 100, 115);
      const disclaimer = 'Scope note: Report reflects records returned by the admin finance export endpoints for the selected dates. Missing history is not treated as a zero opening balance. Vendor and rider ledger balances remain diagnostic and non-withdrawable pending Finance approval.';
      const lines = doc.splitTextToSize(disclaimer, 265);
      doc.text(lines, 15, Math.min(finalY, 195));
      doc.save(`AquaGas-Executive-Finance-Report-${startDate}-to-${endDate}.pdf`);
      toast.success('Executive PDF report downloaded');
    } catch (error: any) {
      toast.error(error?.message || 'Could not generate PDF report');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-[#0f1f34] text-white shadow-xl">
        <div className="flex flex-col gap-5 p-6 sm:p-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Finance intelligence
            </div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Finance & Reconciliation Centre</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Management reporting, account visibility and evidence-led reconciliation in one place.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={period} onChange={(e) => setPeriod(Number(e.target.value))} className="rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-sm text-white outline-none [&>option]:text-slate-900">
              <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last 12 months</option>
            </select>
            <button onClick={loadReportData} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button>
            <button onClick={downloadExecutivePdf} disabled={loading || exporting !== null} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-black/20 hover:bg-amber-300 disabled:opacity-50"><FileText className="h-4 w-4" /> {exporting === 'pdf' ? 'Preparing PDF…' : 'Download PDF report'}</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-white/[0.04] px-6 py-3 text-xs text-slate-300 sm:px-8">
          <span>Period: {dateLabel(startDate)} – {dateLabel(endDate)}</span>
          <span>{lastUpdated ? `Data refreshed ${lastUpdated.toLocaleTimeString('en-KE')}` : 'Loading reporting data…'}</span>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500"><RefreshCw className="mx-auto mb-3 h-6 w-6 animate-spin" />Preparing finance report data…</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Total revenue" value={money(summary?.totalRevenue)} hint="Finance summary · selected period" icon={BarChart3} tone="green" />
            <Metric label="Revenue after refunds" value={money(summary?.netRevenue)} hint="Collections less refunds; excludes payout settlements and operating costs" icon={Activity} tone="blue" />
            <Metric label="Customer wallet balances" value={money(totalCustomerBalance)} hint={`${customerAccounts.length} customer account records`} icon={Wallet} tone="violet" />
            <Metric label="Completed payouts" value={money(payoutTotal)} hint={`${completedPayouts.length} completed payout records; liability settlement, not automatically an expense`} icon={CheckCircle2} tone="amber" />
          </div>


          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-slate-900">Pesapal order placements & system wallet receipts</h3>
                <p className="mt-1 text-xs text-slate-500">Matches recorded Pesapal order payments and wallet top-ups to AquaGas order/wallet records. These are system records, not a live Pesapal merchant balance or settlement statement.</p>
              </div>
              <button
                onClick={() => downloadCsv('aquagas-pesapal-order-payments.csv',
                  ['Transaction ID','Type','Tracking ID','Confirmation Code','Pesapal Ref','Order ID','Order Number','Order Status','Customer ID','Customer','Amount (KES)','Gateway Fee (KES)','Recorded Status','Initiated At','Completed At'],
                  filteredPesapalRows.map((r) => [r.transaction_id,r.transaction_type,r.transaction_ref,r.gateway_transaction_id,merchantRef(r),r.order_id,r.order?.order_number,r.order?.order_status,r.user_id,[r.user?.first_name,r.user?.last_name].filter(Boolean).join(' '),r.amount,r.gateway_fee,r.status,r.initiated_at,r.completed_at]))}
                disabled={!pesapalRows.length}
                className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              ><ArrowDownToLine className="h-3.5 w-3.5" /> Export Pesapal CSV</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Completed Pesapal transactions</p><p className="mt-2 text-xl font-bold text-slate-900">{number(pesapalSummary?.recorded_completed_transactions)}</p></div>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Recorded gross collections</p><p className="mt-2 text-xl font-bold text-slate-900">{money(pesapalSummary?.recorded_gross_collected)}</p></div>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Recorded gateway fees</p><p className="mt-2 text-xl font-bold text-slate-900">{money(pesapalSummary?.recorded_gateway_fees)}</p></div>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Net after recorded fees</p><p className="mt-2 text-xl font-bold text-slate-900">{money(pesapalSummary?.recorded_net_after_gateway_fees)}</p></div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <input value={pesapalSearch} onChange={(e) => setPesapalSearch(e.target.value)} placeholder="Search confirmation code, Pesapal Ref, order or tracking ID" className="w-full max-w-md rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <button onClick={fetchCodes} disabled={fetchingReferences} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">{fetchingReferences ? 'Asking Pesapal…' : 'Fetch missing Pesapal codes'}</button>
              <span className="text-xs text-slate-500">As of {pesapalSummary?.as_of ? new Date(pesapalSummary.as_of).toLocaleString('en-KE') : '—'} · first 100 records</span>
            </div>
            {referenceNote && <p className="mt-2 text-xs text-slate-600">{referenceNote}</p>}
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-3">Type</th><th className="px-3 py-3">Order</th><th className="px-3 py-3">Pesapal reference</th><th className="px-3 py-3">Customer</th><th className="px-3 py-3 text-right">Amount</th><th className="px-3 py-3 text-right">Fee</th><th className="px-3 py-3">Recorded status</th><th className="px-3 py-3">Date</th></tr></thead>
                <tbody>
                  {filteredPesapalRows.map((row) => <tr key={row.transaction_id} className="border-t border-slate-100">
                    <td className="px-3 py-3 capitalize text-slate-700">{row.transaction_type}</td><td className="px-3 py-3"><div className="font-semibold text-slate-800">{row.order?.order_number || (row.order_id ? `Order #${row.order_id}` : 'No linked order')}</div><div className="text-[11px] text-slate-500">{row.order?.order_status || '—'}</div></td>
                    <td className="px-3 py-3"><div className="font-mono font-semibold text-slate-800">{row.gateway_transaction_id || 'Code not saved'}</div><div className="text-[11px] text-slate-600">Ref: {merchantRef(row) || '—'}</div><div className="max-w-[220px] truncate text-[11px] text-slate-500" title={row.transaction_ref}>Tracking: {row.transaction_ref}</div></td>
                    <td className="px-3 py-3 text-slate-700">{[row.user?.first_name,row.user?.last_name].filter(Boolean).join(' ') || `Customer #${row.user_id || '—'}`}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">{money(row.amount)}</td>
                    <td className="px-3 py-3 text-right text-slate-700">{money(row.gateway_fee)}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 font-semibold ${row.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{row.status}</span></td>
                    <td className="px-3 py-3 text-slate-600">{row.initiated_at ? new Date(row.initiated_at).toLocaleString('en-KE') : '—'}</td>
                  </tr>)}
                  {!filteredPesapalRows.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">No Pesapal payment records match this period or search.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-amber-800">Important: “Completed” here is the status saved in AquaGas. Confirm actual settlement against Pesapal merchant statements; this report does not query Pesapal live or claim these funds remain in a Pesapal wallet.</p>
          </section>


          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-bold text-slate-900">Genuine loyalty points activity</h3>
                <p className="mt-1 text-xs text-slate-500">Separate points ledger: earned, redeemed/converted, bonuses, adjustments and current outstanding points. Point balances are not KES until converted under the loyalty rules.</p>
              </div>
              <button
                onClick={() => downloadCsv('aquagas-loyalty-points-register.csv',
                  ['Point Transaction ID','Customer ID','Customer','Type','Points','Previous Points','New Points','Reference Type','Reference ID','Description','Created At'],
                  filteredLoyaltyRows.map((r) => [r.point_transaction_id,r.user_id,[r.user?.first_name,r.user?.last_name].filter(Boolean).join(' '),r.transaction_type,r.points,r.previous_balance,r.new_balance,r.reference_type,r.reference_id,r.description,r.created_at]))}
                disabled={!loyaltyRows.length}
                className="inline-flex items-center gap-2 self-start rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              ><ArrowDownToLine className="h-3.5 w-3.5" /> Export points CSV</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Points earned / bonus in period</p><p className="mt-2 text-xl font-bold text-slate-900">{number(loyaltySummary?.earned_points_in_period).toLocaleString()}</p></div>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Points redeemed / converted in period</p><p className="mt-2 text-xl font-bold text-slate-900">{number(loyaltySummary?.redeemed_points_in_period).toLocaleString()}</p></div>
              <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Outstanding points · all customers</p><p className="mt-2 text-xl font-bold text-slate-900">{number(loyaltySummary?.outstanding_points_all_customers).toLocaleString()}</p></div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <input value={loyaltySearch} onChange={(e) => setLoyaltySearch(e.target.value)} placeholder="Search customer, reference or points description" className="w-full max-w-md rounded-lg border border-slate-200 px-3 py-2 text-sm" />
              <span className="text-xs text-slate-500">As of {loyaltySummary?.as_of ? new Date(loyaltySummary.as_of).toLocaleString('en-KE') : '—'} · first 100 records</span>
            </div>
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="bg-slate-50 text-slate-500"><tr><th className="px-3 py-3">Date</th><th className="px-3 py-3">Customer</th><th className="px-3 py-3">Activity</th><th className="px-3 py-3 text-right">Points</th><th className="px-3 py-3 text-right">Previous</th><th className="px-3 py-3 text-right">New balance</th><th className="px-3 py-3">Reference</th></tr></thead>
                <tbody>
                  {filteredLoyaltyRows.map((row) => <tr key={row.point_transaction_id} className="border-t border-slate-100">
                    <td className="px-3 py-3 text-slate-600">{row.created_at ? new Date(row.created_at).toLocaleString('en-KE') : '—'}</td>
                    <td className="px-3 py-3 text-slate-700">{[row.user?.first_name,row.user?.last_name].filter(Boolean).join(' ') || `Customer #${row.user_id}`}</td>
                    <td className="px-3 py-3"><div className="font-semibold capitalize text-slate-800">{row.transaction_type}</div><div className="text-[11px] text-slate-500">{row.description || '—'}</div></td>
                    <td className={`px-3 py-3 text-right font-semibold ${Number(row.points) < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{Number(row.points || 0).toLocaleString()}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{number(row.previous_balance).toLocaleString()}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900">{number(row.new_balance).toLocaleString()}</td>
                    <td className="px-3 py-3 text-slate-600">{row.reference_type || '—'}{row.reference_id ? ` #${row.reference_id}` : ''}</td>
                  </tr>)}
                  {!filteredLoyaltyRows.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">No points activity matches this period or search.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-blue-950">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
              <div>
                <p className="font-semibold">How to read these figures</p>
                <p className="mt-1 leading-6 text-blue-900">Revenue after refunds is completed customer collections less completed refunds. Vendor and rider payouts settle liabilities and are shown separately; they are not automatically operating expenses. Cash movement after payouts is not profit or a bank balance. Operating expenses, inventory costs and opening balances are not fully represented in this export.</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="flex items-start gap-3">
                <span className="rounded-xl bg-slate-100 p-2.5 text-slate-700"><BookOpen className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-bold text-slate-900">Accounting foundation</h3>
                  <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">Chart of accounts and immutable double-entry journal register. This is a new accounting layer; it does not alter customer wallets, vendor/rider earnings or payout balances.</p>
                </div>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Posting integration gated</span>
            </div>
            {accountingError ? (
              <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">{accountingError}</p>
            ) : (
              <div className="mt-4 grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
                <form onSubmit={handleCreateAccount} className="space-y-3 rounded-xl bg-slate-50 p-4">
                  <h4 className="text-sm font-semibold text-slate-800">Add account</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs font-medium text-slate-600">Code<input required maxLength={24} value={accountDraft.code} onChange={(e) => setAccountDraft((old) => ({ ...old, code: e.target.value.toUpperCase() }))} placeholder="1000" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900" /></label>
                    <label className="text-xs font-medium text-slate-600">Currency<input required maxLength={3} value={accountDraft.currency} onChange={(e) => setAccountDraft((old) => ({ ...old, currency: e.target.value.toUpperCase() }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900" /></label>
                  </div>
                  <label className="block text-xs font-medium text-slate-600">Account name<input required maxLength={120} value={accountDraft.name} onChange={(e) => setAccountDraft((old) => ({ ...old, name: e.target.value }))} placeholder="M-PESA clearing" className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900" /></label>
                  <label className="block text-xs font-medium text-slate-600">Account type<select value={accountDraft.account_type} onChange={(e) => setAccountDraft((old) => ({ ...old, account_type: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"><option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option><option value="revenue">Revenue</option><option value="expense">Expense</option></select></label>
                  <p className="text-[11px] text-slate-500">Normal balance is assigned automatically from account type. New accounts are audited.</p>
                  <button type="submit" disabled={accountSaving} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"><Plus className="h-3.5 w-3.5" />{accountSaving ? 'Saving…' : 'Add account'}</button>
                </form>
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between"><h4 className="text-sm font-semibold text-slate-800">Chart of accounts</h4><span className="text-xs text-slate-500">{chartAccounts.length} accounts</span></div>
                    {chartAccounts.length ? <div className="mt-2 max-h-52 overflow-auto rounded-xl border border-slate-200"><table className="w-full text-left text-xs"><thead className="sticky top-0 bg-slate-50 text-slate-500"><tr><th className="px-3 py-2">Code</th><th className="px-3 py-2">Account</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Currency</th></tr></thead><tbody>{chartAccounts.map((account) => <tr key={account.account_id} className="border-t border-slate-100"><td className="px-3 py-2 font-mono">{account.code}</td><td className="px-3 py-2 font-medium text-slate-800">{account.name}</td><td className="px-3 py-2 capitalize">{account.account_type}</td><td className="px-3 py-2">{account.currency}</td></tr>)}</tbody></table></div> : <p className="mt-2 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">No chart accounts configured. Add the approved accounts before enabling journal posting.</p>}
                  </div>
                  <div>
                    <div className="flex items-center justify-between"><h4 className="text-sm font-semibold text-slate-800">Recent journal entries</h4><span className="text-xs text-slate-500">{journalEntries.length} shown</span></div>
                    {journalEntries.length ? <div className="mt-2 space-y-2">{journalEntries.map((entry) => <div key={entry.entry_id} className="rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-800">{entry.description}</span><span className="text-xs font-bold text-slate-900">{money(entry.total_debit)}</span></div><p className="mt-1 text-[11px] text-slate-500">{entry.entry_date} · {entry.source_type} · {entry.lines?.length || 0} lines · {entry.currency}</p></div>)}</div> : <p className="mt-2 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">No journal entries yet. Legacy transaction auto-posting remains disabled until account mappings and opening balances are verified.</p>}
                  </div>
                </div>
              </div>
            )}
          </section>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div><h3 className="font-bold text-slate-900">Reconciliation health</h3><p className="mt-1 text-xs text-slate-500">Controls calculated from the rows returned for this period.</p></div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Review required</span>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Wallet history rows</p><p className="mt-2 text-2xl font-bold text-slate-900">{walletRows.length}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Sequence breaks</p><p className="mt-2 text-2xl font-bold text-slate-900">{chainReview.breaks}</p></div>
                <div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Non-zero opening balances</p><p className="mt-2 text-2xl font-bold text-slate-900">{chainReview.nonZeroOpening}</p></div>
              </div>
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><p className="text-slate-600">Customer account export contains {liveWalletAccounts.length} live-wallet records and {missingWalletAccounts.length} customer records without a wallet record.</p></div>
                <div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><p className="text-slate-600">A non-zero first previous balance needs separate opening-balance evidence; it is not proof of an approved opening balance.</p></div>
                <div className="flex items-start gap-3"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /><p className="text-slate-600">Vendor ({vendorAccounts.length}) and rider ({riderAccounts.length}) account balances are diagnostic only and must not be used as withdrawal authority.</p></div>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <h3 className="font-bold text-slate-900">Period activity</h3><p className="mt-1 text-xs text-slate-500">Exported activity totals; not a cashbook or bank statement.</p>
              <div className="mt-5 space-y-4">
                {[
                  ['Wallet credits', walletCredits, 'text-emerald-700'],
                  ['Wallet debits', walletDebits, 'text-rose-700'],
                  ['Completed payout value', payoutTotal, 'text-blue-700'],
                ].map(([label, value, tone]) => <div key={String(label)} className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0"><span className="text-sm text-slate-600">{label}</span><span className={`text-sm font-bold ${tone}`}>{money(value)}</span></div>)}
                <div className="flex items-center justify-between"><span className="text-sm text-slate-600">Pending / approved payouts</span><span className="text-sm font-bold text-amber-700">{pendingPayouts.length} records</span></div>
                <div className="flex items-center justify-between"><span className="text-sm text-slate-600">Transactions / refunds</span><span className="text-sm font-bold text-slate-900">{transactionRows.length} / {refundRows.length}</span></div>
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div><h3 className="font-bold text-slate-900">Download finance registers</h3><p className="mt-1 text-xs text-slate-500">Detailed source rows for audit, review and offline analysis.</p></div>
              <span className="inline-flex items-center gap-2 text-xs text-slate-500"><FileSpreadsheet className="h-4 w-4" /> CSV · opens in Excel</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {([
                ['transactions', 'Transactions', 'Payment and gateway register', transactionRows.length],
                ['refunds', 'Refunds', 'Refund requests and processing', refundRows.length],
                ['payouts', 'Payouts', 'Vendor and rider payout register', payoutRows.length],
                ['accounts', 'Accounts & balances', 'Customer, vendor and rider accounts', accounts.length],
                ['wallet_transactions', 'Wallet history', 'Customer wallet movement detail', walletRows.length],
              ] as [ExportType, string, string, number][]).map(([type, title, description, count]) => (
                <div key={type} className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300 hover:shadow-sm">
                  <div className="flex items-center justify-between"><span className="text-sm font-semibold text-slate-800">{title}</span><span className="rounded-lg bg-slate-100 p-2 text-slate-600"><FileSpreadsheet className="h-4 w-4" /></span></div>
                  <p className="mt-2 min-h-[32px] text-xs leading-5 text-slate-500">{description}</p>
                  <div className="mt-3 flex items-center justify-between"><span className="text-xs text-slate-500">{count.toLocaleString()} rows</span><button onClick={() => downloadDataset(type)} disabled={exporting !== null} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-50"><ArrowDownToLine className="h-3.5 w-3.5" />{exporting === type ? 'Preparing…' : 'Download'}</button></div>
                </div>
              ))}
            </div>
          </section>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
            <div className="flex gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" /><div><h3 className="text-sm font-bold text-amber-950">Finance control note</h3><p className="mt-1 text-xs leading-5 text-amber-900">This reporting centre presents exported platform records and diagnostic reconciliation checks. It does not certify opening balances, replace bank or M-PESA statements, or authorize withdrawals. Missing wallet history must not be interpreted as a zero balance. Finance approval and source evidence are required before any ledger-authority change.</p></div></div>
          </div>
        </>
      )}
    </div>
  );
};

export default FinanceReports;
