// Casos de prueba obligatorios del plan. Se ejecutan con `node --test`
// y también desde Ajustes → Autocomprobación, en el propio iPhone.

import { computeBalances, netWorth, periodSummary, goalProgress, validateAllocation, validateMovement } from './ledger.js';
import { dailyAmounts, monthWeekSlices, monthlyProvision } from './budget.js';
import { occurrencesBetween, confirmOccurrence } from './recurring.js';
import { monthlyPayment, maxLoan, itpMadrid, ajdMadrid } from './housing.js';
import { purchaseReadiness } from './readiness.js';
import { parseEuros } from './money.js';
import { addMonths } from './dates.js';

const acc = (id, type = 'bank', openingCents = 0) => ({ id, name: id, type, openingCents, openingDate: '2026-01-01' });
const D = '2026-11-15';

function expect(cond, detail) {
  if (!cond) throw new Error(detail);
}

export const CASES = [
  {
    name: 'Traspaso de 100 € del banco al ahorro',
    run() {
      const state = { accounts: [acc('banco', 'bank', 100000), acc('ahorro', 'savings', 0)], debts: [], movements: [] };
      const before = netWorth(state);
      state.movements.push({ id: 't1', type: 'transfer', date: D, amountCents: 10000, accountId: 'banco', toAccountId: 'ahorro' });
      const b = computeBalances(state).accounts;
      const s = periodSummary(state.movements, '2026-11-01', '2026-11-30');
      expect(b.get('banco') === 90000 && b.get('ahorro') === 10000, 'Saldos incorrectos');
      expect(netWorth(state) === before, 'El patrimonio no debe cambiar');
      expect(s.incomeCents === 0 && s.consumptionCents === 0, 'No es ingreso ni gasto');
    },
  },
  {
    name: 'Pago de deuda de 100 €: 80 principal y 20 intereses',
    run() {
      const state = {
        accounts: [acc('banco', 'bank', 100000)],
        debts: [{ id: 'p', creditor: 'Banco', openingCents: 100000, openingDate: '2026-01-01' }],
        movements: [],
      };
      const before = netWorth(state);
      const m = { id: 'd1', type: 'debt_payment', date: D, amountCents: 10000, accountId: 'banco', debtId: 'p', principalCents: 8000, interestCents: 2000, feeCents: 0 };
      expect(validateMovement(m, state).length === 0, 'El pago debería ser válido');
      state.movements.push(m);
      const b = computeBalances(state);
      expect(b.accounts.get('banco') === 90000, 'El efectivo debe bajar 100 €');
      expect(b.debts.get('p') === 92000, 'La deuda debe bajar solo 80 €');
      expect(netWorth(state) === before - 2000, 'El patrimonio debe bajar 20 €');
    },
  },
  {
    name: 'Desglose de un pago que no suma el total',
    run() {
      const state = { accounts: [acc('banco')], debts: [{ id: 'p', openingCents: 1000 }], movements: [] };
      const m = { id: 'd', type: 'debt_payment', date: D, amountCents: 10000, accountId: 'banco', debtId: 'p', principalCents: 8000, interestCents: 1000, feeCents: 0 };
      expect(validateMovement(m, state).length > 0, 'Debería rechazarse');
    },
  },
  {
    name: 'Compra con tarjeta de 50 € y su cargo posterior',
    run() {
      const state = { accounts: [acc('banco', 'bank', 100000), acc('tarjeta', 'credit', 0)], debts: [], movements: [] };
      state.movements.push({ id: 'c1', type: 'expense', date: D, amountCents: 5000, accountId: 'tarjeta', categoryId: 'super' });
      state.movements.push({ id: 'c2', type: 'transfer', date: '2026-11-30', amountCents: 5000, accountId: 'banco', toAccountId: 'tarjeta' });
      const s = periodSummary(state.movements, '2026-11-01', '2026-11-30');
      const b = computeBalances(state).accounts;
      expect(s.consumptionCents === 5000, 'El gasto debe contarse una sola vez');
      expect(b.get('tarjeta') === 0, 'La tarjeta debe volver a 0');
      expect(b.get('banco') === 95000, 'El banco debe bajar 50 €');
    },
  },
  {
    name: 'Préstamo recibido de 1.000 €',
    run() {
      const state = { accounts: [acc('banco', 'bank', 0)], debts: [{ id: 'p', openingCents: 0 }], movements: [] };
      const before = netWorth(state);
      state.movements.push({ id: 'l1', type: 'loan_received', date: D, amountCents: 100000, accountId: 'banco', debtId: 'p' });
      const b = computeBalances(state);
      const s = periodSummary(state.movements, '2026-11-01', '2026-11-30');
      expect(b.accounts.get('banco') === 100000 && b.debts.get('p') === 100000, 'Efectivo y deuda +1.000 €');
      expect(s.incomeCents === 0, 'No es ingreso');
      expect(netWorth(state) === before, 'El patrimonio no cambia');
    },
  },
  {
    name: 'Asignar 200 € a Casa',
    run() {
      const state = {
        accounts: [acc('ahorro', 'savings', 50000)], debts: [], movements: [],
        goals: [{ id: 'casa' }], allocations: [],
      };
      const before = netWorth(state);
      const al = { id: 'a1', accountId: 'ahorro', goalId: 'casa', amountCents: 20000, date: D };
      expect(validateAllocation(al, state).length === 0, 'Asignación válida');
      state.allocations.push(al);
      expect(goalProgress(state.allocations, 'casa') === 20000, 'Progreso +200 €');
      expect(computeBalances(state).accounts.get('ahorro') === 50000, 'El saldo bancario no cambia');
      expect(netWorth(state) === before, 'El patrimonio no cambia');
      const tooMuch = { id: 'a2', accountId: 'ahorro', goalId: 'casa', amountCents: 40000, date: D };
      expect(validateAllocation(tooMuch, state).length > 0, 'No se puede reservar más que el saldo libre');
    },
  },
  {
    name: 'Provisión anual de 120 € y pago posterior',
    run() {
      const monthly = monthlyProvision({ amountCents: 12000, reservedCents: 0, today: '2026-01-10', dueDate: '2026-12-10' });
      expect(monthly === 1000, 'Provisión de 10 €/mes, no un gasto');
      const late = monthlyProvision({ amountCents: 12000, reservedCents: 6000, today: '2026-10-01', dueDate: '2026-12-10' });
      expect(late === 2000, 'Lo pendiente se reparte entre los meses que quedan');
      const state = { accounts: [acc('banco', 'bank', 100000)], debts: [], movements: [], goals: [{ id: 'itv' }], allocations: [] };
      state.allocations.push({ id: 'p1', accountId: 'banco', goalId: 'itv', amountCents: 12000, date: '2026-11-01' });
      let s = periodSummary(state.movements, '2026-11-01', '2026-12-31');
      expect(s.consumptionCents === 0, 'La reserva no es gasto');
      state.movements.push({ id: 'g', type: 'expense', date: '2026-12-10', amountCents: 12000, accountId: 'banco' });
      state.allocations.push({ id: 'p2', accountId: 'banco', goalId: 'itv', amountCents: -12000, date: '2026-12-10' });
      s = periodSummary(state.movements, '2026-11-01', '2026-12-31');
      expect(s.consumptionCents === 12000, 'Gasto total 120 € al pagar');
      expect(goalProgress(state.allocations, 'itv') === 0, 'La reserva se consume');
    },
  },
  {
    name: 'Recurrente de 100 € confirmado dos veces',
    run() {
      const rule = { id: 'r', startDate: '2026-11-05', freq: 'monthly', day: 5, template: { type: 'expense', amountCents: 10000, accountId: 'banco' } };
      const state = { accounts: [acc('banco', 'bank', 100000)], debts: [], movements: [] };
      const [occ] = occurrencesBetween(rule, '2026-11-01', '2026-11-30');
      expect(computeBalances(state).accounts.get('banco') === 100000, 'Pendiente no altera el saldo');
      const first = confirmOccurrence({ rule, occurrence: occ, movements: state.movements, movementId: 'm1' });
      state.movements.push(first.movement);
      const second = confirmOccurrence({ rule, occurrence: first.occurrence, movements: state.movements, movementId: 'm2' });
      expect(first.created && !second.created, 'La segunda confirmación no crea nada');
      expect(computeBalances(state).accounts.get('banco') === 90000, 'Reduce el saldo una sola vez');
    },
  },
  {
    name: 'Recurrente el día 31 en febrero y en año bisiesto',
    run() {
      const rule = { id: 'r', startDate: '2027-01-31', freq: 'monthly', day: 31, template: { amountCents: 1 } };
      const dates = occurrencesBetween(rule, '2027-01-01', '2028-03-31').map((o) => o.date);
      expect(dates.includes('2027-02-28') && dates.includes('2028-02-29') && dates.includes('2027-04-30'), 'Fin de mes mal resuelto');
      expect(addMonths('2028-01-31', 1) === '2028-02-29', 'Suma de meses en bisiesto');
    },
  },
  {
    name: 'Mes de 31 días con 310 € variables',
    run() {
      const days = dailyAmounts(31000, 2026, 12);
      expect(days.length === 31 && days.every((d) => d === 1000), '10 €/día');
      const slices = monthWeekSlices(31000, 2026, 12);
      expect(slices.reduce((s, x) => s + x.cents, 0) === 31000, 'Las semanas suman 310 €');
      const full = slices.find((x) => x.days === 7);
      expect(full && full.cents === 7000, 'Una semana completa = 70 €');
      const odd = dailyAmounts(10000, 2026, 11);
      expect(odd.reduce((a, b) => a + b, 0) === 10000, 'Sin perder céntimos en repartos no exactos');
    },
  },
  {
    name: 'Precio 250.000 €, tasación 230.000 €, financiación 100 %',
    run() {
      const r = maxLoan({ priceCents: 25_000_000, appraisalCents: 23_000_000, ltv: 1 });
      expect(r.loanCents === 23_000_000 && r.downPaymentCents === 2_000_000, 'Entrada de 20.000 €');
    },
  },
  {
    name: 'Usada de 250.000 € con y sin bonificación',
    run() {
      const bonus = { value: 0.1, maxBaseCents: 25_000_000 };
      const a = itpMadrid(25_000_000, { habitual: true, generalRate: 0.06, bonus });
      const b = itpMadrid(25_000_000, { habitual: false, generalRate: 0.06, bonus });
      expect(a.cents === 1_350_000, 'ITP con bonificación 13.500 €');
      expect(b.cents === 1_500_000, 'ITP sin bonificación 15.000 €');
    },
  },
  {
    name: 'AJD de vivienda nueva por tramos',
    run() {
      const brackets = [{ upToCents: 12_000_000, rate: 0.004 }, { upToCents: 18_000_000, rate: 0.005 }, { upToCents: Infinity, rate: 0.0075 }];
      expect(ajdMadrid(10_000_000, { brackets, habitual: false }).cents === 40_000, '0,4 % hasta 120.000 €');
      expect(ajdMadrid(15_000_000, { brackets, habitual: false }).cents === 75_000, '0,5 % hasta 180.000 €');
      expect(ajdMadrid(25_000_000, { brackets, habitual: false }).cents === 187_500, '0,75 % por encima');
    },
  },
  {
    name: 'Hipoteca de 200.000 € al 3 % a 360 meses',
    run() {
      expect(monthlyPayment(20_000_000, 0.03, 360) === 84_321, 'Cuota de 843,21 €');
    },
  },
  {
    name: 'Hipoteca al 0 %',
    run() {
      const c = monthlyPayment(12_000_000, 0, 360);
      expect(Number.isFinite(c) && c === 33_333, 'Capital entre meses, sin errores');
    },
  },
  {
    name: 'Ahorro completo pero cuota excesiva',
    run() {
      const r = purchaseReadiness({
        today: D, savingsCasaCents: 7_000_000, monthlySavingsCents: 50_000, requiredCents: 6_700_000,
        mortgagePaymentCents: 110_000, netIncomeCents: 200_000,
      });
      expect(r.status === 'bloqueado' && r.blockers.includes('solvencia') && r.date === null, 'Debe bloquear por solvencia');
    },
  },
  {
    name: 'Ahorro cero o negativo',
    run() {
      const r = purchaseReadiness({
        today: D, savingsCasaCents: 0, monthlySavingsCents: 0, requiredCents: 6_700_000,
        mortgagePaymentCents: 50_000, netIncomeCents: 200_000,
      });
      expect(r.status === 'sin-fecha' && r.date === null, 'Sin fecha calculable');
    },
  },
  {
    name: 'Ayuda que caduca antes de la firma',
    run() {
      const r = purchaseReadiness({
        today: D, savingsCasaCents: 0, monthlySavingsCents: 50_000, requiredCents: 6_700_000,
        mortgagePaymentCents: 50_000, netIncomeCents: 200_000,
        aid: { name: 'Ayuda X', status: 'vigente', requiredCents: 1_700_000, validUntil: '2027-01-31' },
      });
      expect(r.usedAid === null, 'No debe usar la ayuda');
      expect(r.date === addMonths(D, 134), 'Fecha del escenario sin ayuda');
    },
  },
  {
    name: 'Fecha respeta el colchón de emergencia',
    run() {
      const r = purchaseReadiness({
        today: D, savingsCasaCents: 0, emergencyCents: 0, emergencyTargetCents: 300_000,
        monthlySavingsCents: 100_000, requiredCents: 1_000_000,
        mortgagePaymentCents: 50_000, netIncomeCents: 200_000,
      });
      expect(r.months === 13, 'Primero el colchón (3 meses) y después la casa (10)');
    },
  },
  {
    name: 'Lectura de importes escritos a mano',
    run() {
      expect(parseEuros('12,5').cents === 1250, '12,5');
      expect(parseEuros('1.234,56').cents === 123456, '1.234,56');
      expect(parseEuros('1234.56').cents === 123456, '1234.56');
      expect(parseEuros('1.234').cents === 123400, '1.234 como miles');
      expect(parseEuros('').empty === true, 'Vacío no es cero');
      expect(parseEuros('12,345').ok === false, 'Tres decimales no válido');
    },
  },
  {
    name: 'Traspaso a la misma cuenta',
    run() {
      const state = { accounts: [acc('banco')], debts: [] };
      const m = { id: 'x', type: 'transfer', date: D, amountCents: 100, accountId: 'banco', toAccountId: 'banco' };
      expect(validateMovement(m, state).length > 0, 'Debe rechazarse');
    },
  },
];

export function runSelfCheck() {
  return CASES.map((c) => {
    try {
      c.run();
      return { name: c.name, ok: true };
    } catch (e) {
      return { name: c.name, ok: false, detail: e.message };
    }
  });
}
