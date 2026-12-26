// src/services/financeService.ts
import api from './api';
import type { ApiResponse, WalletTransaction } from '../types';

// ============================================
// NOTE ON ENDPOINTS
// ============================================
// Admin-facing, platform-wide finance data lives under /v1/admin/finance/*
// (adminFinanceController.js). This is intentionally separate from
// /v1/payments/*, which stays scoped to "my own" data for the logged-in
// consumer (a regular user's own transactions/refunds), and from
// /v1/payments/mpesa/* + /v1/payments/wallet/*, which remain
// consumer-initiated payment flows used during checkout.
// ============================================

// ============================================
// TRANSACTIONS
// ============================================

export interface Transaction {
  transaction_id: string;
  transaction_ref: string;
  order_id?: string;
  user_id?: string;
  transaction_type: 'payment' | 'refund' | 'payout' | 'fee' | 'commission' | 'topup';
  amount: number;
  currency: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'refunded';
  payment_gateway: 'mpesa' | 'pesapal' | 'flutterwave' | 'stripe' | 'manual';
  gateway_transaction_id?: string;
  gateway_fee?: number;
  initiated_at: string;
  completed_at?: string;
  failed_at?: string;
  failure_reason?: string;
  user?: { user_id: string; first_name: string; last_name: string; phone_number: string; email: string };
  order?: { order_id: string; order_number: string; order_status: string; vendor_name?: string };
}

export async function getTransactions(
  page: number = 1,
  limit: number = 20,
  filters?: {
    status?: string;
    type?: string;
    gateway?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
  }
): Promise<ApiResponse<Transaction[]>> {
  try {
    const params: any = { page, limit, ...filters };
    const res = await api.get('/v1/admin/finance/transactions', { params });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch transactions');
  }
}

export async function getTransactionById(transactionId: string): Promise<ApiResponse<Transaction>> {
  try {
    const res = await api.get(`/v1/admin/finance/transactions/${transactionId}`);
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch transaction details');
  }
}


// ============================================
// PESAPAL ORDER RECONCILIATION
// System-recorded orders and gateway payment rows; not a live merchant balance.
// ============================================
export async function getPesapalReconciliation(filters?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}): Promise<any> {
  try {
    const res = await api.get('/v1/admin/finance/pesapal-reconciliation', { params: filters });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch Pesapal reconciliation');
  }
}


export async function getLoyaltyTransactions(filters?: {
  page?: number;
  limit?: number;
  type?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}): Promise<any> {
  try {
    const res = await api.get('/v1/admin/finance/loyalty-transactions', { params: filters });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch loyalty points history');
  }
}

// ============================================
// REFUNDS
// ============================================

export interface Refund {
  refund_id: string;
  transaction_id: string;
  order_id?: string;
  user_id?: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'processing' | 'completed' | 'failed';
  destination?: 'wallet' | 'mpesa';
  phone_number?: string;
  gateway_reference?: string;
  failure_reason?: string;
  admin_note?: string;
  processed_by?: string;
  requested_at: string;
  processed_at?: string;
  transaction?: { transaction_id: string; transaction_ref: string; amount: number; payment_gateway: string };
  user?: { user_id: string; first_name: string; last_name: string; phone_number: string };
  order?: { order_id: string; order_number: string };
  vendor_refund_amount?: number | string | null;
  rider_delivery_refund_amount?: number | string | null;
  platform_refund_amount?: number | string | null;
  allocation_note?: string | null;
  rider_entitlement_not_earned?: boolean;
}

export async function getRefunds(
  page: number = 1,
  limit: number = 20,
  filters?: {
    status?: string;
    search?: string;
    start_date?: string;
    end_date?: string;
  }
): Promise<ApiResponse<Refund[]>> {
  try {
    const params: any = { page, limit, ...filters };
    const res = await api.get('/v1/admin/finance/refunds', { params });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch refunds');
  }
}

export async function approveRefund(
  refundId: string,
  opts: { admin_note?: string; destination?: 'wallet' | 'mpesa'; phone_number?: string; vendor_refund_amount?: number; rider_delivery_refund_amount?: number; platform_refund_amount?: number; allocation_note?: string; rider_entitlement_not_earned?: boolean } = {}
): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/refunds/${refundId}`, { status: 'approved', ...opts });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to approve refund');
  }
}

export async function completeRefund(refundId: string, gateway_reference: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/refunds/${refundId}`, { status: 'completed', gateway_reference });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to mark refund paid');
  }
}

