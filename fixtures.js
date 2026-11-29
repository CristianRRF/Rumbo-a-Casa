// Datos FICTICIOS para probar la app sin introducir nada personal.
// Las fechas se generan alrededor de «hoy» para que la app parezca viva.

import { parseCivil, toCivil, daysInMonth, addMonths, compareCivil } from '../domain/dates.js';
import { occurrencesBetween, confirmOccurrence } from '../domain/recurring.js';

export const DEFAULT_CATEGORIES = [
  { id: 'cat-super', name: 'Supermercado', icon: '🛒', type: 'expense' },
  { id: 'cat-comer', name: 'Comer fuera', icon: '🍽️', type: 'expense' },
  { id: 'cat-coche', name: 'Coche y transporte', icon: '🚗', type: 'expense', area: 'vehiculo' },
  { id: 'cat-hogar', name: 'Hogar y suministros', icon: '🏠', type: 'expense' },
  { id: 'cat-mascota', name: 'Mascota', icon: '🐕', type: 'expense', area: 'mascota' },
  { id: 'cat-ocio', name: 'Ocio', icon: '🎉', type: 'expense' },
  { id: 'cat-salud', name: 'Salud', icon: '💊', type: 'expense' },
  { id: 'cat-ropa', name: 'Ropa', icon: '👕', type: 'expense' },
  { id: 'cat-suscripciones', name: 'Suscripciones', icon: '📺', type: 'expense' },
  { id: 'cat-otros', name: 'Otros', icon: '📦', type: 'expense' },
  { id: 'cat-nomina', name: 'Nómina', icon: '💼', type: 'income' },
  { id: 'cat-extra', name: 'Ingresos extra', icon: '➕', type: 'income' },
];

