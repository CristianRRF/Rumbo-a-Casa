// Cifras derivadas para las pantallas. Solo combina funciones del motor; no guarda nada.

import { computeBalances, netWorth, periodSummary, goalProgress, ACCOUNT_TYPES } from '../domain/ledger.js';
import { weekBudget, available, spentInRange } from '../domain/budget.js';
import { occurrencesBetween, mergeOccurrences } from '../domain/recurring.js';
import { purchaseNeeds, monthlyPayment } from '../domain/housing.js';
import { purchaseReadiness } from '../domain/readiness.js';
import { addDays, parseCivil, toCivil, daysInMonth, compareCivil } from '../domain/dates.js';
import { PARAMS } from '../data/params.js';

export function settingsMap(S) {
  return Object.fromEntries((S.settings ?? []).map((s) => [s.key, s.value]));
}

/** Ocurrencias de recurrentes entre dos fechas, con su estado guardado. */
export function occurrencesInRange(S, from, to) {
  const all = [];
  for (const rule of S.recurrences ?? []) {
    const gen = occurrencesBetween(rule, from, to);
    for (const o of mergeOccurrences(gen, S.occurrences ?? [])) all.push({ ...o, rule });
  }
  return all.sort((a, b) => compareCivil(a.date, b.date));
}

export function deriveToday(S, today) {
  const cfg = settingsMap(S);
  const balances = computeBalances(S);

  // --- Semana: presupuesto de gasto variable y gasto real ---
  const monthly = cfg.variableBudgetMonthlyCents ?? 0;
  const week = weekBudget(today, () => monthly);
  const spentWeek = spentInRange(S.movements, week.start, today);
  const budgetRemaining = week.totalCents - spentWeek;

  // --- Efectivo gastable hasta el próximo ingreso fiable ---
  const dailyAccounts = (S.accounts ?? []).filter((a) => !a.archived && (a.type === 'bank' || a.type === 'cash'));
  const liquidDaily = dailyAccounts.reduce((s, a) => s + (balances.accounts.get(a.id) ?? 0), 0);
  const reservedDaily = (S.allocations ?? [])
    .filter((al) => dailyAccounts.some((a) => a.id === al.accountId))
    .reduce((s, al) => s + al.amountCents, 0);
  const horizon = addDays(today, 45);
  // Incluye pendientes atrasados (últimos 31 días) que aún no se han confirmado.
  const upcoming = occurrencesInRange(S, addDays(today, -31), horizon).filter((o) => o.status === 'pending');
  const nextIncome = upcoming.find((o) => o.rule.template.type === 'income');
  const untilDate = nextIncome ? nextIncome.date : addDays(today, 30);
  const commitments = upcoming
    .filter((o) => o.rule.template.type !== 'income' && compareCivil(o.date, untilDate) < 0)
    .reduce((s, o) => s + o.expectedCents, 0);
  const cardDebt = (S.accounts ?? [])
    .filter((a) => a.type === 'credit')
    .reduce((s, a) => s + Math.max(0, -(balances.accounts.get(a.id) ?? 0)), 0);
  const avail = available({
    budgetRemainingCents: budgetRemaining,
    liquidCents: liquidDaily,
    reservedCents: reservedDaily,
    upcomingCommitmentsCents: commitments + cardDebt,
  });

  // --- Gasto por día de la semana (gráfico) ---
  const days = [];
  const perDay = Math.round(week.totalCents / 7);
  for (let i = 0; i < 7; i++) {
    const d = addDays(week.start, i);
    days.push({ date: d, spent: spentInRange(S.movements, d, d), future: compareCivil(d, today) > 0 });
  }

  // --- Mes en curso ---
  const t = parseCivil(today);
  const monthFrom = toCivil(t.y, t.m, 1);
  const monthTo = toCivil(t.y, t.m, daysInMonth(t.y, t.m));
  const month = periodSummary(S.movements, monthFrom, monthTo);

  return {
    week: { ...week, spentCents: spentWeek, budgetRemainingCents: budgetRemaining, days, perDayCents: perDay },
    available: avail,
    commitmentsCents: commitments + cardDebt,
    nextIncome,
    upcoming: upcoming.filter((o) => compareCivil(o.date, addDays(today, 14)) <= 0),
    month,
    netWorthCents: netWorth(S),
    balances,
    casa: deriveCasa(S, today, balances),
  };
}

export function deriveCasa(S, today, balances = computeBalances(S)) {
  const cfg = settingsMap(S);
  const plan = cfg.casaPlan;
  if (!plan) return null;
  const casaGoal = (S.goals ?? []).find((g) => g.target === 'casa');
  const emergencyGoal = (S.goals ?? []).find((g) => g.target === 'emergencia');
  const params = {
    itpRate: PARAMS['itp.madrid.general'].value,
    itpBonus: PARAMS['itp.madrid.bonificacionHabitual'],
    ivaRate: PARAMS['iva.viviendaNueva'].value,
    ajdBrackets: PARAMS['ajd.madrid.tramos'].value,
    ajdBonus: null, // pendiente de verificar: no se aplica en el escenario base
  };
  const needs = purchaseNeeds({ ...plan, params });
  const mortgagePaymentCents = monthlyPayment(needs.loanCents, plan.annualRate, plan.years * 12);
  const otherDebtPaymentsCents = (S.debts ?? [])
    .filter((d) => (balances.debts.get(d.id) ?? 0) > 0)
    .reduce((s, d) => s + (d.paymentCents ?? 0), 0);
  const savingsCasaCents = casaGoal ? goalProgress(S.allocations ?? [], casaGoal.id) : 0;
  const emergencyCents = emergencyGoal ? goalProgress(S.allocations ?? [], emergencyGoal.id) : 0;
  const readiness = purchaseReadiness({
    today,
    savingsCasaCents,
    emergencyCents,
    emergencyTargetCents: emergencyGoal?.targetCents ?? 0,
    monthlySavingsCents: plan.monthlySavingsCents,
    requiredCents: needs.totalCents,
    mortgagePaymentCents,
    otherDebtPaymentsCents,
    netIncomeCents: plan.netIncomeCents,
    dtiLimit: cfg.dtiLimit ?? 0.35,
  });
  return {
    plan, needs, mortgagePaymentCents, otherDebtPaymentsCents, savingsCasaCents, emergencyCents,
    emergencyTargetCents: emergencyGoal?.targetCents ?? 0, readiness,
    progress: needs.totalCents > 0 ? Math.min(1, savingsCasaCents / needs.totalCents) : 0,
  };
}

export function accountLabel(a) {
  return ACCOUNT_TYPES[a.type]?.label ?? a.type;
}
