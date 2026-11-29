// Arranque, navegación y acciones. La lógica de cálculo vive en domain/.

import * as db from './storage/db.js';
import { buildExport, validateImport } from './storage/backup.js';
import { buildFixtures } from './data/fixtures.js';
import { todayCivil } from './domain/dates.js';
import { validateMovement, reconcileAdjustment } from './domain/ledger.js';
import { confirmOccurrence } from './domain/recurring.js';
import { runSelfCheck } from './domain/selfcheck.js';
import { deriveToday } from './ui/compute.js';
import { h, clear, toast, newId, confirmSheet } from './ui/dom.js';
import {
  renderHoy, renderMovimientos, renderCuentas, renderAjustes, addSheet, movementSheet,
  importPreviewSheet, selfCheckSheet,
} from './ui/views.js';
import { APP_VERSION } from './version.js';

let S = null; // estado en memoria, recargado tras cada escritura
let query = '';
let pendingImport = null;
const info = { offlineReady: false, swSupported: 'serviceWorker' in navigator, standalone: false, storage: {}, version: APP_VERSION };

const TABS = [
  { id: 'hoy', label: 'Hoy', icon: '◉' },
  { id: 'movimientos', label: 'Movs', icon: '≡' },
  { id: 'cuentas', label: 'Cuentas', icon: '▤' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙' },
];

const today = () => todayCivil();
const route = () => (location.hash.replace('#', '') || 'hoy');

const TYPE_ORDER = { bank: 0, cash: 1, savings: 2, credit: 3 };

async function reload() {
  S = await db.loadState();
  S.accounts.sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) || a.name.localeCompare(b.name, 'es'));
  S.goals.sort((a, b) => (b.principal ? 1 : 0) - (a.principal ? 1 : 0) || (a.priority ?? 9) - (b.priority ?? 9));
}

function render() {
  const main = document.getElementById('main');
  const r = TABS.some((t) => t.id === route()) ? route() : 'hoy';
  const t = today();
  const D = deriveToday(S, t);
  let view;
  if (r === 'hoy') view = renderHoy(S, D, t, A);
  else if (r === 'movimientos') view = renderMovimientos(S, t, A, query);
  else if (r === 'cuentas') view = renderCuentas(S, D, A);
  else view = renderAjustes(S, info, A);
  clear(main).append(view);
  for (const el of main.querySelectorAll('.progress-fill')) el.style.width = `${el.dataset.w}%`;
  document.title = `Rumbo a Casa · ${TABS.find((x) => x.id === r).label}`;
  for (const b of document.querySelectorAll('.tab')) b.setAttribute('aria-current', b.dataset.tab === r ? 'page' : 'false');
}

async function refresh() {
  await reload();
  render();
}

// ---------------------------------------------------------------- Acciones

