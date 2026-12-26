// src/pages/transactions/Finance.tsx
import LogoLoader from '../../components/ui/LogoLoader';
import RiderCashTab from './RiderCashTab';
import FinanceReports from './FinanceReports';
import EarningsLedger from './EarningsLedger';
import { AccountBalances, WalletHistory } from './WalletViews';
import WalletOverview from './WalletOverview';
import React, { useState, useEffect, useCallback, type JSX } from 'react';
import {
  Wallet,
  DollarSign,
  Receipt,
  RotateCcw,
  Download,
  Search,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  X,
  FileText,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getTransactions,
  getRefunds,
  getPayouts,
  approveRefund,
  completeRefund,
  recordAlreadyPaidOrderRefund,
  retryRefund,
  rejectRefund,
  createPayout,
  approvePayout,
  rejectPayout,
  completePayout,
  retryPayout,
  voidPayout,
  getFinancialSummary,
  exportFinanceData,
  type Transaction,
  type Refund,
  type Payout,
} from '../../services/financeService';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

type Tab = 'transactions' | 'refunds' | 'payouts' | 'rider_cash' | 'accounts' | 'wallet_transactions' | 'reports' | 'ledger' | 'overview';

const PAGE_SIZE = 20;

const formatKES = (amount: number | string | undefined | null) =>
  `KES ${Number(amount || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatDate = (value?: string) => {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.URL.revokeObjectURL(url);
}

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const map: Record<string, { icon: JSX.Element; cls: string }> = {
    completed: { icon: <CheckCircle className="w-3.5 h-3.5" />, cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
    voided: { icon: <XCircle className="w-3.5 h-3.5" />, cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300' },
    approved: { icon: <CheckCircle className="w-3.5 h-3.5" />, cls: 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' },
    processing: { icon: <RefreshCw className="w-3.5 h-3.5" />, cls: 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300' },
    pending: { icon: <Clock className="w-3.5 h-3.5" />, cls: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/40 dark:text-yellow-300' },
    failed: { icon: <XCircle className="w-3.5 h-3.5" />, cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
    rejected: { icon: <XCircle className="w-3.5 h-3.5" />, cls: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300' },
    cancelled: { icon: <XCircle className="w-3.5 h-3.5" />, cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300' },
    refunded: { icon: <RotateCcw className="w-3.5 h-3.5" />, cls: 'bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300' },
  };
  const conf = map[status] || { icon: <AlertCircle className="w-3.5 h-3.5" />, cls: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300' };
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium capitalize ${conf.cls}`}>
      {conf.icon}
      {status}
    </span>
  );
};

