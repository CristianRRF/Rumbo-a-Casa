// Parámetros fiscales y de mercado. Cada uno lleva fuente, fecha de revisión y estado.
// Estado: 'vigente' | 'anunciado' (no aplicar en escenario base) | 'verificar' | 'caducado'.
// Revisado el 27/11/2026. Revisar antes de cualquier decisión de compra.

export const PARAMS_VERSION = '2026-11-27';

export const PARAMS = {
  'itp.madrid.general': {
    value: 0.06, status: 'vigente', reviewedOn: '2026-11-27',
    label: 'ITP Madrid (vivienda usada)',
    source: 'https://taxdown.es/informacion-impuestos/itp-madrid',
  },
  'itp.madrid.bonificacionHabitual': {
    value: 0.10, maxBaseCents: 25_000_000, status: 'vigente', reviewedOn: '2026-11-27',
    label: 'Bonificación del 10 % de la cuota de ITP en vivienda habitual de hasta 250.000 €',
    source: 'https://taxdown.es/informacion-impuestos/itp-madrid',
  },
  'iva.viviendaNueva': {
    value: 0.10, status: 'vigente', reviewedOn: '2026-11-27',
    label: 'IVA vivienda nueva',
    source: 'https://www.comunidad.madrid/sites/default/files/doc/vivienda/viv_compraventa_viv_impuestos_compra_vivienda_nueva.pdf',
  },
  'ajd.madrid.tramos': {
    value: [
      { upToCents: 12_000_000, rate: 0.004 },
      { upToCents: 18_000_000, rate: 0.005 },
      { upToCents: Infinity, rate: 0.0075 },
    ],
    status: 'vigente', reviewedOn: '2026-11-27',
    label: 'AJD Madrid por tramos de valor (vivienda libre)',
    source: 'https://www.comunidad.madrid/sites/default/files/doc/vivienda/viv_compraventa_viv_impuestos_compra_vivienda_nueva.pdf',
  },
  'ajd.madrid.bonificacionHabitual': {
    value: 0.10, maxBaseCents: 25_000_000, status: 'verificar', reviewedOn: '2026-11-27',
    label: 'Posible bonificación del 10 % del AJD en vivienda habitual (confirmar requisitos)',
    source: 'https://www.comunidad.madrid/sites/default/files/cte_03-23-t.pdf',
  },
  'madrid.rebajaMenores40': {
    value: { itp: 0.04, ajd: 0.004, maxPriceCents: 45_000_000 }, status: 'anunciado', reviewedOn: '2026-11-27',
    label: 'Rebaja anunciada para menores de 40 (no aplicar hasta su publicación en el BOCM)',
    source: 'https://vivirediciones.es/?p=1130800',
  },
  'euribor.12m': {
    value: 0.03239, period: '2026-10', status: 'vigente', reviewedOn: '2026-11-27',
    label: 'Euríbor a 12 meses, media de octubre de 2026',
    source: 'https://www.bde.es/f/webbe/GAP/Secciones/SalaPrensa/NotasInformativas/26/presbe2026-104.pdf',
  },
  'ayuda.miPrimeraVivienda': {
    value: { maxPriceCents: 42_500_000, ltvByAge: [{ maxAge: 39, ltv: 1.0 }, { maxAge: 44, ltv: 0.95 }, { maxAge: 49, ltv: 0.9 }] },
    status: 'vigente', reviewedOn: '2026-11-27', validUntil: null,
    label: 'Mi Primera Vivienda (Comunidad de Madrid, orden de julio de 2026)',
    source: 'https://www.comunidad.madrid/servicios/vivienda/mi-primera-vivienda',
  },
  'ayuda.avalIcoJovenes': {
    value: { maxAge: 35, coverage: 0.20, coverageEfficient: 0.25, maxIncomeMadridCents: 6_300_000 },
    status: 'vigente', reviewedOn: '2026-11-27', validUntil: '2027-12-31',
    label: 'Aval ICO jóvenes (firma hasta el 31/12/2027)',
    source: 'https://www.boe.es/boe/dias/2026/07/02/pdfs/BOE-A-2026-14404.pdf',
  },
};

export function param(key) {
  const p = PARAMS[key];
  if (!p) throw new Error('Parámetro desconocido: ' + key);
  return p;
}
