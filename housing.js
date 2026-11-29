// Hipoteca e impuestos de compra (Comunidad de Madrid).
// Funciones puras: reciben los parámetros, no los leen de ningún sitio.

/**
 * Cuota mensual con sistema francés.
 * @param principalCents capital prestado
 * @param annualRate TIN anual en tanto por uno (0,03 = 3 %). Nunca usar la TAE aquí.
 * @param months número de cuotas
 */
export function monthlyPayment(principalCents, annualRate, months) {
  if (!(months > 0)) throw new RangeError('Plazo no válido');
  if (principalCents <= 0) return 0;
  const i = annualRate / 12;
  if (i === 0) return Math.round(principalCents / months);
  const c = (principalCents * i) / (1 - Math.pow(1 + i, -months));
  return Math.round(c);
}

/**
 * Préstamo máximo: porcentaje financiado sobre el MENOR entre precio y tasación.
 * Si no hay tasación, se usa el precio y se marca como supuesto.
 */
export function maxLoan({ priceCents, appraisalCents = null, ltv }) {
  const hasAppraisal = Number.isSafeInteger(appraisalCents) && appraisalCents > 0;
  const basisCents = hasAppraisal ? Math.min(priceCents, appraisalCents) : priceCents;
  const loanCents = Math.floor(basisCents * ltv);
  return { loanCents, basisCents, appraisalAssumed: !hasAppraisal, downPaymentCents: priceCents - loanCents };
}

/** ITP en Madrid para vivienda usada. */
export function itpMadrid(baseCents, { habitual = true, generalRate, bonus }) {
  const gross = Math.round(baseCents * generalRate);
  const bonusApplies = habitual && bonus && baseCents <= bonus.maxBaseCents;
  const net = bonusApplies ? Math.round(gross * (1 - bonus.value)) : gross;
  return { cents: net, grossCents: gross, bonusApplied: Boolean(bonusApplies) };
}

/** AJD en Madrid para vivienda nueva: el tipo depende del tramo de valor y se aplica a todo el valor. */
export function ajdMadrid(baseCents, { brackets, habitual = true, bonus = null }) {
  const bracket = brackets.find((b) => baseCents <= b.upToCents) ?? brackets.at(-1);
  const gross = Math.round(baseCents * bracket.rate);
  const bonusApplies = habitual && bonus && baseCents <= bonus.maxBaseCents;
  const net = bonusApplies ? Math.round(gross * (1 - bonus.value)) : gross;
  return { cents: net, grossCents: gross, rate: bracket.rate, bonusApplied: Boolean(bonusApplies) };
}

/**
 * Cuánto hay que tener ahorrado el día de la firma.
 * params: { itpRate, itpBonus, ivaRate, ajdBrackets, ajdBonus }
 */
export function purchaseNeeds({
  priceCents, appraisalCents = null, taxBaseCents = null, ltv = 0.8, newBuild = false,
  habitual = true, feesCents = 350_000, reserveCents = 0, params,
}) {
  const assumptions = [];
  const loan = maxLoan({ priceCents, appraisalCents, ltv });
  if (loan.appraisalAssumed) assumptions.push('Tasación no disponible: se supone igual al precio');
  const base = taxBaseCents ?? priceCents;
  if (taxBaseCents === null) assumptions.push('Base fiscal = precio (comprobar valor de referencia de Catastro)');

  let taxCents;
  const breakdown = [];
  if (newBuild) {
    const iva = Math.round(priceCents * params.ivaRate);
    const ajd = ajdMadrid(base, { brackets: params.ajdBrackets, habitual, bonus: params.ajdBonus });
    breakdown.push({ label: 'IVA', cents: iva }, { label: 'AJD', cents: ajd.cents });
    taxCents = iva + ajd.cents;
  } else {
    const itp = itpMadrid(base, { habitual, generalRate: params.itpRate, bonus: params.itpBonus });
    breakdown.push({ label: itp.bonusApplied ? 'ITP con bonificación' : 'ITP', cents: itp.cents });
    taxCents = itp.cents;
  }
  const subtotalCents = loan.downPaymentCents + taxCents + feesCents;
  return {
    loanCents: loan.loanCents,
    downPaymentCents: loan.downPaymentCents,
    taxCents, taxBreakdown: breakdown, feesCents,
    subtotalCents,
    totalCents: subtotalCents + reserveCents,
    assumptions,
  };
}

/** Ratio de endeudamiento: (hipoteca + otras cuotas) / ingresos netos. */
export function debtToIncome({ mortgagePaymentCents, otherDebtPaymentsCents = 0, netIncomeCents }) {
  if (!(netIncomeCents > 0)) return { ratio: Infinity, ok: false };
  const ratio = (mortgagePaymentCents + otherDebtPaymentsCents) / netIncomeCents;
  return { ratio };
}
