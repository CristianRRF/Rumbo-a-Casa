// Presupuesto semanal con días reales del calendario.

import { parseCivil, daysInMonth, toCivil, addDays, weekStart, diffDays, compareCivil } from './dates.js';

/**
 * Reparte una bolsa mensual por días. Si no es exacta, los céntimos sobrantes van
 * a los primeros días, de modo que la suma siempre es exactamente la bolsa.
 */
export function dailyAmounts(monthlyCents, y, m) {
  const n = daysInMonth(y, m);
  const base = Math.floor(monthlyCents / n);
  let rest = monthlyCents - base * n;
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(base + (rest > 0 ? 1 : 0));
    if (rest > 0) rest -= 1;
  }
  return out;
}

/** Importe asignado a un día concreto. monthlyFor(y, m) devuelve la bolsa de ese mes. */
export function dayAmount(date, monthlyFor) {
  const { y, m, d } = parseCivil(date);
  return dailyAmounts(monthlyFor(y, m), y, m)[d - 1];
}

/** Presupuesto de la semana (lunes a domingo) que contiene `date`. */
export function weekBudget(date, monthlyFor) {
  const start = weekStart(date);
  let total = 0;
  for (let i = 0; i < 7; i++) total += dayAmount(addDays(start, i), monthlyFor);
  return { start, end: addDays(start, 6), totalCents: total };
}

/** Tramos semanales dentro de un mes (incluye semanas parciales). Su suma es la bolsa. */
export function monthWeekSlices(monthlyCents, y, m) {
  const amounts = dailyAmounts(monthlyCents, y, m);
  const slices = [];
  let current = null;
  for (let d = 1; d <= amounts.length; d++) {
    const date = toCivil(y, m, d);
    const ws = weekStart(date);
    if (!current || current.weekStart !== ws) {
      current = { weekStart: ws, from: date, to: date, cents: 0, days: 0 };
      slices.push(current);
    }
    current.to = date;
    current.cents += amounts[d - 1];
    current.days += 1;
  }
  return slices;
}

/**
 * Cifra «Disponible»: el menor entre lo que queda del presupuesto y el efectivo
 * que de verdad se puede gastar hasta el próximo ingreso fiable.
 */
export function available({ budgetRemainingCents, liquidCents, reservedCents = 0, upcomingCommitmentsCents = 0 }) {
  const cashSpendableCents = liquidCents - reservedCents - upcomingCommitmentsCents;
  const availableCents = Math.min(budgetRemainingCents, cashSpendableCents);
  return {
    availableCents,
    cashSpendableCents,
    limitedBy: cashSpendableCents < budgetRemainingCents ? 'efectivo' : 'presupuesto',
    deficitCents: availableCents < 0 ? -availableCents : 0,
  };
}

/**
 * Provisión mensual para un gasto no mensual: lo que falta se reparte entre
 * los meses que quedan hasta el vencimiento (incluido el actual).
 */
export function monthlyProvision({ amountCents, reservedCents = 0, today, dueDate }) {
  const pending = Math.max(0, amountCents - reservedCents);
  if (pending === 0) return 0;
  if (compareCivil(dueDate, today) <= 0) return pending;
  const t = parseCivil(today);
  const d = parseCivil(dueDate);
  const months = (d.y - t.y) * 12 + (d.m - t.m) + 1;
  return Math.ceil(pending / Math.max(1, months));
}

/** Gasto variable de la semana en curso hasta hoy (incluido). */
export function spentInRange(movements, from, to, { types = ['expense'] } = {}) {
  let total = 0;
  for (const m of movements) {
    if ((m.status ?? 'confirmed') !== 'confirmed') continue;
    if (!types.includes(m.type)) continue;
    if (m.excludeFromBudget) continue;
    if (diffDays(from, m.date) < 0 || diffDays(m.date, to) < 0) continue;
    total += m.amountCents;
  }
  return total;
}