export async function recordAlreadyPaidOrderRefund(
  orderId: string,
  data: {
    amount: number;
    reason: string;
    external_reference: string;
    vendor_refund_amount: number;
    rider_delivery_refund_amount: number;
    platform_refund_amount: number;
    allocation_note?: string;
    rider_entitlement_not_earned?: boolean;
  }
): Promise<ApiResponse> {
  try {
    const res = await api.post(`/v1/admin/orders/${orderId}/refund`, {
      already_paid: true,
      ...data,
    });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to record externally paid refund');
  }
}


export async function retryRefund(refundId: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/refunds/${refundId}`, { status: 'retry' });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to retry refund');
  }
}

export async function rejectRefund(refundId: string, admin_note: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/refunds/${refundId}`, {
      status: 'rejected',
      admin_note,
    });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to reject refund');
  }
}

export async function processRefund(
  refundId: string,
  data: { status: 'approved' | 'rejected'; admin_note?: string }
): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/refunds/${refundId}`, data);
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to process refund');
  }
}

// ============================================
// PAYOUTS
// ============================================

export interface Payout {
  payout_id: string;
  payout_ref: string;
  entity_type: 'vendor' | 'rider';
  entity_id: string;
  entity_name?: string;
  amount: number;
  method: 'bank_transfer' | 'mpesa';
  status: 'pending' | 'approved' | 'rejected' | 'processing' | 'completed' | 'failed' | 'voided';
  description?: string;
  rejection_reason?: string;
  phone_number?: string;
  gateway_reference?: string;
  failure_reason?: string;
  approved_by?: string;
  approved_at?: string;
  processed_at?: string;
  voided_by?: string;
  voided_at?: string;
  void_reason?: string;
  created_at: string;
}

export async function getPayouts(
  page: number = 1,
  limit: number = 20,
  filters?: {
    entity_type?: 'vendor' | 'rider';
    status?: string;
    start_date?: string;
    end_date?: string;
  }
): Promise<ApiResponse<Payout[]>> {
  try {
    const params: any = { page, limit, ...filters };
    const res = await api.get('/v1/admin/finance/payouts', { params });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch payouts');
  }
}

export async function createPayout(data: {
  entity_type: 'vendor' | 'rider';
  entity_id: string;
  amount: number;
  method: 'bank_transfer' | 'mpesa';
  description?: string;
}): Promise<ApiResponse> {
  try {
    const res = await api.post('/v1/admin/finance/payouts', data);
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to create payout');
  }
}

export async function approvePayout(payoutId: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/payouts/${payoutId}`, { status: 'approved' });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to approve payout');
  }
}

export async function rejectPayout(payoutId: string, rejection_reason: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/payouts/${payoutId}`, {
      status: 'rejected',
      rejection_reason,
    });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to reject payout');
  }
}

export async function completePayout(payoutId: string, gateway_reference: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/payouts/${payoutId}`, { status: 'completed', gateway_reference });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to mark payout paid');
  }
}

export async function voidPayout(payoutId: string, reason: string): Promise<ApiResponse> {
  try {
    const res = await api.post(`/v1/admin/finance/payouts/${payoutId}/void`, {
      reason,
      confirm_no_external_payment: true,
    });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to void payout');
  }
}

export async function retryPayout(payoutId: string): Promise<ApiResponse> {
  try {
    const res = await api.put(`/v1/admin/finance/payouts/${payoutId}`, { status: 'retry' });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to retry payout');
  }
}

// ============================================
// REVENUE & ANALYTICS
// ============================================

export async function getRevenueByVendor(startDate?: string, endDate?: string): Promise<ApiResponse> {
  try {
    const params: any = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    const res = await api.get('/v1/admin/finance/revenue-by-vendor', { params });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch vendor revenue');
  }
}

export async function getFinancialSummary(filters?: { start_date?: string; end_date?: string }): Promise<ApiResponse> {
  try {
    const res = await api.get('/v1/admin/finance/summary', { params: filters });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch financial summary');
  }
}

// ============================================
// M-PESA
// ============================================

export async function getMpesaTransactions(
  page: number = 1,
  limit: number = 20,
  filters?: { start_date?: string; end_date?: string }
): Promise<ApiResponse> {
  try {
    const res = await api.get('/v1/admin/finance/mpesa-transactions', { params: { page, limit, ...filters } });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch M-Pesa transactions');
  }
}

// ============================================
// EXPORT
// Backend returns JSON rows (capped at 5000); CSV is generated client-side
// to match how the rest of the admin dashboard already exports data.
// ============================================

