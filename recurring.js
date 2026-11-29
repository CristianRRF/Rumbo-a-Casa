// Recurrentes y sus ocurrencias. Una ocurrencia pendiente NO toca el saldo;
// confirmarla crea un único movimiento, aunque se pulse dos veces.

import { parseCivil, toCivil, daysInMonth, addDays, compareCivil, isCivil } from './dates.js';

/**
 * rule = { id, startDate, endDate?, freq: 'monthly'|'weekly'|'yearly', interval?: 1,
 *          day?: 1..31 (mensual), template: { type, amountCents, accountId, ... } }
 * Días 29–31 en meses cortos: se usa el último día del mes.
 */
export function occurrencesBetween(rule, from, to) {
  if (!rule || rule.active === false) return [];
  const interval = Math.max(1, rule.interval ?? 1);
  const out = [];
  const push = (date) => {
    if (compareCivil(date, rule.startDate) < 0) return;
    if (rule.endDate && compareCivil(date, rule.endDate) > 0) return;
    if (compareCivil(date, from) < 0 || compareCivil(date, to) > 0) return;
    out.push({
      id: `${rule.id}@${date}`, ruleId: rule.id, date,
      expectedCents: rule.template.amountCents, status: 'pending',
    });
  };

  if (rule.freq === 'weekly') {
    let d = rule.startDate;
    let guard = 0;
    while (compareCivil(d, to) <= 0 && guard++ < 5000) {
      push(d);
      d = addDays(d, 7 * interval);
    }
  } else if (rule.freq === 'monthly' || rule.freq === 'yearly') {
    const start = parseCivil(rule.startDate);
    const end = parseCivil(to);
    const wantedDay = rule.day ?? start.d;
    const step = rule.freq === 'yearly' ? 12 * interval : interval;
    let idx = start.y * 12 + (start.m - 1);
    const last = end.y * 12 + (end.m - 1);
    while (idx <= last) {
      const y = Math.floor(idx / 12);
      const m = (idx % 12) + 1;
      push(toCivil(y, m, Math.min(wantedDay, daysInMonth(y, m))));
      idx += step;
    }
  }
  return out;
}

/**
 * Fusiona las ocurrencias generadas con las guardadas (confirmadas u omitidas).
 */
export function mergeOccurrences(generated, stored) {
  const byId = new Map(stored.map((o) => [o.id, o]));
  return generated.map((o) => byId.get(o.id) ?? o);
}

/**
 * Confirma una ocurrencia. Idempotente: si ya estaba confirmada, no crea nada nuevo.
 * Devuelve { occurrence, movement, created }.
 */
export function confirmOccurrence({ rule, occurrence, movements, actualCents, date, movementId }) {
  const existing = movements.find((m) => m.occurrenceId === occurrence.id);
  if (occurrence.status === 'confirmed' || existing) {
    return { occurrence: { ...occurrence, status: 'confirmed', movementId: existing?.id ?? occurrence.movementId }, movement: existing ?? null, created: false };
  }
  const when = date && isCivil(date) ? date : occurrence.date;
  const movement = {
    ...rule.template,
    id: movementId,
    date: when,
    amountCents: actualCents ?? occurrence.expectedCents,
    occurrenceId: occurrence.id,
    status: 'confirmed',
  };
  return {
    occurrence: { ...occurrence, status: 'confirmed', movementId, actualCents: movement.amountCents },
    movement,
    created: true,
  };
}

export function skipOccurrence(occurrence) {
  return { ...occurrence, status: 'skipped' };
}
