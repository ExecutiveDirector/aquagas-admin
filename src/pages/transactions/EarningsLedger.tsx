import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  backfillLedger, createLedgerAdjustment, downloadFinanceExceptions, getLedgerBalances,
  getLedgerReconciliation, type BackfillResult, type LedgerBalance, type LedgerReconciliationSide,
} from '../../services/financeService';

const money = (v: unknown) => `KES ${Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const card = 'bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 p-4 mb-4 text-gray-800 dark:text-gray-200';
const field = 'w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-900';
const button = 'px-4 py-2 rounded-md text-white disabled:opacity-50';

const emptyForm = () => ({ entity_type: 'rider' as 'rider' | 'vendor', entity_id: '', amount: '', reason: '', kind: 'adjustment' as 'adjustment' | 'opening_balance', reference: `ADJ-${Date.now()}` });

const Side: React.FC<{ title: string; side?: LedgerReconciliationSide }> = ({ title, side }) => {
  if (!side) return null;
  const missing = (side.qualifying_orders_missing_ledger || 0) + (side.qualifying_parcels_missing_ledger || 0) + (side.quest_bonuses_missing_ledger || 0);
  const unreconciled = Object.values(side.legacy_unreconciled || {}).reduce((sum, n) => sum + Number(n || 0), 0);
  return (
    <div className="flex-1 min-w-[220px]">
      <h4 className="font-semibold mb-1">{title}</h4>
      <p>Current calculation: {money(side.legacy_earned)}</p>
      <p>Ledger: {money(side.ledger_net)}</p>
      <p>Difference: {money(side.diagnostic_difference)}</p>
      <p>Deliveries missing from ledger: {missing}</p>
      <p>Old records without saved rate or amount: {unreconciled}</p>
    </div>
  );
};

const EarningsLedger: React.FC = () => {
  const [report, setReport] = useState<{ vendors: LedgerReconciliationSide; riders: LedgerReconciliationSide } | null>(null);
  const [balances, setBalances] = useState<LedgerBalance[]>([]);
  const [preview, setPreview] = useState<BackfillResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);

  const load = useCallback(async () => {
    setError('');
    try {
      const [r, b] = await Promise.all([getLedgerReconciliation(), getLedgerBalances()]);
      setReport(r);
      setBalances(b.balances);
    } catch (err: any) {
      setError(err.message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (err: any) { toast.error(err.message); } finally { setBusy(false); }
  };

  const doPreview = () => run(async () => setPreview(await backfillLedger(false)));
  const doApply = () => run(async () => {
    if (!preview) return;
    if (!window.confirm(`Add ledger rows for ${preview.parcels} parcels and ${preview.orders} orders? Ledger rows cannot be deleted.`)) return;
    const result = await backfillLedger(true);
    toast.success(`Added rows for ${result.parcels} parcels and ${result.orders} orders`);
    setPreview(null);
    await load();
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!window.confirm(`Record ${money(amount)} for ${form.entity_type} ${form.entity_id}? This cannot be edited or deleted.`)) return;
    run(async () => {
      const result = await createLedgerAdjustment({ ...form, amount });
      toast.success(result.created ? 'Recorded' : 'This reference was already recorded');
      setForm(emptyForm());
      await load();
    });
  };

  const download = () => run(async () => {
    const url = URL.createObjectURL(await downloadFinanceExceptions());
    const a = document.createElement('a');
    a.href = url;
    a.download = 'finance-exceptions.csv';
    a.click();
    URL.revokeObjectURL(url);
  });

  return (
    <div>
      {error && <div className="mb-4 rounded-md border border-red-300 bg-red-50 text-red-800 p-3 text-sm">{error}</div>}

      <div className={card}>
        <h3 className="text-lg font-semibold mb-2">Reconciliation</h3>
        <p className="text-sm mb-3">The ledger is for checking only. Withdrawals still use the current calculation.</p>
        <div className="flex flex-wrap gap-6 text-sm">
          <Side title="Vendors" side={report?.vendors} />
          <Side title="Riders" side={report?.riders} />
        </div>
      </div>

      <div className={card}>
        <h3 className="text-lg font-semibold mb-2">Backfill older deliveries</h3>
        <p className="text-sm mb-3">Uses only amounts and rates saved at the time. Preview writes nothing.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={doPreview} disabled={busy} className={`${button} bg-blue-600`}>Preview</button>
          <button onClick={doApply} disabled={busy || !preview || preview.parcels + preview.orders === 0} className={`${button} bg-green-600`}>Run backfill</button>
        </div>
        {preview && (
          <div className="mt-3 text-sm">
            <p>Would add rows for {preview.parcels} parcels and {preview.orders} orders.</p>
            <p>Vendor orders without a saved rate (not guessed): {preview.vendor_orders_without_saved_rate}</p>
            {preview.more_to_do && <p>More remain after this batch: run it again.</p>}
            {preview.failed.length > 0 && <p className="text-red-600">{preview.failed.length} failed. First: {preview.failed[0].kind} {preview.failed[0].id}: {preview.failed[0].error}</p>}
          </div>
        )}
      </div>

      <div className={card}>
        <h3 className="text-lg font-semibold mb-2">Balances</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead><tr className="text-left">{['Who', 'Earned', 'Reversed', 'Adjusted', 'Paid', 'Committed', 'Outstanding'].map((h) => <th key={h} className="py-1 pr-4">{h}</th>)}</tr></thead>
            <tbody>
              {balances.map((b) => (
                <tr key={`${b.entity_type}-${b.entity_id}`} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="py-1 pr-4">{b.entity_type} {b.entity_id}</td>
                  {[b.earned, b.reversed, b.adjusted, b.paid, b.committed, b.outstanding].map((v, i) => <td key={i} className="py-1 pr-4">{money(v)}</td>)}
                </tr>
              ))}
              {balances.length === 0 && <tr><td colSpan={7} className="py-2">No ledger entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={submit} className={card}>
        <h3 className="text-lg font-semibold mb-2">Correction or opening balance</h3>
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <select className={field} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}>
            <option value="adjustment">Correction</option>
            <option value="opening_balance">Opening balance</option>
          </select>
          <select className={field} value={form.entity_type} onChange={(e) => setForm({ ...form, entity_type: e.target.value as typeof form.entity_type })}>
            <option value="rider">Rider</option>
            <option value="vendor">Vendor</option>
          </select>
          <input className={field} required inputMode="numeric" placeholder="Rider or vendor ID" value={form.entity_id} onChange={(e) => setForm({ ...form, entity_id: e.target.value })} />
          <input className={field} required type="number" step="0.01" placeholder="Amount (minus to reduce)" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input className={`${field} sm:col-span-2`} required minLength={5} placeholder="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </div>
        <button type="submit" disabled={busy} className={`${button} bg-green-600 mt-3`}>Record</button>
      </form>

      <div className={card}>
        <h3 className="text-lg font-semibold mb-2">Records that do not add up</h3>
        <button onClick={download} disabled={busy} className={`${button} bg-blue-600`}>Download exceptions CSV</button>
      </div>
    </div>
  );
};

export default EarningsLedger;
