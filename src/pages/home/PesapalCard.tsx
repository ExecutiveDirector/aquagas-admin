import React, { useEffect, useState } from 'react';
import { getPesapalCollected, type PesapalCollected } from '../../services/financeService';

const money = (v: unknown) => `KES ${Number(v || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Updates itself from AquaGas payment records. Shows nothing to admins without finance access.
const PesapalCard: React.FC = () => {
  const [total, setTotal] = useState<PesapalCollected | null>(null);
  useEffect(() => {
    const load = () => getPesapalCollected().then(setTotal).catch(() => {});
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, []);
  if (!total) return null;

  return (
    <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 p-4 shadow-md text-gray-800 dark:text-gray-200">
      <p className="text-sm text-gray-500 dark:text-gray-400">Pesapal: net collected after fees</p>
      <p className="text-2xl font-bold">{money(total.net)}</p>
      <p className="text-sm">
        {total.payments} payments, {money(total.amount)} received, of which {money(total.topups)} was customer wallet top-ups.
      </p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
        {total.estimated.payments > 0 && `Fees are estimated on ${total.estimated.payments} payments (${money(total.estimated.amount)}) not in an imported report. `}
        Withdrawals and settlements are not deducted, so check Pesapal for the current balance.
      </p>
    </div>
  );
};

export default PesapalCard;
