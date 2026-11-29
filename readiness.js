// Fecha de preparación financiera para comprar (versión de fase 1).
// Se cumplen A LA VEZ: ahorro suficiente, colchón intacto, cuota asumible y,
// si el escenario usa una ayuda, que siga vigente en la fecha calculada.

import { addMonths, compareCivil } from './dates.js';
import { debtToIncome } from './housing.js';

function monthsNeeded({ requiredCents, savingsCasaCents, emergencyGapCents, monthlySavingsCents, horizonMonths }) {
  const missing = Math.max(0, requiredCents - savingsCasaCents) + Math.max(0, emergencyGapCents);
  if (missing === 0) return 0;
  if (!(monthlySavingsCents > 0)) return null;
  const months = Math.ceil(missing / monthlySavingsCents);
  return months > horizonMonths ? null : months;
}

/**
 * @returns {{ status: 'listo'|'fecha'|'sin-fecha'|'bloqueado', date: string|null, months: number|null,
 *            blockers: string[], usedAid: string|null, notes: string[], dti: number }}
 */
export function purchaseReadiness({
  today,
  savingsCasaCents,
  emergencyCents = 0,
  emergencyTargetCents = 0,
  monthlySavingsCents,
  requiredCents,
  mortgagePaymentCents,
  otherDebtPaymentsCents = 0,
  netIncomeCents,
  dtiLimit = 0.35,
  aid = null, // { name, requiredCents, mortgagePaymentCents, validUntil, status }
  horizonMonths = 240,
}) {
  const notes = [];
  const emergencyGapCents = Math.max(0, emergencyTargetCents - emergencyCents);

  const evaluate = (scenario) => {
    const { ratio } = debtToIncome({
      mortgagePaymentCents: scenario.mortgagePaymentCents, otherDebtPaymentsCents, netIncomeCents,
    });
    if (!(ratio <= dtiLimit)) {
      return { status: 'bloqueado', date: null, months: null, blockers: ['solvencia'], dti: ratio };
    }
    const months = monthsNeeded({
      requiredCents: scenario.requiredCents, savingsCasaCents, emergencyGapCents, monthlySavingsCents, horizonMonths,
    });
    if (months === null) {
      return { status: 'sin-fecha', date: null, months: null, blockers: ['ahorro'], dti: ratio };
    }
    return {
      status: months === 0 ? 'listo' : 'fecha',
      date: addMonths(today, months),
      months, blockers: [], dti: ratio,
    };
  };

  const base = evaluate({ requiredCents, mortgagePaymentCents });

  if (aid && aid.status === 'vigente') {
    const withAid = evaluate({
      requiredCents: aid.requiredCents,
      mortgagePaymentCents: aid.mortgagePaymentCents ?? mortgagePaymentCents,
    });
    const aidValid = withAid.date && (!aid.validUntil || compareCivil(withAid.date, aid.validUntil) <= 0);
    if (withAid.date && aidValid) {
      notes.push(`Escenario con ${aid.name}: condicionado a aprobación`);
      return { ...withAid, usedAid: aid.name, notes, base };
    }
    if (withAid.date && !aidValid) notes.push(`${aid.name} caduca antes de la fecha calculada: no se incluye`);
  } else if (aid && aid.status !== 'vigente') {
    notes.push(`${aid.name} no está vigente: no se incluye`);
  }
  return { ...base, usedAid: null, notes, base };
}
