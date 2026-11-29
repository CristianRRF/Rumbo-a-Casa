// Dinero en céntimos enteros. Nunca usar decimales para importes.

/** Comprueba que un valor es un entero seguro de céntimos. */
export function isCents(value) {
  return Number.isSafeInteger(value);
}

/**
 * Convierte texto escrito por el usuario a céntimos.
 * Acepta "12", "12,5", "12,50", "1.234,56", "1234.56", "-3,20".
 * Devuelve { ok: true, cents } o { ok: false, error, empty }.
 * Un campo vacío NO es cero: devuelve empty: true.
 */
export function parseEuros(input) {
  if (input === null || input === undefined) return { ok: false, empty: true, error: 'Importe vacío' };
  let s = String(input).trim().replace(/\s|€/g, '');
  if (s === '') return { ok: false, empty: true, error: 'Importe vacío' };
  let negative = false;
  if (s.startsWith('-')) { negative = true; s = s.slice(1); }
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  let intPart = s;
  let decPart = '';
  if (lastComma >= 0 && lastDot >= 0) {
    // El último separador es el decimal; el otro, de miles.
    const decSep = lastComma > lastDot ? ',' : '.';
    const thouSep = decSep === ',' ? '.' : ',';
    const idx = s.lastIndexOf(decSep);
    intPart = s.slice(0, idx).split(thouSep).join('');
    decPart = s.slice(idx + 1);
  } else if (lastComma >= 0) {
    intPart = s.slice(0, lastComma);
    decPart = s.slice(lastComma + 1);
  } else if (lastDot >= 0) {
    // "1.234" (3 cifras tras un único punto) se lee como miles en español.
    const parts = s.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      intPart = parts.join('');
      decPart = '';
    } else {
      intPart = parts[0];
      decPart = parts[1] ?? '';
    }
  }
  if (intPart === '') intPart = '0';
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(decPart)) {
    return { ok: false, empty: false, error: 'Importe no válido' };
  }
  const cents = Number(intPart) * 100 + Number((decPart + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents)) return { ok: false, empty: false, error: 'Importe demasiado grande' };
  return { ok: true, cents: negative ? -cents : cents };
}

const formatter = new Intl.NumberFormat('es-ES', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2,
  useGrouping: 'always',
});
const formatterNoDec = new Intl.NumberFormat('es-ES', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0,
  useGrouping: 'always',
});

/** 123456 -> "1.234,56 €" */
export function formatCents(cents, { decimals = true } = {}) {
  if (!isCents(cents)) return '—';
  return decimals ? formatter.format(cents / 100) : formatterNoDec.format(Math.round(cents / 100));
}

/** Multiplica céntimos por una tasa y redondea al céntimo (mitad hacia arriba). */
export function applyRate(cents, rate) {
  return Math.round(cents * rate);
}

/** Suma segura de céntimos. */
export function sumCents(values) {
  let total = 0;
  for (const v of values) {
    if (!isCents(v)) throw new TypeError('Importe no entero en céntimos: ' + v);
    total += v;
  }
  return total;
}
