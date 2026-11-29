// Libro de movimientos: la única fuente de verdad.
// Los saldos de cuentas, deudas y metas SIEMPRE se calculan; nunca se guardan a mano.

import { isCents } from './money.js';
import { isCivil, compareCivil } from './dates.js';

export const ACCOUNT_TYPES = {
  bank: { label: 'Banco', liquid: true, liability: false },
  cash: { label: 'Efectivo', liquid: true, liability: false },
  savings: { label: 'Ahorro', liquid: true, liability: false },
  credit: { label: 'Tarjeta de crédito', liquid: false, liability: true },
};

export const MOVEMENT_TYPES = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Traspaso',
  adjustment: 'Ajuste de saldo',
  debt_payment: 'Pago de deuda',
  loan_received: 'Préstamo recibido',
  refund: 'Devolución',
};

const isConfirmed = (m) => (m.status ?? 'confirmed') === 'confirmed';

/**
 * Valida un movimiento antes de guardarlo. Devuelve una lista de errores (vacía si es válido).
 */
export function validateMovement(m, { accounts = [], debts = [], movements = [] } = {}) {
  const errors = [];
  const accountIds = new Set(accounts.map((a) => a.id));
  const debtIds = new Set(debts.map((d) => d.id));
  if (!m || typeof m !== 'object') return ['Movimiento vacío'];
  if (!m.id) errors.push('Falta el identificador');
  if (!MOVEMENT_TYPES[m.type]) errors.push('Tipo de movimiento desconocido');
  if (!isCivil(m.date)) errors.push('Fecha no válida');
  if (!isCents(m.amountCents) || m.amountCents <= 0) errors.push('El importe debe ser mayor que cero');
  if (!accountIds.has(m.accountId)) errors.push('Cuenta no encontrada');

  if (m.type === 'transfer') {
    if (!accountIds.has(m.toAccountId)) errors.push('Cuenta de destino no encontrada');
    if (m.toAccountId === m.accountId) errors.push('Origen y destino no pueden ser la misma cuenta');
  }
  if (m.type === 'adjustment' && m.direction !== 'in' && m.direction !== 'out') {
    errors.push('El ajuste debe indicar si suma o resta');
  }
  if (m.type === 'debt_payment' || m.type === 'loan_received') {
    if (!debtIds.has(m.debtId)) errors.push('Deuda no encontrada');
  }
  if (m.type === 'debt_payment') {
    const p = m.principalCents ?? 0;
    const i = m.interestCents ?? 0;
    const f = m.feeCents ?? 0;
    if (![p, i, f].every((v) => isCents(v) && v >= 0)) errors.push('Desglose del pago no válido');
    else if (p + i + f !== m.amountCents) errors.push('Principal + intereses + comisiones debe igualar el pago');
  }
  if (m.type === 'refund') {
    const original = movements.find((x) => x.id === m.refundOf);
    if (!original) errors.push('La devolución debe enlazar el gasto original');
    else if (original.type !== 'expense') errors.push('Solo se puede devolver un gasto');
  }
  return errors;
}

/** Saldos derivados de cuentas y deudas a partir de los movimientos confirmados. */
export function computeBalances({ accounts = [], debts = [], movements = [] }, { until = null } = {}) {
  const acc = new Map(accounts.map((a) => [a.id, a.openingCents ?? 0]));
  const debt = new Map(debts.map((d) => [d.id, d.openingCents ?? 0]));
  const add = (map, id, delta) => { if (map.has(id)) map.set(id, map.get(id) + delta); };

  for (const m of movements) {
    if (!isConfirmed(m)) continue;
    if (until && compareCivil(m.date, until) > 0) continue;
    const a = m.amountCents;
    switch (m.type) {
      case 'expense': add(acc, m.accountId, -a); break;
      case 'income': add(acc, m.accountId, a); break;
      case 'refund': add(acc, m.accountId, a); break;
      case 'transfer': add(acc, m.accountId, -a); add(acc, m.toAccountId, a); break;
      case 'adjustment': add(acc, m.accountId, m.direction === 'in' ? a : -a); break;
      case 'debt_payment': add(acc, m.accountId, -a); add(debt, m.debtId, -(m.principalCents ?? 0)); break;
      case 'loan_received': add(acc, m.accountId, a); add(debt, m.debtId, a); break;
      default: break;
    }
  }
  return { accounts: acc, debts: debt };
}

/** Patrimonio neto = lo que tienes − lo que debes (las tarjetas cuentan con su saldo negativo). */
export function netWorth(state, opts) {
  const { accounts, debts } = computeBalances(state, opts);
  let total = 0;
  for (const v of accounts.values()) total += v;
  for (const v of debts.values()) total -= v;
  return total;
}

