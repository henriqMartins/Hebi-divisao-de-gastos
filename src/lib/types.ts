export type Role = 'admin' | 'member';

/** Como a dívida vai ser paga. VA só compensa com VA, VR só com VR. */
export type PayMethod = 'dinheiro' | 'va' | 'vr';
export const PAY_METHODS: { id: PayMethod; label: string }[] = [
  { id: 'dinheiro', label: 'Dinheiro' },
  { id: 'va', label: 'VA' },
  { id: 'vr', label: 'VR' },
];
export const isPayMethod = (v: unknown): v is PayMethod => PAY_METHODS.some((m) => m.id === v);
export const methodLabel = (m: PayMethod) => PAY_METHODS.find((x) => x.id === m)?.label ?? 'Dinheiro';
/** "em dinheiro", "em VA", "em VR". */
export const methodIn = (m: PayMethod) => (m === 'dinheiro' ? 'em dinheiro' : `em ${methodLabel(m)}`);
export type MethodFilter = PayMethod | 'all';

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
  pay_method: PayMethod;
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