export async function exportFinanceData(
  type: 'transactions' | 'refunds' | 'payouts' | 'accounts' | 'wallet_transactions',
  filters?: { start_date?: string; end_date?: string }
): Promise<ApiResponse> {
  try {
    const endpoint = type === 'accounts' ? '/v1/admin/finance/export/accounts'
      : type === 'wallet_transactions' ? '/v1/admin/finance/export/wallet-transactions'
      : '/v1/admin/finance/export';
    const res = await api.get(endpoint, { params: { type, ...filters } });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to export finance data');
  }
}


export interface FinanceAccount {
  account_id: string;
  code: string;
  name: string;
  account_type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  normal_balance: 'debit' | 'credit';
  currency: string;
  is_active: boolean;
  description?: string;
}

export interface FinanceJournalLine {
  line_id: string;
  account_id: string;
  debit: number | string;
  credit: number | string;
  currency: string;
  account?: FinanceAccount;
}

export interface FinanceJournalEntry {
  entry_id: string;
  entry_date: string;
  description: string;
  source_type: string;
  source_id?: string | null;
  idempotency_key: string;
  currency: string;
  total_debit: number | string;
  total_credit: number | string;
  status: 'posted';
  lines: FinanceJournalLine[];
}

export async function getFinanceAccounts(): Promise<ApiResponse<FinanceAccount[]>> {
  try {
    const res = await api.get('/v1/admin/finance/accounts');
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch chart of accounts');
  }
}

export async function createFinanceAccount(data: {
  code: string;
  name: string;
  account_type: FinanceAccount['account_type'];
  normal_balance: FinanceAccount['normal_balance'];
  currency?: string;
  description?: string;
}): Promise<ApiResponse<FinanceAccount>> {
  try {
    const res = await api.post('/v1/admin/finance/accounts', data);
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to create finance account');
  }
}

export async function getFinanceJournals(filters?: {
  page?: number;
  limit?: number;
  start_date?: string;
  end_date?: string;
}): Promise<ApiResponse<FinanceJournalEntry[]>> {
  try {
    const res = await api.get('/v1/admin/finance/journals', { params: filters });
    return res.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch journal entries');
  }
}

// ============================================
// NOT YET IMPLEMENTED ON THE BACKEND
// ============================================
// These previously pointed at routes that never existed
// (/v1/payments/wallets/:entityType/:entityId/*, /v1/payments/commissions,
// blob-based report export). Rather than silently fail at runtime, they
// now throw clearly so any remaining call sites surface during testing.
// Wire these up to adminFinanceController.js (or a dedicated wallet
// controller) when vendor/rider wallet management is actually built.
// ============================================

export async function getWalletBalance(_entityType: string, _entityId: string): Promise<ApiResponse> {
  throw new Error('Admin wallet lookup by entity is not yet implemented on the backend');
}

export async function getWalletTransactions(
  _entityType: string,
  _entityId: string,
  _page = 1,
  _limit = 20
): Promise<ApiResponse<WalletTransaction[]>> {
  throw new Error('Admin wallet transaction lookup by entity is not yet implemented on the backend');
}

export default {
  getTransactions,
  getTransactionById,
  getRefunds,
  approveRefund,
  completeRefund,
  retryRefund,
  rejectRefund,
  processRefund,
  getPayouts,
  createPayout,
  approvePayout,
  rejectPayout,
  completePayout,
  retryPayout,
  getRevenueByVendor,
  getFinancialSummary,
  getMpesaTransactions,
  exportFinanceData,
  getWalletBalance,
  getWalletTransactions,
};

// ============================================
// EARNINGS LEDGER
// ============================================

async function ledgerRequest<T>(run: () => Promise<{ data: { data: T } }>, fallback: string): Promise<T> {
  try {
    return (await run()).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || fallback);
  }
}

export interface LedgerReconciliationSide {
  legacy_earned: number;
  ledger_net: number;
  diagnostic_difference: number;
  qualifying_orders_missing_ledger?: number;
  qualifying_parcels_missing_ledger?: number;
  quest_bonuses_missing_ledger?: number;
  legacy_unreconciled?: Record<string, number>;
}

export interface LedgerBalance {
  entity_type: 'vendor' | 'rider';
  entity_id: number;
  earned: number;
  reversed: number;
  adjusted: number;
  net: number;
  paid: number;
  committed: number;
  outstanding: number;
}

