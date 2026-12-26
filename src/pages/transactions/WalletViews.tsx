import React, { useEffect, useMemo, useState } from 'react';
import { exportFinanceData } from '../../services/financeService';

const money = (v: unknown) => `KES ${Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = 'bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 p-4 mb-4 text-gray-800 dark:text-gray-200';
const field = 'px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900';
const PAGE = 50;

const useRows = (type: 'accounts' | 'wallet_transactions', start?: string, end?: string) => {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    exportFinanceData(type, { start_date: start, end_date: end })
      .then((res) => { if (current) setRows((res.data as any[]) || []); })
      .catch((err) => { if (current) { setRows([]); setError(err.message); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [type, start, end]);
  return { rows, loading, error };
};

const matches = (search: string, ...values: unknown[]) =>
  !search.trim() || values.some((v) => String(v ?? '').toLowerCase().includes(search.trim().toLowerCase()));

const Table: React.FC<{ head: string[]; rows: React.ReactNode[][]; loading: boolean; error: string }> = ({ head, rows, loading, error }) => {
  const [shown, setShown] = useState(PAGE);
  if (loading) return <p className="text-sm">Loading…</p>;
  if (error) return <p className="text-sm text-red-600">{error}</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm whitespace-nowrap">
          <thead><tr className="text-left">{head.map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
          <tbody>
            {rows.slice(0, shown).map((cells, i) => (
              <tr key={i} className="border-t border-gray-200 dark:border-gray-700">
                {cells.map((cell, j) => <td key={j} className="py-2 pr-4">{cell}</td>)}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={head.length} className="py-3">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <button onClick={() => setShown(shown + PAGE)} className={`${field} mt-3 text-sm`}>Show more ({rows.length - shown} left)</button>
      )}
    </>
  );
};

export const AccountBalances: React.FC = () => {
  const { rows, loading, error } = useRows('accounts');
  const [type, setType] = useState<'customer' | 'vendor' | 'rider'>('customer');
  const [search, setSearch] = useState('');
  const total = (accountType: string, key: string) =>
    rows.filter((a) => a.account_type === accountType).reduce((sum, a) => sum + Number(a[key] || 0), 0);
  const visible = useMemo(
    () => rows.filter((a) => a.account_type === type && matches(search, a.account_name, a.account_id, a.phone_number, a.email)),
    [rows, type, search]);
  const customer = type === 'customer';

  return (
    <div className={card}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
        {[
          ['Customer wallet balances', total('customer', 'wallet_balance')],
          ['Vendors can withdraw', total('vendor', 'available')],
          ['Riders can withdraw', total('rider', 'available')],
          ['Paid above earnings', total('vendor', 'overpaid') + total('rider', 'overpaid')],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-md border border-gray-200 dark:border-gray-700 p-3">
            <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
            <p className="text-lg font-semibold">{loading || error ? '—' : money(value)}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-3 text-sm">
        <select className={field} value={type} onChange={(e) => setType(e.target.value as typeof type)}>
          <option value="customer">Customers</option>
          <option value="vendor">Vendors</option>
          <option value="rider">Riders</option>
        </select>
        <input className={field} placeholder="Search name, ID or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <Table
        key={`${type}-${search}`}
        loading={loading}
        error={error}
        head={customer ? ['ID', 'Name', 'Phone', 'Balance', 'Pending', 'Total spent'] : ['ID', 'Name', 'Earned', 'Paid or reserved', 'Can withdraw', 'Paid above earnings']}
        rows={visible.map((a) => customer
          ? [a.account_id, a.account_name, a.phone_number || '—', money(a.wallet_balance), money(a.pending_balance), money(a.total_spent)]
          : [a.account_id, a.account_name, money(a.current_earned), money(a.paid_or_committed), money(a.available),
            Number(a.overpaid) > 0 ? <span className="text-red-600 font-semibold">{money(a.overpaid)}</span> : '—'])}
      />
    </div>
  );
};

export const WalletHistory: React.FC<{ startDate: string; endDate: string }> = ({ startDate, endDate }) => {
  const { rows, loading, error } = useRows('wallet_transactions', startDate, endDate);
  const [search, setSearch] = useState('');
  const visible = rows.filter((w) => matches(search, w.customer_name, w.user_id, w.phone_number, w.transaction_type, w.reference_id, w.description));

  return (
    <div className={card}>
      <input className={`${field} mb-3 text-sm`} placeholder="Search customer, type or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
      <Table
        key={`${startDate}-${endDate}-${search}`}
        loading={loading}
        error={error}
        head={['Date', 'Customer', 'Type', 'Amount', 'Balance before', 'Balance after', 'Reference', 'Description']}
        rows={visible.map((w) => [new Date(w.created_at).toLocaleString('en-KE'), w.customer_name, w.transaction_type, money(w.amount),
          money(w.previous_balance), money(w.new_balance), [w.reference_type, w.reference_id].filter(Boolean).join(' ') || '—', w.description || '—'])}
      />
    </div>
  );
};
