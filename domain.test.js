import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from '../js/domain/selfcheck.js';
import { weekStart, isoWeekday, todayCivil, addDays } from '../js/domain/dates.js';
import { available, weekBudget } from '../js/domain/budget.js';
import { purchaseNeeds } from '../js/domain/housing.js';
import { reconcileAdjustment, computeBalances } from '../js/domain/ledger.js';
import { formatCents } from '../js/domain/money.js';

for (const c of CASES) {
  test(c.name, () => c.run());
}

test('Semanas de lunes a domingo', () => {
  assert.equal(isoWeekday('2026-11-30'), 1);
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('Semana que cruza dos meses usa la bolsa de cada mes', () => {
  const monthlyFor = (y, m) => (m === 11 ? 30000 : 31000); // 10 €/día en ambos
  const w = weekBudget('2026-12-02', monthlyFor);
  assert.equal(w.start, '2026-11-30');
  assert.equal(w.totalCents, 7000);
});

test('Hoy en Madrid no se desplaza por la hora UTC', () => {
  // 23:30 UTC del 31/12 ya es 1/1 en Madrid (UTC+1 en invierno).
  assert.equal(todayCivil('Europe/Madrid', new Date('2026-12-31T23:30:00Z')), '2027-01-01');
});

test('Disponible = el menor entre presupuesto y efectivo', () => {
  const a = available({ budgetRemainingCents: 15000, liquidCents: 40000, reservedCents: 20000, upcomingCommitmentsCents: 10000 });
  assert.equal(a.availableCents, 10000);
  assert.equal(a.limitedBy, 'efectivo');
  const b = available({ budgetRemainingCents: 5000, liquidCents: 0, reservedCents: 0, upcomingCommitmentsCents: 20000 });
  assert.equal(b.deficitCents, 20000);
});

test('Subtotal de compra del plan (usada 250.000 €, 80 %)', () => {
  const r = purchaseNeeds({
    priceCents: 25_000_000, appraisalCents: 25_000_000, taxBaseCents: 25_000_000, ltv: 0.8, feesCents: 350_000,
    params: { itpRate: 0.06, itpBonus: { value: 0.1, maxBaseCents: 25_000_000 } },
  });
  assert.equal(r.downPaymentCents, 5_000_000);
  assert.equal(r.taxCents, 1_350_000);
  assert.equal(r.subtotalCents, 6_700_000);
});

test('Cuadrar saldo crea un ajuste, no un gasto', () => {
  const state = { accounts: [{ id: 'b', type: 'bank', openingCents: 10000 }], debts: [], movements: [] };
  const adj = reconcileAdjustment({ accountId: 'b', actualCents: 9500, computedCents: 10000, date: '2026-11-27', id: 'adj' });
  assert.equal(adj.type, 'adjustment');
  state.movements.push(adj);
  assert.equal(computeBalances(state).accounts.get('b'), 9500);
  assert.equal(reconcileAdjustment({ accountId: 'b', actualCents: 1, computedCents: 1, date: '2026-11-27', id: 'x' }), null);
});

test('Formato de euros en español', () => {
  assert.equal(formatCents(123456).replace(/\s/g, ' '), '1.234,56 €');
});