// Generador pseudoaleatorio con semilla: mismos datos cada vez.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildFixtures(today) {
  const t = parseCivil(today);
  const startPrev = addMonths(toCivil(t.y, t.m, 1), -1);
  const openingDate = startPrev;

  const accounts = [
    { id: 'demo-banco', name: 'Banco (demo)', type: 'bank', scope: 'personal', openingCents: 260_000, openingDate },
    { id: 'demo-efectivo', name: 'Efectivo (demo)', type: 'cash', scope: 'personal', openingCents: 15_000, openingDate },
    { id: 'demo-ahorro', name: 'Ahorro (demo)', type: 'savings', scope: 'personal', openingCents: 240_000, openingDate },
    { id: 'demo-tarjeta', name: 'Tarjeta (demo)', type: 'credit', scope: 'personal', openingCents: 0, openingDate },
  ];
  const debts = [
    { id: 'demo-prestamo', creditor: 'Préstamo coche (ficticio)', kind: 'loan', openingCents: 480_000, openingDate, tin: 0.075, paymentCents: 18_000, dueDay: 5, payAccountId: 'demo-banco' },
    { id: 'demo-familia', creditor: 'Deuda familiar (ficticia)', kind: 'family', openingCents: 60_000, openingDate, tin: 0, paymentCents: 5_000, dueDay: 20, payAccountId: 'demo-banco' },
  ];
  const recurrences = [
    { id: 'demo-r-nomina', name: 'Nómina', startDate: openingDate, freq: 'monthly', day: 28, template: { type: 'income', amountCents: 190_000, accountId: 'demo-banco', categoryId: 'cat-nomina', note: 'Nómina' } },
    { id: 'demo-r-alquiler', name: 'Alquiler', startDate: openingDate, freq: 'monthly', day: 1, template: { type: 'expense', amountCents: 45_000, accountId: 'demo-banco', categoryId: 'cat-hogar', note: 'Alquiler', excludeFromBudget: true } },
    { id: 'demo-r-prestamo', name: 'Cuota préstamo', startDate: openingDate, freq: 'monthly', day: 5, template: { type: 'debt_payment', amountCents: 18_000, accountId: 'demo-banco', debtId: 'demo-prestamo', principalCents: 15_000, interestCents: 3_000, feeCents: 0, note: 'Cuota préstamo' } },
    { id: 'demo-r-movil', name: 'Móvil', startDate: openingDate, freq: 'monthly', day: 10, template: { type: 'expense', amountCents: 2_500, accountId: 'demo-banco', categoryId: 'cat-suscripciones', note: 'Móvil', excludeFromBudget: true } },
    { id: 'demo-r-familia', name: 'Devolución familiar', startDate: openingDate, freq: 'monthly', day: 20, template: { type: 'debt_payment', amountCents: 5_000, accountId: 'demo-banco', debtId: 'demo-familia', principalCents: 5_000, interestCents: 0, feeCents: 0, note: 'Devolución familiar' } },
  ];

  const movements = [];
  const occurrences = [];
  let n = 0;
  const nextId = () => `demo-m-${++n}`;

  // Recurrentes ya vencidos: confirmados.
  for (const rule of recurrences) {
    for (const occ of occurrencesBetween(rule, openingDate, today)) {
      const r = confirmOccurrence({ rule, occurrence: occ, movements, movementId: nextId() });
      movements.push(r.movement);
      occurrences.push(r.occurrence);
    }
  }

  // Gastos variables ficticios.
  const rand = rng(20261127);
  // [categoría, mínimo, máximo, concepto, peso]
  const variable = [
    ['cat-super', 1200, 4800, 'Supermercado', 5], ['cat-comer', 800, 2200, 'Comida fuera', 3],
    ['cat-coche', 3500, 5000, 'Gasolina', 1], ['cat-mascota', 1500, 3500, 'Pienso', 1],
    ['cat-ocio', 600, 2000, 'Plan con amigos', 2], ['cat-otros', 250, 1200, 'Varios', 2],
  ];
  const totalWeight = variable.reduce((s, v) => s + v[4], 0);
  const pickWeighted = () => {
    let r = rand() * totalWeight;
    for (const v of variable) { r -= v[4]; if (r <= 0) return v; }
    return variable[0];
  };
  let d = openingDate;
  while (compareCivil(d, today) <= 0) {
    const day = parseCivil(d);
    const roll = rand();
    const count = roll < 0.5 ? 1 : roll < 0.6 ? 2 : 0;
    for (let i = 0; i < count; i++) {
      const [cat, min, max, note] = pickWeighted();
      const amount = Math.round((min + rand() * (max - min)) / 5) * 5;
      const account = rand() < 0.2 ? 'demo-tarjeta' : amount < 1200 && rand() < 0.4 ? 'demo-efectivo' : 'demo-banco';
      movements.push({ id: nextId(), type: 'expense', date: d, amountCents: amount, accountId: account, categoryId: cat, note, status: 'confirmed' });
    }
    d = day.d < daysInMonth(day.y, day.m) ? toCivil(day.y, day.m, day.d + 1) : toCivil(day.m === 12 ? day.y + 1 : day.y, day.m === 12 ? 1 : day.m + 1, 1);
  }
  // Liquidación de la tarjeta del mes anterior: traspaso, no gasto.
  const cardSpentPrev = movements
    .filter((m) => m.accountId === 'demo-tarjeta' && m.type === 'expense' && m.date.slice(0, 7) === openingDate.slice(0, 7))
    .reduce((s, m) => s + m.amountCents, 0);
  const cardPayDate = toCivil(t.y, t.m, 2);
  if (cardSpentPrev > 0 && compareCivil(cardPayDate, today) <= 0) {
    movements.push({ id: nextId(), type: 'transfer', date: cardPayDate, amountCents: cardSpentPrev, accountId: 'demo-banco', toAccountId: 'demo-tarjeta', note: 'Liquidación tarjeta', status: 'confirmed' });
  }
  // Ahorro del mes: traspaso a la cuenta de ahorro.
  const savingDate = toCivil(t.y, t.m, Math.min(t.d, 1));
  movements.push({ id: nextId(), type: 'transfer', date: savingDate, amountCents: 40_000, accountId: 'demo-banco', toAccountId: 'demo-ahorro', note: 'Ahorro del mes', status: 'confirmed' });

  const goals = [
    { id: 'demo-goal-casa', name: 'Casa', target: 'casa', targetCents: 6_700_000, principal: true, priority: 1 },
    { id: 'demo-goal-emergencia', name: 'Fondo de emergencia', target: 'emergencia', targetCents: 300_000, priority: 0 },
  ];
  const allocations = [
    { id: 'demo-al-1', accountId: 'demo-ahorro', goalId: 'demo-goal-emergencia', amountCents: 150_000, date: openingDate },
    { id: 'demo-al-2', accountId: 'demo-ahorro', goalId: 'demo-goal-casa', amountCents: 90_000, date: openingDate },
  ];

  const settings = [
    { key: 'demoData', value: true },
    { key: 'variableBudgetMonthlyCents', value: 55_000 },
    { key: 'minimumCushionCents', value: 20_000 },
    { key: 'dtiLimit', value: 0.35 },
    { key: 'casaPlan', value: {
      priceCents: 18_000_000, appraisalCents: null, taxBaseCents: null, newBuild: false, ltv: 0.8,
      feesCents: 350_000, reserveCents: 300_000, annualRate: 0.03, years: 30,
      netIncomeCents: 260_000, monthlySavingsCents: 60_000,
    } },
  ];

  return {
    accounts, debts, categories: DEFAULT_CATEGORIES, movements, recurrences, occurrences,
    goals, allocations, settings,
  };
}