const A = {
  setQuery(q) {
    query = q;
    const pos = document.activeElement?.selectionStart;
    render();
    const input = document.querySelector('.search');
    if (input) { input.focus(); if (pos != null) input.setSelectionRange(pos, pos); }
  },

  async addMovement(partial) {
    const m = { ...partial, id: newId(), createdAt: new Date().toISOString() };
    const errors = validateMovement(m, S);
    if (errors.length) return errors;
    await db.write([
      { store: 'movements', put: m },
      { store: 'settings', put: { key: 'lastAccountId', value: m.accountId } },
    ]);
    await refresh();
    toast('Guardado', { action: { label: 'Deshacer', run: () => A.removeMovement(m, { silent: true }) } });
    return [];
  },

  openMovement(m) {
    const sheet = movementSheet(S, m, {
      deleteMovement: async () => {
        const ok = await confirmSheet('¿Borrar movimiento?', 'Podrás deshacerlo justo después.', 'Borrar', { danger: true });
        if (!ok) return;
        sheet.close();
        await A.removeMovement(m);
      },
    });
  },

  async removeMovement(m, { silent = false } = {}) {
    const ops = [{ store: 'movements', delete: m.id }];
    const occ = m.occurrenceId ? (S.occurrences ?? []).find((o) => o.id === m.occurrenceId) : null;
    if (occ) ops.push({ store: 'occurrences', delete: occ.id });
    await db.write(ops);
    await refresh();
    if (!silent) {
      toast('Movimiento borrado', {
        action: { label: 'Deshacer', run: async () => {
          const back = [{ store: 'movements', put: m }];
          if (occ) back.push({ store: 'occurrences', put: occ });
          await db.write(back);
          await refresh();
        } },
      });
    }
  },

  async confirmOccurrence(o) {
    const { rule, ...occurrence } = o;
    const r = confirmOccurrence({ rule, occurrence, movements: S.movements, movementId: newId() });
    if (!r.created) { toast('Ya estaba confirmado'); return; }
    const errors = validateMovement(r.movement, S);
    if (errors.length) { toast(errors.join('. ')); return; }
    r.movement.createdAt = new Date().toISOString();
    await db.write([{ store: 'movements', put: r.movement }, { store: 'occurrences', put: r.occurrence }]);
    await refresh();
    toast(`${rule.name ?? 'Recurrente'} confirmado`);
  },

  async reconcile(accountId, actualCents, computedCents) {
    const adj = reconcileAdjustment({ accountId, actualCents, computedCents, date: today(), id: newId() });
    if (!adj) { toast('Ya cuadraba'); return; }
    adj.createdAt = new Date().toISOString();
    await db.write([{ store: 'movements', put: adj }]);
    await refresh();
    toast('Saldo cuadrado con un ajuste');
  },

  async exportBackup() {
    const exp = await buildExport(S, { appVersion: APP_VERSION });
    const json = JSON.stringify(exp, null, 1);
    const name = `rumbo-a-casa-copia-${today()}.json`;
    const file = new File([json], name, { type: 'application/json' });
    let delivered = false;
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Copia de Rumbo a Casa' });
        delivered = true;
      }
    } catch (e) {
      if (e?.name === 'AbortError') { toast('Copia cancelada'); return; }
    }
    if (!delivered) {
      const url = URL.createObjectURL(file);
      const a = h('a', { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    await db.setSetting('lastBackupAt', new Date().toISOString());
    await refresh();
    toast('Copia exportada');
  },

  async importFile(file) {
    let obj;
    try {
      obj = JSON.parse(await file.text());
    } catch {
      importPreviewSheet({ ok: false, errors: ['El archivo no es un JSON legible'] }, A);
      return;
    }
    const result = await validateImport(obj);
    pendingImport = result.ok ? obj : null;
    A._importSheet = importPreviewSheet(result, A);
  },

  async confirmRestore() {
    if (!pendingImport) return;
    const ok = await confirmSheet('¿Sustituir todos los datos?', 'Los datos actuales se reemplazarán por los de la copia.', 'Sustituir', { danger: true });
    if (!ok) return;
    const previous = S;
    await db.replaceAll(pendingImport.data);
    await db.setSetting('initialized', true);
    pendingImport = null;
    A._importSheet?.close();
    await refresh();
    toast('Copia restaurada', { duration: 8000, action: { label: 'Deshacer', run: async () => { await db.replaceAll(previous); await refresh(); } } });
  },

  async loadDemo() {
    const hasData = (S.movements ?? []).length > 0 && !(S.settings ?? []).some((s) => s.key === 'demoData' && s.value);
    if (hasData) {
      const ok = await confirmSheet('¿Cargar datos ficticios?', 'Se sustituirán tus datos actuales. Exporta antes una copia si quieres conservarlos.', 'Cargar', { danger: true });
      if (!ok) return;
    }
    await db.replaceAll(buildFixtures(today()));
    await refresh();
    toast('Datos ficticios cargados');
  },

  async wipe() {
    const ok = await confirmSheet('¿Borrar todos los datos?', 'Se borrará todo lo guardado en este iPhone. Sin una copia exportada no se puede recuperar.', 'Borrar todo', { danger: true });
    if (!ok) return;
    const previous = S;
    await db.clearAll();
    await db.setSetting('initialized', true);
    await refresh();
    toast('Datos borrados', { duration: 8000, action: { label: 'Deshacer', run: async () => { await db.replaceAll(previous); await refresh(); } } });
  },

  async runSelfCheck() {
    const results = runSelfCheck();
    // Prueba de almacenamiento: escribe, lee y borra un valor temporal.
    try {
      const probe = { key: '__autocomprobacion', value: Date.now() };
      await db.write([{ store: 'settings', put: probe }]);
      const read = await db.getSetting('__autocomprobacion');
      await db.write([{ store: 'settings', delete: '__autocomprobacion' }]);
      results.push({ name: 'Guardar y leer en el almacenamiento local', ok: read === probe.value });
    } catch (e) {
      results.push({ name: 'Guardar y leer en el almacenamiento local', ok: false, detail: e.message });
    }
    results.push({ name: 'App disponible sin conexión', ok: info.offlineReady, detail: info.offlineReady ? null : 'La caché aún no está completa: abre la app con conexión una vez' });
    selfCheckSheet(results);
  },

  async requestPersist() {
    info.storage = await db.storageStatus({ ask: true });
    render();
  },
};

// ---------------------------------------------------------------- PWA

async function setupServiceWorker() {
  if (!info.swSupported) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    const ask = () => navigator.serviceWorker.controller?.postMessage({ type: 'STATUS' });
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type === 'STATUS') {
        info.offlineReady = e.data.complete === true;
        if (route() === 'ajustes') render();
      }
    });
    if (navigator.serviceWorker.controller) ask();
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (A._reloading) location.reload();
      else ask();
    });
    const showUpdate = (worker) => {
      const bar = document.getElementById('update');
      clear(bar).append(
        h('span', { text: 'Nueva versión lista.' }),
        h('button', { class: 'btn btn-small', type: 'button', onclick: () => { A._reloading = true; worker.postMessage({ type: 'SKIP_WAITING' }); } }, 'Actualizar'));
      bar.hidden = false;
    };
    if (reg.waiting && navigator.serviceWorker.controller) showUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(w);
        if (w.state === 'activated') ask();
      });
    });
  } catch (e) {
    console.warn('Service worker no registrado', e);
  }
}

// ---------------------------------------------------------------- Arranque

function buildShell() {
  const nav = document.getElementById('tabs');
  clear(nav).append(...TABS.map((t) => h('a', { class: 'tab', href: `#${t.id}`, dataset: { tab: t.id } },
    h('span', { class: 'tab-icon', 'aria-hidden': 'true', text: t.icon }), h('span', { text: t.label }))));
  document.getElementById('fab').addEventListener('click', () => addSheet(S, today(), A));
  window.addEventListener('hashchange', () => { window.scrollTo(0, 0); render(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
}

async function start() {
  info.standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  buildShell();
  try {
    await reload();
  } catch (e) {
    clear(document.getElementById('main')).append(h('div', { class: 'view' }, h('div', { class: 'error-box', text: 'No se pudo abrir el almacenamiento local: ' + e.message })));
    return;
  }
  if ((S.accounts ?? []).length === 0 && !(S.settings ?? []).some((s) => s.key === 'initialized')) {
    // Primera vez: datos ficticios para explorar la app.
    await db.replaceAll(buildFixtures(today()));
    await db.setSetting('initialized', true);
    await reload();
  }
  info.storage = await db.storageStatus();
  render();
  setupServiceWorker();
}

start();
