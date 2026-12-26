// Reads the rows of a Pesapal "Transaction Report" sheet. Only payment figures are
// taken: buyer names and phone numbers never leave the browser.
const COLUMNS = {
  paid_at: 'Date',
  payment_method: 'Payment Method',
  confirmation_code: 'Confirmation Code',
  currency: 'Currency',
  amount: 'Amount',
  commission: 'Commission Amount',
  vat: 'VAT Amount',
  net: 'Net Amount',
  merchant_reference: 'Merchant Reference',
};

export function statementLines(rows) {
  const header = rows.findIndex((row) => row.includes('Confirmation Code') && row.includes('Net Amount'));
  if (header < 0) return null;
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([key, title]) => [key, rows[header].indexOf(title)]));
  if (Object.values(at).some((i) => i < 0)) return null;
  return rows.slice(header + 1)
    .filter((row) => String(row[at.confirmation_code] ?? '').trim())
    .map((row) => Object.fromEntries(Object.entries(at).map(([key, i]) => [key, row[i] ?? ''])));
}
