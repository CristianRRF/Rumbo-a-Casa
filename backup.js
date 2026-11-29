// Copias de seguridad: exportación con huella SHA-256 y validación estricta antes de restaurar.
// Funciones puras (sin IndexedDB) para poder probarlas con Node.

import { isCents } from '../domain/money.js';
import { isCivil } from '../domain/dates.js';
import { validateMovement } from '../domain/ledger.js';

export const APP_ID = 'rumbo-a-casa';
export const SCHEMA_VERSION = 1;
export const STORES = ['accounts', 'debts', 'categories', 'movements', 'recurrences', 'occurrences', 'goals', 'allocations', 'settings'];

/** JSON con claves ordenadas, para que la huella no dependa del orden. */
export function canonicalJSON(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJSON).join(',') + ']';
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJSON(value[k])).join(',') + '}';
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function buildExport(data, { appVersion, now = new Date() } = {}) {
  const clean = {};
  for (const s of STORES) clean[s] = Array.isArray(data[s]) ? data[s] : [];
  const counts = Object.fromEntries(STORES.map((s) => [s, clean[s].length]));
  const hash = await sha256Hex(canonicalJSON(clean));
  return {
    app: APP_ID,
    schemaVersion: SCHEMA_VERSION,
    appVersion,
    exportedAt: now.toISOString(),
    includesAttachments: false,
    counts,
    hash,
    data: clean,
  };
}

/**
 * Valida una copia antes de restaurar. No toca nada: devuelve { ok, errors, summary }.
 */
export async function validateImport(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['El archivo no es una copia válida'] };
  if (obj.app !== APP_ID) errors.push('El archivo no es una copia de Rumbo a Casa');
  if (!Number.isInteger(obj.schemaVersion)) errors.push('Falta la versión de la copia');
  else if (obj.schemaVersion > SCHEMA_VERSION) errors.push('La copia es de una versión más nueva de la app: actualiza antes de restaurar');
  if (!obj.data || typeof obj.data !== 'object') errors.push('La copia no tiene datos');
  if (errors.length) return { ok: false, errors };

  const data = obj.data;
  for (const s of STORES) {
    if (!Array.isArray(data[s])) errors.push(`Falta la tabla «${s}»`);
  }
  if (errors.length) return { ok: false, errors };

  const hash = await sha256Hex(canonicalJSON(Object.fromEntries(STORES.map((s) => [s, data[s]]))));
  if (hash !== obj.hash) errors.push('La huella no coincide: el archivo está dañado o se ha modificado');

  for (const s of STORES) {
    const ids = new Set();
    for (const row of data[s]) {
      const key = s === 'settings' ? row?.key : row?.id;
      if (!key) { errors.push(`Registro sin identificador en «${s}»`); continue; }
      if (ids.has(key)) errors.push(`Identificador repetido en «${s}»: ${key}`);
      ids.add(key);
    }
  }
  for (const a of data.accounts) {
    if (!isCents(a.openingCents ?? 0)) errors.push(`Saldo inicial no válido en la cuenta ${a.name ?? a.id}`);
  }
  for (const d of data.debts) {
    if (!isCents(d.openingCents ?? 0)) errors.push(`Saldo no válido en la deuda ${d.creditor ?? d.id}`);
  }
  let badMovements = 0;
  for (const m of data.movements) {
    const errs = validateMovement(m, data);
    if (errs.length) badMovements += 1;
  }
  if (badMovements) errors.push(`${badMovements} movimiento(s) con datos incoherentes`);
  const goalIds = new Set(data.goals.map((g) => g.id));
  const accountIds = new Set(data.accounts.map((a) => a.id));
  for (const al of data.allocations) {
    if (!goalIds.has(al.goalId) || !accountIds.has(al.accountId) || !isCents(al.amountCents) || !isCivil(al.date)) {
      errors.push('Hay asignaciones a metas o cuentas que no existen');
      break;
    }
  }
  return {
    ok: errors.length === 0,
    errors: errors.slice(0, 20),
    summary: {
      exportedAt: obj.exportedAt,
      counts: Object.fromEntries(STORES.map((s) => [s, data[s].length])),
    },
  };
}
