export type Role = 'admin' | 'member';

export interface Group {
  id: string;
  name: string;
  invite_code: string;
  created_at: string;
}

export interface Member {
  id: string;
  group_id: string;
  name: string;
  user_id: string | null;
  role: Role;
  created_at: string;
}

export interface Payment {
  id: string;
  debt_id: string;
  amount_cents: number;
  kind: 'pagamento' | 'compensacao';
  created_at: string;
  voided_at: string | null;
}

export interface DebtRow {
  id: string;
  group_id: string;
  expense_id: string;
  debtor_id: string;
  creditor_id: string;
  amount_cents: number;
  share_count: number;
  created_at: string;
  expense: { description: string; total_cents: number; payer_id: string } | null;
}

/** Dívida já com os pagamentos válidos e os valores calculados. */
export interface Debt extends DebtRow {
  description: string;
  payments: Payment[];
  paid: number;
  remaining: number;
  isPaid: boolean;
  createdMs: number;
  lastPaymentMs: number;
}
