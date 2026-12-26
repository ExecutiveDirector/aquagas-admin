export interface StatementLine {
  paid_at: string;
  payment_method: string;
  confirmation_code: string;
  currency: string;
  amount: number;
  commission: number;
  vat: number;
  net: number;
  merchant_reference: string;
}
export function statementLines(rows: unknown[][]): StatementLine[] | null;
