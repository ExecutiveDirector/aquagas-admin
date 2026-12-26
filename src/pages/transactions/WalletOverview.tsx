import React, { useCallback, useEffect, useState } from 'react';
import PesapalStatement from './PesapalStatement';
import { getProviderBalances, getWalletActivity, type ActivityRow, type ProviderBalance } from '../../services/financeService';

const money = (v: unknown) => `KES ${Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = 'bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 p-4 mb-4 text-gray-800 dark:text-gray-200';
const field = 'px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900 text-sm disabled:opacity-50';
const NAMES: Record<string, string> = { sasapay: 'SasaPay', pesapal: 'Pesapal', wallet: 'AquaGas wallet', mpesa: 'M-PESA', bank_transfer: 'Bank transfer' };
const name = (v: string | null) => (v ? NAMES[v] || v : '—');

const WalletOverview: React.FC = () => {
  const [balances, setBalances] = useState<ProviderBalance[] | null>(null);
  const [balanceError, setBalanceError] = useState('');
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [pages, setPages] = useState({ total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);
  const [channel, setChannel] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadBalances = useCallback(() => {
    setBalances(null);
    setBalanceError('');
    getProviderBalances().then(setBalances).catch((err) => { setBalances([]); setBalanceError(err.message); });
  }, []);
  useEffect(loadBalances, [loadBalances]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    getWalletActivity({ page, limit: 10, channel: channel || undefined })
      .then((res) => { if (current) { setRows(res.data); setPages(res.pagination); } })
      .catch((err) => { if (current) { setRows([]); setError(err.message); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, channel]);

  const download = async () => {
    try {
      const { data } = await getWalletActivity({ page: 1, limit: 1000, channel: channel || undefined });
      const head = ['Date', 'Record', 'Type', 'Direction', 'Account type', 'Account', 'Channel', 'Amount (KES)', 'Status', 'Pesapal code', 'Reference', 'Order'];
      const lines = data.map((r) => [r.happened_at, `${r.source} ${r.record_id}`, r.type, r.direction, r.account_type, r.account_name,
        r.channel, r.amount, r.status, r.reference, r.order_id]);
      // A leading =, +, - or @ would be run as a formula by spreadsheet apps.
      const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
      const url = URL.createObjectURL(new Blob([[head, ...lines].map((l) => l.map(cell).join(',')).join('\n')], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wallet_activity.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className={card}>
        <div className="flex justify-between items-center mb-3">
          <h3 className="text-lg font-semibold">Money held by payment providers</h3>
          <button onClick={loadBalances} disabled={balances === null} className={field}>Refresh</button>
        </div>
        {balances === null && <p className="text-sm">Asking the providers…</p>}
        {balanceError && <p className="text-sm text-red-600">{balanceError}</p>}
        <div className="grid gap-3 md:grid-cols-2">
          {(balances || []).map((b) => (
            <div key={b.provider} className="rounded-md border border-gray-200 dark:border-gray-700 p-3">
              <p className="font-semibold">{name(b.provider)}{b.environment === 'sandbox' ? ' (sandbox)' : ''}</p>
              {b.available ? (
                <>
                  {b.accounts.map((a) => <p key={a.label} className="flex justify-between gap-4"><span>{a.label}</span><span className="font-semibold">{money(a.balance)}</span></p>)}
                  <p className="text-xs text-gray-500 mt-2">Reported by {name(b.provider)} at {new Date(b.checked_at as string).toLocaleString('en-KE')}</p>
                </>
              ) : (
                <>
                  <p className="text-lg font-semibold">Unavailable</p>
                  <p className="text-sm text-gray-600 dark:text-gray-300">{b.reason}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      <PesapalStatement />

      <div className={card}>
        <h3 className="text-lg font-semibold mb-1">Transactions recorded by AquaGas</h3>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
          Newest first, 10 per page. This is AquaGas's own record, not a provider statement: money moved directly in a provider's dashboard does not appear here.
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          <select className={field} value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }}>
            <option value="">All channels</option>
            {Object.entries(NAMES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button onClick={download} disabled={loading || pages.total === 0} className={field}>
            Download CSV{pages.total > 1000 ? ' (latest 1,000)' : ''}
          </button>
        </div>
        {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead><tr className="text-left">{['Date', 'Type', 'Account', 'Channel', 'Amount', 'Status', 'Reference', 'Order'].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={9} className="py-3">Loading…</td></tr> : rows.map((r) => (
                <tr key={`${r.source}-${r.record_id}`} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="py-2 pr-4">{new Date(r.happened_at).toLocaleString('en-KE')}</td>
                  <td className="py-2 pr-4">{r.source === 'wallet' ? `Wallet ${r.type}` : r.type}</td>
                  <td className="py-2 pr-4">{r.account_name || '—'} <span className="text-gray-500">({r.account_type})</span></td>
                  <td className="py-2 pr-4">{name(r.channel)}</td>
                  <td className={`py-2 pr-4 font-semibold ${r.direction === 'in' ? 'text-green-600' : 'text-red-600'}`}>{r.direction === 'in' ? '+' : '−'}{money(r.amount)}</td>
                  <td className="py-2 pr-4">{r.status}</td>
                  <td className="py-2 pr-4 font-mono">{r.pesapal_code || '—'}</td>
                  <td className="py-2 pr-4">{r.reference || '—'}</td>
                  <td className="py-2 pr-4">{r.order_id || '—'}</td>
                </tr>
              ))}
              {!loading && !error && rows.length === 0 && <tr><td colSpan={9} className="py-3">No transactions.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-3 mt-3 text-sm">
          <button onClick={() => setPage(page - 1)} disabled={loading || page <= 1} className={field}>Previous</button>
          <span>Page {page} of {pages.totalPages} ({pages.total} records)</span>
          <button onClick={() => setPage(page + 1)} disabled={loading || page >= pages.totalPages} className={field}>Next</button>
        </div>
      </div>
    </div>
  );
};

export default WalletOverview;