/** Dinero líquido: cuentas de banco, efectivo y ahorro (no tarjetas). */
export function liquidCents(state, { includeSavings = true, ...opts } = {}) {
  const { accounts } = computeBalances(state, opts);
  let total = 0;
  for (const a of state.accounts ?? []) {
    const t = ACCOUNT_TYPES[a.type];
    if (!t || !t.liquid || a.archived) continue;
    if (!includeSavings && a.type === 'savings') continue;
    total += accounts.get(a.id) ?? 0;
  }
  return total;
}

/**
 * Resumen de un periodo [from, to] separando consumo, ingresos, intereses y principal.
 * Traspasos y asignaciones no son ni ingreso ni gasto.
 */
export function periodSummary(movements, from, to) {
  const s = {
    incomeCents: 0, consumptionCents: 0, interestFeesCents: 0, principalPaidCents: 0,
    loansReceivedCents: 0, adjustmentInCents: 0, adjustmentOutCents: 0, byCategory: {},
  };
  for (const m of movements) {
    if (!isConfirmed(m)) continue;
    if (compareCivil(m.date, from) < 0 || compareCivil(m.date, to) > 0) continue;
    switch (m.type) {
      case 'income': s.incomeCents += m.amountCents; break;
      case 'expense':
        s.consumptionCents += m.amountCents;
        s.byCategory[m.categoryId ?? 'sin'] = (s.byCategory[m.categoryId ?? 'sin'] ?? 0) + m.amountCents;
        break;
      case 'refund': {
        s.consumptionCents -= m.amountCents;
        const k = m.categoryId ?? 'sin';
        s.byCategory[k] = (s.byCategory[k] ?? 0) - m.amountCents;
        break;
      }
      case 'debt_payment':
        s.interestFeesCents += (m.interestCents ?? 0) + (m.feeCents ?? 0);
        s.principalPaidCents += m.principalCents ?? 0;
        break;
      case 'loan_received': s.loansReceivedCents += m.amountCents; break;
      case 'adjustment':
        if (m.direction === 'in') s.adjustmentInCents += m.amountCents;
        else s.adjustmentOutCents += m.amountCents;
        break;
      default: break;
    }
  }
  return s;
}

/**
 * Crea un ajuste identificado para que el saldo calculado coincida con el real.
 * Devuelve null si ya cuadra.
 */
export function reconcileAdjustment({ accountId, actualCents, computedCents, date, id }) {
  const diff = actualCents - computedCents;
  if (diff === 0) return null;
  return {
    id, type: 'adjustment', date, accountId,
    amountCents: Math.abs(diff), direction: diff > 0 ? 'in' : 'out',
    note: 'Cuadrar saldo', status: 'confirmed',
  };
}

// ---------- Metas y asignaciones ----------
// Una asignación reserva parte del saldo de una cuenta para una meta. No mueve dinero
// ni crea ingresos. Una asignación negativa libera dinero.

export function goalProgress(allocations, goalId) {
  let total = 0;
  for (const al of allocations) if (al.goalId === goalId) total += al.amountCents;
  return total;
}

export function allocatedInAccount(allocations, accountId) {
  let total = 0;
  for (const al of allocations) if (al.accountId === accountId) total += al.amountCents;
  return total;
}

/** Saldo de una cuenta que aún no está reservado para ninguna meta. */
export function assignableCents(state, accountId) {
  const { accounts } = computeBalances(state);
  return (accounts.get(accountId) ?? 0) - allocatedInAccount(state.allocations ?? [], accountId);
}

export function validateAllocation(al, state) {
  const errors = [];
  if (!isCents(al.amountCents) || al.amountCents === 0) errors.push('Importe no válido');
  const account = (state.accounts ?? []).find((a) => a.id === al.accountId);
  if (!account) errors.push('Cuenta no encontrada');
  else if (!ACCOUNT_TYPES[account.type]?.liquid) errors.push('Solo se puede reservar dinero de cuentas líquidas');
  if (!(state.goals ?? []).some((g) => g.id === al.goalId)) errors.push('Meta no encontrada');
  if (errors.length) return errors;
  if (al.amountCents > 0 && al.amountCents > assignableCents(state, al.accountId)) {
    errors.push('No hay saldo libre suficiente en esa cuenta');
  }
  if (al.amountCents < 0) {
    const inGoalFromAccount = (state.allocations ?? [])
      .filter((x) => x.goalId === al.goalId && x.accountId === al.accountId)
      .reduce((s, x) => s + x.amountCents, 0);
    if (inGoalFromAccount + al.amountCents < 0) errors.push('No se puede liberar más de lo reservado');
  }
  return errors;
}