export interface BackfillResult {
  applied: boolean;
  parcels: number;
  orders: number;
  failed: { kind: string; id: number; error: string }[];
  vendor_orders_without_saved_rate: number;
  more_to_do: boolean;
}

export const getLedgerReconciliation = () =>
  ledgerRequest<{ vendors: LedgerReconciliationSide; riders: LedgerReconciliationSide }>(
    () => api.get('/v1/admin/finance/earnings-ledger/reconciliation'), 'Failed to load reconciliation');

export const getLedgerBalances = () =>
  ledgerRequest<{ balances: LedgerBalance[] }>(
    () => api.get('/v1/admin/finance/earnings-ledger/balances'), 'Failed to load balances');

export const backfillLedger = (apply: boolean) =>
  ledgerRequest<BackfillResult>(
    () => api.post('/v1/admin/finance/earnings-ledger/backfill', { apply }, { timeout: 120000 }), 'Backfill failed');

export async function createLedgerAdjustment(body: {
  entity_type: 'vendor' | 'rider'; entity_id: string; amount: number;
  reason: string; reference: string; kind: 'adjustment' | 'opening_balance';
}): Promise<{ created: boolean }> {
  try {
    return (await api.post('/v1/admin/finance/earnings-ledger/adjustments', body)).data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to record the adjustment');
  }
}

export async function downloadFinanceExceptions(): Promise<Blob> {
  try {
    const res = await api.get('/v1/admin/finance/exceptions', { params: { format: 'csv' }, responseType: 'blob' });
    return res.data;
  } catch {
    throw new Error('Failed to download the exceptions list');
  }
}

// ============================================
// PROVIDER BALANCES AND COMBINED ACTIVITY
// ============================================

export interface ProviderBalance {
  provider: 'sasapay' | 'pesapal';
  available: boolean;
  reason?: string;
  accounts: { label: string; balance: number }[];
  checked_at?: string;
  environment?: string;
}

export interface ActivityRow {
  pesapal_code?: string | null;
  source: 'payment' | 'refund' | 'payout' | 'wallet';
  record_id: number;
  happened_at: string;
  type: string;
  direction: 'in' | 'out';
  amount: number | string;
  status: string;
  channel: string | null;
  reference: string | null;
  account_type: string;
  account_name: string | null;
  order_id: number | null;
}

export async function getProviderBalances(): Promise<ProviderBalance[]> {
  try {
    return (await api.get('/v1/admin/finance/provider-balances', { timeout: 30000 })).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to load provider balances');
  }
}

export async function getWalletActivity(params: { page: number; limit: number; channel?: string }):
  Promise<{ data: ActivityRow[]; pagination: { page: number; total: number; totalPages: number } }> {
  try {
    return (await api.get('/v1/admin/finance/activity', { params })).data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to load transaction history');
  }
}

export async function fetchPesapalReferences(before?: number):
  Promise<{ checked: number; updated: number; without_code: number; failed: number; next_before: number | null }> {
  try {
    return (await api.post('/v1/admin/finance/pesapal-reconciliation/fetch-references', { before }, { timeout: 120000 })).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to fetch Pesapal codes');
  }
}

export async function getProviderStatement(): Promise<{ data: any[]; totals: Record<string, any> }> {
  try {
    return (await api.get('/v1/admin/finance/provider-statement')).data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to load the Pesapal statement');
  }
}

export async function confirmPesapalPayment(recordId: number): Promise<{ order_id: number; order_payment_status: string }> {
  try {
    return (await api.post(`/v1/admin/finance/provider-statement/${recordId}/confirm`, {}, { timeout: 60000 })).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to confirm the payment');
  }
}

export async function getOrderPaymentCodes(orderId: string): Promise<string[]> {
  return (await api.get(`/v1/admin/orders/${orderId}/payment-codes`)).data.data;
}

export interface PesapalCollected {
  payments: number; amount: number; topups: number; net: number;
  estimated: { payments: number; amount: number; fees: number };
}

export async function getPesapalCollected(): Promise<PesapalCollected> {
  try {
    return (await api.get('/v1/admin/finance/pesapal-collected')).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to load Pesapal collections');
  }
}

export async function importProviderStatement(lines: unknown[]): Promise<{ added: number; already_imported: number }> {
  try {
    return (await api.post('/v1/admin/finance/provider-statement', { provider: 'pesapal', lines }, { timeout: 120000 })).data.data;
  } catch (error: any) {
    throw new Error(error?.response?.data?.error || 'Failed to import the statement');
  }
}
