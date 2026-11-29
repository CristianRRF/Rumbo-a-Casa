// Fechas civiles "AAAA-MM-DD" sin hora. Se calculan en UTC para que
// nunca cambien de día por la zona horaria; la zona solo decide "qué día es hoy".

export const DEFAULT_TZ = 'Europe/Madrid';

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCivil(s) {
  if (typeof s !== 'string') return false;
  const m = RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
}

export function parseCivil(s) {
  const m = RE.exec(s);
  if (!m) throw new RangeError('Fecha no válida: ' + s);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

export function toCivil(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Día de hoy en la zona indicada (por defecto, Madrid). */
export function todayCivil(tz = DEFAULT_TZ, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function isLeap(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y, m) {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

function toEpochDay(s) {
  const { y, m, d } = parseCivil(s);
  return Date.UTC(y, m - 1, d) / 86400000;
}

function fromEpochDay(n) {
  const dt = new Date(n * 86400000);
  return toCivil(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(s, n) {
  return fromEpochDay(toEpochDay(s) + n);
}

export function diffDays(a, b) {
  return toEpochDay(b) - toEpochDay(a);
}

/** Lunes = 1 ... domingo = 7 */
export function isoWeekday(s) {
  const wd = new Date(toEpochDay(s) * 86400000).getUTCDay();
  return wd === 0 ? 7 : wd;
}

export function weekStart(s) {
  return addDays(s, 1 - isoWeekday(s));
}

/**
 * Suma meses respetando fin de mes: 31 de enero + 1 mes = 28/29 de febrero.
 */
export function addMonths(s, n) {
  const { y, m, d } = parseCivil(s);
  const total = (y * 12 + (m - 1)) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return toCivil(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function compareCivil(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function monthKey(s) {
  return s.slice(0, 7);
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function formatShort(s) {
  const { m, d } = parseCivil(s);
  return `${d} ${MESES.at(m - 1)}`;
}

export function formatMonthYear(s) {
  const { y, m } = parseCivil(s);
  return `${MESES_LARGOS.at(m - 1)} de ${y}`;
}
