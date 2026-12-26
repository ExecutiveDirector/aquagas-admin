import React, { useEffect, useState } from 'react';
import { getProviderStatement } from '../../services/financeService';

const money = (v: unknown) => `KES ${Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Figures from the imported Pesapal report. Shows nothing to admins without finance access.
const PesapalCard: React.FC = () => {
  const [statement, setStatement] = useState<{ data: any[]; totals: Record<string, any> } | null>(null);
  useEffect(() => { getProviderStatement().then(setStatement).catch(() => setStatement(null)); }, []);
  if (!statement) return null;

  const totals = statement.totals.KES;
  const lines = statement.data.filter((r) => r.currency === 'KES');
  const topups = lines.filter((r) => String(r.merchant_reference || '').startsWith('TOPUP-'))
    .reduce((sum, r) => sum + Number(r.amount), 0);

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 p-4 shadow-md text-gray-800 dark:text-gray-200">
      <p className="text-sm text-gray-500 dark:text-gray-400">Pesapal: net collected after fees</p>
      {totals ? (
        <>
          <p className="text-2xl font-bold">{money(totals.net)}</p>
          <p className="text-sm">
            {totals.lines} payments, {money(totals.amount)} received, of which {money(topups)} was customer wallet top-ups.
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            From your imported report; latest payment {lines[0]?.paid_at.slice(0, 10)}. Withdrawals and settlements are not deducted, so check Pesapal for the current balance.
          </p>
        </>
      ) : (
        <p className="text-sm">Import your Pesapal report under Finance, then Wallet overview.</p>
      )}
    </div>
  );
};

export default PesapalCard;