const Pagination: React.FC<{ page: number; totalPages: number; onChange: (p: number) => void }> = ({ page, totalPages, onChange }) => {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 dark:border-gray-700">
      <p className="text-sm text-gray-500 dark:text-gray-400">
        Page {page} of {totalPages}
      </p>
      <div className="flex gap-2">
        <button
          onClick={() => onChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="p-2 rounded-md border border-gray-300 dark:border-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="p-2 rounded-md border border-gray-300 dark:border-gray-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const Finance: React.FC = () => {
  const [tab, setTab] = useState<Tab>('transactions');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dateRange, setDateRange] = useState(30);

  const [summary, setSummary] = useState<{
    totalRevenue: number;
    totalRefunds: number;
    totalPayouts: number;
    totalCommission: number;
    netRevenue: number;
    pendingRefunds: number;
    pendingPayouts: number;
  } | null>(null);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [txSearch, setTxSearch] = useState('');
  const [txType, setTxType] = useState('all');
  const [txStatus, setTxStatus] = useState('all');
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [refundPage, setRefundPage] = useState(1);
  const [refundTotalPages, setRefundTotalPages] = useState(1);
  const [refundStatus, setRefundStatus] = useState('all');
  const [refundActionId, setRefundActionId] = useState<string | null>(null);
  const [approvingRefund, setApprovingRefund] = useState<Refund | null>(null);
  const [approveDest, setApproveDest] = useState<'wallet' | 'mpesa'>('mpesa');
  const [approvePhone, setApprovePhone] = useState('');
  const [vendorRefundAmount, setVendorRefundAmount] = useState('0');
  const [riderDeliveryRefundAmount, setRiderDeliveryRefundAmount] = useState('0');
  const [refundAllocationNote, setRefundAllocationNote] = useState('');
  const [riderEntitlementNotEarned, setRiderEntitlementNotEarned] = useState(false);
  const [showExternalRefundForm, setShowExternalRefundForm] = useState(false);
  const [externalOrderId, setExternalOrderId] = useState('');
  const [externalRefundAmount, setExternalRefundAmount] = useState('');
  const [externalRefundReceipt, setExternalRefundReceipt] = useState('');
  const [externalRefundReason, setExternalRefundReason] = useState('');
  const [externalVendorAmount, setExternalVendorAmount] = useState('0');
  const [externalRiderAmount, setExternalRiderAmount] = useState('0');
  const [externalAllocationNote, setExternalAllocationNote] = useState('');
  const [externalRiderEntitlementNotEarned, setExternalRiderEntitlementNotEarned] = useState(false);

  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [payoutPage, setPayoutPage] = useState(1);
  const [payoutTotalPages, setPayoutTotalPages] = useState(1);
  const [payoutStatus, setPayoutStatus] = useState('all');
  const [payoutEntityType, setPayoutEntityType] = useState('all');
  const [payoutActionId, setPayoutActionId] = useState<string | null>(null);
  const [showCreatePayout, setShowCreatePayout] = useState(false);

  const startDate = new Date(Date.now() - dateRange * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const endDate = new Date().toISOString().split('T')[0];

  const loadSummary = useCallback(async () => {
    try {
      const res = await getFinancialSummary({ start_date: startDate, end_date: endDate });
      setSummary(res.data);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to load financial summary');
    }
  }, [startDate, endDate]);

  const loadTransactions = useCallback(async () => {
    try {
      const filters: any = { start_date: startDate, end_date: endDate };
      if (txType !== 'all') filters.type = txType;
      if (txStatus !== 'all') filters.status = txStatus;
      if (txSearch.trim()) filters.search = txSearch.trim();
      const res = await getTransactions(txPage, PAGE_SIZE, filters);
      setTransactions((res.data as Transaction[]) || []);
      setTxTotalPages(res.pagination?.totalPages || 1);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to load transactions');
    }
  }, [txPage, txType, txStatus, txSearch, startDate, endDate]);

  const loadRefunds = useCallback(async () => {
    try {
      const filters: any = {};
      if (refundStatus !== 'all') filters.status = refundStatus;
      const res = await getRefunds(refundPage, PAGE_SIZE, filters);
      setRefunds((res.data as Refund[]) || []);
      setRefundTotalPages(res.pagination?.totalPages || 1);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to load refunds');
    }
  }, [refundPage, refundStatus]);

  const loadPayouts = useCallback(async () => {
    try {
      const filters: any = {};
      if (payoutStatus !== 'all') filters.status = payoutStatus;
      if (payoutEntityType !== 'all') filters.entity_type = payoutEntityType;
      const res = await getPayouts(payoutPage, PAGE_SIZE, filters);
      setPayouts((res.data as Payout[]) || []);
      setPayoutTotalPages(res.pagination?.totalPages || 1);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to load payouts');
    }
  }, [payoutPage, payoutStatus, payoutEntityType]);

  const loadAll = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      else setRefreshing(true);
      await Promise.all([loadSummary(), loadTransactions(), loadRefunds(), loadPayouts()]);
      setLoading(false);
      setRefreshing(false);
    },
    [loadSummary, loadTransactions, loadRefunds, loadPayouts]
  );

  useEffect(() => {
    loadAll(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loading) loadTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txPage, txType, txStatus, txSearch]);

  useEffect(() => {
    if (!loading) loadRefunds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refundPage, refundStatus]);

  useEffect(() => {
    if (!loading) loadPayouts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payoutPage, payoutStatus, payoutEntityType]);

  useEffect(() => {
    if (!loading) {
      loadSummary();
      loadTransactions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange]);

  const handleRefresh = () => loadAll(false);

  // Opens the approval dialog; money only moves when the admin confirms there.
  const handleApproveRefund = (refund: Refund) => {
    setApprovingRefund(refund);
    setApproveDest('mpesa');
    setApprovePhone(refund.user?.phone_number || '');
    setVendorRefundAmount('0');
    setRiderDeliveryRefundAmount('0');
    setRefundAllocationNote('');
    setRiderEntitlementNotEarned(false);
  };

  const confirmApproveRefund = async () => {
    if (!approvingRefund) return;
    const refund = approvingRefund;
    const vendorAmount = Number(vendorRefundAmount || 0);
    const riderAmount = Number(riderDeliveryRefundAmount || 0);
    const platformAmount = Math.round((Number(refund.amount) - vendorAmount - riderAmount) * 100) / 100;
    if ([vendorAmount, riderAmount, platformAmount].some((value) => !Number.isFinite(value) || value < 0)) {
      toast.error('Refund allocation amounts must be valid and cannot exceed the refund total');
      return;
    }
    if ((vendorAmount > 0 || riderAmount > 0) && !refundAllocationNote.trim()) {
      toast.error('Add an allocation reason for vendor or rider earnings reversals');
      return;
    }
    if (riderAmount > 0 && !riderEntitlementNotEarned) {
      toast.error('Confirm that the rider delivery entitlement was not earned');
      return;
    }
    setRefundActionId(refund.refund_id);
    try {
      const res: any = await approveRefund(refund.refund_id, {
        destination: approveDest,
        phone_number: approveDest === 'mpesa' ? approvePhone : undefined,
        vendor_refund_amount: vendorAmount,
        rider_delivery_refund_amount: riderAmount,
        platform_refund_amount: platformAmount,
        allocation_note: refundAllocationNote.trim() || undefined,
        rider_entitlement_not_earned: riderEntitlementNotEarned,
      });
      toast.success(res?.message || 'Refund approved');
      setApprovingRefund(null);
      await loadRefunds();
      await loadSummary();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve refund');
    } finally {
      setRefundActionId(null);
    }
  };

  const handleRecordExternalRefund = async () => {
    const amount = Number(externalRefundAmount);
    const vendorAmount = Number(externalVendorAmount || 0);
    const riderAmount = Number(externalRiderAmount || 0);
    const platformAmount = Math.round((amount - vendorAmount - riderAmount) * 100) / 100;
    if (!externalOrderId.trim() || !/^\d+$/.test(externalOrderId.trim())) {
      toast.error('Enter a valid numeric order ID');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || !externalRefundReceipt.trim() || externalRefundReceipt.trim().length < 4 || externalRefundReason.trim().length < 3) {
      toast.error('Enter a positive amount, a valid receipt/reference and a reason of at least 3 characters');
      return;
    }
    if ([vendorAmount, riderAmount, platformAmount].some((value) => !Number.isFinite(value) || value < 0)) {
      toast.error('Refund allocations must be valid, non-negative amounts that do not exceed the refund total');
      return;
    }
    if ((vendorAmount > 0 || riderAmount > 0) && !externalAllocationNote.trim()) {
      toast.error('Add an allocation reason for vendor or rider earnings reversals');
      return;
    }
    if (riderAmount > 0 && !externalRiderEntitlementNotEarned) {
      toast.error('Confirm that the rider delivery entitlement was not earned');
      return;
    }
    setRefundActionId('external-record');
    try {
      const result: any = await recordAlreadyPaidOrderRefund(externalOrderId.trim(), {
        amount,
        reason: externalRefundReason.trim(),
        external_reference: externalRefundReceipt.trim(),
        vendor_refund_amount: vendorAmount,
        rider_delivery_refund_amount: riderAmount,
        platform_refund_amount: platformAmount,
        allocation_note: externalAllocationNote.trim() || undefined,
        rider_entitlement_not_earned: externalRiderEntitlementNotEarned,
      });
      toast.success(result?.message || 'Externally paid refund recorded. No further payment was queued.');
      setShowExternalRefundForm(false);
      setExternalOrderId('');
      setExternalRefundAmount('');
      setExternalRefundReceipt('');
      setExternalRefundReason('');
      setExternalVendorAmount('0');
      setExternalRiderAmount('0');
      setExternalAllocationNote('');
      setExternalRiderEntitlementNotEarned(false);
      await loadRefunds();
      await loadSummary();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record externally paid refund');
    } finally {
      setRefundActionId(null);
    }
  };

  const handleMarkRefundPaid = async (refund: Refund) => {
    const ref = window.prompt('Enter the M-PESA receipt / reference you paid with:');
    if (!ref) return;
    setRefundActionId(refund.refund_id);
    try {
      await completeRefund(refund.refund_id, ref);
      toast.success('Refund marked as paid');
      await loadRefunds();
      await loadSummary();
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark refund paid');
    } finally {
      setRefundActionId(null);
    }
  };

  const handleRetryRefund = async (refund: Refund) => {
    setRefundActionId(refund.refund_id);
    try {
      const res: any = await retryRefund(refund.refund_id);
      toast(res?.message || 'Retry requested');
      await loadRefunds();
    } catch (err: any) {
      toast.error(err.message || 'Retry failed');
    } finally {
      setRefundActionId(null);
    }
  };

  const handleRejectRefund = async (refund: Refund) => {
    const reason = window.prompt('Reason for rejecting this refund:');
    if (!reason) return;
    setRefundActionId(refund.refund_id);
    try {
      await rejectRefund(refund.refund_id, reason);
      toast.success('Refund rejected');
      await loadRefunds();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject refund');
    } finally {
      setRefundActionId(null);
    }
  };

  const handleApprovePayout = async (payout: Payout) => {
    setPayoutActionId(payout.payout_id);
    try {
      const res: any = await approvePayout(payout.payout_id);
      toast.success(res?.message || 'Payout approved');
      await loadPayouts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to approve payout');
    } finally {
      setPayoutActionId(null);
    }
  };

  const handleRejectPayout = async (payout: Payout) => {
    const reason = window.prompt('Reason for rejecting this payout:');
    if (!reason) return;
    setPayoutActionId(payout.payout_id);
    try {
      await rejectPayout(payout.payout_id, reason);
      toast.success('Payout rejected');
      await loadPayouts();
    } catch (err: any) {
      toast.error(err.message || 'Failed to reject payout');
    } finally {
      setPayoutActionId(null);
    }
  };


  const handleVoidPayout = async (payout: Payout) => {
    if (payout.status !== 'completed') return;
    const confirmed = window.confirm('Confirm that no money was actually sent for this completed payout. This only voids the accounting record; it does not reverse a transfer.');
    if (!confirmed) return;
    const reason = window.prompt('Reason for voiding this payout (for example: test payout; no external payment made):');
    if (!reason?.trim()) return;
    setPayoutActionId(payout.payout_id);
    try {
      await voidPayout(payout.payout_id, reason.trim());
      toast.success('Payout voided; original record retained for audit');
      await loadPayouts();
      await loadSummary();
    } catch (err: any) {
      toast.error(err.message || 'Failed to void payout');
    } finally {
      setPayoutActionId(null);
    }
  };

  const handleCompletePayout = async (payout: Payout) => {
    const ref = window.prompt('Enter the M-PESA receipt / reference you paid with:');
    if (!ref) return;
    setPayoutActionId(payout.payout_id);
    try {
      await completePayout(payout.payout_id, ref);
      toast.success('Payout marked as paid');
      await loadPayouts();
      await loadSummary();
    } catch (err: any) {
      toast.error(err.message || 'Failed to mark payout paid');
    } finally {
      setPayoutActionId(null);
    }
  };

  const handleRetryPayout = async (payout: Payout) => {
    setPayoutActionId(payout.payout_id);
    try {
      const res: any = await retryPayout(payout.payout_id);
      toast(res?.message || 'Retry requested');
      await loadPayouts();
    } catch (err: any) {
      toast.error(err.message || 'Retry failed');
    } finally {
      setPayoutActionId(null);
    }
  };

  const handleExport = async () => {
    try {
      if (tab === 'ledger' || tab === 'overview') return;
      const type = tab;
      const res = await exportFinanceData(type, { start_date: startDate, end_date: endDate });
      const rows: any[] = res.data || [];
      if (rows.length === 0) { toast('Nothing to export for the selected range', { icon: 'ℹ️' }); return; }
      if (type === 'transactions') {
        downloadCsv('transactions_' + startDate + '_' + endDate + '.csv',
          ['Transaction Ref','Type','Amount','Currency','Status','Gateway','Gateway Transaction ID','Customer','Customer Phone','Order ID','Initiated At','Completed At','Failure Reason'],
          rows.map((t) => [t.transaction_ref,t.transaction_type,t.amount,t.currency,t.status,t.payment_gateway,t.gateway_transaction_id || '',t.user ? t.user.first_name + ' ' + t.user.last_name : '',t.user?.phone_number || '',t.order_id || '',t.initiated_at,t.completed_at || '',t.failure_reason || '']));
      } else if (type === 'refunds') {
        downloadCsv('refunds_' + startDate + '_' + endDate + '.csv', ['Refund ID','Transaction Ref','Amount','Reason','Status','Requested At'],
          rows.map((r) => [r.refund_id,r.transaction?.transaction_ref || '',r.amount,r.reason,r.status,formatDate(r.requested_at)]));
      } else if (type === 'payouts') {
        downloadCsv('payouts_' + startDate + '_' + endDate + '.csv', ['Payout Ref','Entity Type','Entity ID','Amount','Currency','Method','Status','Gateway Reference','Created At','Processed At'],
          rows.map((p) => [p.payout_ref,p.entity_type,p.entity_id,p.amount,'KES',p.method,p.status,p.gateway_reference || '',p.created_at,p.processed_at || '']));
      } else if (type === 'accounts') {
        downloadCsv('finance_accounts_' + new Date().toISOString().slice(0,10) + '.csv', ['Account Type','Account ID','Account Name','Phone','Email','Account Status','Balance (KES)','Pending Balance (KES)','Total Earned (KES)','Total Spent / Paid & Committed (KES)','Balance Basis','Currency','Earned (current)','Paid or Reserved','Can Withdraw','Paid Above Earnings'],
          rows.map((a) => [a.account_type,a.account_id,a.account_name,a.phone_number || '',a.email || '',a.account_status,a.wallet_balance,a.pending_balance,a.total_earned,a.total_spent,a.balance_basis,a.currency,a.current_earned ?? '',a.paid_or_committed ?? '',a.available ?? '',a.overpaid ?? '']));
      } else {
        downloadCsv('customer_wallet_transactions_' + startDate + '_' + endDate + '.csv', ['Wallet Transaction ID','Wallet ID','Customer ID','Customer Name','Phone','Type','Amount (KES)','Previous Balance (KES)','New Balance (KES)','Reference Type','Reference ID','Description','Metadata','Created At','Currency'],
          rows.map((w) => [w.wallet_transaction_id,w.wallet_id,w.user_id,w.customer_name,w.phone_number || '',w.transaction_type,w.amount,w.previous_balance,w.new_balance,w.reference_type,w.reference_id || '',w.description || '',w.metadata || '',w.created_at,w.currency]));
      }
      toast.success('Export downloaded');
    } catch (err: any) { toast.error(err.message || 'Failed to export data'); }
  };

  const tabs: { key: Tab; label: string; icon: JSX.Element }[] = [
    { key: 'transactions', label: 'Transactions', icon: <Receipt className="w-4 h-4" /> },
    { key: 'refunds', label: 'Refunds', icon: <RotateCcw className="w-4 h-4" /> },
    { key: 'payouts', label: 'Payouts', icon: <Wallet className="w-4 h-4" /> },
    { key: 'rider_cash', label: 'Rider cash', icon: <Wallet className="w-4 h-4" /> },
    { key: 'overview', label: 'Wallet overview', icon: <Wallet className="w-4 h-4" /> },
    { key: 'accounts', label: 'Accounts & balances', icon: <Wallet className="w-4 h-4" /> },
    { key: 'wallet_transactions', label: 'Wallet history', icon: <Receipt className="w-4 h-4" /> },
    { key: 'reports', label: 'Finance reports', icon: <FileText className="w-4 h-4" /> },
    { key: 'ledger', label: 'Earnings ledger', icon: <Wallet className="w-4 h-4" /> },
  ];

  const statusBreakdownChart = summary
    ? {
        labels: ['Revenue', 'Refunds', 'Payouts', 'Commission'],
        datasets: [
          {
            label: 'KES',
            data: [summary.totalRevenue, summary.totalRefunds, summary.totalPayouts, summary.totalCommission],
            backgroundColor: ['#22c55e', '#ef4444', '#a855f7', '#3b82f6'],
            borderRadius: 6,
          },
        ],
      }
    : null;

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-gray-50 dark:bg-gray-900">
        <LogoLoader size={140} />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto font-sans bg-gray-50 dark:bg-gray-900 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-200">Transactions & Finance</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Platform-wide payments, refunds, payouts and revenue performance.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(Number(e.target.value))}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 3 months</option>
            <option value={365}>Last 12 months</option>
          </select>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          {tab !== 'reports' && tab !== 'ledger' && tab !== 'overview' && (
            <button
              onClick={handleExport}
              className="flex items-center px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 transition shadow-md"
            >
              <Download className="w-4 h-4 mr-2" />
              Export {tab}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Revenue</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{formatKES(summary?.totalRevenue)}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Completed payments in range</p>
            </div>
            <DollarSign className="h-8 w-8 text-green-500" />
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Net Revenue</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{formatKES(summary?.netRevenue)}</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Revenue − refunds − payouts</p>
            </div>
            <Receipt className="h-8 w-8 text-blue-500" />
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Pending Refunds</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary?.pendingRefunds ?? 0}</p>
              <p className="text-sm text-yellow-600 dark:text-yellow-400 mt-1">Awaiting review</p>
            </div>
            <RotateCcw className="h-8 w-8 text-purple-500" />
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Pending Payouts</p>
              <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{summary?.pendingPayouts ?? 0}</p>
              <p className="text-sm text-yellow-600 dark:text-yellow-400 mt-1">Awaiting approval</p>
            </div>
            <Wallet className="h-8 w-8 text-yellow-500" />
          </div>
        </div>
      </div>

      {statusBreakdownChart && (
        <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 mb-8">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Revenue Breakdown</h3>
          <Bar
            data={statusBreakdownChart}
            options={{
              responsive: true,
              plugins: { legend: { display: false } },
              scales: { y: { beginAtZero: true, ticks: { callback: (v) => `KES ${Number(v).toLocaleString()}` } } },
            }}
          />
        </div>
      )}

      <div className="flex gap-2 mb-4 border-b border-gray-200 dark:border-gray-700 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              tab === t.key
                ? 'border-green-500 text-green-600 dark:text-green-400'
                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && <FinanceReports />}
      {tab === 'ledger' && <EarningsLedger />}
      {tab === 'overview' && <WalletOverview />}

      {tab === 'transactions' && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="p-4 sm:p-6 border-b border-gray-200 dark:border-gray-600 flex flex-col sm:flex-row justify-between gap-4">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">All Transactions</h3>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search ref / gateway ID..."
                  value={txSearch}
                  onChange={(e) => {
                    setTxSearch(e.target.value);
                    setTxPage(1);
                  }}
                  className="pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-green-500 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                />
              </div>
              <select
                value={txType}
                onChange={(e) => {
                  setTxType(e.target.value);
                  setTxPage(1);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="all">All Types</option>
                <option value="payment">Payment</option>
                <option value="refund">Refund</option>
                <option value="payout">Payout</option>
                <option value="fee">Fee</option>
                <option value="commission">Commission</option>
              </select>
              <select
                value={txStatus}
                onChange={(e) => {
                  setTxStatus(e.target.value);
                  setTxPage(1);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="completed">Completed</option>
                <option value="failed">Failed</option>
                <option value="cancelled">Cancelled</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[780px] text-sm text-left text-gray-800 dark:text-gray-200">
              <thead className="bg-gray-100 dark:bg-gray-700 text-xs uppercase text-gray-600 dark:text-gray-400">
                <tr>
                  <th className="px-6 py-3">Reference</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Amount</th>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Gateway</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-10 text-center text-gray-500 dark:text-gray-400">
                      No transactions found for this filter.
                    </td>
                  </tr>
                ) : (
                  transactions.map((t) => (
                    <tr key={t.transaction_id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-6 py-4 font-mono text-xs">{t.transaction_ref}</td>
                      <td className="px-6 py-4 capitalize">{t.transaction_type}</td>
                      <td className="px-6 py-4 font-medium">{formatKES(t.amount)}</td>
                      <td className="px-6 py-4">{t.user ? `${t.user.first_name} ${t.user.last_name}` : '—'}</td>
                      <td className="px-6 py-4 capitalize">{t.payment_gateway}</td>
                      <td className="px-6 py-4">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{formatDate(t.initiated_at)}</td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => setSelectedTx(t)}
                          className="p-1.5 rounded-md hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-500 dark:text-gray-300"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={txPage} totalPages={txTotalPages} onChange={setTxPage} />
        </div>
      )}

      {tab === 'refunds' && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="p-4 sm:p-6 border-b border-gray-200 dark:border-gray-600 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">Refund Requests</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Use the separate reconciliation action only after money has already been sent externally.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => setShowExternalRefundForm((value) => !value)}
                className="px-3 py-2 text-sm font-medium rounded-md bg-indigo-600 text-white hover:bg-indigo-700"
              >
                Record refund already paid
              </button>
            <select
              value={refundStatus}
              onChange={(e) => {
                setRefundStatus(e.target.value);
                setRefundPage(1);
              }}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </select>
            </div>
          </div>
          {showExternalRefundForm && (
            <div className="m-4 sm:m-6 p-4 border border-indigo-200 dark:border-indigo-800 rounded-lg space-y-3">
              <div>
                <h4 className="font-semibold text-gray-800 dark:text-gray-100">Record an externally paid refund</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">This records an existing payment as completed. It does not send M-PESA, credit a wallet, or create another payable refund. Use the exact order ID and payment receipt.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-sm text-gray-700 dark:text-gray-300">
                  Order ID
                  <input value={externalOrderId} onChange={(e) => setExternalOrderId(e.target.value)} inputMode="numeric" placeholder="Numeric order ID"
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300">
                  Amount (KES)
                  <input type="number" min="0.01" step="0.01" value={externalRefundAmount} onChange={(e) => setExternalRefundAmount(e.target.value)} placeholder="0.00"
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300 sm:col-span-2">
                  External payment receipt / reference
                  <input value={externalRefundReceipt} onChange={(e) => setExternalRefundReceipt(e.target.value)} placeholder="Exact M-PESA or bank reference"
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300 sm:col-span-2">
                  Reason
                  <textarea rows={2} value={externalRefundReason} onChange={(e) => setExternalRefundReason(e.target.value)} placeholder="Why was this refund sent?"
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300">
                  Vendor product component (KES)
                  <input type="number" min="0" step="0.01" value={externalVendorAmount} onChange={(e) => setExternalVendorAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300">
                  Rider delivery component (KES)
                  <input type="number" min="0" step="0.01" value={externalRiderAmount} onChange={(e) => setExternalRiderAmount(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                <label className="block text-sm text-gray-700 dark:text-gray-300 sm:col-span-2">
                  Allocation reason (required for vendor/rider components)
                  <textarea rows={2} value={externalAllocationNote} onChange={(e) => setExternalAllocationNote(e.target.value)} placeholder="Explain any vendor or rider earnings reversal"
                    className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </label>
                {Number(externalRiderAmount) > 0 && (
                  <label className="sm:col-span-2 flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                    <input type="checkbox" checked={externalRiderEntitlementNotEarned} onChange={(e) => setExternalRiderEntitlementNotEarned(e.target.checked)} className="mt-1" />
                    <span>I confirm the rider did not earn this delivery entitlement.</span>
                  </label>
                )}
              </div>
              <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                AquaGas goodwill remainder: {formatKES(Math.round((Number(externalRefundAmount || 0) - Number(externalVendorAmount || 0) - Number(externalRiderAmount || 0)) * 100) / 100)}
              </p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowExternalRefundForm(false)} disabled={refundActionId === 'external-record'}
                  className="px-3 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200">Cancel</button>
                <button onClick={handleRecordExternalRefund} disabled={refundActionId === 'external-record'}
                  className="px-3 py-2 text-sm rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">
                  {refundActionId === 'external-record' ? 'Recording…' : 'Record as already paid'}
                </button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="min-w-[780px] text-sm text-left text-gray-800 dark:text-gray-200">
              <thead className="bg-gray-100 dark:bg-gray-700 text-xs uppercase text-gray-600 dark:text-gray-400">
                <tr>
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Order</th>
                  <th className="px-6 py-3">Amount</th>
                  <th className="px-6 py-3">Reason</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Requested</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {refunds.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-gray-500 dark:text-gray-400">
                      No refund requests found.
                    </td>
                  </tr>
                ) : (
                  refunds.map((r) => (
                    <tr key={r.refund_id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-6 py-4">{r.user ? `${r.user.first_name} ${r.user.last_name}` : '—'}</td>
                      <td className="px-6 py-4">{r.order?.order_number || '—'}</td>
                      <td className="px-6 py-4 font-medium">{formatKES(r.amount)}</td>
                      <td className="px-6 py-4 max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={r.status} />
                        {r.destination && r.status !== 'pending' && (
                          <span className="block text-xs text-gray-500 mt-1">
                            {r.destination === 'mpesa' ? `M-PESA ${r.phone_number || ''}` : 'Wallet'}
                          </span>
                        )}
                        {r.gateway_reference && <span className="block text-xs font-mono text-gray-500">{r.gateway_reference}</span>}
                        {r.failure_reason && <span className="block text-xs text-red-600 max-w-[200px]">{r.failure_reason}</span>}
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{formatDate(r.requested_at)}</td>
                      <td className="px-6 py-4 text-right">
                        {r.status === 'pending' ? (
                          <div className="flex justify-end gap-2">
                            <button
                              disabled={refundActionId === r.refund_id}
                              onClick={() => handleApproveRefund(r)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-green-500 text-white hover:bg-green-600 disabled:opacity-50"
                            >
                              Approve
                            </button>
                            <button
                              disabled={refundActionId === r.refund_id}
                              onClick={() => handleRejectRefund(r)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-red-500 text-white hover:bg-red-600 disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : r.destination === 'mpesa' && ['approved', 'processing', 'failed'].includes(r.status) ? (
                          <div className="flex justify-end gap-2">
                            {['approved', 'failed'].includes(r.status) && (
                              <button
                                disabled={refundActionId === r.refund_id}
                                onClick={() => handleRetryRefund(r)}
                                className="px-3 py-1.5 text-xs font-medium rounded-md bg-gray-500 text-white hover:bg-gray-600 disabled:opacity-50"
                              >
                                Retry send
                              </button>
                            )}
                            <button
                              disabled={refundActionId === r.refund_id}
                              onClick={() => handleMarkRefundPaid(r)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50"
                            >
                              Mark paid
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">{formatDate(r.processed_at)}</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={refundPage} totalPages={refundTotalPages} onChange={setRefundPage} />
        </div>
      )}

      {tab === 'rider_cash' && <RiderCashTab />}

{(tab === 'accounts' || tab === 'wallet_transactions') && (
  <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 p-6">
    <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">{tab === 'accounts' ? 'All customer, vendor and rider accounts' : 'Customer wallet transaction history'}</h3>
    <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">{tab === 'accounts' ? 'Customer balances are live wallet records. Vendor and rider figures use the same calculation as their own withdrawal requests.' : 'Wallet credits, debits, refunds, holds and releases for the selected period.'}</p>
    <button onClick={handleExport} className="inline-flex items-center px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"><Download className="w-4 h-4 mr-2" />Download {tab === 'accounts' ? 'all accounts & balances' : 'wallet transactions'} CSV</button>
  </div>
)}

      {tab === 'accounts' && <div className="mt-4"><AccountBalances /></div>}
      {tab === 'wallet_transactions' && <div className="mt-4"><WalletHistory startDate={startDate} endDate={endDate} /></div>}

      {tab === 'payouts' && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600">
          <div className="p-6 border-b border-gray-200 dark:border-gray-600 flex flex-col sm:flex-row justify-between gap-4">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">Vendor & Rider Payouts</h3>
            <div className="flex flex-col sm:flex-row gap-3">
              <select
                value={payoutEntityType}
                onChange={(e) => {
                  setPayoutEntityType(e.target.value);
                  setPayoutPage(1);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="all">Vendors & Riders</option>
                <option value="vendor">Vendors</option>
                <option value="rider">Riders</option>
              </select>
              <select
                value={payoutStatus}
                onChange={(e) => {
                  setPayoutStatus(e.target.value);
                  setPayoutPage(1);
                }}
                className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="processing">Processing</option>
                <option value="completed">Completed</option>
                <option value="voided">Voided</option>
                <option value="rejected">Rejected</option>
                <option value="failed">Failed</option>
              </select>
              <button
                onClick={() => setShowCreatePayout(true)}
                className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 text-sm font-medium"
              >
                New Payout
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-[780px] text-sm text-left text-gray-800 dark:text-gray-200">
              <thead className="bg-gray-100 dark:bg-gray-700 text-xs uppercase text-gray-600 dark:text-gray-400">
                <tr>
                  <th className="px-6 py-3">Reference</th>
                  <th className="px-6 py-3">Recipient</th>
                  <th className="px-6 py-3">Amount</th>
                  <th className="px-6 py-3">Method</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">Created</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-gray-500 dark:text-gray-400">
                      No payouts found.
                    </td>
                  </tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.payout_id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-6 py-4 font-mono text-xs">{p.payout_ref}</td>
                      <td className="px-6 py-4">
                        <span className="capitalize text-xs text-gray-500 dark:text-gray-400 block">{p.entity_type}</span>
                        {p.entity_name || `#${p.entity_id}`}
                      </td>
                      <td className="px-6 py-4 font-medium">{formatKES(p.amount)}</td>
                      <td className="px-6 py-4">
                        <span className="capitalize">{p.method.replace('_', ' ')}</span>
                        {p.method === 'bank_transfer' && p.description?.includes('Bank:') && (
                          <span className="block text-xs text-gray-500 max-w-[220px]">
                            {p.description.slice(p.description.indexOf('Bank:'))}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={p.status} />
                        {p.phone_number && <span className="block text-xs text-gray-500">{p.phone_number}</span>}
                        {p.gateway_reference && <span className="block text-xs font-mono text-gray-500">{p.gateway_reference}</span>}
                        {p.failure_reason && <span className="block text-xs text-red-600 max-w-[200px]">{p.failure_reason}</span>}
                      </td>
                      <td className="px-6 py-4 text-gray-500 dark:text-gray-400">{formatDate(p.created_at)}</td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex justify-end gap-2">
                          {p.status === 'pending' && (
                            <>
                              <button
                                disabled={payoutActionId === p.payout_id}
                                onClick={() => handleApprovePayout(p)}
                                className="px-3 py-1.5 text-xs font-medium rounded-md bg-green-500 text-white hover:bg-green-600 disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                disabled={payoutActionId === p.payout_id}
                                onClick={() => handleRejectPayout(p)}
                                className="px-3 py-1.5 text-xs font-medium rounded-md bg-red-500 text-white hover:bg-red-600 disabled:opacity-50"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {p.status === 'completed' && (
                            <button
                              disabled={payoutActionId === p.payout_id}
                              onClick={() => handleVoidPayout(p)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md border border-amber-300 text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                            >
                              Void test record
                            </button>
                          )}
                          {(p.status === 'approved' || p.status === 'failed') && (
                            <button
                              disabled={payoutActionId === p.payout_id}
                              onClick={() => handleRetryPayout(p)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-gray-500 text-white hover:bg-gray-600 disabled:opacity-50"
                            >
                              Retry send
                            </button>
                          )}
                          {['approved', 'processing', 'failed'].includes(p.status) && (
                            <button
                              disabled={payoutActionId === p.payout_id}
                              onClick={() => handleCompletePayout(p)}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-orange-500 text-white hover:bg-orange-600 disabled:opacity-50"
                            >
                              Mark paid
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination page={payoutPage} totalPages={payoutTotalPages} onChange={setPayoutPage} />
        </div>
      )}

      {approvingRefund && (
        <div className="fixed inset-0 bg-black/50 flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto" onClick={() => setApprovingRefund(null)}>
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-100">
              Approve refund of {formatKES(approvingRefund.amount)}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {approvingRefund.user ? `${approvingRefund.user.first_name} ${approvingRefund.user.last_name}` : 'Customer'}
              {approvingRefund.order?.order_number ? ` · ${approvingRefund.order.order_number}` : ''}
            </p>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                <input type="radio" checked={approveDest === 'mpesa'} onChange={() => setApproveDest('mpesa')} />
                Send back to M-PESA
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200">
                <input type="radio" checked={approveDest === 'wallet'} onChange={() => setApproveDest('wallet')} />
                Credit AquaGas wallet (customer spends it on orders)
              </label>
            </div>
            {approveDest === 'mpesa' && (
              <input
                value={approvePhone}
                onChange={(e) => setApprovePhone(e.target.value)}
                placeholder="M-PESA number e.g. 0712345678"
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              />
            )}
            <div className="border-t border-gray-200 dark:border-gray-700 pt-4 space-y-3">
              <div>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">Refund allocation (KES)</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Only allocate amounts to a vendor or rider when their earning is actually being reversed. The remaining amount is absorbed by AquaGas as goodwill.</p>
              </div>
              <label className="block text-sm text-gray-700 dark:text-gray-300">
                Vendor product component
                <input type="number" min="0" max={Number(approvingRefund.amount)} step="0.01" value={vendorRefundAmount}
                  onChange={(e) => setVendorRefundAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </label>
              <label className="block text-sm text-gray-700 dark:text-gray-300">
                Rider delivery component
                <input type="number" min="0" max={Number(approvingRefund.amount)} step="0.01" value={riderDeliveryRefundAmount}
                  onChange={(e) => setRiderDeliveryRefundAmount(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </label>
              {Number(riderDeliveryRefundAmount) > 0 && (
                <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={riderEntitlementNotEarned} onChange={(e) => setRiderEntitlementNotEarned(e.target.checked)} className="mt-1" />
                  <span>I confirm the rider did not earn this delivery entitlement. This is required before any rider earnings reversal.</span>
                </label>
              )}
              <label className="block text-sm text-gray-700 dark:text-gray-300">
                Reason for vendor/rider allocation
                <textarea rows={2} value={refundAllocationNote} onChange={(e) => setRefundAllocationNote(e.target.value)}
                  placeholder="Explain why the vendor or rider earning is being reversed"
                  className="mt-1 w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </label>
              <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                AquaGas goodwill: {formatKES(Math.round((Number(approvingRefund.amount) - Number(vendorRefundAmount || 0) - Number(riderDeliveryRefundAmount || 0)) * 100) / 100)}
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setApprovingRefund(null)} className="px-4 py-2 text-sm rounded-md border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200">
                Cancel
              </button>
              <button
                disabled={refundActionId === approvingRefund.refund_id}
                onClick={confirmApproveRefund}
                className="px-4 py-2 text-sm rounded-md bg-green-500 text-white hover:bg-green-600 disabled:opacity-50"
              >
                Approve refund
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedTx && (
        <div className="fixed inset-0 bg-black/50 flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto" onClick={() => setSelectedTx(null)}>
          <div
            className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start mb-4">
              <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">Transaction Details</h3>
              <button onClick={() => setSelectedTx(null)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
                <X className="w-5 h-5" />
              </button>
            </div>
            <dl className="space-y-3 text-sm">
              {[
                ['Reference', selectedTx.transaction_ref],
                ['Type', selectedTx.transaction_type],
                ['Amount', formatKES(selectedTx.amount)],
                ['Gateway', selectedTx.payment_gateway],
                ['Gateway Transaction ID', selectedTx.gateway_transaction_id || '—'],
                ['Status', selectedTx.status],
                ['Customer', selectedTx.user ? `${selectedTx.user.first_name} ${selectedTx.user.last_name} (${selectedTx.user.phone_number})` : '—'],
                ['Order', selectedTx.order?.order_number || '—'],
                ['Initiated', formatDate(selectedTx.initiated_at)],
                ['Completed', formatDate(selectedTx.completed_at)],
                ['Failure Reason', selectedTx.failure_reason || '—'],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="text-gray-900 dark:text-gray-100 font-medium text-right break-all">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}

      {showCreatePayout && (
        <CreatePayoutModal
          onClose={() => setShowCreatePayout(false)}
          onCreated={() => {
            setShowCreatePayout(false);
            loadPayouts();
          }}
        />
      )}
    </div>
  );
};

const CreatePayoutModal: React.FC<{ onClose: () => void; onCreated: () => void }> = ({ onClose, onCreated }) => {
  const [entityType, setEntityType] = useState<'vendor' | 'rider'>('vendor');
  const [entityId, setEntityId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'mpesa' | 'bank_transfer'>('mpesa');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entityId || !amount || Number(amount) <= 0) {
      toast.error('Please enter a valid recipient ID and amount');
      return;
    }
    setSubmitting(true);
    try {
      await createPayout({
        entity_type: entityType,
        entity_id: entityId,
        amount: Number(amount),
        method,
        description: description || undefined,
      });
      toast.success('Payout created');
      onCreated();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create payout');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-start sm:items-center justify-center z-50 p-3 sm:p-4 overflow-y-auto" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl max-w-md w-full max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-start mb-4">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">New Payout</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Recipient Type</label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as 'vendor' | 'rider')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="vendor">Vendor</option>
              <option value="rider">Rider</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              {entityType === 'vendor' ? 'Vendor ID' : 'Rider ID'}
            </label>
            <input
              type="text"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
              placeholder="e.g. 14"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Amount (KES)</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Method</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as 'mpesa' | 'bank_transfer')}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            >
              <option value="mpesa">M-Pesa</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description (optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 bg-green-500 text-white rounded-md hover:bg-green-600 disabled:opacity-50"
          >
            {submitting ? 'Creating…' : 'Create Payout'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default Finance;
