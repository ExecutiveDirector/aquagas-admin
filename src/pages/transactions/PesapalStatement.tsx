import React, { useCallback, useEffect, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { confirmPesapalPayment, getProviderStatement, importProviderStatement } from '../../services/financeService';
import { statementLines } from '../../utils/pesapalStatement';

const MATCH: Record<string, [string, string]> = {
  matched: ['Matched', 'text-green-600'],
  amount_differs: ['Amount differs', 'text-red-600'],
  not_completed_here: ['Not completed in AquaGas', 'text-red-600'],
  not_in_aquagas: ['Not found in AquaGas', 'text-red-600'],
};
const figure = (v: unknown) => Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PesapalStatement: React.FC = () => {
  const [data, setData] = useState<{ data: any[]; totals: Record<string, any> } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => getProviderStatement().then(setData).catch((err) => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  const upload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      const sheets: any[] = await readXlsxFile(file);
      const found = sheets.map((sheet) => statementLines(sheet.data)).filter((lines) => lines !== null);
      const lines = found.flatMap((l) => l || []);
      if (!found.length) throw new Error('This does not look like a Pesapal Transaction Report (.xlsx).');
      if (!lines.length) throw new Error('The report has no payments.');
      const result = await importProviderStatement(lines);
      setNote(`${result.added} new payments imported; ${result.already_imported} were already there.`);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
      input.value = '';
    }
  };

  const confirm = async (recordId: number) => {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const result = await confirmPesapalPayment(recordId);
      setNote(`Payment for order ${result.order_id} marked completed.`
        + (result.order_payment_status === 'paid' ? '' : ` The order itself still shows payment ${result.order_payment_status}; review it.`));
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md border border-gray-200 dark:border-gray-600 p-4 mb-4 text-gray-800 dark:text-gray-200">
      <h3 className="text-lg font-semibold mb-1">Pesapal statement</h3>
      <p className="text-sm text-gray-600 dark:text-gray-300 mb-3">
        Import the Transaction Report (.xlsx) from your Pesapal dashboard. It covers only the dates in the report,
        and its totals are not your Pesapal balance. Importing changes no order, payment or wallet.
      </p>
      <input type="file" accept=".xlsx" onChange={upload} disabled={busy} className="text-sm mb-3" />
      {busy && <p className="text-sm">Working…</p>}
      {note && <p className="text-sm text-green-600 mb-2">{note}</p>}
      {error && <p className="text-sm text-red-600 mb-2">{error}</p>}
      {Object.entries(data?.totals || {}).map(([currency, t]: [string, any]) => (
        <p key={currency} className="text-sm mb-2">
          <strong>{currency}:</strong> {t.lines} payments · received {figure(t.amount)} · commission {figure(t.commission)} · VAT {figure(t.vat)} · net {figure(t.net)} · {t.unmatched} need checking
        </p>
      ))}
      {data && data.data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead><tr className="text-left">{['Date', 'Confirmation code', 'Pesapal Ref', 'Amount', 'Commission', 'VAT', 'Net', 'AquaGas'].map((h) => <th key={h} className="py-2 pr-4">{h}</th>)}</tr></thead>
            <tbody>
              {data.data.map((r) => (
                <tr key={r.line_id} className="border-t border-gray-200 dark:border-gray-700">
                  <td className="py-2 pr-4">{r.paid_at}</td>
                  <td className="py-2 pr-4 font-mono">{r.confirmation_code}</td>
                  <td className="py-2 pr-4">{r.merchant_reference || '—'}</td>
                  <td className="py-2 pr-4">{r.currency} {figure(r.amount)}</td>
                  <td className="py-2 pr-4">{figure(r.commission)}</td>
                  <td className="py-2 pr-4">{figure(r.vat)}</td>
                  <td className="py-2 pr-4">{figure(r.net)}</td>
                  <td className={`py-2 pr-4 font-semibold ${MATCH[r.match]?.[1] || ''}`}>{r.match === 'not_completed_here' ? `AquaGas shows ${r.record_status}` : MATCH[r.match]?.[0] || r.match}
                    {r.match === 'not_completed_here' && r.record_status !== 'refunded' && r.order_id && (
                      <button onClick={() => confirm(r.record_id)} disabled={busy} className="ml-2 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md text-xs disabled:opacity-50">Confirm with Pesapal</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PesapalStatement;
